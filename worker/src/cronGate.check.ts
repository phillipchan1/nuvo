// The minute cron's gate (D-239): a quiet minute runs zero SQL; due work runs.
// Run: node --experimental-strip-types worker/src/cronGate.check.ts
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { applyIsolationSchema } from "./isolationDb.ts";
import { makePgliteSql } from "./pgliteSql.ts";
import { PG_TYPES, type Sql } from "./db.ts";
import {
  applyPoke,
  applyReport,
  CAL_PULL_MS,
  CronGate,
  emptyGateState,
  FULL_RUN_CAP_MS,
  gateState,
  LEASE_MS,
  planTick,
  PUSH_HORIZON_MS,
  WAKE_GRID_MS,
  nextFullRunAt,
  nextGridWakeAt,
} from "./cronGate.ts";
import { gatePokeFor } from "./gatePoke.ts";
import {
  consumeCalendarSyncBatch,
  MINUTE_CRON,
  PUSH_UNGATED_EVERY_MINUTES,
  runMinuteTick,
  scheduledGatePoke,
  ungatedPushDue,
} from "./cronJobs.ts";
import { markPushListingEmpty, resetWriteFreshnessForTests } from "./writeFreshness.ts";
import { installPushFetchForTests, nextLookAt } from "./pushDispatch.ts";
import { calendarSyncInterval, googleChannelsLive, markSyncResult, nextSyncAt } from "./google/owned.ts";
import { claimDueAccounts } from "./calendar/store.ts";
import type { Env } from "./env.ts";

const fails: string[] = [];
let checks = 0;
function ok(cond: boolean, msg: string) {
  checks++;
  if (!cond) fails.push(msg);
}

// ── Pure state machine ──────────────────────────────────────────────────────
const T = Date.UTC(2026, 10, 16, 12, 0, 0);
{
  const first = planTick(emptyGateState(), T);
  ok(first.plan.push === "all" && first.plan.calendar && first.plan.notion, "fresh state runs everything");
  const reported = applyReport(first.state, { push: { scope: "all", next: { u1: T + 10 * 60_000, u2: null } }, calendar: { next: T + 30 * 60_000 }, notion: false }, T);
  ok(reported.pushAllAt === T + FULL_RUN_CAP_MS - CAL_PULL_MS, "a full run sets the next one on the wake clock, inside the cap");
  ok(reported.pushNext.u1 === T + 10 * 60_000 && !("u2" in reported.pushNext), "report keeps only accounts that can fire");
  ok(reported.hasNotion === false, "a poll with no Notion sources records that");

  const quiet = planTick(reported, T + 60_000);
  ok(quiet.plan.push === null && !quiet.plan.calendar && !quiet.plan.notion, "nothing due → quiet minute");
  ok(!planTick(reported, T + 30 * 60_000).plan.notion, "no Notion sources → poll stays skipped even on the 30-min wake");

  const notionPoked = applyPoke(reported, { notion: true });
  ok(notionPoked.hasNotion && notionPoked.notionNext === 0, "a Notion connect poke makes a poll due");
  const afterNotionPoke = planTick(notionPoked, T + 2 * 60_000);
  ok(afterNotionPoke.plan.notion && afterNotionPoke.plan.push === null && !afterNotionPoke.plan.calendar, "the next tick polls Notion after a connect poke, without a full re-plan");

  const poked = applyPoke(quiet.state, { users: ["u3"] });
  const afterPoke = planTick(poked, T + 2 * 60_000);
  ok(JSON.stringify(afterPoke.plan.push) === '["u3"]' && !afterPoke.plan.calendar, "a poke re-plans that account only");
  ok(afterPoke.state.pushNext.u3 === T + 2 * 60_000 + LEASE_MS, "a planned account is leased");
  ok(afterPoke.state.pushDirty.length === 0, "the plan clears the dirty set");
  const lost = planTick(afterPoke.state, T + 3 * 60_000);
  ok(JSON.stringify(lost.plan.push) === '["u3"]', "a lost report retries the leased account next minute");

  const due = planTick(reported, T + 10 * 60_000);
  ok(JSON.stringify(due.plan.push) === '["u1"]', "an account's own next time runs it");

  const cal = planTick(reported, T + 30 * 60_000 - CAL_PULL_MS);
  ok(cal.plan.calendar, "calendar runs inside its pull window");
  ok(!planTick(reported, T + 30 * 60_000 - CAL_PULL_MS - 60_000).plan.calendar, "…and not before");
  ok(applyPoke(reported, { calendar: true }).calNext === 0, "a calendar poke makes it due");

  const capped = planTick(reported, T + FULL_RUN_CAP_MS);
  ok(capped.plan.push === "all", "the cap re-plans everyone");
  ok(applyPoke(reported, { all: true }).pushAllAt === 0, "an unscoped poke re-plans everyone");

  const noCal = applyReport(reported, { calendar: { next: null } }, T);
  ok(noCal.calNext === T + FULL_RUN_CAP_MS, "no claimable calendar → look again at the cap");
}

// ── Next look for one account ───────────────────────────────────────────────
{
  const r = (fireAtMs: number) => ({ fireAtMs }) as never;
  ok(nextLookAt([], T, false) === T + PUSH_HORIZON_MS, "no reminders → the horizon");
  ok(PUSH_HORIZON_MS === 24 * 60 * 60_000, "horizon is window minus the longest lead (one day)");
  ok(nextLookAt([r(T - 60_000), r(T + 5 * 60_000)], T, false) === T + 5 * 60_000 + 30_000, "earliest future fire plus the dispatch lag");
  ok(nextLookAt([r(T - 10_000)], T, false) === T + 20_000, "a fire inside the lag is still ahead");
  ok(nextLookAt([r(T + 5 * 60_000)], T, true) === T + 60_000, "a transient failure retries next minute");
}

// ── Which requests poke ─────────────────────────────────────────────────────
{
  const base = { touchedDb: true, status: 200, user: "u1" };
  const p = (method: string, path: string, over: Partial<typeof base> = {}) => gatePokeFor({ ...base, ...over, method, path });
  ok(JSON.stringify(p("PATCH", "/api/rest/v1/tasks")) === '{"users":["u1"]}', "REST write pokes its account");
  ok(p("POST", "/api/rest/v1/rpc/apply_patch") !== null, "apply_patch pokes");
  ok(p("POST", "/api/rpc/apply_patch") !== null, "legacy apply_patch pokes");
  ok(p("POST", "/api/mcp") !== null && p("POST", "/api/capture") !== null && p("POST", "/api/agent") !== null, "agent, MCP and capture poke");
  ok(p("POST", "/api/rest/v1/rpc/sync_changes") === null, "the change feed does not poke");
  ok(p("POST", "/api/rpc/claim_reminder") === null, "a client claim does not poke");
  ok(p("GET", "/api/rest/v1/tasks") === null, "reads do not poke");
  ok(p("POST", "/api/rest/v1/tasks", { status: 401 }) === null, "a refused write does not poke");
  ok(p("POST", "/api/rest/v1/tasks", { status: 500 }) !== null, "a 5xx may have half-written: poke");
  ok(p("POST", "/api/rest/v1/tasks", { touchedDb: false }) === null, "no database, no write");
  ok(JSON.stringify(p("POST", "/api/google-webhook", { user: null as never })) === '{"all":true,"calendar":true}', "unknown account → everyone");
  ok(p("POST", "/api/ics-subscribe")?.calendar === true, "connecting a calendar pokes the calendar side");
  ok(p("GET", "/api/google-oauth")?.calendar === true, "an OAuth callback (GET) pokes the calendar side");
  ok(p("GET", "/api/notion-oauth")?.notion === true && p("GET", "/api/notion-oauth")?.calendar !== true, "Notion OAuth pokes Notion, not calendar");
  ok(p("POST", "/api/notion")?.notion === true, "a Notion write pokes the Notion side");
  ok(p("GET", "/api/calendar-refresh") === null, "listing accounts does not poke");
}

// ── Intervals ───────────────────────────────────────────────────────────────
{
  const live = [{ id: "c", visible: true, channel_id: "x", channel_expires_at: new Date(T + 3600_000).toISOString() }];
  const expired = [{ id: "c", visible: true, channel_id: "x", channel_expires_at: new Date(T - 1).toISOString() }];
  ok(googleChannelsLive(live, T) && !googleChannelsLive(expired, T), "live channels need an unexpired channel per visible calendar");
  ok(!googleChannelsLive([{ id: "c", visible: true }], T), "no channel → not watched");
  ok(calendarSyncInterval("google", 0, true) === 1800 && calendarSyncInterval("google", 0) === 1800, "google: 30 min watched or not");
  ok(calendarSyncInterval("m365", 0) === 1800 && calendarSyncInterval("icloud", 0) === 1800 && calendarSyncInterval("ics", 0) === 1800, "m365, icloud and ics: 30 min");
  ok(calendarSyncInterval("google", 9) === 1800 * 32 && calendarSyncInterval("ics", 9) === 1800 * 32, "backoff stops doubling after five failures");
  ok(CAL_PULL_MS < calendarSyncInterval("google", 0) * 1000, "pull window is shorter than the shortest claim lease");
}

// ── The shared wake clock (D-247) ───────────────────────────────────────────
{
  const MIN = 60_000;
  const onGrid = (ms: number, g: number) => ms % g === 0;
  // A full run lands on the minute the gate wakes for a grid point's polls, never past the cap.
  for (let off = 0; off < 2 * WAKE_GRID_MS; off += 7 * MIN + 13_000) {
    const now = T + off;
    const at = nextFullRunAt(now);
    ok(onGrid(at + CAL_PULL_MS, WAKE_GRID_MS), `full run on the wake clock (now +${off / MIN}m)`);
    ok(at <= now + FULL_RUN_CAP_MS && at > now + LEASE_MS, `full run inside the cap and past the lease (now +${off / MIN}m)`);
  }
  // Every 30-min account, whatever its phase, polls on :00 or :30 — 15 to 45 min later.
  for (let off = 0; off < WAKE_GRID_MS; off += 61_000) {
    const now = T + off;
    const at = nextSyncAt(now, 1800);
    ok(onGrid(at, WAKE_GRID_MS) && at - now >= 15 * MIN - 61_000 && at - now <= 45 * MIN, `30-min poll snaps to :00/:30 (phase ${off / 1000}s)`);
  }
  // Once aligned it stays exactly 30 min apart, even when the gate pulls it 5 min early.
  const aligned = T + 30 * MIN;
  ok(nextSyncAt(aligned - CAL_PULL_MS, 1800) === aligned + 30 * MIN, "a poll pulled 5 min early still lands on the next grid point");
  ok(nextSyncAt(aligned + 90_000, 1800) === aligned + 30 * MIN, "a poll that ran 90s late still lands on the next grid point");
  // Unwatched Google / M365 / iCloud were 10–15 min; they now share the 30-min clock (D-268).
  for (const secs of [1800, 3600]) {
    for (let off = 0; off < WAKE_GRID_MS; off += 53_000) {
      const now = T + off;
      const at = nextSyncAt(now, secs);
      ok(onGrid(at, WAKE_GRID_MS) && at >= now + CAL_PULL_MS + LEASE_MS, `${secs}s poll on the 30-min grid, past the next look (phase ${off / 1000}s)`);
    }
  }
  // Backoff keeps the clock too.
  ok(onGrid(nextSyncAt(T + 7 * MIN, 1800 * 32), WAKE_GRID_MS), "a backed-off account still polls on the clock");
  // Notion's next wake is the same minute the gate claims that grid point's calendars.
  for (let off = 0; off < 2 * WAKE_GRID_MS; off += 7 * MIN + 13_000) {
    const now = T + off;
    const at = nextGridWakeAt(now);
    ok(onGrid(at + CAL_PULL_MS, WAKE_GRID_MS), `Notion wake on the calendar cluster (now +${off / MIN}m)`);
    ok(at > now + LEASE_MS && at - now <= WAKE_GRID_MS + LEASE_MS, `Notion wake is the coming grid pull, past the lease (now +${off / MIN}m)`);
  }
}

// ── Wiring ──────────────────────────────────────────────────────────────────
{
  const here = dirname(fileURLToPath(import.meta.url));
  const index = readFileSync(join(here, "index.ts"), "utf8");
  for (const prefix of ["/api/*", "/functions/v1/*"]) {
    const poke = index.indexOf(`app.use("${prefix}", pokeGate)`);
    const close = index.indexOf(`app.use("${prefix}", closeIo)`);
    ok(poke >= 0 && poke < close, `pokeGate wraps ${prefix} outside closeIo`);
  }
  ok(/export \{ CronGate, SyncMarker \}/.test(index), "index.ts exports the Durable Object classes");
  ok(/scheduledGatePoke/.test(index) && /scheduledMarkerPoke/.test(index), "non-minute crons poke through scheduledGatePoke / scheduledMarkerPoke");
  ok(!/gatePoke\(env, \{ all: true, calendar: true \}\)/.test(index), "non-minute crons no longer blanket-poke all+calendar");
  const wrangler = readFileSync(join(here, "..", "..", "wrangler.jsonc"), "utf8");
  ok((wrangler.match(/"name": "CRON_GATE", "class_name": "CronGate"/g) ?? []).length === 2, "CRON_GATE bound in production and preview");
  ok(/"new_sqlite_classes": \["CronGate"\]/.test(wrangler), "CronGate has a SQLite migration");
  ok(!/"\*\/10 \* \* \* \*"/.test(wrangler), "wrangler no longer schedules a 10-minute Notion cron");
  const cronJobsSrc = readFileSync(join(here, "cronJobs.ts"), "utf8");
  const consumeSrc = cronJobsSrc.slice(
    cronJobsSrc.indexOf("export async function consumeCalendarSyncBatch"),
    cronJobsSrc.indexOf("export async function handleCron"),
  );
  ok(/gateReport\(env, \{ calendar: \{ next \} \}/.test(consumeSrc), "queue consume reports the real next_sync_at");
  ok(!/gatePoke\([^;]*calendar:\s*true/.test(consumeSrc), "queue consume does not poke calendar: true");
  ok(scheduledGatePoke("5 7 * * *")?.all === true && !scheduledGatePoke("5 7 * * *")?.calendar, "rollover pokes a reminder re-plan only");
  ok(scheduledGatePoke("15 9 * * *")?.calendar === true && !scheduledGatePoke("15 9 * * *")?.all, "google-renew pokes calendar, not everyone");
  ok(scheduledGatePoke("20 9 * * *") === null, "github-poll does not force a re-plan");
  ok(scheduledGatePoke("0 4 * * *") === null && scheduledGatePoke("30 4 * * *") === null && scheduledGatePoke("0 10 * * SUN") === null, "purge / prune / trim do not force a re-plan");
  const refresh = readFileSync(join(here, "google/refresh.ts"), "utf8");
  ok(/mode: fullSync \? "full" : "incremental"/.test(refresh) && !/claimDue/.test(refresh), "in-app Refresh syncs immediately, not via next_sync_at");
  const webhook = readFileSync(join(here, "google/webhook.ts"), "utf8");
  ok(/mode: "incremental"/.test(webhook), "Google push still syncs immediately");
}

// ── A real minute tick on PGlite ────────────────────────────────────────────
const db = new PGlite({ parsers: { 1082: PG_TYPES.date_ymd.parse } });
await applyIsolationSchema(db);
const raw = makePgliteSql(db);
let statements = 0;
const sql = new Proxy(raw as object, {
  apply(target, thisArg, args) {
    statements += 1;
    return Reflect.apply(target as (...a: unknown[]) => unknown, thisArg, args);
  },
}) as Sql;

/** In-memory DO namespace over the real class. */
function fakeNamespace() {
  const store = new Map<string, unknown>();
  const instance = new CronGate({
    storage: {
      get: async <T>(k: string) => store.get(k) as T | undefined,
      put: async (k: string, v: unknown) => void store.set(k, structuredClone(v)),
    },
    blockConcurrencyWhile: (fn) => fn(),
  });
  let calls = 0;
  return {
    get calls() {
      return calls;
    },
    idFromName: (n: string) => n,
    get: () => ({
      fetch: async (input: string, init?: RequestInit) => {
        calls += 1;
        return instance.fetch(new Request(input, init));
      },
    }),
  };
}

const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";
const now0 = Date.now();
const vapid = await (async () => {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const rawKey = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const sub = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const subRaw = new Uint8Array(await crypto.subtle.exportKey("raw", sub.publicKey));
  return { publicKey: b64(rawKey), privateKey: jwk.d ?? "", p256dh: b64(subRaw), auth: b64(crypto.getRandomValues(new Uint8Array(16))) };
})();

await db.query(`DELETE FROM reminders`);
await db.query(`DELETE FROM push_subscriptions`);
await db.query(`UPDATE user_settings SET reminder_prefs = $1::jsonb, time_zone = 'UTC'`, [JSON.stringify({ enabled: true, block_leads: [5] })]);
// Only A has a device; its block starts in 20 minutes (reminder at +15).
await db.query(`UPDATE tasks SET start_time = NULL, deadline = NULL, do_date = NULL`);
const startA = new Date(now0 + 20 * 60_000).toISOString();
await db.query(
  `UPDATE tasks SET status = 'planned', start_time = $1, do_date = ($1::timestamptz)::date, duration_minutes = 30, title = 'A standup' WHERE id = 'aaaaaaaa-2222-4000-8000-000000000001'`,
  [startA],
);
await db.query(
  `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth) VALUES ($1, $2, $3, $4, $5)`,
  ["aaaaaaaa-ffff-4000-8000-000000000001", A, "https://push.example.test/user-a", vapid.p256dh, vapid.auth],
);
// Calendars: every account synced recently, next due in 40 minutes.
await db.query(`UPDATE calendar_accounts SET next_sync_at = now() + interval '40 minutes', needs_reconnect = false`);

const posts: string[] = [];
const restoreFetch = installPushFetchForTests(async (input: string) => {
  posts.push(input);
  return new Response("", { status: 201 });
});
const sent: unknown[] = [];
const ns = fakeNamespace();
const env: Env = {
  CUTOVER_FLIPPED: "1",
  VAPID_PUBLIC_KEY: vapid.publicKey,
  VAPID_PRIVATE_KEY: vapid.privateKey,
  VAPID_SUBJECT: "mailto:test@nuvo.app",
  CRON_GATE: ns,
  CALENDAR_SYNC_QUEUE: { send: async (m) => void sent.push(m) },
};
let opened = 0;
const open = () => {
  opened += 1;
  return sql;
};
const tick = async (atMs: number) => {
  statements = 0;
  opened = 0;
  const out = await runMinuteTick(env, open, atMs);
  return { out, statements, opened };
};

const first = await tick(now0);
ok(first.opened === 1 && first.statements > 0, "first tick (fresh gate) runs everything");
ok(first.out.find((r) => r.job === "notion-poll")?.skipped !== true, "first tick polls Notion to learn whether sources exist");
ok(sent.length === 0, "first tick: no calendar due yet, nothing enqueued");
const s1 = await gateState(env);
ok(s1 != null && Math.abs((s1.pushNext[A] ?? 0) - (now0 + 15 * 60_000 + 30_000)) < 2000, `gate holds A's next reminder (${s1 && s1.pushNext[A] - now0})`);
ok(s1 != null && !(B in s1.pushNext), "B has no device: the gate does not watch it");
ok(s1 != null && s1.calNext > now0 + 39 * 60_000, "gate holds the calendar's next sync");
ok(s1 != null && s1.hasNotion === false, "first tick found no Notion sources");

let quietMinutes = 0;
let quietStatements = 0;
let quietOpens = 0;
for (let m = 1; m <= 14; m++) {
  const t = await tick(now0 + m * 60_000);
  quietMinutes += 1;
  quietStatements += t.statements;
  quietOpens += t.opened;
}
ok(
  quietStatements === 0 && quietOpens === 0,
  `quiet minute: calendar-dispatch + CronGate + push-dispatch EXISTS = 0 Neon queries (${quietStatements} statements, ${quietOpens} opens over ${quietMinutes} minutes)`,
);

const fire = await tick(now0 + 16 * 60_000);
ok(fire.statements > 0, "the reminder's minute runs push-dispatch");
ok(fire.opened === 1, "a reminder due at minute M opens the DB that minute");
ok(posts.length === 1 && posts[0] === "https://push.example.test/user-a", `A's reminder was sent on time (${posts.length})`);
ok(fire.out.find((r) => r.job === "push-dispatch")?.skipped !== true, "a reminder due at minute M still fires at M");
ok(fire.out.find((r) => r.job === "calendar-dispatch")?.skipped === true, "calendar stays asleep on the reminder's minute");
ok(fire.out.find((r) => r.job === "notion-poll")?.skipped === true, "no-sources Notion poll stays skipped on the reminder's minute");

const after = await tick(now0 + 17 * 60_000);
ok(after.statements === 0, "quiet again after the reminder");

// A write from the app moves B's world: a device appears and a block lands.
await db.query(
  `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth) VALUES ($1, $2, $3, $4, $5)`,
  ["bbbbbbbb-ffff-4000-8000-000000000001", B, "https://push.example.test/user-b", vapid.p256dh, vapid.auth],
);
await db.query(
  `UPDATE tasks SET status = 'planned', start_time = $1, do_date = ($1::timestamptz)::date, duration_minutes = 30, title = 'B block' WHERE id = 'bbbbbbbb-2222-4000-8000-000000000001'`,
  [new Date(now0 + 18 * 60_000 + 5 * 60_000 + 10_000).toISOString()],
);
const poke = gatePokeFor({ method: "PATCH", path: "/api/rest/v1/tasks", status: 204, touchedDb: true, user: B });
const { gatePoke } = await import("./cronGate.ts");
await gatePoke(env, poke!);
const poked = await tick(now0 + 18 * 60_000);
ok(poked.statements > 0 && poked.statements < first.statements, `a poke re-plans only B (${poked.statements} < ${first.statements})`);
const s2 = await gateState(env);
ok(s2 != null && typeof s2.pushNext[B] === "number", "B now has a next time");
const bFire = await tick(s2!.pushNext[B]!);
ok(posts.includes("https://push.example.test/user-b"), "B's reminder fired after the poke");

// Calendar: inside the pull window the due accounts are claimed and enqueued.
// Claims read the database clock, so this part ticks on the real one: the
// accounts fall due 3 minutes from now, and a calendar poke (a sync landed)
// makes the gate look.
await db.query(`UPDATE calendar_accounts SET next_sync_at = now() + interval '3 minutes'`);
await gatePoke(env, { calendar: true });
const realNow = Date.now();
const calTick = await tick(realNow);
const claimable = Number((await db.query<{ n: number }>(
  `SELECT count(*)::int AS n FROM calendar_accounts WHERE provider IN ('google', 'icloud', 'ics') AND NOT needs_reconnect`,
)).rows[0]?.n);
ok(claimable > 1 && sent.length === claimable, `one wake claims every account due in the window (${sent.length}/${claimable})`);
ok(calTick.statements > 0, "calendar wake touches the database");
const s3 = await gateState(env);
ok(s3 != null && s3.calNext >= realNow + 9 * 60_000, `after the claim the gate holds the lease (${s3 && s3.calNext - realNow})`);
const nextMinute = await tick(realNow + 61_000);
ok(nextMinute.statements === 0, "the minute after a calendar wake is quiet");
void bFire;

// Claim writes a lease at now()+interval; markSyncResult overwrites it onto the 30-min grid (D-268).
const dueAcc = (await db.query<{ id: string; user_id: string }>(
  `SELECT id, user_id FROM calendar_accounts WHERE provider = 'google' AND NOT needs_reconnect LIMIT 1`,
)).rows[0];
ok(Boolean(dueAcc), "isolation seed has a google account");
await db.query(`UPDATE calendar_accounts SET next_sync_at = now(), sync_failures = 0 WHERE id = $1`, [dueAcc.id]);
const claimNow = Date.now();
const claimed = await claimDueAccounts(sql, ["google"], 1, 0);
ok(claimed.length === 1 && claimed[0].id === dueAcc.id, "claimDueAccounts takes the due google account");
const leasedAt = Date.parse(String((await db.query<{ next_sync_at: string | Date }>(
  `SELECT next_sync_at FROM calendar_accounts WHERE id = $1`,
  [dueAcc.id],
)).rows[0]?.next_sync_at));
ok(Number.isFinite(leasedAt) && Math.abs(leasedAt - claimNow - 1800_000) < 20_000, "claim writes now() + 30 min, not the grid");
await markSyncResult(sql, dueAcc.id, dueAcc.user_id, true);
const markedAt = Date.parse(String((await db.query<{ next_sync_at: string | Date }>(
  `SELECT next_sync_at FROM calendar_accounts WHERE id = $1`,
  [dueAcc.id],
)).rows[0]?.next_sync_at));
ok(Number.isFinite(markedAt) && markedAt % WAKE_GRID_MS === 0, "markSyncResult overwrites the claim with a grid-aligned next_sync_at");
ok(markedAt >= claimNow + CAL_PULL_MS + LEASE_MS, "the overwrite is past the gate's next look");

// Queue consume reports that time instead of poking calendar: true.
const consumeMsg = sent.find((m): m is { account_id: string; user_id: string; provider: string } =>
  Boolean(m && typeof m === "object" && "account_id" in (m as object)),
);
ok(Boolean(consumeMsg), "the calendar wake enqueued at least one account");
if (consumeMsg) {
  await consumeCalendarSyncBatch(
    { messages: [{ body: consumeMsg, ack() {}, retry() {} }] },
    env,
    sql,
  );
  const afterConsume = await gateState(env);
  ok(afterConsume != null && afterConsume.calNext !== 0, "queue consume does not make calendar due (no calendar: true poke)");
  ok(afterConsume != null && afterConsume.calNext > Date.now() + 5 * 60_000, "queue consume reports a next sync past the pull window");
  const minuteAfterPoll = planTick(afterConsume!, Date.now() + 61_000);
  ok(!minuteAfterPoll.plan.calendar, "the minute after a background poll does not re-claim calendars");
}

// No gate bound: calendar still runs (a due poll cannot wait). Push-dispatch
// does not query Neon every minute — only every 5th, and not at all while a
// previous listing found nobody to notify.
resetWriteFreshnessForTests();
const ungated = { ...env, CRON_GATE: undefined };
let offMs = now0 + 60 * 60_000;
while (ungatedPushDue(offMs)) offMs += 60_000;
let onMs = offMs + 60_000;
while (!ungatedPushDue(onMs)) onMs += 60_000;
ok(PUSH_UNGATED_EVERY_MINUTES === 5, "fail-open push-dispatch is every 5 minutes");

statements = 0;
const offOut = await runMinuteTick(ungated, open, offMs);
ok(statements > 0, "fail-open still runs calendar-dispatch");
ok(
  offOut.find((r) => r.job === "push-dispatch")?.skipped === true &&
    offOut.find((r) => r.job === "push-dispatch")?.reason === "ungated_interval",
  "fail-open: a non-5th minute skips push-dispatch (no EXISTS)",
);
const calendarOnly = statements;

statements = 0;
const onOut = await runMinuteTick(ungated, open, onMs);
ok(onOut.find((r) => r.job === "push-dispatch")?.skipped !== true, "fail-open: a 5th minute runs push-dispatch");
ok(statements > calendarOnly, "fail-open 5th minute adds the listing query");

markPushListingEmpty();
statements = 0;
const emptyOut = await runMinuteTick(ungated, open, onMs + 5 * 60_000);
ok(
  emptyOut.find((r) => r.job === "push-dispatch")?.reason === "no_subscribers",
  "fail-open: cached empty listing skips even a 5th minute",
);
ok(statements === calendarOnly, "no_subscribers tick does not run the EXISTS");

// Unflipped: neither the gate nor SQL is touched.
const before = ns.calls;
statements = 0;
opened = 0;
await runMinuteTick({ ...env, CUTOVER_FLIPPED: undefined }, open, now0);
ok(ns.calls === before && opened === 0 && statements === 0, "unflipped: no gate call, no SQL");
ok(MINUTE_CRON === "* * * * *", "minute cron expression");

restoreFetch();
await db.close();

console.log(`cronGate: ${checks - fails.length}/${checks} checks passed (${quietMinutes} quiet minutes, 0 statements)`);
if (fails.length) {
  for (const f of fails) console.error("  ✗", f);
  process.exit(1);
}
