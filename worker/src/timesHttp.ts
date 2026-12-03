/**
 * Times links (docs/times-links.md, D-261).
 *
 *   POST /api/times      — the owner, signed in. `action`:
 *        propose  read the sentence, offer times over the owner's real week
 *        create   seal the times the owner kept into a link (returns the token once)
 *        list     open links
 *        cancel   kill one
 *   GET  /api/t/:token   — anyone holding the link: the times still open
 *   POST /api/t/:token   — anyone holding the link: book one
 *
 * Which times to offer is `offerTimes` (the kernel); what counts as busy is
 * `busyIntervalsFor` (the kernel, the same rule /api/day reads). Slots are the
 * week's plan's held time — busy for a guest, and counted as "kept" so the
 * owner sees how much the link protected.
 *
 * The guest's booking writes the event through `handleGoogleEvents` — the same
 * create path the composer uses — as the owner, with the guest as attendee.
 */
import type { Context } from "hono";
import {
  buildSlotSummaries,
  busyIntervalsFor,
  FALLBACK_TZ,
  fmtEvent,
  fmtTask,
  makeEventVisibility,
  todayIn,
  zonedInstant,
} from "../../supabase/functions/_shared/dayShape.ts";
import {
  offerTimes,
  readOfferAsk,
  stillFits,
  type OfferedTime,
  type TimeSpan,
} from "../../supabase/functions/_shared/offerTimes.ts";
import { OPEN_CORS, json } from "./cors.ts";
import { jsonParam, type Sql } from "./db.ts";
import type { Env } from "./env.ts";
import { handleGoogleEvents } from "./google/events.ts";
import { logServerError } from "./lib/redact.ts";
import { requestIo, requireStore, type AppEnv } from "./session.ts";
import { listDayScheduledTasks, listDaySlots, makeStore, type Store } from "./store.ts";

const DEFAULT_WORK_START = 480;
const DEFAULT_WORK_END = 990;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_TIMES = 12;
/** A guest can't take a time that starts sooner than this. */
const GUEST_NOTICE_MIN = 60;

function usableTz(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw) return null;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: raw });
    return raw;
  } catch {
    return null;
  }
}

function addDays(dateISO: string, n: number): string {
  const [y, m, d] = dateISO.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + n * 86_400_000).toISOString().slice(0, 10);
}

function eachDate(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 62; d = addDays(d, 1)) out.push(d);
  return out;
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

interface Settings {
  tz: string;
  workStartMin: number;
  workEndMin: number;
  assumedHours: boolean;
}

async function readSettings(store: Store, fallbackTz: string | null): Promise<Settings & { raw: Record<string, unknown> | null }> {
  const rows = (await store.sql`
    SELECT work_start_minutes, work_end_minutes, hidden_calendar_ids, hidden_events, time_zone
    FROM user_settings WHERE user_id = ${store.userId} LIMIT 1
  `) as Record<string, unknown>[];
  const s = rows[0] ?? null;
  const assumedHours = s?.work_start_minutes == null || s?.work_end_minutes == null;
  return {
    raw: s,
    tz: usableTz(s?.time_zone) ?? fallbackTz ?? FALLBACK_TZ,
    workStartMin: Number(s?.work_start_minutes ?? DEFAULT_WORK_START),
    workEndMin: Number(s?.work_end_minutes ?? DEFAULT_WORK_END),
    assumedHours,
  };
}

/** The owner's busy and kept time over a span of local dates. */
async function loadHeld(
  store: Store,
  settings: Settings & { raw: Record<string, unknown> | null },
  fromDate: string,
  toDate: string,
  nowMs: number,
): Promise<{ busy: TimeSpan[]; kept: TimeSpan[] }> {
  const startISO = new Date(zonedInstant(fromDate, 0, settings.tz) - 86_400_000).toISOString();
  const endISO = new Date(zonedInstant(toDate, 0, settings.tz) + 2 * 86_400_000).toISOString();
  const [events, scheduled, slots] = await Promise.all([
    store.sql`
      SELECT id, title, start_at, end_at, all_day, busy, location, calendar_id, account_id, provider_event_id, recurring_event_id
      FROM external_events
      WHERE user_id = ${store.userId} AND start_at < ${endISO} AND end_at > ${startISO}
    ` as Promise<Record<string, unknown>[]>,
    listDayScheduledTasks(store, startISO, endISO),
    listDaySlots(store, startISO, endISO),
  ]);
  const visibility = makeEventVisibility(settings.raw as never);
  const visible = events.filter(
    (e) => !visibility.hiddenCalendars.has(String(e.calendar_id ?? "")) && !visibility.isEventHidden(e),
  );
  const slotSummaries = buildSlotSummaries(slots, [], settings.tz, nowMs);
  const busy: TimeSpan[] = [];
  const kept: TimeSpan[] = [];
  for (const date of eachDate(fromDate, toDate)) {
    const dayEvents = visible.map((e) => fmtEvent(e, date, nowMs, settings.tz));
    const dayTasks = scheduled.map((t) => fmtTask(t, date, nowMs, settings.tz));
    busy.push(...busyIntervalsFor(dayEvents, dayTasks, [], date));
    kept.push(...busyIntervalsFor([], [], slotSummaries, date));
  }
  return { busy, kept };
}

function cleanTimes(raw: unknown): OfferedTime[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_TIMES) return null;
  const out: OfferedTime[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    const ms = Date.parse(String(r?.startISO ?? ""));
    const durations = Array.isArray(r?.durations) ? (r.durations as unknown[]).map(Number) : [];
    if (!Number.isFinite(ms) || !durations.length || durations.some((d) => !Number.isInteger(d) || d < 10 || d > 480)) return null;
    const localDate = String(r?.localDate ?? "");
    out.push({ startISO: new Date(ms).toISOString(), localDate: DATE_RE.test(localDate) ? localDate : "", durations });
  }
  return out.sort((a, b) => a.startISO.localeCompare(b.startISO));
}

/** The account's name and photo (Better Auth `user`; Google fills both at sign-in). */
async function ownerIdentity(sql: Sql, userId: string): Promise<{ name: string; image: string | null }> {
  const rows = (await sql`
    SELECT u.name, u.image FROM "user" u
    WHERE u.id = ${userId}::text
       OR u.id = (SELECT auth_id::text FROM users WHERE id = ${userId})
    LIMIT 1
  `.catch(() => [])) as unknown as { name?: string; image?: string | null }[];
  const image = String(rows[0]?.image ?? "");
  // Only an https image goes on a stranger's page — never a data: or http: URL.
  return { name: String(rows[0]?.name ?? "").trim(), image: /^https:\/\/[^\s"'<>]+$/.test(image) ? image : null };
}

/** The first name a guest sees: what the owner typed, else the account's name. */
async function ownerFirstName(store: Store, given: unknown): Promise<string> {
  let full = typeof given === "string" ? given.trim() : "";
  if (!full) full = (await ownerIdentity(store.sql, store.userId)).name;
  return full.split(/\s+/)[0]?.slice(0, 40) ?? "";
}

// ── owner ────────────────────────────────────────────────────────────────────

export async function handleTimes(c: Context<AppEnv>): Promise<Response> {
  if (c.req.method === "OPTIONS") return new Response("ok", { headers: OPEN_CORS });
  if (c.req.method !== "POST") return json({ error: "Method not allowed" }, 405, OPEN_CORS);
  const got = await requireStore(c);
  if ("error" in got) return got.error;
  const store = got.store;
  const body = ((await c.req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  const nowMs = Date.now();

  try {
    if (body.action === "propose") {
      const settings = await readSettings(store, usableTz(body.tz));
      const today = todayIn(settings.tz);
      const ask = readOfferAsk(String(body.text ?? "").slice(0, 300), today);
      const { busy, kept } = await loadHeld(store, settings, ask.fromDate, ask.toDate, nowMs);
      const result = offerTimes({
        ask,
        busy,
        kept,
        workStartMin: settings.workStartMin,
        workEndMin: settings.workEndMin,
        tz: settings.tz,
        nowMs,
        weekends: ask.weekends,
      });
      return json(
        {
          ask: { durations: ask.durations, saidLength: ask.saidLength, spanLabel: ask.spanLabel, rest: ask.rest, weekends: ask.weekends, forName: ask.forName, message: ask.message },
          times: result.times,
          keptMinutes: result.keptMinutes,
          tz: settings.tz,
          workStartMin: settings.workStartMin,
          workEndMin: settings.workEndMin,
          assumedHours: settings.assumedHours,
        },
        200,
        OPEN_CORS,
      );
    }

    if (body.action === "create") {
      const times = cleanTimes(body.times);
      if (!times) return json({ error: "times are required (1–12)" }, 400, OPEN_CORS);
      const durations = [...new Set(times.flatMap((t) => t.durations))].sort((a, b) => a - b);
      const google = (await store.sql`
        SELECT 1 FROM calendar_accounts WHERE user_id = ${store.userId} AND provider = 'google' LIMIT 1
      `) as unknown as unknown[];
      if (!google.length) return json({ error: "no_google", message: "Times links book into Google Calendar — connect one in Settings." }, 409, OPEN_CORS);
      const settings = await readSettings(store, usableTz(body.tz));
      const last = times[times.length - 1];
      const lastDate = last.localDate || todayIn(settings.tz, new Date(last.startISO));
      const expiresAt = new Date(zonedInstant(addDays(lastDate, 1), 0, settings.tz)).toISOString();
      const token = newToken();
      const title = String(body.title ?? "").trim().slice(0, 120);
      const ownerName = await ownerFirstName(store, body.ownerName);
      const forName = String(body.forName ?? "").trim().slice(0, 60);
      const message = String(body.message ?? "").replace(/\s+/g, " ").trim().slice(0, 280);
      const forEmailRaw = String(body.forEmail ?? "").trim().toLowerCase().slice(0, 200);
      const forEmail = EMAIL_RE.test(forEmailRaw) ? forEmailRaw : null;
      const rows = (await store.sql`
        INSERT INTO times_links (user_id, token_hash, title, owner_name, for_name, for_email, message, durations, times, time_zone, expires_at)
        VALUES (${store.userId}, ${await sha256Hex(token)}, ${title}, ${ownerName}, ${forName}, ${forEmail}, ${message}, ${durations}::int[],
                ${jsonParam(store.sql, times)}, ${settings.tz}, ${expiresAt})
        RETURNING id, expires_at
      `) as Record<string, unknown>[];
      return json({ id: rows[0].id, token, expiresAt: rows[0].expires_at }, 200, OPEN_CORS);
    }

    if (body.action === "list") {
      const rows = (await store.sql`
        SELECT id, title, for_name, durations, times, expires_at, created_at
        FROM times_links
        WHERE user_id = ${store.userId} AND booked_at IS NULL AND cancelled_at IS NULL AND expires_at > now()
        ORDER BY created_at DESC LIMIT 50
      `) as Record<string, unknown>[];
      return json({ links: rows }, 200, OPEN_CORS);
    }

    if (body.action === "cancel") {
      const id = String(body.id ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "id required" }, 400, OPEN_CORS);
      await store.sql`
        UPDATE times_links SET cancelled_at = now()
        WHERE id = ${id} AND user_id = ${store.userId} AND cancelled_at IS NULL AND booked_at IS NULL
      `;
      return json({ ok: true }, 200, OPEN_CORS);
    }

    return json({ error: "unknown action" }, 400, OPEN_CORS);
  } catch (e) {
    logServerError("times", e);
    return json({ error: "request_failed" }, 500, OPEN_CORS);
  }
}

// ── guest ────────────────────────────────────────────────────────────────────

async function findLink(sql: Sql, token: string): Promise<Record<string, unknown> | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  const rows = (await sql`
    SELECT id, user_id, title, owner_name, for_name, for_email, message, durations, times, time_zone, expires_at, cancelled_at, booked_at, booked_start, booked_minutes
    FROM times_links WHERE token_hash = ${await sha256Hex(token)} LIMIT 1
  `) as Record<string, unknown>[];
  return rows[0] ?? null;
}

/** The link's times that are still open right now, with the lengths that still fit. */
async function openTimes(sql: Sql, link: Record<string, unknown>, nowMs: number): Promise<OfferedTime[]> {
  const times = (link.times as OfferedTime[]) ?? [];
  if (!times.length) return [];
  const store = makeStore(sql, String(link.user_id));
  const settings = await readSettings(store, usableTz(link.time_zone));
  settings.tz = usableTz(link.time_zone) ?? settings.tz;
  const dates = times.map((t) => t.localDate || todayIn(settings.tz, new Date(t.startISO))).sort();
  const { busy, kept } = await loadHeld(store, settings, dates[0], dates[dates.length - 1], nowMs);
  const held = [...busy, ...kept];
  const earliest = nowMs + GUEST_NOTICE_MIN * 60_000;
  return times
    .map((t) => ({ ...t, durations: stillFits(t, held, earliest) }))
    .filter((t) => t.durations.length > 0);
}

function linkState(link: Record<string, unknown>, nowMs: number): "open" | "booked" | "gone" {
  if (link.booked_at) return "booked";
  if (link.cancelled_at || new Date(String(link.expires_at)).getTime() <= nowMs) return "gone";
  return "open";
}

export async function handleTimesPublic(c: Context<AppEnv>): Promise<Response> {
  if (c.req.method === "OPTIONS") return new Response("ok", { headers: OPEN_CORS });
  const token = c.req.param("token") ?? "";
  const io = await requestIo(c);
  const nowMs = Date.now();
  try {
    const link = await findLink(io.sql, token);
    if (!link) return json({ state: "gone" }, 404, OPEN_CORS);
    const base = {
      ownerName: String(link.owner_name ?? ""),
      title: String(link.title ?? ""),
      durations: (link.durations as number[]) ?? [],
    };
    // Personal touches go only to a link that's still open — a spent or
    // cancelled link says "gone" and nothing more.
    const personal = async () => ({
      forName: String(link.for_name ?? ""),
      forEmail: link.for_email ? String(link.for_email) : null,
      message: String(link.message ?? ""),
      ownerImage: (await ownerIdentity(io.sql, String(link.user_id))).image,
    });

    if (c.req.method === "GET") {
      const state = linkState(link, nowMs);
      if (state !== "open") return json({ ...base, state, times: [] }, 200, OPEN_CORS);
      const times = await openTimes(io.sql, link, nowMs);
      if (!times.length) return json({ ...base, state: "gone", times }, 200, OPEN_CORS);
      return json({ ...base, ...(await personal()), state: "open", times }, 200, OPEN_CORS);
    }

    if (c.req.method !== "POST") return json({ error: "Method not allowed" }, 405, OPEN_CORS);
    return await book(c.env, io.sql, link, base, await c.req.json().catch(() => ({})), nowMs);
  } catch (e) {
    logServerError("times-public", e);
    return json({ error: "request_failed" }, 500, OPEN_CORS);
  }
}

async function book(
  env: Env,
  sql: Sql,
  link: Record<string, unknown>,
  base: { ownerName: string; title: string; durations: number[] },
  body: Record<string, unknown>,
  nowMs: number,
): Promise<Response> {
  const name = String(body.name ?? "").trim().slice(0, 100);
  const email = String(body.email ?? "").trim().slice(0, 200);
  const note = String(body.note ?? "").trim().slice(0, 500);
  const minutes = Number(body.minutes);
  const startMs = Date.parse(String(body.startISO ?? ""));
  if (!name || !EMAIL_RE.test(email) || !Number.isFinite(startMs) || !Number.isInteger(minutes)) {
    return json({ error: "name, email, startISO and minutes are required" }, 400, OPEN_CORS);
  }
  if (linkState(link, nowMs) !== "open") return json({ error: "gone" }, 410, OPEN_CORS);

  const startISO = new Date(startMs).toISOString();
  const open = await openTimes(sql, link, nowMs);
  const pick = open.find((t) => t.startISO === startISO);
  if (!pick || !pick.durations.includes(minutes)) {
    return json({ error: "taken", times: open }, 409, OPEN_CORS);
  }

  // Claim first, so two guests on one link can't both book.
  const claimed = (await sql`
    UPDATE times_links
    SET booked_at = now(), booked_start = ${startISO}, booked_minutes = ${minutes}, guest_name = ${name}, guest_email = ${email}
    WHERE id = ${String(link.id)} AND booked_at IS NULL AND cancelled_at IS NULL AND expires_at > now()
    RETURNING id
  `) as unknown as unknown[];
  if (!claimed.length) return json({ error: "gone" }, 410, OPEN_CORS);

  const endISO = new Date(startMs + minutes * 60_000).toISOString();
  // "Sam" as the whole ask is a name, not a meeting title — don't write "Sam · Sam Lee".
  const forName = String(link.for_name ?? "");
  const named = base.title && base.title !== forName && base.title !== forName.split(/\s+/)[0] ? base.title : "";
  const title = named ? `${named} · ${name}` : `${name} and ${base.ownerName || "me"}`;
  const description = [note, "Booked by times link · Nuvo"].filter(Boolean).join("\n\n");
  try {
    const res = await handleGoogleEvents(sql, env, String(link.user_id), {
      action: "create",
      title,
      start_at: startISO,
      end_at: endISO,
      attendees: [email],
      description,
      notifyGuests: true,
      timeZone: String(link.time_zone),
    });
    if (res.status !== 200) throw new Error(`create returned ${res.status}`);
    const eventId = (res.data.event as { id?: string } | null)?.id ?? null;
    await sql`UPDATE times_links SET booked_event_id = ${eventId} WHERE id = ${String(link.id)}`;
    return json({ ok: true, startISO, minutes }, 200, OPEN_CORS);
  } catch (e) {
    // Give the link back — the guest's pick didn't land anywhere.
    await sql`
      UPDATE times_links SET booked_at = NULL, booked_start = NULL, booked_minutes = NULL, guest_name = NULL, guest_email = NULL
      WHERE id = ${String(link.id)}
    `;
    logServerError("times-book", e);
    return json({ error: "book_failed" }, 502, OPEN_CORS);
  }
}
