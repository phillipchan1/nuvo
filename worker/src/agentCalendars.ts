/**
 * Worker-side MCP / agent calendar reads and writes.
 *
 * Snapshot `writableCalendars` and every provider write tool (create, move,
 * reschedule, cancel, decline, rsvp, duplicate, propose_invite) run here,
 * against Neon, through the same Google / iCloud handlers the HTTP routes
 * use. Nothing here stays on Supabase.
 */
import {
  buildWritableCalendars,
  calendarLabel,
  offerableCalendars,
  pickDefaultCalendar,
  providerLabel,
  resolveCalendarByName,
  type RawCalendarAccount,
  type WritableCal,
} from "../../supabase/functions/agent/calendars.ts";
import { checkConfirmation } from "../../supabase/functions/agent/confirmDestructive.ts";
import { INVITE_GUESTS_STAGED_NOTE, INVITE_STAGED_NOTE, inviteNote } from "../../supabase/functions/agent/toolNotes.ts";
import { hasConference, shouldAddMeet } from "../../supabase/functions/_shared/conferencing.ts";
import { dayOfWeek } from "../../supabase/functions/_shared/planningRules.ts";
import {
  describeRule,
  toGoogleRRULE,
  type RecurrenceFreq,
  type RecurrenceRule,
} from "../../supabase/functions/_shared/recurrence.ts";
import { localToUtc, startInstant } from "../../supabase/functions/_shared/dayShape.ts";
import {
  dedupeRecipients,
  pickRecipient,
  supportsGuests,
  type ContactCandidate,
  type ContactSource,
  type InviteDraft,
} from "../../supabase/functions/_shared/invites.ts";
import { handleIcloudEvents } from "./calendar/icloudEvents.ts";
import type { Env } from "./env.ts";
import { handleGoogleEvents } from "./google/events.ts";
import { asJsonArray, asJsonValue } from "./lib/jsonbShape.ts";
import { listOwned, listOwnedCalendarAccounts, type Store } from "./store.ts";

export type CalendarWriter = (
  provider: "google" | "icloud",
  body: Record<string, unknown>,
) => Promise<{ status: number; data: Record<string, unknown> }>;

export interface CalendarToolOpts {
  env?: Env;
  writeCalendar?: CalendarWriter;
  turnId?: string;
}

const SOURCES: ContactSource[] = ["google", "apple", "meeting"];

type EventRow = {
  id: string;
  title: string;
  start_at: string;
  end_at: string;
  location: string | null;
  account_id: string;
  calendar_id: string;
  raw: unknown;
  provider: string | null;
  all_day?: boolean;
  provider_event_id?: string | null;
  recurring_event_id?: string | null;
};

function err(message: string): string {
  return JSON.stringify({ error: message });
}

function asIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return typeof value === "string" ? value : String(value ?? "");
}

function asText(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function fmtZonedTime(isoUtc: string, tz: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    month: "numeric",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(isoUtc));
}

function hiddenIdsFrom(settings: Record<string, unknown> | null): string[] {
  return asJsonArray(settings?.hidden_calendar_ids).map((id) => String(id));
}

function accountCalendars(raw: unknown): { id: string; summary: string }[] {
  const out: { id: string; summary: string }[] = [];
  for (const item of asJsonArray(raw)) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id : "";
    if (!id) continue;
    const summary =
      (typeof row.summary === "string" && row.summary) ||
      (typeof row.name === "string" && row.name) ||
      (typeof row.displayName === "string" && row.displayName) ||
      id;
    out.push({ id, summary });
  }
  return out;
}

function toRawAccounts(rows: Record<string, unknown>[]): RawCalendarAccount[] {
  return rows.map((a) => ({
    id: String(a.id),
    provider: String(a.provider ?? ""),
    email: String(a.email ?? ""),
    sync_direction: String(a.sync_direction ?? ""),
    calendars: accountCalendars(a.calendars),
  }));
}

export async function loadWritableCalendars(store: Store): Promise<WritableCal[]> {
  const [accounts, settingsRows] = await Promise.all([
    listOwnedCalendarAccounts(store),
    listOwned(store, "user_settings"),
  ]);
  const settings = settingsRows[0] ?? null;
  return buildWritableCalendars(
    toRawAccounts(accounts),
    hiddenIdsFrom(settings),
    asText(settings?.default_calendar_account_id),
    asText(settings?.default_calendar_id),
  );
}

export async function snapshotWritableCalendars(store: Store) {
  return offerableCalendars(await loadWritableCalendars(store));
}

async function defaultWriter(
  store: Store,
  env: Env,
  provider: "google" | "icloud",
  body: Record<string, unknown>,
): Promise<{ status: number; data: Record<string, unknown> }> {
  if (provider === "google") {
    const out = await handleGoogleEvents(store.sql, env, store.userId, body);
    return { status: out.status, data: out.data };
  }
  const out = await handleIcloudEvents(store, env, body);
  return { status: out.status, data: out.body };
}

function writerFor(store: Store, opts: CalendarToolOpts): CalendarWriter | null {
  if (opts.writeCalendar) return opts.writeCalendar;
  if (opts.env) return (provider, body) => defaultWriter(store, opts.env as Env, provider, body);
  return null;
}

function providerOf(provider: string | null | undefined): "google" | "icloud" | null {
  if (provider === "icloud" || provider === "google") return provider;
  return null;
}

async function invokeWrite(
  write: CalendarWriter,
  provider: "google" | "icloud",
  body: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  const out = await write(provider, body);
  if (out.status >= 400) return null;
  return out.data;
}

async function loadEvent(store: Store, eventId: string): Promise<EventRow | null> {
  const rows = await store.sql`
    SELECT e.id, e.title, e.start_at, e.end_at, e.location, e.account_id, e.calendar_id,
           e.raw, e.all_day, e.provider_event_id, e.recurring_event_id, a.provider
    FROM external_events e
    LEFT JOIN calendar_accounts a ON a.id = e.account_id AND a.user_id = e.user_id
    WHERE e.id = ${eventId}
      AND e.user_id = ${store.userId}
    LIMIT 1
  `;
  const row = rows[0] as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    id: String(row.id),
    title: String(row.title ?? ""),
    start_at: asIso(row.start_at),
    end_at: asIso(row.end_at),
    location: asText(row.location),
    account_id: String(row.account_id),
    calendar_id: String(row.calendar_id),
    raw: asJsonValue(row.raw),
    provider: asText(row.provider),
    all_day: Boolean(row.all_day),
    provider_event_id: asText(row.provider_event_id),
    recurring_event_id: asText(row.recurring_event_id),
  };
}

async function resolveEvent(
  store: Store,
  args: { event_id?: unknown; event_title?: unknown },
): Promise<EventRow | { error: string }> {
  const eventId = asText(args.event_id);
  if (eventId) {
    const evt = await loadEvent(store, eventId);
    if (!evt) return { error: `Event not found: ${eventId}` };
    return evt;
  }
  const title = asText(args.event_title);
  if (!title) return { error: "Provide event_id or event_title" };
  const like = `%${title}%`;
  const rows = await store.sql`
    SELECT e.id, e.title, e.start_at, e.end_at, e.location, e.account_id, e.calendar_id,
           e.raw, e.all_day, e.provider_event_id, e.recurring_event_id, a.provider
    FROM external_events e
    LEFT JOIN calendar_accounts a ON a.id = e.account_id AND a.user_id = e.user_id
    WHERE e.user_id = ${store.userId}
      AND e.title ILIKE ${like}
    ORDER BY e.start_at
    LIMIT 5
  `;
  if (!rows.length) return { error: `No event matching "${title}"` };
  if (rows.length > 1) {
    const listed = (rows as Record<string, unknown>[])
      .map((e) => `"${String(e.title)}" (${String(e.id)})`)
      .join(", ");
    return { error: `Multiple events match "${title}": ${listed}. Use event_id.` };
  }
  const row = rows[0] as Record<string, unknown>;
  return {
    id: String(row.id),
    title: String(row.title ?? ""),
    start_at: asIso(row.start_at),
    end_at: asIso(row.end_at),
    location: asText(row.location),
    account_id: String(row.account_id),
    calendar_id: String(row.calendar_id),
    raw: asJsonValue(row.raw),
    provider: asText(row.provider),
    all_day: Boolean(row.all_day),
    provider_event_id: asText(row.provider_event_id),
    recurring_event_id: asText(row.recurring_event_id),
  };
}

function writableProvider(evt: EventRow): "google" | "icloud" | { error: string } {
  if (evt.provider === "icloud") return "icloud";
  if (evt.provider === "google" || !evt.provider) return "google";
  if (evt.provider === "ics") {
    return { error: "That's a subscribed calendar — it's read-only, so it can't be answered or changed from here." };
  }
  if (evt.provider === "m365") {
    return { error: "Microsoft 365 calendars are read-only in Nuvo, so this has to be done in Outlook." };
  }
  return { error: `Can't write events on ${evt.provider}.` };
}

async function findNearDuplicate(
  store: Store,
  title: string,
  startAt: string,
  preferOffTarget?: WritableCal | null,
): Promise<EventRow | null> {
  const startMs = new Date(startAt).getTime();
  if (!Number.isFinite(startMs)) return null;
  const windowMs = 5 * 60_000;
  const from = new Date(startMs - windowMs).toISOString();
  const to = new Date(startMs + windowMs).toISOString();

  const pick = (rows: EventRow[]): EventRow | null => {
    if (!rows.length) return null;
    if (preferOffTarget) {
      const off = rows.find(
        (r) => !(r.account_id === preferOffTarget.accountId && r.calendar_id === preferOffTarget.calendarId),
      );
      if (off) return off;
    }
    return rows[0];
  };

  const mapRows = (rows: Record<string, unknown>[]): EventRow[] =>
    rows.map((row) => ({
      id: String(row.id),
      title: String(row.title ?? ""),
      start_at: asIso(row.start_at),
      end_at: asIso(row.end_at),
      location: asText(row.location),
      account_id: String(row.account_id),
      calendar_id: String(row.calendar_id),
      raw: asJsonValue(row.raw),
      provider: asText(row.provider),
      all_day: Boolean(row.all_day),
      provider_event_id: asText(row.provider_event_id),
      recurring_event_id: asText(row.recurring_event_id),
    }));

  const exact = await store.sql`
    SELECT e.id, e.title, e.start_at, e.end_at, e.location, e.account_id, e.calendar_id,
           e.raw, e.all_day, e.provider_event_id, e.recurring_event_id, a.provider
    FROM external_events e
    LEFT JOIN calendar_accounts a ON a.id = e.account_id AND a.user_id = e.user_id
    WHERE e.user_id = ${store.userId}
      AND e.title ILIKE ${title}
      AND e.start_at >= ${from}
      AND e.start_at <= ${to}
    LIMIT 8
  `;
  const hit = pick(mapRows(exact as Record<string, unknown>[]));
  if (hit) return hit;

  const looseTitle = `%${title}%`;
  const loose = await store.sql`
    SELECT e.id, e.title, e.start_at, e.end_at, e.location, e.account_id, e.calendar_id,
           e.raw, e.all_day, e.provider_event_id, e.recurring_event_id, a.provider
    FROM external_events e
    LEFT JOIN calendar_accounts a ON a.id = e.account_id AND a.user_id = e.user_id
    WHERE e.user_id = ${store.userId}
      AND e.title ILIKE ${looseTitle}
      AND e.start_at >= ${from}
      AND e.start_at <= ${to}
    LIMIT 8
  `;
  return pick(mapRows(loose as Record<string, unknown>[]));
}

function recurrenceRuleFromArgs(args: Record<string, unknown>, startLocal: string): RecurrenceRule | undefined {
  const raw = args.recurrence as
    | { freq?: string; interval?: number; byweekday?: number[]; count?: number; until?: string }
    | undefined;
  if (!raw?.freq) return undefined;
  const freq = raw.freq as RecurrenceFreq;
  if (freq !== "daily" && freq !== "weekly" && freq !== "monthly") return undefined;
  const rule: RecurrenceRule = { freq, interval: Math.max(1, raw.interval || 1) };
  if (freq === "weekly") {
    rule.byweekday = raw.byweekday?.length ? raw.byweekday : [dayOfWeek(startLocal.slice(0, 10))];
  }
  if (raw.count) rule.count = Math.max(1, raw.count);
  else if (raw.until) rule.until = raw.until;
  return rule;
}

async function meetPreference(store: Store): Promise<unknown> {
  const rows = await listOwned(store, "user_settings");
  return rows[0]?.auto_add_meet;
}

async function searchContacts(store: Store, query: string): Promise<ContactCandidate[]> {
  const q = query.trim().toLowerCase();
  const like = `%${q}%`;
  const rows = await store.sql`
    SELECT lower(email) AS email, display_name, source, 0::int AS freq
    FROM contacts_directory
    WHERE user_id = ${store.userId}
      AND (${q} = '' OR lower(email) LIKE ${like} OR lower(coalesce(display_name, '')) LIKE ${like})
    ORDER BY display_name NULLS LAST
    LIMIT 20
  `;
  return (rows as Record<string, unknown>[]).map((row) => {
    const sources = [String(row.source ?? "google")].filter((s): s is ContactSource =>
      (SOURCES as string[]).includes(s),
    );
    const email = String(row.email ?? "").toLowerCase();
    const displayName = row.display_name ? String(row.display_name) : null;
    return {
      email,
      displayName: displayName && displayName.toLowerCase() !== email ? displayName : null,
      freq: Number(row.freq ?? 0),
      sources,
    };
  });
}

async function resolveRecipients(store: Store, tokens: string[]) {
  const recipients: InviteDraft["recipients"] = [];
  const unresolved: NonNullable<InviteDraft["unresolved"]> = [];
  for (const raw of tokens) {
    const token = raw.trim();
    if (!token) continue;
    const candidates = await searchContacts(store, token);
    const pick = pickRecipient(token, candidates);
    if (pick.status === "resolved") recipients.push(pick.recipient);
    else unresolved.push({ query: token, candidates: pick.status === "ambiguous" ? pick.candidates : [] });
  }
  return { recipients: dedupeRecipients(recipients), unresolved };
}

async function moveEventToTarget(
  store: Store,
  write: CalendarWriter,
  evt: EventRow,
  target: WritableCal,
): Promise<string> {
  const sourceProvider = providerOf(evt.provider) ?? "google";
  if (target.accountId === evt.account_id && target.calendarId === evt.calendar_id) {
    return JSON.stringify({ id: evt.id, alreadyOn: target.name, calendar: target.name });
  }

  if (target.accountId === evt.account_id) {
    const ok = await invokeWrite(write, sourceProvider, {
      action: "move",
      eventId: evt.id,
      calendarId: target.calendarId,
    });
    if (!ok) return err(`Couldn't move "${evt.title}" to ${target.name}`);
    return JSON.stringify({ id: evt.id, calendar: target.name, provider: target.provider });
  }

  const seriesish =
    evt.recurring_event_id ||
    (evt.raw && typeof evt.raw === "object" && (evt.raw as { recurringEventId?: string }).recurringEventId) ||
    String(evt.provider_event_id ?? "").includes("::");
  if (seriesish) {
    return err(
      `"${evt.title}" repeats, and a repeating event can't be moved between ${providerLabel(sourceProvider)} and ${providerLabel(target.provider)} yet — only within the same account. Say so; offer to create the series on ${target.name} and then delete the original series, as two steps the user confirms.`,
    );
  }

  const description =
    ((evt.raw as { description?: string } | null)?.description as string | undefined) ?? undefined;
  const created = await invokeWrite(write, target.provider, {
    action: "create",
    title: evt.title,
    start_at: evt.start_at,
    end_at: evt.end_at,
    accountId: target.accountId,
    calendarId: target.calendarId,
    ...(evt.location ? { location: evt.location } : {}),
    ...(description ? { description } : {}),
  });
  if (!created) return err(`Couldn't create "${evt.title}" on ${target.name}`);
  const newId = (created.event as { id?: string } | null)?.id ?? null;

  const deleted = await invokeWrite(write, sourceProvider, {
    action: "delete",
    eventId: evt.id,
    scope: "THIS",
    sendUpdates: "none",
  });
  if (!deleted) {
    return err(`Created "${evt.title}" on ${target.name}, but couldn't remove the original — you may have a duplicate.`);
  }
  return JSON.stringify({
    from: sourceProvider,
    to: target.name,
    calendar: target.name,
    provider: target.provider,
    id: newId,
  });
}

async function stageInvite(
  store: Store,
  args: Record<string, unknown>,
  tz: string,
): Promise<string> {
  const tokens = ((args.attendees as string[] | undefined) ?? []).map((t) => String(t)).filter(Boolean);
  if (!tokens.length) return err("Nobody to invite — pass attendees (names or addresses).");

  const { recipients, unresolved } = await resolveRecipients(store, tokens);
  if (!recipients.length) {
    return JSON.stringify({
      staged: false,
      unresolved,
      note:
        "Nothing staged — none of these names resolved to exactly one person. Ask the user: name each one and offer its candidates in a <suggestions> block, or ask for the address if there are none. Never guess.",
    });
  }

  let existing: EventRow | null = null;
  if (args.event_id || args.event_title) {
    const found = await resolveEvent(store, args);
    if ("error" in found) return err(found.error);
    existing = found;
  }

  const title = asText(args.title)?.trim();
  const startLocal = asText(args.start_local);
  const endLocal = asText(args.end_local);

  if (!existing && title && startLocal) {
    const startAt = startInstant(startLocal, tz) ?? localToUtc(startLocal, tz);
    existing = await findNearDuplicate(store, title, startAt);
  }

  const writable = await loadWritableCalendars(store);

  if (existing) {
    const provider = existing.provider ?? "google";
    if (!supportsGuests(provider)) {
      return err(
        `"${existing.title}" is on an Apple calendar, and Apple calendars can't carry guests — Google only. Offer to move it to a Google calendar first; don't create it without them.`,
      );
    }
    const raw = (existing.raw ?? {}) as { attendees?: { email?: string }[] };
    const already = new Set((raw.attendees ?? []).map((a) => (a.email ?? "").toLowerCase()).filter(Boolean));
    const fresh = recipients.filter((r) => !already.has(r.email));
    const onIt = recipients.filter((r) => already.has(r.email));
    if (!fresh.length) {
      return JSON.stringify({
        staged: false,
        alreadyInvited: onIt.map((r) => r.name ?? r.email),
        event: existing.title,
        unresolved,
        note: "Everyone named is already on this event. Say so — nothing was staged or sent.",
      });
    }
    const invite: InviteDraft = {
      mode: "add_guests",
      eventId: existing.id,
      title: existing.title,
      startAt: existing.start_at,
      endAt: existing.end_at,
      recipients: fresh,
      calendarName: calendarLabel(writable, existing.account_id, existing.calendar_id, provider),
      ...(existing.location ? { location: existing.location } : {}),
      addMeet: hasConference(existing.raw as Parameters<typeof hasConference>[0], existing.location),
      ...(unresolved.length ? { unresolved } : {}),
    };
    return JSON.stringify({
      staged: true,
      mode: "add_guests",
      event: existing.title,
      when: fmtZonedTime(existing.start_at, tz),
      recipients: fresh.map((r) => r.name ?? r.email),
      alreadyOnIt: onIt.map((r) => r.name ?? r.email),
      unresolved,
      note: inviteNote(INVITE_GUESTS_STAGED_NOTE, unresolved.length),
      invite,
    });
  }

  if (!title) return err("title is required for a new event");
  if (!startLocal || !endLocal) return err("start_local and end_local are required for a new event");

  const calendarName = asText(args.calendar_name)?.trim();
  let target: WritableCal | null;
  try {
    target = calendarName ? resolveCalendarByName(writable, calendarName) : pickDefaultCalendar(writable);
  } catch (e) {
    return err(e instanceof Error ? e.message : String(e));
  }
  if (!target) {
    return err(
      writable.length
        ? "Every writable calendar is hidden — ask which one this should go on, then pass calendar_name."
        : "No writable calendar connected",
    );
  }
  if (!supportsGuests(target.provider)) {
    return err(
      `"${target.name}" is an Apple calendar and can't carry guests — Nuvo can only invite people on a Google calendar. Ask which Google calendar to use; don't silently drop the guests.`,
    );
  }

  const addMeet =
    typeof args.add_meet === "boolean" ? (args.add_meet as boolean) : shouldAddMeet(await meetPreference(store), recipients.length);
  const recurrenceRule = recurrenceRuleFromArgs(args, startLocal);
  const recurrence = recurrenceRule ? toGoogleRRULE(recurrenceRule, { tz }) : undefined;
  const startAt = startInstant(startLocal, tz) ?? localToUtc(startLocal, tz);
  const endAt = startInstant(endLocal, tz) ?? localToUtc(endLocal, tz);

  const invite: InviteDraft = {
    mode: "create",
    title,
    startAt,
    endAt,
    recipients,
    calendarName: target.name,
    accountEmail: target.accountEmail,
    accountId: target.accountId,
    calendarId: target.calendarId,
    ...(args.location ? { location: String(args.location) } : {}),
    addMeet,
    ...(recurrence ? { recurrence } : {}),
    ...(unresolved.length ? { unresolved } : {}),
  };

  return JSON.stringify({
    staged: true,
    mode: "create",
    title,
    when: fmtZonedTime(invite.startAt!, tz),
    calendar: target.name,
    account: target.accountEmail,
    addMeet,
    recurring: recurrenceRule ? describeRule(recurrenceRule, startLocal.slice(0, 10)) : undefined,
    recipients: recipients.map((r) => r.name ?? r.email),
    unresolved,
    note: inviteNote(INVITE_STAGED_NOTE, unresolved.length),
    invite,
  });
}

export async function executeCalendarTool(
  store: Store,
  name: string,
  args: Record<string, unknown>,
  tz: string,
  opts: CalendarToolOpts = {},
): Promise<string> {
  try {
    return await runCalendarTool(store, name, args, tz, opts);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return err(message);
  }
}

async function runCalendarTool(
  store: Store,
  name: string,
  args: Record<string, unknown>,
  tz: string,
  opts: CalendarToolOpts,
): Promise<string> {
  const turnId = opts.turnId ?? crypto.randomUUID();
  const confirmation = checkConfirmation(name, args, turnId);
  if (!confirmation.ok) return err(confirmation.error ?? "confirmation required");

  if (name === "propose_invite") return stageInvite(store, args, tz);

  const write = writerFor(store, opts);
  if (!write) return err("calendar provider writes are unavailable — Worker secrets are not configured");

  if (name === "create_calendar_event") {
    const attendees = (args.attendees as string[] | undefined) ?? [];
    if (attendees.length) return stageInvite(store, { ...args, attendees }, tz);

    const title = asText(args.title)?.trim();
    if (!title) return err("title is required");
    const startLocal = asText(args.start_local);
    const endLocal = asText(args.end_local);
    if (!startLocal || !endLocal) return err("start_local and end_local are required");

    const start_at = startInstant(startLocal, tz) ?? localToUtc(startLocal, tz);
    const end_at = startInstant(endLocal, tz) ?? localToUtc(endLocal, tz);
    const location = asText(args.location)?.trim() || undefined;

    const writable = await loadWritableCalendars(store);
    let target: WritableCal | null = null;
    const calendarName = asText(args.calendar_name)?.trim();
    try {
      target = calendarName ? resolveCalendarByName(writable, calendarName) : pickDefaultCalendar(writable);
    } catch (e) {
      return err(e instanceof Error ? e.message : String(e));
    }

    const existing = await findNearDuplicate(store, title, start_at, target);
    if (existing) {
      if (target) return moveEventToTarget(store, write, existing, target);
      const provider = existing.provider ?? "google";
      const where = calendarLabel(writable, existing.account_id, existing.calendar_id, provider);
      return JSON.stringify({
        alreadyExists: true,
        id: existing.id,
        calendar: where,
        title: existing.title,
      });
    }

    if (!target) {
      return err(
        writable.length
          ? "Every writable calendar is hidden — ask which one this should go on, then pass calendar_name."
          : "No writable calendar connected",
      );
    }

    const recurrenceRule = recurrenceRuleFromArgs(args, startLocal);
    const recurrence = recurrenceRule ? toGoogleRRULE(recurrenceRule, { tz }) : undefined;
    const created = await invokeWrite(write, target.provider, {
      action: "create",
      title,
      start_at,
      end_at,
      ...(location ? { location } : {}),
      ...(recurrence ? { recurrence } : {}),
      timeZone: tz,
      ...(typeof args.add_meet === "boolean" && target.provider === "google" ? { addMeet: args.add_meet } : {}),
      accountId: target.accountId,
      calendarId: target.calendarId,
    });
    if (!created) return err(`Failed to create event on "${target.name}" — is that ${target.provider} account connected?`);

    const eventId = (created.event as { id?: string } | null)?.id;
    const meetUrl = (created.meetUrl as string | null) ?? null;
    return JSON.stringify({
      created: true,
      title,
      start_at,
      calendar: target.name,
      account: target.accountEmail,
      isDefault: target.isDefault,
      provider: target.provider,
      ...(eventId ? { id: eventId } : {}),
      ...(meetUrl ? { meetUrl } : {}),
      ...(recurrenceRule ? { recurring: describeRule(recurrenceRule, startLocal.slice(0, 10)) } : {}),
    });
  }

  if (name === "move_event") {
    const calendarName = asText(args.calendar_name)?.trim();
    if (!calendarName) return err("calendar_name is required");
    const found = await resolveEvent(store, args);
    if ("error" in found) return err(found.error);
    const writable = await loadWritableCalendars(store);
    let target: WritableCal;
    try {
      target = resolveCalendarByName(writable, calendarName);
    } catch (e) {
      return err(e instanceof Error ? e.message : String(e));
    }
    return moveEventToTarget(store, write, found, target);
  }

  if (name === "reschedule_event") {
    const found = await resolveEvent(store, args);
    if ("error" in found) return err(found.error);
    const start_at = asText(args.start_at);
    const end_at = asText(args.end_at);
    if (!start_at || !end_at) return err("start_at and end_at are required");
    const provider = writableProvider(found);
    if (typeof provider !== "string") return err(provider.error);
    const patch: Record<string, unknown> = { start_at, end_at };
    if (args.title) patch.title = args.title;
    const ok = await invokeWrite(write, provider, { eventId: found.id, patch, timeZone: tz });
    if (!ok) return err(`Couldn't reschedule "${found.title}".`);
    return JSON.stringify({ id: found.id, patch });
  }

  if (name === "cancel_event") {
    const found = await resolveEvent(store, args);
    if ("error" in found) return err(found.error);
    const provider = writableProvider(found);
    if (typeof provider !== "string") return err(provider.error);
    const ok = await invokeWrite(write, provider, {
      eventId: found.id,
      action: "delete",
      sendUpdates: args.notify ? "all" : "none",
    });
    if (!ok) return err(`Couldn't cancel "${found.title}".`);
    return JSON.stringify({ id: found.id, cancelled: true });
  }

  if (name === "decline_event" || name === "rsvp_event") {
    const found = await resolveEvent(store, args);
    if ("error" in found) return err(found.error);
    const provider = writableProvider(found);
    if (typeof provider !== "string") return err(provider.error);
    let responseStatus: string;
    let notify: boolean;
    if (name === "decline_event") {
      responseStatus = "declined";
      notify = Boolean(args.notify);
    } else {
      const response = String(args.response ?? "");
      if (response !== "accepted" && response !== "tentative") {
        return err('response must be "accepted" or "tentative" — to decline, call decline_event.');
      }
      responseStatus = response;
      notify = args.notify !== false;
    }
    const ok = await invokeWrite(write, provider, {
      eventId: found.id,
      action: "rsvp",
      responseStatus,
      sendNotifications: notify,
    });
    if (!ok) {
      return err(name === "decline_event" ? `Couldn't decline "${found.title}".` : `Couldn't answer "${found.title}".`);
    }
    return JSON.stringify(name === "decline_event" ? { id: found.id, declined: true } : { id: found.id, response: responseStatus });
  }

  if (name === "duplicate_event") {
    const found = await resolveEvent(store, args);
    if ("error" in found) return err(found.error);
    const provider = writableProvider(found);
    if (typeof provider !== "string") return err(provider.error);
    const lengthMs = Date.parse(found.end_at) - Date.parse(found.start_at);
    const start_at = asText(args.start_local)
      ? (startInstant(args.start_local, tz) ?? localToUtc(String(args.start_local), tz))
      : found.start_at;
    const end_at = asText(args.end_local)
      ? (startInstant(args.end_local, tz) ?? localToUtc(String(args.end_local), tz))
      : new Date(Date.parse(start_at) + lengthMs).toISOString();
    const title = (asText(args.title) ?? found.title ?? "").trim() || "(no title)";
    const description = (found.raw as { description?: string } | null)?.description;
    const created = await invokeWrite(write, provider, {
      action: "create",
      title,
      start_at,
      end_at,
      all_day: found.all_day,
      location: found.location ?? undefined,
      description,
      accountId: found.account_id,
      calendarId: found.calendar_id,
    });
    if (!created) return err(`Couldn't duplicate "${found.title}"`);
    return JSON.stringify({
      copiedFrom: found.id,
      title,
      start_local: args.start_local ?? null,
      id: (created.event as { id?: string } | null)?.id ?? null,
    });
  }

  return err(`unknown calendar tool: ${name}`);
}
