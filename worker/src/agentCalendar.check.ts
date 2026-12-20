// MCP / agent calendar writes on the Worker — real executor against Postgres
// (PGlite over neon.sql), provider I/O mocked.
//
// The port returned stay_on_supabase for every calendar write and an empty
// writableCalendars list, so create_calendar_event against Apple Family (and
// every other provider write) failed in production after cutover. This pins
// get_snapshot's writable list and the write tools for Google and iCloud.
// Run: node --experimental-strip-types worker/src/agentCalendar.check.ts

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { handleMcpMethod, mcpToolsFromDefs } from "../../supabase/functions/_shared/mcp.ts";
import { buildSnapshot, executeOwnedTool } from "./agentExec.ts";
import type { CalendarWriter } from "./agentCalendars.ts";
import { applyIsolationSchema } from "./isolationDb.ts";
import { makePgliteSql } from "./pgliteSql.ts";
import { makeStore } from "./store.ts";

const fails: string[] = [];
let checks = 0;
function ok(cond: boolean, msg: string) {
  checks++;
  if (!cond) fails.push(msg);
}

const here = dirname(fileURLToPath(import.meta.url));
const agentExecSrc = readFileSync(join(here, "agentExec.ts"), "utf8");
const agentCalSrc = readFileSync(join(here, "agentCalendars.ts"), "utf8");
const mcpSrc = readFileSync(join(here, "mcpHttp.ts"), "utf8");
ok(!/stay_on_supabase/.test(agentExecSrc), "agentExec.ts has no stay_on_supabase");
ok(!/stay_on_supabase/.test(agentCalSrc), "agentCalendars.ts has no stay_on_supabase");
ok(!/stay_on_supabase/.test(mcpSrc), "mcpHttp.ts has no stay_on_supabase");
ok(!/calendar provider writes stay on Supabase/.test(agentExecSrc), "agentExec.ts does not block calendar writes");

const LA = "America/Los_Angeles";
const db = new PGlite();
await applyIsolationSchema(db);
const sql = makePgliteSql(db);

const ME = "00000000-0000-4000-8000-00000000e0a1";
const OTHER = "00000000-0000-4000-8000-00000000e0b2";
await db.query(`INSERT INTO users (id, email) VALUES ($1, 'cal-me@example.test'), ($2, 'cal-other@example.test')`, [
  ME,
  OTHER,
]);
await db.query(`INSERT INTO user_settings (user_id) VALUES ($1), ($2)`, [ME, OTHER]);

let n = 0;
const uid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;

const GOOGLE_ACCT = uid();
const ICLOUD_ACCT = uid();
const OTHER_ACCT = uid();
const GOOGLE_CAL = "me@gmail.com";
const FAMILY_CAL = "https://caldav.icloud.com/family/";
const OTHER_CAL = "them@gmail.com";

await db.query(
  `INSERT INTO calendar_accounts (id, user_id, provider, email, sync_direction, calendars)
   VALUES ($1, $2, 'google', 'me@gmail.com', 'two_way', $3::jsonb),
          ($4, $2, 'icloud', 'me@icloud.com', 'two_way', $5::jsonb),
          ($6, $7, 'google', 'them@gmail.com', 'two_way', $8::jsonb)`,
  [
    GOOGLE_ACCT,
    ME,
    JSON.stringify([{ id: GOOGLE_CAL, summary: "Personal" }]),
    ICLOUD_ACCT,
    JSON.stringify([{ id: FAMILY_CAL, summary: "Apple Family" }]),
    OTHER_ACCT,
    OTHER,
    JSON.stringify([{ id: OTHER_CAL, summary: "Theirs" }]),
  ],
);
await db.query(
  `UPDATE user_settings
   SET default_calendar_account_id = $1, default_calendar_id = $2
   WHERE user_id = $3`,
  [GOOGLE_ACCT, GOOGLE_CAL, ME],
);

const GOOGLE_EVT = uid();
const ICLOUD_EVT = uid();
const OTHER_EVT = uid();
await db.query(
  `INSERT INTO external_events
     (id, user_id, account_id, provider_event_id, calendar_id, title, start_at, end_at, all_day, busy, raw)
   VALUES
     ($1, $2, $3, 'g-evt', $4, 'Standup', '2026-12-21T17:00:00Z', '2026-12-21T17:30:00Z', false, true, '{}'::jsonb),
     ($5, $2, $6, 'i-evt', $7, 'Dinner', '2026-12-21T01:00:00Z', '2026-12-21T02:00:00Z', false, true, '{}'::jsonb),
     ($8, $9, $10, 'o-evt', $11, 'Secret', '2026-12-21T18:00:00Z', '2026-12-21T19:00:00Z', false, true, '{}'::jsonb)`,
  [
    GOOGLE_EVT,
    ME,
    GOOGLE_ACCT,
    GOOGLE_CAL,
    ICLOUD_EVT,
    ICLOUD_ACCT,
    FAMILY_CAL,
    OTHER_EVT,
    OTHER,
    OTHER_ACCT,
    OTHER_CAL,
  ],
);

await db.query(
  `INSERT INTO contacts_directory (user_id, account_id, source, email, display_name)
   VALUES ($1, $2, 'google', 'matt@example.test', 'Matt Hansen')`,
  [ME, GOOGLE_ACCT],
);

type Call = { provider: string; body: Record<string, unknown> };
const calls: Call[] = [];
const writeCalendar: CalendarWriter = async (provider, body) => {
  calls.push({ provider, body });
  if (body.action === "create") {
    return {
      status: 200,
      data: {
        ok: true,
        event: { id: `created-${calls.length}` },
        meetUrl: provider === "google" ? "https://meet.google.com/abc-defg" : null,
      },
    };
  }
  if (body.action === "delete" || body.action === "move" || body.action === "rsvp" || body.patch) {
    return { status: 200, data: { ok: true } };
  }
  return { status: 400, data: { error: "unhandled" } };
};

const me = makeStore(sql, ME);
const other = makeStore(sql, OTHER);
const opts = { writeCalendar };
const run = async (name: string, args: Record<string, unknown>, tz = LA, store = me) =>
  JSON.parse(await executeOwnedTool(store, name, args, tz, opts)) as Record<string, unknown>;

const ctx = await buildSnapshot(me, undefined, undefined, LA);
ok(Array.isArray(ctx.writableCalendars) && ctx.writableCalendars.length === 2, "snapshot lists two writable calendars");
ok(
  ctx.writableCalendars.some((c) => c.provider === "google" && c.name === "Personal" && c.isDefault),
  "snapshot includes the default Google calendar",
);
ok(
  ctx.writableCalendars.some((c) => c.provider === "icloud" && c.name === "Apple Family"),
  "snapshot includes Apple Family",
);
const otherSnap = await buildSnapshot(other, undefined, undefined, LA);
ok(
  otherSnap.writableCalendars.every((c) => c.accountEmail === "them@gmail.com"),
  "B's snapshot does not list A's calendars",
);

calls.length = 0;
const createdGoogle = await run("create_calendar_event", {
  title: "Focus block",
  start_local: "2026-12-22T09:00",
  end_local: "2026-12-22T10:00",
});
ok(createdGoogle.created === true && createdGoogle.provider === "google", "unnamed create lands on the default Google calendar");
ok(createdGoogle.calendar === "Personal" && createdGoogle.isDefault === true, "create names the default calendar");
ok(calls[0]?.provider === "google" && calls[0]?.body.action === "create", "create calls the Google writer");
ok(calls[0]?.body.accountId === GOOGLE_ACCT && calls[0]?.body.calendarId === GOOGLE_CAL, "create targets the default account/calendar");
ok(typeof calls[0]?.body.start_at === "string" && String(calls[0]?.body.start_at).endsWith("Z"), "create sends UTC start_at");
ok(!("stay_on_supabase" in createdGoogle), "create result has no stay_on_supabase");

calls.length = 0;
const createdApple = await run("create_calendar_event", {
  title: "Family dinner",
  start_local: "2026-12-22T18:00",
  end_local: "2026-12-22T19:00",
  calendar_name: "Apple Family",
});
ok(createdApple.created === true && createdApple.provider === "icloud", "named Apple Family creates on iCloud");
ok(createdApple.calendar === "Apple Family", "create reports Apple Family");
ok(calls[0]?.provider === "icloud" && calls[0]?.body.calendarId === FAMILY_CAL, "Apple Family create hits the Family CalDAV id");

calls.length = 0;
const moved = await run("move_event", { event_id: GOOGLE_EVT, calendar_name: "Apple Family" });
ok(moved.calendar === "Apple Family" && moved.provider === "icloud", "move_event Google → Apple Family");
ok(calls.length === 2, "cross-account move is create-then-delete");
ok(calls[0]?.provider === "icloud" && calls[0]?.body.action === "create", "move copies onto iCloud");
ok(calls[1]?.provider === "google" && calls[1]?.body.action === "delete", "move deletes the Google original");

calls.length = 0;
const sameAcct = await run("move_event", { event_id: ICLOUD_EVT, calendar_name: "Apple Family" });
ok(sameAcct.alreadyOn === "Apple Family" || sameAcct.calendar === "Apple Family", "move onto the same calendar is a no-op");
ok(calls.length === 0, "same-calendar move does not call the provider");

calls.length = 0;
const rescheduledG = await run("reschedule_event", {
  event_id: GOOGLE_EVT,
  start_at: "2026-12-22T18:00:00.000Z",
  end_at: "2026-12-22T19:00:00.000Z",
});
ok(rescheduledG.id === GOOGLE_EVT, "reschedule_event Google returns the event id");
ok(calls[0]?.provider === "google" && calls[0]?.body.patch, "Google reschedule sends a patch");

calls.length = 0;
const rescheduledA = await run("reschedule_event", {
  event_id: ICLOUD_EVT,
  start_at: "2026-12-22T02:00:00.000Z",
  end_at: "2026-12-22T03:00:00.000Z",
});
ok(rescheduledA.id === ICLOUD_EVT, "reschedule_event iCloud returns the event id");
ok(calls[0]?.provider === "icloud" && calls[0]?.body.patch, "iCloud reschedule sends a patch");

calls.length = 0;
const cancelPropose = await run("cancel_event", { event_id: GOOGLE_EVT });
ok(typeof cancelPropose.error === "string" && /confirm_token/.test(String(cancelPropose.error)), "cancel without token proposes");
ok(calls.length === 0, "cancel without token does not write");
const tokenMatch = String(cancelPropose.error).match(/confirm_token: "([^"]+)"/);
ok(Boolean(tokenMatch), "cancel proposal includes a confirm_token");
const cancelled = await run("cancel_event", { event_id: GOOGLE_EVT, confirm_token: tokenMatch?.[1] });
ok(cancelled.cancelled === true && cancelled.id === GOOGLE_EVT, "cancel with token executes");
ok(calls[0]?.provider === "google" && calls[0]?.body.action === "delete", "cancel deletes on Google");

calls.length = 0;
const declinePropose = await run("decline_event", { event_id: ICLOUD_EVT });
const declineToken = String(declinePropose.error ?? "").match(/confirm_token: "([^"]+)"/)?.[1];
ok(Boolean(declineToken), "decline without token proposes");
const declined = await run("decline_event", { event_id: ICLOUD_EVT, confirm_token: declineToken, notify: true });
ok(declined.declined === true, "decline with token executes on iCloud");
ok(
  calls[0]?.provider === "icloud" &&
    calls[0]?.body.action === "rsvp" &&
    calls[0]?.body.responseStatus === "declined",
  "decline RSVPs declined on iCloud",
);

calls.length = 0;
const rsvpG = await run("rsvp_event", { event_id: GOOGLE_EVT, response: "accepted" });
ok(rsvpG.response === "accepted", "rsvp_event accepted on Google");
ok(calls[0]?.provider === "google" && calls[0]?.body.responseStatus === "accepted", "Google RSVP accepted");

calls.length = 0;
const rsvpA = await run("rsvp_event", { event_id: ICLOUD_EVT, response: "tentative" });
ok(rsvpA.response === "tentative", "rsvp_event tentative on iCloud");
ok(calls[0]?.provider === "icloud" && calls[0]?.body.responseStatus === "tentative", "iCloud RSVP tentative");

calls.length = 0;
const dupG = await run("duplicate_event", { event_id: GOOGLE_EVT, start_local: "2026-12-23T09:00" });
ok(dupG.copiedFrom === GOOGLE_EVT && dupG.title === "Standup", "duplicate_event copies a Google event");
ok(calls[0]?.provider === "google" && calls[0]?.body.action === "create", "duplicate creates on Google");

calls.length = 0;
const dupA = await run("duplicate_event", { event_id: ICLOUD_EVT });
ok(dupA.copiedFrom === ICLOUD_EVT, "duplicate_event copies an iCloud event");
ok(calls[0]?.provider === "icloud" && calls[0]?.body.action === "create", "duplicate creates on iCloud");

calls.length = 0;
const staged = await run("propose_invite", {
  attendees: ["Matt"],
  title: "Coffee",
  start_local: "2026-12-23T10:00",
  end_local: "2026-12-23T10:30",
});
ok(staged.staged === true && staged.mode === "create", "propose_invite stages a new Google invite");
ok(Array.isArray(staged.recipients) && staged.recipients.length === 1, "propose_invite resolved Matt");
ok(calls.length === 0, "propose_invite does not write the provider");
const invite = staged.invite as { accountId?: string; calendarId?: string; addMeet?: boolean };
ok(invite?.accountId === GOOGLE_ACCT && invite?.calendarId === GOOGLE_CAL, "staged invite targets the default Google calendar");

const appleInvite = await run("propose_invite", {
  attendees: ["matt@example.test"],
  title: "Family call",
  start_local: "2026-12-23T11:00",
  end_local: "2026-12-23T11:30",
  calendar_name: "Apple Family",
});
ok(typeof appleInvite.error === "string" && /Apple calendar/.test(String(appleInvite.error)), "propose_invite refuses an Apple calendar");

const stolen = await run("cancel_event", { event_id: OTHER_EVT, confirm_token: "cfm.x.cancel_event." + OTHER_EVT });
ok(stolen.error && /not found/i.test(String(stolen.error)), "cancel of another owner's event is not found");
const stolenCreate = await run("reschedule_event", {
  event_id: OTHER_EVT,
  start_at: "2026-12-22T18:00:00.000Z",
  end_at: "2026-12-22T19:00:00.000Z",
});
ok(/not found/i.test(String(stolenCreate.error)), "reschedule of another owner's event is not found");

const mcpReply = await handleMcpMethod(
  {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: {
      name: "create_calendar_event",
      arguments: {
        title: "MCP lunch",
        start_local: "2026-12-24T12:00",
        end_local: "2026-12-24T13:00",
        calendar_name: "Apple Family",
      },
    },
  },
  mcpToolsFromDefs(),
  (name, args) => executeOwnedTool(me, name, args, LA, opts),
);
const mcpText =
  (mcpReply as { result?: { content?: { text?: string }[]; isError?: boolean } }).result?.content?.[0]?.text ?? "";
const mcpBody = JSON.parse(mcpText) as Record<string, unknown>;
ok(mcpBody.created === true && mcpBody.provider === "icloud", "MCP tools/call create_calendar_event writes Apple Family");
ok(!("stay_on_supabase" in mcpBody), "MCP create result has no stay_on_supabase");

if (fails.length) {
  console.error(`agentCalendar.check: ${fails.length} of ${checks} failed`);
  for (const f of fails) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`agentCalendar.check: ${checks} checks passed`);
