import { admin } from "../_shared/admin.ts";
import { parseCapture } from "../_shared/nlp.ts";
// One rule for "how big is this block", shared with the Schedule's multi-drop —
// see docs/planning-kernel.md §3.
import { sizeSlotToCount } from "../_shared/slotSizing.ts";
import {
  accountPrimary,
  buildWritableCalendars,
  pickDefaultCalendar,
  type RawCalendarAccount,
  type WritableCal,
} from "./calendars.ts";
import { executeVerticalTool } from "./verticalTools.ts";
import { withEffectiveStatus } from "./projectStatus.ts";
// The vocabulary lives in toolDefs.ts (pure data, importable outside Deno);
// this file is the behavior behind it. Re-exported so existing callers and
// the edge handler keep one import site.
import { isVerticalTool, type MarqueeDirective } from "./toolDefs.ts";
import { targetError } from "./toolGuards.ts";
import { INVITE_GUESTS_STAGED_NOTE, INVITE_STAGED_NOTE, inviteNote } from "./toolNotes.ts";
import { checkConfirmation } from "./confirmDestructive.ts";
export { buildPointAtTool, TOOL_DEFINITIONS } from "./toolDefs.ts";
export type { MarqueeDirective, MarqueeTargetSpec } from "./toolDefs.ts";
// The week's rules and the two placement ACTS — shared with the app, so the
// agent's "bring it into the week" is byte-for-byte the UI's.
import {
  bringIntoWeekPatch,
  dayOfWeek,
  fromProjectRow,
  planningWeekStart,
  spansWeek,
  takeOffWeekPatch,
  clearProjectTime,
  deferralClearRange,
  releasedTaskPatch,
  restingTaskStatus,
  toRowPatch,
  worksThisWeek,
  dayMs,
  isoOf,
} from "../_shared/planningRules.ts";
import {
  completedRange,
  matchesQuery,
  parseCompletedArg,
  type CompletedFilter,
  type TaskQuery,
} from "../_shared/taskQuery.ts";
import { completionStamp, groupCompletedWork } from "../_shared/completedWork.ts";
import {
  describeRule,
  expandRule,
  HORIZON_DAYS,
  mergeRecurrenceRule,
  nextOccurrenceDate,
  shouldClearOccurrence,
  toGoogleRRULE,
  type RecurrenceFreq,
  type RecurrenceRule,
} from "../_shared/recurrence.ts";
import { hasConference, shouldAddMeet } from "../_shared/conferencing.ts";
// One reminder vocabulary for the app and the chat — the leads the picker
// offers are the leads the chat may set, and both read them from here.
import {
  describeLead,
  describeLeadsShort,
  leadsFromRow,
  normalizeReminderPrefs,
  parseLeads,
  REMINDER_MAX_LEAD_MINUTES,
  type ReminderAnchorKind,
  type ReminderTargetKind,
} from "../_shared/reminderRules.ts";
import { resolveRecipients, searchContacts } from "../_shared/contacts.ts";
// Staging an invite is the agent's half of D-046: it resolves who, and stops.
// The send is a tap on the card, through the client's own mutation.
import { supportsGuests, type InviteDraft } from "../_shared/invites.ts";

const DEFAULT_DURATION = 30;
const MIRROR_FIELDS = new Set(["start_time", "duration_minutes", "title", "status", "do_date"]);
const DAY_MS = 86_400_000;

function addDaysISO(iso: string, days: number): string {
  return isoOf(dayMs(iso) + days * DAY_MS);
}

const SERIES_COLS =
  "id, kind, freq, interval, byweekday, bymonthday, bysetpos, bymonth, anchor_date, until_date, max_count, exdates, title, duration_minutes, time_of_day_minutes, project_id, domain_id, priority, active";

interface SeriesRow {
  id: string;
  kind: string;
  freq: RecurrenceFreq;
  interval: number;
  byweekday: number[] | null;
  bymonthday: number | null;
  bysetpos: number | null;
  bymonth: number | null;
  anchor_date: string;
  until_date: string | null;
  max_count: number | null;
  exdates: string[] | null;
  title: string;
  duration_minutes: number;
  time_of_day_minutes: number | null;
  project_id: string | null;
  domain_id: string | null;
  priority: string;
  active: boolean;
}

function ruleOfSeries(row: SeriesRow): RecurrenceRule {
  return {
    freq: row.freq,
    interval: row.interval,
    byweekday: row.byweekday ?? [],
    bymonthday: row.bymonthday,
    bysetpos: row.bysetpos,
    bymonth: row.bymonth,
    until: row.until_date,
    count: row.max_count,
  };
}

function occurrenceStart(dateISO: string, minutes: number | null, tz: string): string | null {
  if (minutes == null) return null;
  const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  return localToUtc(`${dateISO}T${hh}:${mm}`, tz);
}

/** Lay down the occurrences a series is missing between `fromISO` and the horizon. */
async function materializeTaskOccurrences(
  userId: string,
  recId: string,
  opts: {
    title: string;
    rule: RecurrenceRule;
    anchorISO: string;
    fromISO: string;
    exdates: string[];
    projectId: string | null;
    initiativeId: string | null;
    domainId: string | null;
    duration: number;
    priority: string;
    timeOfDayMinutes: number | null;
    tz: string;
  },
): Promise<{ firstDue: string | null }> {
  const toISO = addDaysISO(opts.fromISO, HORIZON_DAYS);
  const dates = expandRule(opts.rule, opts.anchorISO, opts.fromISO, toISO, opts.exdates);
  const { data: existing, error: existErr } = await admin
    .from("tasks")
    .select("recurrence_date")
    .eq("user_id", userId)
    .eq("recurrence_id", recId)
    .neq("status", "trashed");
  if (existErr) throw new Error(existErr.message);
  const have = new Set((existing ?? []).map((r) => r.recurrence_date as string));
  const missing = dates.filter((d) => !have.has(d));
  if (missing.length) {
    const rows = missing.map((d) => ({
      user_id: userId,
      title: opts.title.trim(),
      status: "planned" as const,
      do_date: d,
      start_time: occurrenceStart(d, opts.timeOfDayMinutes, opts.tz),
      duration_minutes: opts.duration,
      priority: opts.priority,
      project_id: opts.projectId,
      initiative_id: opts.initiativeId,
      domain_id: opts.domainId,
      recurrence_id: recId,
      recurrence_date: d,
    }));
    const { error: taskErr } = await admin.from("tasks").insert(rows);
    if (taskErr && taskErr.code !== "23505") throw new Error(taskErr.message);
  }
  await admin.from("recurrences").update({ last_materialized: toISO }).eq("id", recId).eq("user_id", userId);
  return { firstDue: dates[0] ?? null };
}

async function createRecurringTaskSeries(
  userId: string,
  opts: {
    title: string;
    rule: RecurrenceRule;
    anchorISO: string;
    projectId?: string | null;
    initiativeId?: string | null;
    domainId?: string | null;
    duration?: number;
    priority?: string;
    /** Adopt this task as occurrence #1 instead of inserting a second copy. */
    adoptTaskId?: string | null;
    /** The adopted task already has a date — don't move it. */
    adoptHasDate?: boolean;
    timeOfDayMinutes?: number | null;
    tz: string;
  },
) {
  const {
    title,
    rule,
    anchorISO,
    projectId,
    initiativeId,
    domainId,
    duration = DEFAULT_DURATION,
    priority = "none",
    adoptTaskId,
    adoptHasDate,
    timeOfDayMinutes = null,
    tz,
  } = opts;

  const { data: rec, error: recErr } = await admin
    .from("recurrences")
    .insert({
      user_id: userId,
      kind: "task",
      freq: rule.freq,
      interval: Math.max(1, rule.interval || 1),
      byweekday: rule.byweekday ?? [],
      bymonthday: rule.bymonthday ?? null,
      bysetpos: rule.bysetpos ?? null,
      bymonth: rule.bymonth ?? null,
      anchor_date: anchorISO,
      until_date: rule.until ?? null,
      max_count: rule.count ?? null,
      title: title.trim(),
      duration_minutes: duration,
      time_of_day_minutes: timeOfDayMinutes,
      project_id: projectId ?? null,
      domain_id: domainId ?? null,
      priority,
    })
    .select("id")
    .single();
  if (recErr) throw new Error(recErr.message);

  // Link before materialising. Otherwise the anchor date looks missing and a
  // second task lands beside the one the user already had.
  if (adoptTaskId) {
    const link: Record<string, unknown> = {
      recurrence_id: rec.id,
      recurrence_date: anchorISO,
    };
    if (!adoptHasDate) {
      link.do_date = anchorISO;
      link.status = "planned";
      // Reopening onto the series — a done undated row must not keep its stamp.
      Object.assign(link, completionStamp("planned", new Date().toISOString()));
    }
    const { error: linkErr } = await admin
      .from("tasks")
      .update(link)
      .eq("id", adoptTaskId)
      .eq("user_id", userId);
    if (linkErr) throw new Error(linkErr.message);
  }

  const { firstDue } = await materializeTaskOccurrences(userId, rec.id, {
    title,
    rule,
    anchorISO,
    fromISO: anchorISO,
    exdates: [],
    projectId: projectId ?? null,
    initiativeId: initiativeId ?? null,
    domainId: domainId ?? null,
    duration,
    priority,
    timeOfDayMinutes,
    tz,
  });

  const cadence = describeRule(rule, anchorISO);
  const nextDue = nextOccurrenceDate(rule, anchorISO, addDaysISO(anchorISO, 1), []);
  return { id: rec.id, cadence, nextDue, firstDue: firstDue ?? anchorISO };
}

async function loadSeries(userId: string, id: string): Promise<SeriesRow> {
  const { data, error } = await admin
    .from("recurrences")
    .select(SERIES_COLS)
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error(`No recurring series with that id.`);
  return data as SeriesRow;
}

/**
 * The series the user named. An occurrence's id resolves to its series — "the
 * HVAC one on Thursday" is the series, not that Thursday. Several matches is
 * an error the model can turn into a question, never a guess.
 */
async function resolveSeries(
  userId: string,
  args: { series_id?: string; series_title?: string; task_id?: string; task_title?: string },
): Promise<SeriesRow> {
  if (args.series_id) return loadSeries(userId, args.series_id);
  if (args.task_id) {
    const task = await getTask(userId, args.task_id);
    const recId = task.recurrence_id as string | null;
    if (!recId) {
      throw new Error(
        `"${task.title}" isn't part of a series. Use create_recurring_task with its task_id to make it repeat.`,
      );
    }
    return loadSeries(userId, recId);
  }

  const title = (args.series_title || args.task_title || "").trim();
  if (!title) throw new Error("Name the series — series_id, or its title from recurringUpkeep.");

  const { data, error } = await admin
    .from("recurrences")
    .select(SERIES_COLS)
    .eq("user_id", userId)
    .eq("kind", "task")
    .ilike("title", `%${title}%`);
  if (error) throw new Error(error.message);
  let rows = (data ?? []) as SeriesRow[];

  if (rows.length === 0 && args.task_title) {
    const { data: tasks, error: taskErr } = await admin
      .from("tasks")
      .select("recurrence_id")
      .eq("user_id", userId)
      .neq("status", "trashed")
      .not("recurrence_id", "is", null)
      .ilike("title", `%${title}%`)
      .limit(20);
    if (taskErr) throw new Error(taskErr.message);
    const ids = [...new Set((tasks ?? []).map((t) => t.recurrence_id as string).filter(Boolean))];
    if (ids.length === 1) return loadSeries(userId, ids[0]);
    if (ids.length > 1) {
      throw new Error(
        `Several series match "${title}". Look them up in recurringUpkeep and pass series_id.`,
      );
    }
  }

  const active = rows.filter((r) => r.active);
  if (active.length === 1) rows = active;
  if (rows.length === 0) throw new Error(`No recurring series matching "${title}".`);
  if (rows.length > 1) {
    throw new Error(
      `Several series match "${title}": ${rows.map((r) => `"${r.title}" (${r.id})`).join(", ")}. Use series_id.`,
    );
  }
  return rows[0];
}

function assertTaskSeries(row: SeriesRow): void {
  if (row.kind !== "task") {
    throw new Error(`"${row.title}" is a repeating block of time, not an upkeep task. Edit it on the calendar.`);
  }
}

/** Trash the occurrences a series edit gives up, and drop their calendar mirrors. */
async function clearSeriesOccurrences(
  userId: string,
  recurrenceId: string,
  fromISO: string,
  tz: string,
  opts?: { includeOverridden?: boolean },
): Promise<number> {
  const { data, error } = await admin
    .from("tasks")
    .select("id, recurrence_id, recurrence_overridden, status, do_date")
    .eq("user_id", userId)
    .eq("recurrence_id", recurrenceId);
  if (error) throw new Error(error.message);
  const doomed = (data ?? []).filter((t) =>
    shouldClearOccurrence(t, recurrenceId, fromISO, {
      includeOverridden: opts?.includeOverridden,
      kind: "task",
    }),
  );
  if (!doomed.length) return 0;
  const ids = doomed.map((t) => t.id as string);
  const { error: upErr } = await admin
    .from("tasks")
    .update({ status: "trashed", recurrence_id: null, recurrence_date: null })
    .in("id", ids)
    .eq("user_id", userId);
  if (upErr) throw new Error(upErr.message);
  await Promise.all(ids.map((id) => mirrorTask(id, tz)));
  return ids.length;
}

async function detachSeriesTasks(userId: string, recurrenceId: string): Promise<void> {
  const { error } = await admin
    .from("tasks")
    .update({ recurrence_id: null, recurrence_date: null })
    .eq("user_id", userId)
    .eq("recurrence_id", recurrenceId);
  if (error) throw new Error(error.message);
}

/** "This date and every later one" — the panel's `deleteFollowing`. Clears the
 *  occurrences, then truncates the rule (or drops it when nothing is left). */
async function truncateSeries(
  userId: string,
  row: SeriesRow,
  fromISO: string,
  tz: string,
): Promise<number> {
  const cleared = row.kind === "slot"
    ? (await clearSlotSeriesOccurrences(userId, row.id, fromISO, { includeOverridden: true })).removed
    : await clearSeriesOccurrences(userId, row.id, fromISO, tz, { includeOverridden: true });
  const until = addDaysISO(fromISO, -1);
  if (until < row.anchor_date) {
    if (row.kind === "slot") await detachSeriesSlots(userId, row.id);
    else await detachSeriesTasks(userId, row.id);
    const { error } = await admin.from("recurrences").delete().eq("id", row.id).eq("user_id", userId);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await admin
      .from("recurrences")
      .update({ until_date: until, active: true })
      .eq("id", row.id)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
  }
  return cleared;
}

// ── Slot series: a block of time that repeats and holds work ────────────────
// The app has always had these (Schedule → a slot's Repeat picker, the capture
// door's Slot face with a cadence). The chat didn't, so asked for "a repeating
// slot I can put tasks in" it offered to hand-lay eight one-off copies. Each
// occurrence is an ordinary `slots` row, so add_to_slot / reschedule_slot /
// delete_slot work on one occurrence exactly as they do on any block.

/** "HH:MM" (24h, the user's zone) or a local "YYYY-MM-DDTHH:MM" → minutes after
 *  midnight. Null when it isn't a clock time. */
function minutesOfLocal(raw: unknown): number | null {
  if (typeof raw !== "string") return null;
  const m = raw.trim().match(/(?:^|T)(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** A UTC instant's clock time in `tz`, as minutes after midnight. */
function minutesInTz(isoUtc: string, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(isoUtc));
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return hour * 60 + minute;
}

/** A NEW series' rule from the model's arguments. Weekly defaults to the
 *  anchor's own weekday; positional ("the last Friday") and by-date stay
 *  exclusive, the way the database insists. */
function ruleFromArgs(args: Record<string, unknown>, anchorISO: string, parsed?: RecurrenceRule | null): RecurrenceRule {
  const days = Array.isArray(args.byweekday)
    ? (args.byweekday as unknown[]).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    : typeof args.byweekday === "number"
      ? [args.byweekday]
      : [];
  const freq = (args.freq as RecurrenceFreq | undefined) ?? parsed?.freq ?? (days.length ? "weekly" : undefined);
  if (!freq) throw new Error("Say how often it repeats — freq daily, weekly, monthly or yearly.");
  const interval = Math.max(1, Number(args.interval ?? parsed?.interval ?? 1) || 1);
  const anchorDow = new Date(dayMs(anchorISO)).getUTCDay();
  const rule: RecurrenceRule = { freq, interval };

  if (freq === "weekly") {
    const fromParse = parsed?.freq === "weekly" ? parsed.byweekday ?? [] : [];
    const chosen = days.length ? days : fromParse.length ? fromParse : [anchorDow];
    rule.byweekday = [...new Set(chosen)].sort((a, b) => a - b);
  }
  const setpos = args.bysetpos as number | undefined;
  if (setpos != null && (freq === "monthly" || freq === "yearly")) {
    if (!SETPOS_OK.has(setpos)) throw new Error("bysetpos must be 1, 2, 3, 4, or -1 for last.");
    rule.bysetpos = setpos;
    rule.byweekday = [days[0] ?? anchorDow];
  }
  if (freq === "yearly") rule.bymonth = new Date(dayMs(anchorISO)).getUTCMonth() + 1;

  if (typeof args.until === "string" && args.until) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.until)) throw new Error("until must be YYYY-MM-DD.");
    rule.until = args.until;
  }
  if (args.count != null && Number(args.count) > 0) rule.count = Math.round(Number(args.count));
  return rule;
}

/** Lay down the occurrences a slot series is missing between `fromISO` and the
 *  horizon — the server twin of `useRecurrence.materializeSeries` for slots.
 *  Not mirrored to the phone calendar, for the same reason the app doesn't:
 *  one mirror write per occurrence races the shared OAuth refresh. */
async function materializeSlotOccurrences(
  userId: string,
  recId: string,
  opts: {
    title: string;
    rule: RecurrenceRule;
    anchorISO: string;
    fromISO: string;
    exdates: string[];
    projectId: string | null;
    domainId: string | null;
    duration: number;
    timeOfDayMinutes: number;
    tz: string;
  },
): Promise<{ id: string; date: string }[]> {
  const toISO = addDaysISO(opts.fromISO, HORIZON_DAYS);
  const dates = expandRule(opts.rule, opts.anchorISO, opts.fromISO, toISO, opts.exdates);
  const { data: existing, error: existErr } = await admin
    .from("slots")
    .select("recurrence_date")
    .eq("user_id", userId)
    .eq("recurrence_id", recId);
  if (existErr) throw new Error(existErr.message);
  const have = new Set((existing ?? []).map((r) => r.recurrence_date as string));
  const missing = dates.filter((d) => !have.has(d));
  if (missing.length) {
    const { error } = await admin.from("slots").insert(
      missing.map((d) => ({
        user_id: userId,
        title: opts.title.trim(),
        do_date: d,
        start_time: occurrenceStart(d, opts.timeOfDayMinutes, opts.tz),
        duration_minutes: opts.duration,
        project_id: opts.projectId,
        domain_id: opts.domainId,
        recurrence_id: recId,
        recurrence_date: d,
      })),
    );
    if (error && error.code !== "23505") throw new Error(error.message);
  }
  await admin.from("recurrences").update({ last_materialized: toISO }).eq("id", recId).eq("user_id", userId);

  const { data: rows, error } = await admin
    .from("slots")
    .select("id, do_date")
    .eq("user_id", userId)
    .eq("recurrence_id", recId)
    .gte("do_date", opts.fromISO)
    .order("do_date");
  if (error) throw new Error(error.message);
  return (rows ?? []).map((r) => ({ id: r.id as string, date: r.do_date as string }));
}

/** Tear down a slot series' occurrences from `fromISO` on. The work inside is
 *  never deleted — the FK releases it onto its day, the same as dropping one
 *  block in the app — and the count of released tasks is returned so the reply
 *  can say so. */
async function clearSlotSeriesOccurrences(
  userId: string,
  recurrenceId: string,
  fromISO: string,
  opts?: { includeOverridden?: boolean },
): Promise<{ removed: number; releasedTasks: number }> {
  const { data, error } = await admin
    .from("slots")
    .select("id, recurrence_id, recurrence_overridden, do_date, google_event_id")
    .eq("user_id", userId)
    .eq("recurrence_id", recurrenceId);
  if (error) throw new Error(error.message);
  const doomed = (data ?? []).filter((s) =>
    shouldClearOccurrence(s, recurrenceId, fromISO, { includeOverridden: opts?.includeOverridden, kind: "slot" }),
  );
  if (!doomed.length) return { removed: 0, releasedTasks: 0 };
  return { removed: doomed.length, releasedTasks: await deleteSlotRows(userId, doomed) };
}

/** Delete slot rows and drop the mirrors that exist. Sequential on purpose —
 *  concurrent mirror calls race the OAuth refresh (see materialize above). */
async function deleteSlotRows(
  userId: string,
  slots: { id: unknown; google_event_id?: unknown }[],
): Promise<number> {
  const ids = slots.map((s) => s.id as string);
  const { count } = await admin
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .in("slot_id", ids);
  const { error } = await admin.from("slots").delete().in("id", ids).eq("user_id", userId);
  if (error) throw new Error(error.message);
  for (const s of slots) {
    if (s.google_event_id) {
      await invokeFn("slot-mirror", { slotId: s.id, deleted: true, googleEventId: s.google_event_id });
    }
  }
  return count ?? 0;
}

async function detachSeriesSlots(userId: string, recurrenceId: string): Promise<void> {
  const { error } = await admin
    .from("slots")
    .update({ recurrence_id: null, recurrence_date: null })
    .eq("user_id", userId)
    .eq("recurrence_id", recurrenceId);
  if (error) throw new Error(error.message);
}

/** The slot series the user named. An occurrence (slot_id, or a block's title)
 *  resolves to its series — "my Thursday leadership block" is the series. */
async function resolveSlotSeries(
  userId: string,
  args: { series_id?: string; series_title?: string; slot_id?: string; slot_title?: string },
): Promise<SeriesRow> {
  const asSlotSeries = (row: SeriesRow): SeriesRow => {
    if (row.kind !== "slot") {
      throw new Error(`"${row.title}" is a repeating task, not a block. Use update_recurring_task / end_recurring_task, or create_recurring_slot with from_series_id to turn it into a block.`);
    }
    return row;
  };
  if (args.series_id) return asSlotSeries(await loadSeries(userId, args.series_id));
  if (args.slot_id) {
    const { data, error } = await admin
      .from("slots")
      .select("title, recurrence_id")
      .eq("id", args.slot_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error(`Slot not found: ${args.slot_id}`);
    if (!data.recurrence_id) {
      throw new Error(`"${data.title}" is a one-off block. Use create_recurring_slot with its slot_id to make it repeat.`);
    }
    return asSlotSeries(await loadSeries(userId, data.recurrence_id as string));
  }

  const title = (args.series_title || args.slot_title || "").trim();
  if (!title) throw new Error("Name the series — series_id from recurringSlots, or its title.");
  const { data, error } = await admin
    .from("recurrences")
    .select(SERIES_COLS)
    .eq("user_id", userId)
    .eq("kind", "slot")
    .ilike("title", `%${title}%`);
  if (error) throw new Error(error.message);
  let rows = (data ?? []) as SeriesRow[];
  const active = rows.filter((r) => r.active);
  if (active.length === 1) rows = active;
  if (rows.length === 0) throw new Error(`No repeating block matching "${title}". Check recurringSlots.`);
  if (rows.length > 1) {
    throw new Error(
      `Several repeating blocks match "${title}": ${rows.map((r) => `"${r.title}" (${r.id})`).join(", ")}. Use series_id.`,
    );
  }
  return rows[0];
}

/** The occurrences the reply should name: the first few, by date. */
function occurrenceList(occ: { id: string; date: string }[]): { id: string; date: string }[] {
  return occ.slice(0, 8);
}

const SETPOS_OK = new Set([1, 2, 3, 4, -1]);

function editedRule(row: SeriesRow, args: Record<string, unknown>): RecurrenceRule {
  const byweekday = Array.isArray(args.byweekday)
    ? (args.byweekday as number[])
    : typeof args.byweekday === "number"
      ? [args.byweekday]
      : undefined;
  const setpos = args.bysetpos === undefined ? undefined : (args.bysetpos as number | null);
  if (setpos != null && !SETPOS_OK.has(setpos)) {
    throw new Error("bysetpos must be 1, 2, 3, 4, or -1 for last.");
  }
  const until = args.until === undefined ? undefined : (String(args.until) || null);
  const count = args.count === undefined
    ? undefined
    : args.count === 0 || args.count === "" || args.count == null
      ? null
      : Number(args.count);
  return mergeRecurrenceRule(
    ruleOfSeries(row),
    {
      freq: args.freq as RecurrenceFreq | undefined,
      interval: typeof args.interval === "number" ? args.interval : undefined,
      byweekday,
      bysetpos: setpos,
      until,
      count,
    },
    row.anchor_date,
  );
}

/** The zone to fall back on when the client didn't say where it is. The app's
 *  established home — see APP_TZ in src/lib/dates.ts. Defined once in
 *  `_shared/dayShape.ts`; re-exported here so existing importers don't move. */
import { FALLBACK_TZ } from "../_shared/dayShape.ts";
export { FALLBACK_TZ };

/** Local "YYYY-MM-DDTHH:MM" in `tz` → a UTC ISO string. Lives in
 *  `_shared/dayShape.ts` with the rest of the zone math, so the agent and the
 *  public capture path convert an hour identically. */
import { localToUtc } from "../_shared/dayShape.ts";

/** The day-shape kernel — `read_calendar_load` is the Year view's twin, so it
 *  weighs a day with the same functions the two grids shade with. Anything
 *  hand-rolled here would let the chat call a month quiet that the Year paints
 *  dark, and neither would look wrong on its own. */
import {
  buildSlotSummaries,
  fmtTimeRange,
  busyIntervalsFor,
  dayLoad,
  fmtEvent,
  fmtMins,
  fmtTask,
  longestClearRun,
  makeEventVisibility,
  spanLoad,
  localDateISO,
  visibleEventRows,
  zonedInstant,
} from "../_shared/dayShape.ts";

function fmtZonedTime(isoUtc: string, tz: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    month: "numeric",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(isoUtc));
}

/** Today's calendar date in `tz` — the day the user is actually living. */
function todayIn(tz: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** Inclusive local dates → UTC instants for a completion-window scan. */
function completionBounds(filter: CompletedFilter, today: string, zone: string) {
  const range = completedRange(filter, today);
  const fromISO = new Date(zonedInstant(range.from, 0, zone)).toISOString();
  const toExclusive = new Date(zonedInstant(addDaysISO(range.to, 1), 0, zone)).toISOString();
  return { range, fromISO, toExclusive };
}

interface BigRock {
  id: string;
  title: string;
  win: string;
  initiative_id: string | null;
  project_id?: string | null;
  done_at: string | null;
  roll_count: number;
}

async function getSprintRocks(userId: string, tz: string): Promise<{ sprintId: string | null; weekStart: string; rocks: BigRock[] }> {
  const weekStart = planningWeekStart(todayIn(tz));
  const { data } = await admin
    .from("sprints")
    .select("id, big_rocks")
    .eq("user_id", userId)
    .eq("week_start", weekStart)
    .maybeSingle();
  return {
    sprintId: data?.id ?? null,
    weekStart,
    rocks: (data?.big_rocks ?? []) as BigRock[],
  };
}

// ── the week's slate — a priority IS a project committed to the week ─────────
// The app derives the week's priorities from each project's On Deck span
// (src/lib/priorities.ts); the sprint's big_rocks jsonb only carries the verdict.
// So a priority written as a rock alone is a phantom: it appears nowhere the user
// plans. Every priority write below therefore moves the PROJECT — bringing one in
// writes its span for this week, taking one off clears it — exactly what dragging
// its card onto (or off) this week's column does.

interface ProjectSpanRow {
  id: string;
  name: string;
  status: string;
  start_date: string | null;
  target_date: string | null;
}

/** The project a priority tool is aimed at: by id, else by name (fuzzy), else by
 *  the name of a project already on this week's slate. */
async function findProjectForPriority(
  userId: string,
  weekStart: string,
  args: { project_id?: string; priority_title?: string; title?: string },
): Promise<ProjectSpanRow | null> {
  const { data } = await admin
    .from("projects")
    .select("id, name, status, start_date, target_date")
    .eq("user_id", userId)
    .not("status", "in", "(cancelled,dropped)");
  // the effective status (the tasks decide) — the one the app's slate reads
  const rows = await withEffectiveStatus(userId, (data ?? []) as ProjectSpanRow[]);
  if (args.project_id) return rows.find((p) => p.id === args.project_id) ?? null;

  const q = (args.priority_title ?? args.title ?? "").trim().toLowerCase();
  if (!q) return null;
  const byName = rows.filter((p) => p.name.toLowerCase().includes(q) || q.includes(p.name.toLowerCase()));
  if (byName.length === 1) return byName[0];
  // ambiguous by name — prefer one already on this week (committed or carrying)
  const onSlate = byName.filter((p) => worksThisWeek(fromProjectRow(p), weekStart));
  return onSlate.length === 1 ? onSlate[0] : null;
}

/** Commit a project to the planning week (the "bring it in" write). The patch is
 *  the kernel's — the same object the Priorities editor and the phone's slate
 *  apply — so this tool cannot place a project differently than a tap does.
 *  Returns the project's name when it actually moved, so the reply can say so. */
async function bringProjectIntoWeek(userId: string, weekStart: string, p: ProjectSpanRow): Promise<string | null> {
  const patch = bringIntoWeekPatch(fromProjectRow(p), weekStart);
  if (!patch) return null; // already this week's
  const { error } = await admin.from("projects").update(toRowPatch(patch)).eq("user_id", userId).eq("id", p.id);
  if (error) throw new Error(error.message);
  return p.name;
}

/** What a deferral took off the calendar — counts, so the reply can say so. */
interface ClearedTime {
  blocks: number;
  tasks: number;
}

/** "1 block and 3 tasks" — empty when nothing was on the calendar. */
function clearedPhrase(c: ClearedTime): string {
  const parts = [
    c.blocks ? `${c.blocks} block${c.blocks === 1 ? "" : "s"}` : "",
    c.tasks ? `${c.tasks} task${c.tasks === 1 ? "" : "s"}` : "",
  ].filter(Boolean);
  return parts.join(" and ");
}

/** Clear what a project still holds on the calendar, from today forward. WHICH
 *  blocks and which work is the kernel's call (`clearProjectTime`) — the same
 *  plan the browser's `useDeferProject` applies, so a project taken off the week
 *  in chat leaves exactly the calendar a tap would. */
async function clearProjectTimeAhead(userId: string, projectId: string, weekStart: string, tz: string): Promise<ClearedTime> {
  const range = deferralClearRange("take_off", weekStart, todayIn(tz));
  const [taskRes, slotRes] = await Promise.all([
    admin
      .from("tasks")
      .select("id, project_id, status, do_date, slot_id")
      .eq("user_id", userId)
      .eq("project_id", projectId)
      .is("parent_task_id", null),
    admin
      .from("slots")
      .select("id, project_id, do_date, recurrence_id, google_event_id")
      .eq("user_id", userId)
      .eq("project_id", projectId)
      .gte("do_date", range.fromISO),
  ]);
  if (taskRes.error) throw new Error(taskRes.error.message);
  if (slotRes.error) throw new Error(slotRes.error.message);
  const slots = slotRes.data ?? [];

  const clearing = clearProjectTime(
    projectId,
    range,
    (taskRes.data ?? []).map((t) => ({
      id: t.id as string,
      projectId: (t.project_id as string | null) ?? null,
      status: t.status as string,
      doDate: (t.do_date as string | null) ?? null,
      slotId: (t.slot_id as string | null) ?? null,
    })),
    slots.map((s) => ({
      id: s.id as string,
      projectId: (s.project_id as string | null) ?? null,
      doDate: s.do_date as string,
      recurring: Boolean(s.recurrence_id),
    })),
  );

  if (clearing.taskIds.length) {
    const { error } = await admin
      .from("tasks")
      .update(releasedTaskPatch(true))
      .eq("user_id", userId)
      .in("id", clearing.taskIds);
    if (error) throw new Error(error.message);
    // The mirror is a reconciler: a task with no time gets its block removed.
    for (const id of clearing.taskIds) await mirrorTask(id, tz);
  }
  for (const id of clearing.removeSlotIds) {
    const { error } = await admin.from("slots").delete().eq("user_id", userId).eq("id", id);
    if (error) throw new Error(error.message);
    const slot = slots.find((s) => s.id === id);
    await invokeFn("slot-mirror", { slotId: id, deleted: true, googleEventId: slot?.google_event_id ?? null });
  }
  return { blocks: clearing.removeSlotIds.length, tasks: clearing.taskIds.length };
}

/** Take a project off this week — back to "needs a sprint", same as dragging its
 *  card off the board — and clear what it still held on the calendar. Only
 *  touches a project actually committed to this week. */
async function pushProjectOutOfWeek(
  userId: string,
  weekStart: string,
  p: ProjectSpanRow,
  tz: string,
): Promise<{ name: string; cleared: ClearedTime } | null> {
  if (!spansWeek(fromProjectRow(p), weekStart)) return null;
  const { error } = await admin
    .from("projects")
    .update(toRowPatch(takeOffWeekPatch()))
    .eq("user_id", userId)
    .eq("id", p.id);
  if (error) throw new Error(error.message);
  return { name: p.name, cleared: await clearProjectTimeAhead(userId, p.id, weekStart, tz) };
}

async function saveSprintRocks(userId: string, weekStart: string, rocks: BigRock[]): Promise<void> {
  const { error } = await admin
    .from("sprints")
    .upsert({ user_id: userId, week_start: weekStart, big_rocks: rocks }, { onConflict: "user_id,week_start" });
  if (error) throw new Error(error.message);
}

/** What an action DID to the record — drives the card's ribbon, not its layout. */
export type AgentVerb =
  | "created"
  | "slotted"
  | "moved"
  | "updated"
  | "done"
  | "trashed"
  | "deleted"
  | "unslotted";

/** A pointer to the row an action touched. The edge never serializes the record
 *  itself: the client renders it from its live cache, so a card scrolled back to
 *  an hour later shows what's true NOW, not what was true at reply time. */
export interface AgentRef {
  kind: "task" | "event" | "priority" | "slot";
  id: string;
}

/** The inverse of an action, small enough to send and safe to apply blind.
 *  Undo lives on the card because the card is the only surface that still knows
 *  a trashed record existed — and because an agent that writes without a visible
 *  reverse is one the user learns not to trust with a big batch. */
export type AgentUndo =
  | { kind: "task"; patch: Record<string, unknown> }
  | { kind: "priority"; id: string; restore: BigRock | null }
  // Releasing a block is the inverse of holding one; the tasks it held are
  // named so undo can put them back inside rather than leaving them loose.
  | { kind: "slot"; patch: Record<string, unknown> }
  | { kind: "slot-delete"; id: string; childIds: string[] };

export interface AgentAction {
  tool: string;
  /** Always populated — the card degrades to this line when the ref can't render. */
  summary: string;
  verb?: AgentVerb;
  ref?: AgentRef;
  undo?: AgentUndo;
}

/** Marquee — drive the client's left canvas (navigate + spotlight) alongside the
 *  reply. The edge is generic: it only relays "point at <target>". The client
 *  owns the surface/where-it-lives mapping (src/lib/marqueeRegistry.ts) and sends
 *  the available targets per request, so the edge never changes as targets grow. */

/** Call a sibling edge function. Pass `token` (the user's JWT) for user-scoped
 *  functions like google-events; omit it for internal ones (task-mirror) that
 *  run as the service role. Returns whether the call succeeded.
 *
 *  `actingUserId` is for MCP (and any caller that has no user JWT): google-
 *  events / icloud-events accept the service-role key only when this is set
 *  to the connection's owner — see `requireActor`. */
async function invokeFn(
  name: string,
  body: Record<string, unknown>,
  token?: string,
  actingUserId?: string,
): Promise<boolean> {
  return (await invokeFnJson(name, body, token, actingUserId)) !== null;
}

/** invokeFn, but hands back the parsed response instead of just "did it work".
 *  Some functions already return the row they wrote (google-events upserts into
 *  external_events and returns it) — that id is what lets an action carry a ref
 *  and render as a card instead of a receipt line. */
async function invokeFnJson(
  name: string,
  body: Record<string, unknown>,
  token?: string,
  actingUserId?: string,
): Promise<Record<string, unknown> | null> {
  const url = Deno.env.get("SUPABASE_URL")!;
  const bearer = token || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const payload = actingUserId ? { ...body, actingUserId } : body;
  const res = await fetch(`${url}/functions/v1/${name}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${bearer}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const text = await res.text();
    console.warn(`[agent] ${name} failed: ${res.status} ${text}`);
    return null;
  }
  // A body that isn't JSON still means the call succeeded — don't fail the tool
  // over it; the caller just won't get a ref.
  return await res.json().catch(() => ({}));
}

/**
 * Push a task's mirrored Google block.
 *
 * `tz` matters: the mirror used to stamp a hardcoded `America/Los_Angeles` on
 * every user's block. It now takes the zone from the request, and the agent's
 * requests carry the DEVICE's zone (D-082) — so a block the chat creates and a
 * block a tap creates render identically on the native calendar.
 */
async function mirrorTask(taskId: string, tz?: string) {
  await invokeFn("task-mirror", tz ? { taskId, tz } : { taskId });
}

async function getTask(userId: string, taskId: string) {
  const { data, error } = await admin
    .from("tasks")
    .select("*")
    .eq("id", taskId)
    .eq("user_id", userId)
    .single();
  if (error || !data) throw new Error(`Task not found: ${taskId}`);
  return data;
}

async function findTaskByTitle(userId: string, title: string) {
  const q = title.toLowerCase();
  const { data } = await admin
    .from("tasks")
    .select("id, title, status, do_date, start_time")
    .eq("user_id", userId)
    .neq("status", "trashed")
    .ilike("title", `%${title}%`)
    .limit(5);
  return data ?? [];
}

async function resolveLabelIds(userId: string, names: string[]): Promise<string[]> {
  if (!names.length) return [];
  const { data } = await admin.from("labels").select("id, name").eq("user_id", userId);
  const labels = data ?? [];
  return names
    .map((n) => labels.find((l) => l.name.toLowerCase() === n.toLowerCase())?.id)
    .filter((id): id is string => Boolean(id));
}


type TaskRow = Record<string, unknown> & { id: string; title: string };

/** Resolve the task an action names — and hand back the row as it stands BEFORE
 *  the write, which is what every undo patch is built from. */
async function resolveTaskId(
  userId: string,
  args: { task_id?: string; task_title?: string },
): Promise<TaskRow> {
  if (args.task_id) return (await getTask(userId, args.task_id)) as TaskRow;
  if (args.task_title) {
    const matches = await findTaskByTitle(userId, args.task_title);
    if (matches.length === 0) throw new Error(`No task matching "${args.task_title}"`);
    if (matches.length > 1) {
      throw new Error(
        `Multiple tasks match "${args.task_title}": ${matches.map((m) => `"${m.title}" (${m.id})`).join(", ")}. Use task_id.`,
      );
    }
    return (await getTask(userId, matches[0].id)) as TaskRow;
  }
  throw new Error("Provide task_id or task_title");
}

/**
 * Resolve a task IN THE TRASH.
 *
 * Separate from `resolveTaskId` on purpose: that one searches live tasks, and a
 * trashed row is deliberately invisible to it. Searching the wrong pool would
 * make "restore the thing I deleted" fail with "no such task" while the task sat
 * right there — and, worse, could point `purge_task` at a live one.
 */
async function resolveTrashedTask(
  userId: string,
  args: Record<string, unknown>,
): Promise<{ id: string; title: string; project_id: string | null; initiative_id: string | null; domain_id: string | null; sprint_id: string | null }> {
  const cols = "id, title, project_id, initiative_id, domain_id, sprint_id";
  const a = args as { task_id?: string; task_title?: string };
  if (a.task_id) {
    const { data } = await admin
      .from("tasks")
      .select(cols)
      .eq("id", a.task_id)
      .eq("user_id", userId)
      .eq("status", "trashed")
      .maybeSingle();
    if (!data) throw new Error(`No trashed task with id ${a.task_id}. It may not be deleted at all.`);
    return data as Awaited<ReturnType<typeof resolveTrashedTask>>;
  }
  if (a.task_title) {
    const { data } = await admin
      .from("tasks")
      .select(cols)
      .eq("user_id", userId)
      .eq("status", "trashed")
      .ilike("title", `%${a.task_title}%`)
      .limit(5);
    const rows = (data ?? []) as { id: string; title: string }[];
    if (rows.length === 0) throw new Error(`Nothing in the trash matches "${a.task_title}".`);
    if (rows.length > 1) {
      throw new Error(
        `Several trashed tasks match "${a.task_title}": ${rows.map((r) => `"${r.title}" (${r.id})`).join(", ")}. Use task_id.`,
      );
    }
    return rows[0] as Awaited<ReturnType<typeof resolveTrashedTask>>;
  }
  throw new Error("Provide task_id or task_title — look it up with list_trashed_tasks.");
}

// ── reminders ───────────────────────────────────────────────────────────────

interface ReminderTarget {
  kind: ReminderTargetKind;
  anchor: ReminderAnchorKind;
  /** tasks.id / slots.id — null for an event. */
  id: string | null;
  /** `account_id:provider_event_id` — the resync-stable key for an event. */
  eventKey: string | null;
  title: string;
}

/**
 * Which thing the user meant. Exactly one target may be named — "remind me
 * about the standup" is ambiguous when it is both a task and a meeting, and
 * guessing would set the reminder on the wrong one silently.
 */
async function resolveReminderTarget(
  userId: string,
  args: Record<string, unknown>,
): Promise<ReminderTarget> {
  const a = args as {
    task_id?: string;
    task_title?: string;
    event_id?: string;
    event_title?: string;
    slot_id?: string;
    anchor?: string;
  };
  const named = [
    a.task_id || a.task_title ? "task" : null,
    a.event_id || a.event_title ? "event" : null,
    a.slot_id ? "slot" : null,
  ].filter(Boolean);
  if (named.length === 0) throw new Error("Name what to remind about: a task, an event, or a slot.");
  if (named.length > 1) {
    throw new Error(`Name only one target — you named ${named.join(" and ")}.`);
  }
  const anchor: ReminderAnchorKind = a.anchor === "deadline" ? "deadline" : "start";

  if (named[0] === "task") {
    const t = await resolveTaskId(userId, a);
    if (anchor === "deadline" && !t.deadline) {
      throw new Error(`"${t.title}" has no deadline to remind about. Set one first, or use anchor "start".`);
    }
    if (anchor === "start" && !t.start_time && !t.do_date) {
      throw new Error(`"${t.title}" isn't scheduled and has no date, so there is nothing to be early for.`);
    }
    return { kind: "task", anchor, id: t.id, eventKey: null, title: t.title };
  }

  if (named[0] === "slot") {
    const { data, error } = await admin
      .from("slots")
      .select("id, title")
      .eq("id", a.slot_id!)
      .eq("user_id", userId)
      .single();
    if (error || !data) throw new Error(`Slot not found: ${a.slot_id}`);
    return { kind: "slot", anchor: "start", id: data.id, eventKey: null, title: data.title || "Block" };
  }

  const ev = await resolveEventId(userId, a);
  const { data, error } = await admin
    .from("external_events")
    .select("account_id, provider_event_id, title")
    .eq("id", ev.id)
    .eq("user_id", userId)
    .single();
  if (error || !data) throw new Error(`Event not found: ${ev.id}`);
  return {
    kind: "event",
    anchor: "start",
    id: null,
    // Keyed by the provider, not the mirror row: a resync renumbers
    // external_events.id and would orphan the reminder.
    eventKey: `${data.account_id}:${data.provider_event_id}`,
    title: data.title || ev.title,
  };
}

/** The existing override for a target, if any — the upsert's read half. */
async function findReminderRow(
  userId: string,
  target: ReminderTarget,
): Promise<{ id: string; leads: number[] } | null> {
  let q = admin
    .from("reminders")
    .select("id, leads")
    .eq("user_id", userId)
    .eq("target_kind", target.kind)
    .eq("anchor", target.anchor);
  q = target.kind === "event" ? q.eq("event_key", target.eventKey!) : q.eq("target_id", target.id!);
  const { data } = await q.maybeSingle();
  if (!data) return null;
  return { id: data.id as string, leads: leadsFromRow(data as { leads?: number[] | null }) };
}

/** The inverse of a write: the touched fields as they were. Undoing is then one
 *  blind `update` on the client — no re-derivation, no second guess at intent. */
function undoTask(before: TaskRow, ...fields: string[]): AgentUndo {
  const patch: Record<string, unknown> = {};
  for (const f of fields) patch[f] = before[f] ?? null;
  return { kind: "task", patch };
}

/** The calendar date an instant falls on in `tz` — the user's day, not the
 *  server's. Deno runs in UTC, so deriving this from the server clock put an
 *  evening block on tomorrow's date. */
/** Wall-clock time of an instant in `tz` ("2:30 PM") — the other half of
 *  `dateInTz`, and for the same reason: Deno runs in UTC. */
function localTimeInTz(isoUtc: string, tz: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(isoUtc));
}

function dateInTz(isoUtc: string, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(isoUtc));
}

// ── slots ───────────────────────────────────────────────────────────────────

interface SlotRow {
  id: string;
  title: string;
  do_date: string;
  start_time: string;
  duration_minutes: number;
  google_event_id: string | null;
  project_id: string | null;
  domain_id: string | null;
  recurrence_id: string | null;
  recurrence_date: string | null;
}

/** The block an action names. By id when the model read it out of context;
 *  otherwise by title, and an ambiguous title is an error rather than a guess —
 *  moving the wrong block silently rearranges someone's morning.
 *
 *  A repeating block makes the title ambiguous by construction (every Thursday
 *  is "Leadership strategy"), so `date` picks the occurrence, and the error for
 *  a series names its upcoming dates — the question the model has to ask. */
async function resolveSlot(
  userId: string,
  args: { slot_id?: string; slot_title?: string; date?: string },
  tz: string = FALLBACK_TZ,
): Promise<SlotRow> {
  const cols =
    "id, title, do_date, start_time, duration_minutes, google_event_id, project_id, domain_id, recurrence_id, recurrence_date";
  if (args.slot_id) {
    const { data, error } = await admin
      .from("slots")
      .select(cols)
      .eq("id", args.slot_id)
      .eq("user_id", userId)
      .single();
    if (error || !data) throw new Error(`Slot not found: ${args.slot_id}`);
    return data as SlotRow;
  }
  if (args.slot_title) {
    let q = admin
      .from("slots")
      .select(cols)
      .eq("user_id", userId)
      .ilike("title", `%${args.slot_title}%`);
    if (args.date) q = q.eq("do_date", args.date);
    const { data } = await q.order("start_time").limit(60);
    const rows = (data ?? []) as SlotRow[];
    if (!rows.length) {
      throw new Error(`No block matching "${args.slot_title}"${args.date ? ` on ${args.date}` : ""}`);
    }
    if (rows.length === 1) return rows[0];
    const series = new Set(rows.map((r) => r.recurrence_id));
    if (series.size === 1 && rows[0].recurrence_id) {
      const today = todayIn(tz);
      const upcoming = rows.filter((r) => r.do_date >= today).map((r) => r.do_date).slice(0, 6);
      throw new Error(
        `"${rows[0].title}" repeats — say which one: pass date (YYYY-MM-DD) or slot_id. Upcoming: ${upcoming.join(", ") || "none"}.`,
      );
    }
    throw new Error(
      `Multiple blocks match "${args.slot_title}": ${rows.slice(0, 5).map((s) => `"${s.title}" (${s.do_date})`).join(", ")}. Use slot_id.`,
    );
  }
  throw new Error("Provide slot_id or slot_title");
}

interface SlotTaskInput {
  title: string;
  duration_minutes?: number;
  notes?: string;
}

/** Tolerate the two shapes models actually emit for a list of work: objects,
 *  or bare strings. A malformed item is dropped, not thrown — the block is
 *  still the right answer even if one line came through wrong. */
function normalizeSlotTasks(raw: unknown): SlotTaskInput[] {
  if (!Array.isArray(raw)) return [];
  const out: SlotTaskInput[] = [];
  for (const item of raw) {
    if (typeof item === "string" && item.trim()) {
      out.push({ title: item.trim() });
    } else if (item && typeof item === "object") {
      const t = String((item as Record<string, unknown>).title ?? "").trim();
      if (!t) continue;
      const d = (item as Record<string, unknown>).duration_minutes;
      const n = (item as Record<string, unknown>).notes;
      out.push({
        title: t,
        duration_minutes: typeof d === "number" ? d : undefined,
        notes: typeof n === "string" ? n : undefined,
      });
    }
  }
  return out;
}

/** Put work inside a block: existing tasks move in, new ones are created there.
 *  Either way the task loses its own start_time — the block IS the time — and
 *  takes the block's day. */
async function fillSlot(
  userId: string,
  slotId: string,
  doDate: string,
  newTasks: SlotTaskInput[],
  taskIds: string[],
): Promise<{ id: string; title: string }[]> {
  const placed: { id: string; title: string }[] = [];

  if (taskIds.length) {
    const { data, error } = await admin
      .from("tasks")
      .update({ slot_id: slotId, do_date: doDate, start_time: null, status: "planned", ...completionStamp("planned", new Date().toISOString()) })
      .in("id", taskIds)
      .eq("user_id", userId)
      .select("id, title");
    if (error) throw new Error(error.message);
    for (const t of data ?? []) {
      placed.push({ id: t.id as string, title: t.title as string });
      // The task no longer holds its own block on Google — the slot does.
      await mirrorTask(t.id as string);
    }
  }

  if (newTasks.length) {
    const { data, error } = await admin
      .from("tasks")
      .insert(
        newTasks.map((t, i) => ({
          user_id: userId,
          title: t.title,
          notes: t.notes ?? "",
          status: "planned",
          do_date: doDate,
          start_time: null,
          duration_minutes: t.duration_minutes ?? DEFAULT_DURATION,
          slot_id: slotId,
          sort_order: i,
        })),
      )
      .select("id, title");
    if (error) throw new Error(error.message);
    for (const t of data ?? []) placed.push({ id: t.id as string, title: t.title as string });
  }

  return placed;
}

/**
 * Which edge function owns write-back for an event — the agent's copy of the
 * app's `eventsFunctionFor`. Google and Apple/iCloud are both writable; M365
 * and subscriptions are not, and saying so by name beats a generic failure.
 */
async function eventsFunctionForEvent(userId: string, eventId: string): Promise<string> {
  const { data } = await admin
    .from("external_events")
    .select("account_id")
    .eq("id", eventId)
    .eq("user_id", userId)
    .maybeSingle();
  const accountId = (data as { account_id?: string } | null)?.account_id;
  if (!accountId) return "google-events";
  const { data: acct } = await admin
    .from("calendar_accounts")
    .select("provider")
    .eq("id", accountId)
    .maybeSingle();
  const provider = (acct as { provider?: string } | null)?.provider;
  if (provider === "icloud") return "icloud-events";
  if (provider === "m365" || provider === "ics") {
    throw new Error(
      provider === "ics"
        ? "That's a subscribed calendar — it's read-only, so it can't be answered or changed from here."
        : "Microsoft 365 calendars are read-only in Nuvo, so this has to be done in Outlook.",
    );
  }
  return "google-events";
}

async function resolveEventId(
  userId: string,
  args: { event_id?: string; event_title?: string },
): Promise<{ id: string; title: string }> {
  if (args.event_id) {
    const { data, error } = await admin
      .from("external_events")
      .select("id, title")
      .eq("id", args.event_id)
      .eq("user_id", userId)
      .single();
    if (error || !data) throw new Error(`Event not found: ${args.event_id}`);
    return { id: data.id, title: data.title };
  }
  if (args.event_title) {
    const { data } = await admin
      .from("external_events")
      .select("id, title")
      .eq("user_id", userId)
      .ilike("title", `%${args.event_title}%`)
      .limit(5);
    if (!data?.length) throw new Error(`No event matching "${args.event_title}"`);
    if (data.length > 1) {
      throw new Error(
        `Multiple events match "${args.event_title}": ${data.map((e) => `"${e.title}" (${e.id})`).join(", ")}. Use event_id.`,
      );
    }
    return { id: data[0].id, title: data[0].title };
  }
  throw new Error("Provide event_id or event_title");
}

function eventsFnFor(provider: string): "google-events" | "icloud-events" {
  return provider === "icloud" ? "icloud-events" : "google-events";
}

/** Every writable calendar, hidden ones included and flagged. The hidden ones
 *  are here so an explicitly named calendar still resolves — never so one can
 *  be picked by default. See agent/calendars.ts. */
async function loadWritableCalendars(userId: string): Promise<WritableCal[]> {
  const [accountsRes, settingsRes] = await Promise.all([
    admin
      .from("calendar_accounts")
      .select("id, provider, email, sync_direction, calendars")
      .eq("user_id", userId),
    admin
      .from("user_settings")
      // `*` so a missing `default_calendar_id` (pre-migration 87) can't fail the
      // read and take the hidden list down with it — see context.ts.
      .select("*")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  return buildWritableCalendars(
    (accountsRes.data ?? []) as RawCalendarAccount[],
    (settingsRes.data?.hidden_calendar_ids as string[] | null) ?? [],
    (settingsRes.data?.default_calendar_account_id as string | null) ?? null,
    (settingsRes.data?.default_calendar_id as string | null | undefined) ?? null,
  );
}

/** Match a phrase against connected ACCOUNTS ("phil@frontierchurch.com", "my
 *  frontierchurch account", "gmail"), not calendar names. Returns that account's
 *  primary calendar — or, if the phrase also names one of its calendars, that
 *  one. Null when the phrase points at no account, or at more than one. */
function resolveAccountRef(cals: WritableCal[], q: string): WritableCal | null {
  const emails = [...new Set(cals.map((c) => c.accountEmail.toLowerCase()))];
  const hit = emails.filter((e) => {
    if (q.includes(e)) return true;
    const [local, domain] = e.split("@");
    const org = domain?.split(".")[0] ?? "";
    // "frontierchurch" / "phillipchan1" — the part a person actually says out
    // loud. Two chars is a false-positive machine, so require some length.
    return (
      (org.length >= 4 && new RegExp(`\\b${escapeRe(org)}\\b`).test(q)) ||
      (local.length >= 4 && new RegExp(`\\b${escapeRe(local)}\\b`).test(q))
    );
  });
  if (hit.length !== 1) return null;

  const mine = cals.filter((c) => c.accountEmail.toLowerCase() === hit[0]);
  // "the Family calendar on my iCloud account" — the account narrows it, the
  // rest picks within it.
  const residual = q.replace(hit[0], " ").replace(/\b(account|calendar|cal|my|on|the)\b/g, " ").trim();
  if (residual) {
    const named = mine.filter((c) => {
      const n = c.name.toLowerCase();
      return n === residual || n.includes(residual) || residual.includes(n);
    });
    if (named.length === 1) return named[0];
  }
  return accountPrimary(cals, mine[0].accountId) ?? null;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Fuzzy-match a user phrase ("apple family calendar", "phil@frontierchurch.com")
 *  to a writable calendar. Hidden calendars match here — naming one is the user
 *  deciding, which is exactly when a hidden calendar is a legitimate target. */
function resolveCalendarByName(cals: WritableCal[], query: string): WritableCal {
  const q = query.trim().toLowerCase();
  if (!q) throw new Error("calendar_name is required");
  if (!cals.length) throw new Error("No writable calendars connected");

  // An ACCOUNT, not a calendar — "phil@frontierchurch.com", "my frontierchurch
  // account". The user naming an account outranks any stored default: they said
  // where it goes. Resolves to that account's primary unless they also named a
  // calendar inside it.
  const byAccount = resolveAccountRef(cals, q);
  if (byAccount) return byAccount;

  const prefersApple = /\b(apple|icloud|family)\b/.test(q);
  const prefersGoogle = /\bgoogle\b/.test(q);
  // Strip provider words so "apple family calendar" still matches a cal named "Family".
  const nameQ = q
    .replace(/\b(apple|icloud|google|calendar|cal)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const score = (c: WritableCal): number => {
    const name = c.name.toLowerCase();
    let s = 0;
    if (name === q || name === nameQ) s += 100;
    else if (nameQ && (name.includes(nameQ) || nameQ.includes(name))) s += 60;
    else if (name.includes(q) || q.includes(name)) s += 40;
    else return 0;
    if (prefersApple && c.provider === "icloud") s += 25;
    if (prefersGoogle && c.provider === "google") s += 25;
    // "family" alone → prefer a calendar literally named Family on iCloud.
    if (/\bfamily\b/.test(q) && name.includes("family") && c.provider === "icloud") s += 15;
    // Two calendars answer to the same phrase and one is hidden: the one still
    // on the board is what the user meant. Breaks the tie instead of erroring.
    if (!c.hidden) s += 1;
    return s;
  };

  const ranked = cals
    .map((c) => ({ c, s: score(c) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);

  if (!ranked.length) {
    const names = cals.map((c) => `"${c.name}" (${c.provider})`).join(", ");
    throw new Error(`No calendar matching "${query}". Writable calendars: ${names}`);
  }
  if (ranked.length > 1 && ranked[0].s === ranked[1].s) {
    throw new Error(
      `Multiple calendars match "${query}": ${ranked
        .filter((x) => x.s === ranked[0].s)
        .map((x) => `"${x.c.name}" (${x.c.provider})`)
        .join(", ")}. Be more specific.`,
    );
  }
  return ranked[0].c;
}

/** Display name for a calendar_id within an account (falls back to provider). */
function providerLabel(provider: string): string {
  return provider === "icloud" ? "Apple Calendar" : "Google Calendar";
}

function calendarLabel(cals: WritableCal[], accountId: string, calendarId: string, provider: string): string {
  const hit = cals.find((c) => c.accountId === accountId && c.calendarId === calendarId);
  if (hit) return hit.name;
  return provider === "icloud" ? "Apple Calendar" : "Google Calendar";
}

type EventRow = {
  id: string;
  title: string;
  start_at: string;
  end_at: string;
  location: string | null;
  account_id: string;
  calendar_id: string;
  raw: unknown;
  calendar_accounts: { provider: string } | null;
};

/** Find an existing event with the same title whose start is within ±5 minutes.
 *  Guards against the model re-creating instead of moving. Prefer a row that
 *  is NOT already on `preferOffTarget` so a prior duplicate can still be cleaned up. */
async function findNearDuplicate(
  userId: string,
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
        (r) =>
          !(r.account_id === preferOffTarget.accountId && r.calendar_id === preferOffTarget.calendarId),
      );
      if (off) return off;
    }
    return rows[0];
  };

  const { data } = await admin
    .from("external_events")
    .select("id, title, start_at, end_at, location, account_id, calendar_id, raw, calendar_accounts(provider)")
    .eq("user_id", userId)
    .ilike("title", title)
    .gte("start_at", from)
    .lte("start_at", to)
    .limit(8);
  const exact = pick((data ?? []) as EventRow[]);
  if (exact) return exact;

  // Looser title match (partial) — slight variants of the same event.
  const { data: loose } = await admin
    .from("external_events")
    .select("id, title, start_at, end_at, location, account_id, calendar_id, raw, calendar_accounts(provider)")
    .eq("user_id", userId)
    .ilike("title", `%${title}%`)
    .gte("start_at", from)
    .lte("start_at", to)
    .limit(8);
  return pick((loose ?? []) as EventRow[]);
}

/** Move (or copy+delete across accounts) an event onto a target calendar. */
async function moveEventToTarget(
  userId: string,
  evt: EventRow,
  target: WritableCal,
  userToken?: string,
): Promise<{ result: string; action: AgentAction }> {
  const sourceProvider =
    evt.calendar_accounts?.provider ?? "google";
  if (sourceProvider !== "google" && sourceProvider !== "icloud") {
    throw new Error(`Can't move events from ${sourceProvider} — only Google and Apple calendars are writable.`);
  }

  if (target.accountId === evt.account_id && target.calendarId === evt.calendar_id) {
    return {
      result: JSON.stringify({ id: evt.id, alreadyOn: target.name, calendar: target.name }),
      action: {
        tool: "move_event",
        summary: `"${evt.title}" is already on ${target.name}`,
        verb: "moved",
        ref: { kind: "event", id: evt.id },
      },
    };
  }

  if (target.accountId === evt.account_id) {
    const ok = await invokeFn(
      eventsFnFor(sourceProvider),
      { action: "move", eventId: evt.id, calendarId: target.calendarId },
      userToken,
      userId,
    );
    if (!ok) throw new Error(`Couldn't move "${evt.title}" to ${target.name}`);
    return {
      result: JSON.stringify({ id: evt.id, calendar: target.name, provider: target.provider }),
      action: {
        tool: "move_event",
        summary: `Moved "${evt.title}" to ${target.name}`,
        verb: "moved",
        ref: { kind: "event", id: evt.id },
      },
    };
  }

  // Across accounts a move is create-here + delete-there, of ONE occurrence.
  // For a series that copied one date and punched a hole in the original —
  // refuse by name instead of quietly breaking the series in two.
  const { data: series } = await admin
    .from("external_events")
    .select("provider_event_id, recurring_event_id, raw")
    .eq("id", evt.id)
    .eq("user_id", userId)
    .maybeSingle();
  const s = series as { provider_event_id?: string; recurring_event_id?: string | null; raw?: { recurringEventId?: string } | null } | null;
  if (s && (s.recurring_event_id || s.raw?.recurringEventId || String(s.provider_event_id ?? "").includes("::"))) {
    throw new Error(
      `"${evt.title}" repeats, and a repeating event can't be moved between ${providerLabel(sourceProvider)} and ${providerLabel(target.provider)} yet — only within the same account. Say so; offer to create the series on ${target.name} and then delete the original series, as two steps the user confirms.`,
    );
  }

  const description =
    ((evt.raw as { description?: string } | null)?.description as string | undefined) ??
    undefined;
  const created = await invokeFnJson(
    eventsFnFor(target.provider),
    {
      action: "create",
      title: evt.title,
      start_at: evt.start_at,
      end_at: evt.end_at,
      accountId: target.accountId,
      calendarId: target.calendarId,
      ...(evt.location ? { location: evt.location } : {}),
      ...(description ? { description } : {}),
    },
    userToken,
    userId,
  );
  if (!created) throw new Error(`Couldn't create "${evt.title}" on ${target.name}`);
  const newId = (created.event as { id?: string } | null)?.id;

  const deleted = await invokeFn(
    eventsFnFor(sourceProvider),
    { action: "delete", eventId: evt.id, scope: "THIS", sendUpdates: "none" },
    userToken,
    userId,
  );
  if (!deleted) {
    throw new Error(
      `Created "${evt.title}" on ${target.name}, but couldn't remove the original — you may have a duplicate.`,
    );
  }

  return {
    result: JSON.stringify({
      from: sourceProvider,
      to: target.name,
      calendar: target.name,
      provider: target.provider,
      id: newId ?? null,
    }),
    action: {
      tool: "move_event",
      summary: `Moved "${evt.title}" to ${target.name}`,
      verb: "moved",
      ...(newId ? { ref: { kind: "event" as const, id: newId } } : {}),
    },
  };
}

function resolvePriority(rocks: BigRock[], args: { priority_id?: string; priority_title?: string }): BigRock {
  if (args.priority_id) {
    const r = rocks.find((x) => x.id === args.priority_id);
    if (!r) throw new Error(`Priority not found: ${args.priority_id}`);
    return r;
  }
  if (args.priority_title) {
    const q = args.priority_title.toLowerCase();
    const matches = rocks.filter((x) => x.title.toLowerCase().includes(q));
    if (matches.length === 0) throw new Error(`No priority matching "${args.priority_title}"`);
    if (matches.length > 1) {
      throw new Error(`Multiple priorities match "${args.priority_title}": ${matches.map((r) => `"${r.title}"`).join(", ")}. Use priority_id.`);
    }
    return matches[0];
  }
  throw new Error("Provide priority_id or priority_title");
}

/** The account's standing answer to "does a meeting get a video link". */
async function meetPreference(userId: string): Promise<unknown> {
  const { data } = await admin
    .from("user_settings")
    .select("auto_add_meet")
    .eq("user_id", userId)
    .maybeSingle();
  return data?.auto_add_meet;
}

type RawAttendee = { email?: string };

/** `args.recurrence` (RECURRENCE_PARAM_SCHEMA's shape, toolDefs.ts) → a
 *  RecurrenceRule, or undefined when the model didn't ask for a series.
 *  `byweekday` defaults to the anchor's own weekday, same as the calendar
 *  UI's repeat presets (`presetsFor` in _shared/recurrence.ts). */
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

/**
 * Stage an invite — resolve who, work out where and when, send nothing.
 *
 * This is the only path in the agent that may involve another human, and it
 * deliberately dead-ends in a draft. The model gets back a description it can
 * narrate; the client gets a card with the recipients named and two explicit
 * ways forward (D-046). If the model never mentions the card, the worst case is
 * a confirmation the user didn't expect — not mail they didn't authorize.
 */
async function stageInvite(
  userId: string,
  args: Record<string, unknown>,
  tz: string,
): Promise<{ result: string; invite?: InviteDraft }> {
  const tokens = (args.attendees as string[] | undefined ?? []).map((t) => String(t)).filter(Boolean);
  if (!tokens.length) throw new Error("Nobody to invite — pass attendees (names or addresses).");

  const { recipients, unresolved } = await resolveRecipients(userId, tokens);

  // Nobody resolved — a card with no recipients is a Send button over an empty
  // list. Hand the question back instead; the model asks, the user answers, and
  // we stage on the next turn.
  if (!recipients.length) {
    return {
      result: JSON.stringify({
        staged: false,
        unresolved,
        note:
          "Nothing staged — none of these names resolved to exactly one person. Ask the user: name each one and offer its candidates in a <suggestions> block, or ask for the address if there are none. Never guess.",
      }),
    };
  }

  // Adding to an event that already exists — named outright, or found sitting at
  // the time the model was about to book. "Invite Matt to Friday lunch" when
  // Friday lunch is already on the calendar is one act, not a duplicate event.
  let existing: EventRow | null = null;
  if (args.event_id || args.event_title) {
    const { id } = await resolveEventId(userId, args as { event_id?: string; event_title?: string });
    const { data } = await admin
      .from("external_events")
      .select("id, title, start_at, end_at, location, account_id, calendar_id, raw, calendar_accounts(provider)")
      .eq("id", id)
      .eq("user_id", userId)
      .single();
    existing = (data as EventRow | null) ?? null;
    if (!existing) throw new Error("Event not found");
  }

  const title = (args.title as string | undefined)?.trim();
  const startLocal = args.start_local as string | undefined;
  const endLocal = args.end_local as string | undefined;

  if (!existing && title && startLocal) {
    existing = await findNearDuplicate(userId, title, localToUtc(startLocal, tz));
  }

  const writable = await loadWritableCalendars(userId);

  if (existing) {
    const provider = existing.calendar_accounts?.provider ?? "google";
    if (!supportsGuests(provider)) {
      throw new Error(
        `"${existing.title}" is on an Apple calendar, and Apple calendars can't carry guests — Google only. Offer to move it to a Google calendar first; don't create it without them.`,
      );
    }
    const raw = (existing.raw ?? {}) as { attendees?: RawAttendee[] };
    const already = new Set((raw.attendees ?? []).map((a) => (a.email ?? "").toLowerCase()).filter(Boolean));
    const fresh = recipients.filter((r) => !already.has(r.email));
    const onIt = recipients.filter((r) => already.has(r.email));

    if (!fresh.length) {
      return {
        result: JSON.stringify({
          staged: false,
          alreadyInvited: onIt.map((r) => r.name ?? r.email),
          event: existing.title,
          unresolved,
          note: "Everyone named is already on this event. Say so — nothing was staged or sent.",
        }),
      };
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
      // Whether the invite carries a link is a fact about the event, not a
      // choice being made now — say only what's true.
      addMeet: hasConference(existing.raw as Parameters<typeof hasConference>[0], existing.location),
      ...(unresolved.length ? { unresolved } : {}),
    };

    return {
      result: JSON.stringify({
        staged: true,
        mode: "add_guests",
        event: existing.title,
        when: fmtZonedTime(existing.start_at, tz),
        recipients: fresh.map((r) => r.name ?? r.email),
        alreadyOnIt: onIt.map((r) => r.name ?? r.email),
        unresolved,
        note: inviteNote(INVITE_GUESTS_STAGED_NOTE, unresolved.length),
      }),
      invite,
    };
  }

  // New event.
  if (!title) throw new Error("title is required for a new event");
  if (!startLocal || !endLocal) throw new Error("start_local and end_local are required for a new event");

  const calendarName = (args.calendar_name as string | undefined)?.trim();
  const target = calendarName ? resolveCalendarByName(writable, calendarName) : pickDefaultCalendar(writable);
  if (!target) {
    throw new Error(
      writable.length
        ? "Every writable calendar is hidden — ask which one this should go on, then pass calendar_name."
        : "No writable calendar connected",
    );
  }
  if (!supportsGuests(target.provider)) {
    throw new Error(
      `"${target.name}" is an Apple calendar and can't carry guests — Nuvo can only invite people on a Google calendar. Ask which Google calendar to use; don't silently drop the guests.`,
    );
  }

  const addMeet =
    typeof args.add_meet === "boolean"
      ? (args.add_meet as boolean)
      : shouldAddMeet(await meetPreference(userId), recipients.length);

  const recurrenceRule = recurrenceRuleFromArgs(args, startLocal);
  const recurrence = recurrenceRule ? toGoogleRRULE(recurrenceRule, { tz }) : undefined;

  const invite: InviteDraft = {
    mode: "create",
    title,
    startAt: localToUtc(startLocal, tz),
    endAt: localToUtc(endLocal, tz),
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

  return {
    result: JSON.stringify({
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
    }),
    invite,
  };
}

export async function executeTool(
  userId: string,
  name: string,
  args: Record<string, unknown>,
  userToken?: string,
  /** The zone the CLIENT is in — every user-stated time is read in it, and every
   *  time we narrate back is written in it. Defaults to the app's home zone when
   *  an older client doesn't send one. */
  tz: string = FALLBACK_TZ,
  /** Identifies THIS turn. Cancel/decline may only be confirmed by a token
   *  minted in an earlier turn, which is what forces the round trip through the
   *  user. Defaults to a fresh id, so a caller that forgets it gets the safe
   *  behavior (propose, never execute) rather than the unsafe one. */
  turnId: string = crypto.randomUUID(),
): Promise<{ result: string; action?: AgentAction; ui?: MarqueeDirective; invite?: InviteDraft }> {
  // Before anything touches the database: does this call name what it acts on?
  // The schema can't require "id or title" portably, so the guarantee lives
  // here, where no amount of fluency gets around it. A rejection is an ordinary
  // tool error — the loop hands it back and the model retries in the same turn.
  const missingTarget = targetError(name, args);
  if (missingTarget) return { result: missingTarget };

  // Cancel/decline affect other people. Enforced, not requested — see
  // confirmDestructive.ts for why the token is turn-scoped.
  const confirmation = checkConfirmation(name, args, turnId);
  if (!confirmation.ok) return { result: confirmation.error! };

  if (isVerticalTool(name)) return executeVerticalTool(userId, name, args);

  switch (name) {
    case "create_task": {
      let title = args.title as string | undefined;
      let doDate = args.do_date as string | null | undefined;
      let startTimeRaw = args.start_time as string | null | undefined;
      let duration = args.duration_minutes as number | null | undefined;
      let priority = (args.priority as string) ?? "none";
      let labelNames = (args.label_names as string[]) ?? [];
      const notes = (args.notes as string) ?? "";

      if (args.capture) {
        const parsed = parseCapture(args.capture as string);
        title = parsed.title || (args.capture as string);
        doDate = doDate ?? parsed.doDate;
        startTimeRaw = startTimeRaw ?? parsed.startTime?.toISOString() ?? null;
        duration = duration ?? parsed.durationMinutes;
        if (parsed.priority !== "none") priority = parsed.priority;
        labelNames = [...labelNames, ...parsed.labels];
      }

      if (!title?.trim()) throw new Error("Task title is required");

      const projectId = args.project_id as string | undefined;
      let initiativeId = args.initiative_id as string | undefined;
      let domainId = args.domain_id as string | undefined;

      if (projectId) {
        const { data: proj } = await admin
          .from("projects")
          .select("domain_id, initiative_id")
          .eq("id", projectId)
          .eq("user_id", userId)
          .maybeSingle();
        if (!proj) throw new Error(`Project not found: ${projectId}`);
        initiativeId = initiativeId ?? proj.initiative_id ?? undefined;
        domainId = domainId ?? proj.domain_id ?? undefined;
      } else if (initiativeId && !domainId) {
        const { data: init } = await admin
          .from("initiatives")
          .select("domain_id")
          .eq("id", initiativeId)
          .eq("user_id", userId)
          .maybeSingle();
        if (init?.domain_id) domainId = init.domain_id;
      }


      // Convert local LA time to UTC if the LLM passed "YYYY-MM-DDTHH:MM" format.
      const startTime =
        startTimeRaw && !startTimeRaw.includes("Z") && !startTimeRaw.includes("+")
          ? localToUtc(startTimeRaw, tz)
          : (startTimeRaw ?? null);

      // A task with a scheduled date/time is always "planned" — never backlog —
      // so it surfaces in Today and the calendar regardless of parent assignment.
      // A domain tag alone is not a home (D-260) — the kernel decides.
      const status = restingTaskStatus({ do_date: doDate, project_id: projectId, initiative_id: initiativeId });
      const dur =
        startTime != null ? (duration ?? DEFAULT_DURATION) : (duration ?? null);

      const { data, error } = await admin
        .from("tasks")
        .insert({
          user_id: userId,
          title: title.trim(),
          notes,
          status,
          do_date: doDate ?? null,
          start_time: startTime ?? null,
          duration_minutes: dur,
          priority,
          project_id: projectId ?? null,
          initiative_id: initiativeId ?? null,
          domain_id: domainId ?? null,
        })
        .select("id, title")
        .single();
      if (error) throw new Error(error.message);

      const labelIds = await resolveLabelIds(userId, labelNames);
      if (labelIds.length) {
        await admin
          .from("task_labels")
          .insert(labelIds.map((label_id) => ({ task_id: data.id, label_id })));
      }

      if (startTime) await mirrorTask(data.id, tz);

      const when = startTime
        ? `scheduled for ${fmtZonedTime(startTime, tz)}`
        : doDate
          ? `planned for ${doDate}`
          : status === "backlog"
            ? "added to project backlog"
            : "added to inbox";
      return {
        result: JSON.stringify({ id: data.id, title: data.title, status, doDate, startTime }),
        action: {
          tool: name,
          summary: `Created "${data.title}" — ${when}`,
          verb: "created",
          ref: { kind: "task", id: data.id },
          // Undoing a create trashes it rather than hard-deleting: "trashed" IS
          // deleted app-wide, and it stays recoverable from the tombstone card.
          undo: { kind: "task", patch: { status: "trashed" } },
        },
      };
    }

    case "create_recurring_task": {
      let title = args.title as string | undefined;
      let parsedRule: RecurrenceRule | null = null;
      let anchorISO = args.anchor_date as string | undefined;
      let duration = args.duration_minutes as number | null | undefined;
      let priority = (args.priority as string) ?? "none";

      if (args.capture) {
        const parsed = parseCapture(args.capture as string);
        title = parsed.title || title;
        // The whole parsed rule, not just freq + interval — "every mon & thu"
        // used to keep the cadence and drop the days.
        parsedRule = parsed.recurrence;
        anchorISO = anchorISO ?? parsed.recurrenceAnchor ?? parsed.doDate ?? undefined;
        duration = duration ?? parsed.durationMinutes;
        if (parsed.priority !== "none") priority = parsed.priority;
      }

      // "Make this task recurring" adopts the row the user already has. Creating
      // a fresh series beside it would leave two copies of the same chore.
      let adopt: TaskRow | null = null;
      if (args.task_id || args.task_title) {
        adopt = await resolveTaskId(userId, args as { task_id?: string; task_title?: string });
        if (adopt.recurrence_id) {
          throw new Error(
            `"${adopt.title}" already repeats. Use update_recurring_task to change the series.`,
          );
        }
        title = title?.trim() ? title : adopt.title;
        anchorISO = anchorISO ?? (adopt.do_date as string | null) ?? undefined;
        duration = duration ?? (adopt.duration_minutes as number | null);
      }

      if (!title?.trim()) throw new Error("Task title is required");

      const today = todayIn(tz);
      anchorISO = anchorISO ?? today;
      // "The last Friday of the month" is positional rather than by-date; the
      // two are mutually exclusive (the DB enforces it) — see ruleFromArgs.
      const rule = ruleFromArgs(args, anchorISO, parsedRule);

      let projectId = (args.project_id as string | undefined) ?? (adopt?.project_id as string | undefined);
      let initiativeId: string | undefined;
      let domainId = (args.domain_id as string | undefined) ?? (adopt?.domain_id as string | undefined);

      if (projectId) {
        const { data: proj } = await admin
          .from("projects")
          .select("domain_id, initiative_id")
          .eq("id", projectId)
          .eq("user_id", userId)
          .maybeSingle();
        if (!proj) throw new Error(`Project not found: ${projectId}`);
        initiativeId = proj.initiative_id ?? undefined;
        domainId = domainId ?? proj.domain_id ?? undefined;
      }

      // A stated time wins; otherwise an adopted task keeps the clock it had.
      let timeOfDayMinutes: number | null = minutesOfLocal(args.time);
      if (args.time != null && args.time !== "" && timeOfDayMinutes == null) {
        throw new Error("time must be HH:MM (24h, the user's zone).");
      }
      const adoptStart = adopt?.start_time as string | null | undefined;
      if (timeOfDayMinutes == null && adoptStart) timeOfDayMinutes = minutesInTz(adoptStart, tz);

      const created = await createRecurringTaskSeries(userId, {
        title,
        rule,
        anchorISO,
        projectId: projectId ?? null,
        initiativeId: initiativeId ?? null,
        domainId: domainId ?? null,
        duration: duration ?? DEFAULT_DURATION,
        priority,
        adoptTaskId: adopt?.id ?? null,
        adoptHasDate: Boolean(adopt?.do_date),
        timeOfDayMinutes,
        tz,
      });

      const when = created.firstDue === today ? "today" : created.firstDue;
      const next = created.nextDue ? ` Next due ${created.nextDue}.` : "";
      return {
        result: JSON.stringify(created),
        action: {
          tool: name,
          summary: `Set up "${title.trim()}" — ${created.cadence}, first on ${when}.${next} View in Schedule → Recurring upkeep.`,
          verb: "created",
          ref: { kind: "task", id: created.id },
        },
      };
    }

    case "update_recurring_task": {
      const row = await resolveSeries(userId, args as { series_id?: string; series_title?: string; task_id?: string; task_title?: string });
      assertTaskSeries(row);
      const editKeys = ["title", "freq", "interval", "byweekday", "bysetpos", "until", "count", "duration_minutes", "priority", "project_id", "domain_id", "time"];
      if (!editKeys.some((k) => args[k] !== undefined)) {
        throw new Error("Nothing to change — pass the new cadence, time, title, duration, or where it lives.");
      }
      // "" takes the clock off (a dated to-do); "HH:MM" sets it; absent leaves it.
      let timeOfDay = row.time_of_day_minutes;
      if (args.time !== undefined) {
        if (args.time === "" || args.time === null) timeOfDay = null;
        else {
          timeOfDay = minutesOfLocal(args.time);
          if (timeOfDay == null) throw new Error("time must be HH:MM (24h, the user's zone), or \"\" to clear it.");
        }
      }

      const rule = editedRule(row, args);
      let title = typeof args.title === "string" && args.title.trim() ? args.title.trim() : row.title;
      let duration = row.duration_minutes;
      if (args.duration_minutes !== undefined) {
        const mins = Number(args.duration_minutes);
        if (!Number.isFinite(mins) || mins <= 0) throw new Error("duration_minutes must be a positive number");
        duration = Math.round(mins);
      }
      let priority = typeof args.priority === "string" ? args.priority : row.priority;
      let projectId = row.project_id;
      let domainId = row.domain_id;
      let initiativeId: string | null = null;
      if (args.project_id !== undefined) {
        const pid = String(args.project_id || "");
        if (pid) {
          const { data: proj } = await admin
            .from("projects")
            .select("initiative_id, domain_id")
            .eq("id", pid)
            .eq("user_id", userId)
            .maybeSingle();
          if (!proj) throw new Error(`Project not found: ${pid}`);
          projectId = pid;
          initiativeId = proj.initiative_id ?? null;
          if (args.domain_id === undefined) domainId = proj.domain_id ?? null;
        } else {
          projectId = null;
          initiativeId = null;
        }
      }
      if (args.domain_id !== undefined) domainId = String(args.domain_id || "") || null;
      if (projectId && initiativeId == null && args.project_id === undefined) {
        const { data: proj } = await admin
          .from("projects")
          .select("initiative_id")
          .eq("id", projectId)
          .eq("user_id", userId)
          .maybeSingle();
        initiativeId = proj?.initiative_id ?? null;
      }

      const today = todayIn(tz);
      // Same regeneration the panel does: future unpinned occurrences go, done
      // ones and per-occurrence edits stay, then the horizon is filled again.
      const cleared = await clearSeriesOccurrences(userId, row.id, today, tz);
      const { error } = await admin
        .from("recurrences")
        .update({
          freq: rule.freq,
          interval: rule.interval,
          byweekday: rule.byweekday ?? [],
          bymonthday: rule.bymonthday ?? null,
          bysetpos: rule.bysetpos ?? null,
          bymonth: rule.bymonth ?? null,
          until_date: rule.until ?? null,
          max_count: rule.count ?? null,
          title,
          duration_minutes: duration,
          time_of_day_minutes: timeOfDay,
          priority,
          project_id: projectId,
          domain_id: domainId,
        })
        .eq("id", row.id)
        .eq("user_id", userId);
      if (error) throw new Error(error.message);

      await materializeTaskOccurrences(userId, row.id, {
        title,
        rule,
        anchorISO: row.anchor_date,
        fromISO: today,
        exdates: row.exdates ?? [],
        projectId,
        initiativeId,
        domainId,
        duration,
        priority,
        timeOfDayMinutes: timeOfDay,
        tz,
      });
      const cadence = describeRule(rule, row.anchor_date);
      const nextDue = nextOccurrenceDate(rule, row.anchor_date, today, row.exdates ?? []);
      return {
        result: JSON.stringify({ id: row.id, title, cadence, nextDue, cleared }),
        action: {
          tool: name,
          summary: `Updated "${title}" — ${cadence}.${nextDue ? ` Next due ${nextDue}.` : ""} Future occurrences regenerated.`,
          verb: "updated",
          ref: { kind: "task", id: row.id },
        },
      };
    }

    case "end_recurring_task": {
      const action = String(args.action ?? "");
      const row = await resolveSeries(userId, args as { series_id?: string; series_title?: string; task_id?: string; task_title?: string });
      assertTaskSeries(row);
      const today = todayIn(tz);
      const dateOr = (fallback: string | null): string => {
        if (args.from_date == null || args.from_date === "") {
          if (fallback) return fallback;
          throw new Error("from_date is required (YYYY-MM-DD) — which occurrence?");
        }
        const s = String(args.from_date).trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error("from_date must be YYYY-MM-DD.");
        return s;
      };

      if (action === "pause") {
        const { error } = await admin
          .from("recurrences")
          .update({ active: false })
          .eq("id", row.id)
          .eq("user_id", userId);
        if (error) throw new Error(error.message);
        return {
          result: JSON.stringify({ id: row.id, action, active: false }),
          action: {
            tool: name,
            summary: `Paused "${row.title}". What's already on the calendar stays; it won't generate new ones.`,
            verb: "updated",
            ref: { kind: "task", id: row.id },
          },
        };
      }

      if (action === "stop") {
        const from = dateOr(today);
        const cleared = await clearSeriesOccurrences(userId, row.id, addDaysISO(from, 1), tz);
        await detachSeriesTasks(userId, row.id);
        const { error } = await admin
          .from("recurrences")
          .update({ active: false })
          .eq("id", row.id)
          .eq("user_id", userId);
        if (error) throw new Error(error.message);
        return {
          result: JSON.stringify({ id: row.id, action, from, cleared }),
          action: {
            tool: name,
            summary: `Stopped "${row.title}" repeating after ${from}. Earlier ones are ordinary tasks now.`,
            verb: "updated",
            ref: { kind: "task", id: row.id },
          },
        };
      }

      if (action === "delete") {
        const cleared = await clearSeriesOccurrences(userId, row.id, "1900-01-01", tz, { includeOverridden: true });
        await detachSeriesTasks(userId, row.id);
        const { error } = await admin.from("recurrences").delete().eq("id", row.id).eq("user_id", userId);
        if (error) throw new Error(error.message);
        return {
          result: JSON.stringify({ id: row.id, action, cleared }),
          action: {
            tool: name,
            summary: `Deleted the "${row.title}" series. Done occurrences stay as ordinary tasks.`,
            verb: "deleted",
            ref: { kind: "task", id: row.id },
          },
        };
      }

      if (action === "skip") {
        const from = dateOr(null);
        const ex = new Set(row.exdates ?? []);
        ex.add(from);
        const { error } = await admin
          .from("recurrences")
          .update({ exdates: [...ex] })
          .eq("id", row.id)
          .eq("user_id", userId);
        if (error) throw new Error(error.message);
        const { data: occ, error: occErr } = await admin
          .from("tasks")
          .select("id")
          .eq("user_id", userId)
          .eq("recurrence_id", row.id)
          .eq("recurrence_date", from)
          .neq("status", "trashed");
        if (occErr) throw new Error(occErr.message);
        const ids = (occ ?? []).map((t) => t.id as string);
        if (ids.length) {
          const { error: upErr } = await admin
            .from("tasks")
            .update({ status: "trashed", recurrence_id: null, recurrence_date: null })
            .in("id", ids)
            .eq("user_id", userId);
          if (upErr) throw new Error(upErr.message);
          await Promise.all(ids.map((id) => mirrorTask(id, tz)));
        }
        return {
          result: JSON.stringify({ id: row.id, action, from }),
          action: {
            tool: name,
            summary: `Skipped ${from} of "${row.title}". The series continues.`,
            verb: "deleted",
            ref: { kind: "task", id: row.id },
          },
        };
      }

      if (action === "following") {
        const from = dateOr(null);
        const cleared = await truncateSeries(userId, row, from, tz);
        return {
          result: JSON.stringify({ id: row.id, action, from, cleared }),
          action: {
            tool: name,
            summary: `Deleted "${row.title}" from ${from} on. Earlier ones stay.`,
            verb: "deleted",
            ref: { kind: "task", id: row.id },
          },
        };
      }

      throw new Error(`Unknown action "${action}". Use pause, stop, delete, skip, or following.`);
    }

    // ── Slot series ────────────────────────────────────────────────────────
    case "create_recurring_slot": {
      const today = todayIn(tz);
      let title = typeof args.title === "string" ? args.title.trim() : "";
      let duration = args.duration_minutes != null ? Math.round(Number(args.duration_minutes)) : null;
      if (duration != null && (!Number.isFinite(duration) || duration <= 0)) {
        throw new Error("duration_minutes must be a positive number");
      }
      let projectId = (args.project_id as string | undefined) || null;
      let domainId = (args.domain_id as string | undefined) || null;
      const startLocal = typeof args.start_local === "string" ? args.start_local.trim() : "";
      const startDate = /^\d{4}-\d{2}-\d{2}/.test(startLocal) ? startLocal.slice(0, 10) : null;
      let timeOfDay = minutesOfLocal(startLocal);

      let rule: RecurrenceRule;
      let anchorISO: string;
      let fromISO: string;
      let adoptSlot: SlotRow | null = null;
      let source: SeriesRow | null = null;
      let replaced: { title: string; cleared: number } | null = null;

      if (args.from_series_id || args.from_series_title) {
        // Turning a repeating TASK into a repeating BLOCK — the request that
        // started this. Same rule, same clock, same filing, unless overridden;
        // the task series hands over at the cut-over date, so the week never
        // shows both.
        source = await resolveSeries(userId, {
          series_id: args.from_series_id as string | undefined,
          series_title: args.from_series_title as string | undefined,
        });
        if (source.kind !== "task") throw new Error(`"${source.title}" already repeats as a block — edit it with update_recurring_slot.`);
        title = title || source.title;
        duration = duration ?? source.duration_minutes;
        timeOfDay = timeOfDay ?? source.time_of_day_minutes;
        if (timeOfDay == null) {
          throw new Error(`"${source.title}" has no time of day, and a block needs one. Ask what time, then pass start_local.`);
        }
        projectId = projectId ?? source.project_id;
        domainId = domainId ?? source.domain_id;
        anchorISO = source.anchor_date;
        rule = editedRule(source, args);
        fromISO = startDate && startDate > today ? startDate : today;
      } else if (args.slot_id || args.slot_title) {
        // "Make this block repeat" adopts the block, with whatever is in it.
        adoptSlot = await resolveSlot(userId, args as { slot_id?: string; slot_title?: string; date?: string }, tz);
        if (adoptSlot.recurrence_id) {
          throw new Error(`"${adoptSlot.title}" already repeats. Use update_recurring_slot to change the series.`);
        }
        title = title || adoptSlot.title;
        duration = duration ?? adoptSlot.duration_minutes;
        timeOfDay = timeOfDay ?? minutesInTz(adoptSlot.start_time, tz);
        projectId = projectId ?? adoptSlot.project_id;
        domainId = domainId ?? adoptSlot.domain_id;
        anchorISO = adoptSlot.do_date;
        fromISO = anchorISO;
        rule = ruleFromArgs(args, anchorISO);
      } else {
        if (!title) throw new Error("A repeating block needs a title — name the through-line of the work it holds.");
        if (!startDate || timeOfDay == null) {
          throw new Error("start_local is required: the FIRST occurrence, 'YYYY-MM-DDTHH:MM' in the user's zone.");
        }
        anchorISO = startDate;
        fromISO = anchorISO;
        rule = ruleFromArgs(args, anchorISO);
      }
      duration = duration ?? 60;

      const { data: rec, error: recErr } = await admin
        .from("recurrences")
        .insert({
          user_id: userId,
          kind: "slot",
          freq: rule.freq,
          interval: rule.interval,
          byweekday: rule.byweekday ?? [],
          bymonthday: rule.bymonthday ?? null,
          bysetpos: rule.bysetpos ?? null,
          bymonth: rule.bymonth ?? null,
          anchor_date: anchorISO,
          until_date: rule.until ?? null,
          max_count: rule.count ?? null,
          // Dates already skipped on the task series stay skipped.
          exdates: source?.exdates ?? [],
          title,
          duration_minutes: duration,
          time_of_day_minutes: timeOfDay,
          project_id: projectId,
          domain_id: domainId,
        })
        .select("id")
        .single();
      if (recErr) throw new Error(recErr.message);

      // Link the adopted block before materialising, or its date looks
      // missing and a twin lands beside it.
      if (adoptSlot) {
        const { error } = await admin
          .from("slots")
          .update({ recurrence_id: rec.id, recurrence_date: adoptSlot.do_date })
          .eq("id", adoptSlot.id)
          .eq("user_id", userId);
        if (error) throw new Error(error.message);
      }

      const occurrences = await materializeSlotOccurrences(userId, rec.id, {
        title,
        rule,
        anchorISO,
        fromISO,
        exdates: source?.exdates ?? [],
        projectId,
        domainId,
        duration,
        timeOfDayMinutes: timeOfDay!,
        tz,
      });
      // Retire the task series only once the block series exists: a failure
      // in between leaves both on the calendar (visible, fixable), never neither.
      if (source) replaced = { title: source.title, cleared: await truncateSeries(userId, source, fromISO, tz) };

      const cadence = describeRule(rule, anchorISO);
      const first = occurrences[0];
      const clock = first ? fmtTimeRange(
        occurrenceStart(first.date, timeOfDay, tz)!,
        new Date(new Date(occurrenceStart(first.date, timeOfDay, tz)!).getTime() + duration * 60_000).toISOString(),
        tz,
      ) : "";
      const handover = replaced
        ? ` It replaces the repeating task "${replaced.title}" from ${fromISO} on${replaced.cleared ? ` (${replaced.cleared} upcoming task occurrence${replaced.cleared === 1 ? "" : "s"} removed)` : ""}.`
        : "";
      return {
        result: JSON.stringify({
          seriesId: rec.id,
          title,
          cadence,
          time: clock,
          durationMinutes: duration,
          // Each one is an ordinary block — add_to_slot takes these ids.
          occurrences: occurrenceList(occurrences),
          replacedTaskSeries: replaced ? { title: replaced.title, from: fromISO, removedOccurrences: replaced.cleared } : undefined,
        }),
        action: {
          tool: name,
          summary: `Holding "${title}" — ${cadence}${clock ? `, ${clock}` : ""}${first ? `, from ${first.date}` : ""}.${handover}`,
          verb: "slotted",
          ...(first ? { ref: { kind: "slot" as const, id: first.id } } : {}),
        },
      };
    }

    case "update_recurring_slot": {
      const row = await resolveSlotSeries(userId, args as { series_id?: string; series_title?: string; slot_id?: string; slot_title?: string });
      const editKeys = ["title", "freq", "interval", "byweekday", "bysetpos", "until", "count", "duration_minutes", "time", "project_id", "domain_id"];
      if (!editKeys.some((k) => args[k] !== undefined)) {
        throw new Error("Nothing to change — pass the new cadence, time, length, title, or what it's for.");
      }
      const rule = editedRule(row, args);
      const title = typeof args.title === "string" && args.title.trim() ? args.title.trim() : row.title;
      let duration = row.duration_minutes;
      if (args.duration_minutes !== undefined) {
        const mins = Number(args.duration_minutes);
        if (!Number.isFinite(mins) || mins <= 0) throw new Error("duration_minutes must be a positive number");
        duration = Math.round(mins);
      }
      let timeOfDay = row.time_of_day_minutes ?? 9 * 60;
      if (args.time !== undefined) {
        const t = minutesOfLocal(args.time);
        if (t == null) throw new Error("time must be HH:MM (24h, the user's zone) — a block always has a clock.");
        timeOfDay = t;
      }
      const projectId = args.project_id !== undefined ? String(args.project_id || "") || null : row.project_id;
      const domainId = args.domain_id !== undefined ? String(args.domain_id || "") || null : row.domain_id;

      const { error } = await admin
        .from("recurrences")
        .update({
          freq: rule.freq,
          interval: rule.interval,
          byweekday: rule.byweekday ?? [],
          bymonthday: rule.bymonthday ?? null,
          bysetpos: rule.bysetpos ?? null,
          bymonth: rule.bymonth ?? null,
          until_date: rule.until ?? null,
          max_count: rule.count ?? null,
          title,
          duration_minutes: duration,
          time_of_day_minutes: timeOfDay,
          project_id: projectId,
          domain_id: domainId,
        })
        .eq("id", row.id)
        .eq("user_id", userId);
      if (error) throw new Error(error.message);

      // Unlike a task series, a block series holds work. Regenerating every
      // future occurrence (what the panel does) would spill the tasks already
      // put in next Thursday back onto the day. So an occurrence the new rule
      // still lands on is edited IN PLACE, keeping its contents; only dates the
      // rule gave up are removed. Per-occurrence edits stay pinned.
      const today = todayIn(tz);
      const { data: future, error: futErr } = await admin
        .from("slots")
        .select("id, do_date, recurrence_id, recurrence_overridden, google_event_id")
        .eq("user_id", userId)
        .eq("recurrence_id", row.id)
        .gte("do_date", today);
      if (futErr) throw new Error(futErr.message);
      // Out to the furthest occurrence that exists, not just this horizon — a
      // device that topped up yesterday may already hold one a day further.
      const lastHeld = (future ?? []).reduce((m, s) => ((s.do_date as string) > m ? (s.do_date as string) : m), today);
      const horizonEnd = addDaysISO(today, HORIZON_DAYS);
      const keepDates = new Set(
        expandRule(rule, row.anchor_date, today, lastHeld > horizonEnd ? lastHeld : horizonEnd, row.exdates ?? []),
      );
      const open = (future ?? []).filter((s) => !s.recurrence_overridden);
      const dropped = open.filter((s) => !keepDates.has(s.do_date as string));
      const kept = open.filter((s) => keepDates.has(s.do_date as string));
      const released = dropped.length ? await deleteSlotRows(userId, dropped) : 0;
      for (const s of kept) {
        const { error: upErr } = await admin
          .from("slots")
          .update({
            title,
            start_time: occurrenceStart(s.do_date as string, timeOfDay, tz),
            duration_minutes: duration,
            project_id: projectId,
            domain_id: domainId,
          })
          .eq("id", s.id)
          .eq("user_id", userId);
        if (upErr) throw new Error(upErr.message);
        if (s.google_event_id) await invokeFn("slot-mirror", { slotId: s.id });
      }

      const occurrences = await materializeSlotOccurrences(userId, row.id, {
        title,
        rule,
        anchorISO: row.anchor_date,
        fromISO: today,
        exdates: row.exdates ?? [],
        projectId,
        domainId,
        duration,
        timeOfDayMinutes: timeOfDay,
        tz,
      });
      const cadence = describeRule(rule, row.anchor_date);
      const spilled = released
        ? ` ${released} task${released === 1 ? "" : "s"} sat in dates it no longer covers — kept on those days, un-blocked.`
        : "";
      return {
        result: JSON.stringify({
          seriesId: row.id,
          title,
          cadence,
          durationMinutes: duration,
          occurrences: occurrenceList(occurrences),
          removedOccurrences: dropped.length,
          releasedTasks: released,
        }),
        action: {
          tool: name,
          summary: `Updated "${title}" — ${cadence}.${spilled}`,
          verb: "updated",
          ...(occurrences[0] ? { ref: { kind: "slot" as const, id: occurrences[0].id } } : {}),
        },
      };
    }

    case "end_recurring_slot": {
      const action = String(args.action ?? "");
      const row = await resolveSlotSeries(userId, args as { series_id?: string; series_title?: string; slot_id?: string; slot_title?: string });
      const today = todayIn(tz);
      const dateOr = (fallback: string | null): string => {
        if (args.from_date == null || args.from_date === "") {
          if (fallback) return fallback;
          throw new Error("from_date is required (YYYY-MM-DD) — which occurrence?");
        }
        const s = String(args.from_date).trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error("from_date must be YYYY-MM-DD.");
        return s;
      };
      const kept = (n: number) => n ? ` ${n} task${n === 1 ? "" : "s"} inside stay on their day, un-blocked.` : "";
      const done = (summary: string, extra: Record<string, unknown>, verb: AgentVerb = "deleted") => ({
        result: JSON.stringify({ seriesId: row.id, action, ...extra }),
        action: { tool: name, summary, verb },
      });

      if (action === "pause") {
        const { error } = await admin.from("recurrences").update({ active: false }).eq("id", row.id).eq("user_id", userId);
        if (error) throw new Error(error.message);
        return done(`Paused "${row.title}". The slots already on the calendar stay; no new ones.`, { active: false }, "updated");
      }
      if (action === "stop") {
        const from = dateOr(today);
        const { removed, releasedTasks } = await clearSlotSeriesOccurrences(userId, row.id, addDaysISO(from, 1));
        await detachSeriesSlots(userId, row.id);
        const { error } = await admin.from("recurrences").update({ active: false }).eq("id", row.id).eq("user_id", userId);
        if (error) throw new Error(error.message);
        return done(`Stopped "${row.title}" repeating after ${from}; earlier ones stay as ordinary slots.${kept(releasedTasks)}`, { from, removed, releasedTasks }, "updated");
      }
      if (action === "delete") {
        const { removed, releasedTasks } = await clearSlotSeriesOccurrences(userId, row.id, "1900-01-01", { includeOverridden: true });
        const { error } = await admin.from("recurrences").delete().eq("id", row.id).eq("user_id", userId);
        if (error) throw new Error(error.message);
        return done(`Deleted the "${row.title}" series and its ${removed} slot${removed === 1 ? "" : "s"}.${kept(releasedTasks)}`, { removed, releasedTasks });
      }
      if (action === "skip") {
        const from = dateOr(null);
        const ex = new Set(row.exdates ?? []);
        ex.add(from);
        const { error } = await admin.from("recurrences").update({ exdates: [...ex] }).eq("id", row.id).eq("user_id", userId);
        if (error) throw new Error(error.message);
        const { data: occ, error: occErr } = await admin
          .from("slots")
          .select("id, google_event_id")
          .eq("user_id", userId)
          .eq("recurrence_id", row.id)
          .eq("recurrence_date", from);
        if (occErr) throw new Error(occErr.message);
        const releasedTasks = occ?.length ? await deleteSlotRows(userId, occ) : 0;
        return done(`Skipped ${from} of "${row.title}". The series continues.${kept(releasedTasks)}`, { from, releasedTasks });
      }
      if (action === "following") {
        const from = dateOr(null);
        const removed = await truncateSeries(userId, row, from, tz);
        return done(`Deleted "${row.title}" from ${from} on. Earlier ones stay.`, { from, removed });
      }
      throw new Error(`Unknown action "${action}". Use pause, stop, delete, skip, or following.`);
    }

    case "plan_task": {
      const before = await resolveTaskId(userId, args as { task_id?: string; task_title?: string });
      const { id, title } = before;
      const doDate = args.do_date as string;
      const { error } = await admin
        .from("tasks")
        .update({ status: "planned", do_date: doDate, start_time: null, ...completionStamp("planned", new Date().toISOString()) })
        .eq("id", id);
      if (error) throw new Error(error.message);
      await mirrorTask(id, tz);
      return {
        result: JSON.stringify({ id, doDate }),
        action: {
          tool: name,
          summary: `Planned "${title}" for ${doDate}`,
          verb: "slotted",
          ref: { kind: "task", id },
          undo: undoTask(before, "status", "do_date", "start_time", "completed_at"),
        },
      };
    }

    case "schedule_task": {
      const before = await resolveTaskId(userId, args as { task_id?: string; task_title?: string });
      const { id, title } = before;
      const startTimeRaw = args.start_time as string;
      const startTime =
        startTimeRaw && !startTimeRaw.includes("Z") && !startTimeRaw.includes("+")
          ? localToUtc(startTimeRaw, tz)
          : startTimeRaw;
      const duration = (args.duration_minutes as number) ?? DEFAULT_DURATION;
      const doDate = dateInTz(startTime, tz);
      const { error } = await admin
        .from("tasks")
        .update({
          status: "planned",
          do_date: doDate,
          start_time: startTime,
          duration_minutes: duration,
          ...completionStamp("planned", new Date().toISOString()),
        })
        .eq("id", id);
      if (error) throw new Error(error.message);
      await mirrorTask(id, tz);
      return {
        result: JSON.stringify({ id, startTime, duration }),
        action: {
          tool: name,
          summary: `Scheduled "${title}" for ${fmtZonedTime(startTime, tz)} (${duration}m)`,
          verb: "slotted",
          ref: { kind: "task", id },
          undo: undoTask(before, "status", "do_date", "start_time", "duration_minutes", "completed_at"),
        },
      };
    }

    // ── Slots: one block of time that owns several tasks ────────────────────
    // The act the chat was missing. Asked for "a 9am slot where I'll do X, Y
    // and Z" it had no way to say yes, so it fanned the three out into three
    // consecutive hour blocks — inventing an order the user never gave and
    // filling a morning that was supposed to be one held block.

    case "create_slot": {
      const title = String(args.title ?? "").trim();
      if (!title) throw new Error("A slot needs a title — name the through-line of the work inside it");
      const startLocal = String(args.start_local ?? "");
      if (!startLocal) throw new Error("start_local is required (YYYY-MM-DDTHH:MM in the user's zone)");
      const startTime = startLocal.includes("Z") || startLocal.includes("+")
        ? startLocal
        : localToUtc(startLocal, tz);

      const newTasks = normalizeSlotTasks(args.tasks);
      const taskIds = (args.task_ids as string[] | undefined)?.filter(Boolean) ?? [];

      // Size the block to what's in it when the model didn't say — a stated
      // length always wins, but "9am, three things" is not a 30-minute block.
      const duration = (args.duration_minutes as number | undefined) ?? sizeSlotToCount(newTasks.length + taskIds.length);

      const doDate = dateInTz(startTime, tz);
      const { data: slot, error } = await admin
        .from("slots")
        .insert({
          user_id: userId,
          title,
          do_date: doDate,
          start_time: startTime,
          duration_minutes: duration,
          project_id: (args.project_id as string) ?? null,
          domain_id: (args.domain_id as string) ?? null,
        })
        .select("id, title")
        .single();
      if (error) throw new Error(error.message);

      const placed = await fillSlot(userId, slot.id, doDate, newTasks, taskIds);

      // The block itself is what shows on Google — its children are unblocked,
      // so mirroring them individually would double-book the same hour.
      await invokeFn("slot-mirror", { slotId: slot.id });

      return {
        result: JSON.stringify({
          id: slot.id,
          title: slot.title,
          startTime,
          durationMinutes: duration,
          tasks: placed.map((t) => ({ id: t.id, title: t.title })),
        }),
        action: {
          tool: name,
          summary: `Held "${slot.title}" — ${fmtZonedTime(startTime, tz)} (${duration}m), ${placed.length} inside`,
          verb: "slotted",
          ref: { kind: "slot", id: slot.id },
          undo: { kind: "slot-delete", id: slot.id, childIds: placed.map((t) => t.id) },
        },
      };
    }

    case "add_to_slot": {
      const slot = await resolveSlot(userId, args as { slot_id?: string; slot_title?: string; date?: string }, tz);
      const newTasks = normalizeSlotTasks(args.tasks);
      const taskIds = (args.task_ids as string[] | undefined)?.filter(Boolean) ?? [];
      if (!newTasks.length && !taskIds.length) throw new Error("Nothing to add — pass tasks or task_ids");

      const placed = await fillSlot(userId, slot.id, slot.do_date, newTasks, taskIds);
      return {
        result: JSON.stringify({ id: slot.id, added: placed.map((t) => ({ id: t.id, title: t.title })) }),
        action: {
          tool: name,
          summary: `Added ${placed.length === 1 ? `"${placed[0].title}"` : `${placed.length} items`} to "${slot.title}"`,
          verb: "slotted",
          ref: { kind: "slot", id: slot.id },
        },
      };
    }

    case "reschedule_slot": {
      const slot = await resolveSlot(userId, args as { slot_id?: string; slot_title?: string; date?: string }, tz);
      const startLocalRaw = args.start_local as string | undefined;
      const patch: Record<string, unknown> = {};
      if (startLocalRaw) {
        const startTime = startLocalRaw.includes("Z") || startLocalRaw.includes("+")
          ? startLocalRaw
          : localToUtc(startLocalRaw, tz);
        patch.start_time = startTime;
        patch.do_date = dateInTz(startTime, tz);
      }
      if (args.duration_minutes != null) patch.duration_minutes = args.duration_minutes;
      if (!Object.keys(patch).length) throw new Error("Nothing to change — pass start_local or duration_minutes");
      // One occurrence of a repeating block, moved on its own: pin it, as the
      // grid does, so a later edit to the whole series leaves it where it is.
      if (slot.recurrence_id) patch.recurrence_overridden = true;

      const { error } = await admin.from("slots").update(patch).eq("id", slot.id).eq("user_id", userId);
      if (error) throw new Error(error.message);

      // The block moved, so its children's day moves with it — they carry no
      // time of their own, but they do carry a date.
      if (patch.do_date) {
        await admin.from("tasks").update({ do_date: patch.do_date }).eq("slot_id", slot.id).eq("user_id", userId);
      }
      await invokeFn("slot-mirror", { slotId: slot.id });

      const when = patch.start_time ? fmtZonedTime(patch.start_time as string, tz) : "same time";
      return {
        result: JSON.stringify({ id: slot.id, ...patch }),
        action: {
          tool: name,
          summary: `Moved "${slot.title}" to ${when}`,
          verb: "moved",
          ref: { kind: "slot", id: slot.id },
          undo: {
            kind: "slot",
            patch: { start_time: slot.start_time, do_date: slot.do_date, duration_minutes: slot.duration_minutes },
          },
        },
      };
    }

    case "delete_slot": {
      const slot = await resolveSlot(userId, args as { slot_id?: string; slot_title?: string; date?: string }, tz);
      const { data: children } = await admin
        .from("tasks")
        .select("id")
        .eq("slot_id", slot.id)
        .eq("user_id", userId);
      // The tasks are not the block. Releasing the time keeps the work on the
      // day, un-blocked — the same thing dropping the slot does in the UI.
      const { error } = await admin.from("slots").delete().eq("id", slot.id).eq("user_id", userId);
      if (error) throw new Error(error.message);
      await invokeFn("slot-mirror", { slotId: slot.id, deleted: true, googleEventId: slot.google_event_id });
      // One occurrence of a repeating block: record the skip on the series, or
      // the next top-up sees the date missing and puts the block straight back.
      if (slot.recurrence_id && slot.recurrence_date) {
        const { data: rec } = await admin
          .from("recurrences")
          .select("exdates")
          .eq("id", slot.recurrence_id)
          .eq("user_id", userId)
          .maybeSingle();
        if (rec) {
          const ex = new Set((rec.exdates as string[] | null) ?? []);
          ex.add(slot.recurrence_date);
          await admin.from("recurrences").update({ exdates: [...ex] }).eq("id", slot.recurrence_id).eq("user_id", userId);
        }
      }

      const kept = (children ?? []).length;
      return {
        result: JSON.stringify({ id: slot.id, releasedTasks: kept }),
        action: {
          tool: name,
          summary: kept
            ? `Released "${slot.title}" — ${kept} item${kept === 1 ? "" : "s"} kept on the day, un-blocked`
            : `Released "${slot.title}"`,
          verb: "unslotted",
        },
      };
    }

    case "unschedule_task": {
      const before = await resolveTaskId(userId, args as { task_id?: string; task_title?: string });
      const { id, title } = before;
      const { error } = await admin.from("tasks").update({ start_time: null }).eq("id", id);
      if (error) throw new Error(error.message);
      await mirrorTask(id, tz);
      return {
        result: JSON.stringify({ id }),
        action: {
          tool: name,
          summary: `Unscheduled "${title}" from calendar`,
          verb: "unslotted",
          ref: { kind: "task", id },
          undo: undoTask(before, "start_time"),
        },
      };
    }

    case "reschedule_task": {
      const before = await resolveTaskId(userId, args as { task_id?: string; task_title?: string });
      const { id, title } = before;
      const startTimeRaw = args.start_time as string;
      const startTime =
        startTimeRaw && !startTimeRaw.includes("Z") && !startTimeRaw.includes("+")
          ? localToUtc(startTimeRaw, tz)
          : startTimeRaw;
      const patch: Record<string, unknown> = {
        do_date: dateInTz(startTime, tz),
        start_time: startTime,
      };
      if (args.duration_minutes != null) patch.duration_minutes = args.duration_minutes;
      const { error } = await admin.from("tasks").update(patch).eq("id", id);
      if (error) throw new Error(error.message);
      await mirrorTask(id, tz);
      return {
        result: JSON.stringify({ id, ...patch }),
        action: {
          tool: name,
          summary: `Rescheduled "${title}" to ${fmtZonedTime(startTime, tz)}`,
          verb: "moved",
          ref: { kind: "task", id },
          undo: undoTask(before, "do_date", "start_time", "duration_minutes"),
        },
      };
    }

    case "complete_task": {
      const before = await resolveTaskId(userId, args as { task_id?: string; task_title?: string });
      const { id, title } = before;
      const { error } = await admin
        .from("tasks")
        .update({ status: "done", ...completionStamp("done", new Date().toISOString()) })
        .eq("id", id);
      if (error) throw new Error(error.message);
      await mirrorTask(id, tz);
      return {
        result: JSON.stringify({ id }),
        action: {
          tool: name,
          summary: `Completed "${title}"`,
          verb: "done",
          ref: { kind: "task", id },
          undo: undoTask(before, "status", "completed_at"),
        },
      };
    }

    case "trash_task": {
      const before = await resolveTaskId(userId, args as { task_id?: string; task_title?: string });
      const { id, title } = before;
      const { error } = await admin.from("tasks").update({ status: "trashed" }).eq("id", id);
      if (error) throw new Error(error.message);
      await mirrorTask(id, tz);
      return {
        result: JSON.stringify({ id }),
        action: {
          tool: name,
          summary: `Trashed "${title}"`,
          verb: "trashed",
          ref: { kind: "task", id },
          undo: undoTask(before, "status"),
        },
      };
    }

    case "move_to_inbox": {
      const before = await resolveTaskId(userId, args as { task_id?: string; task_title?: string });
      const { id, title } = before;
      const { error } = await admin
        .from("tasks")
        .update({ status: "inbox", do_date: null, start_time: null, ...completionStamp("inbox", new Date().toISOString()) })
        .eq("id", id);
      if (error) throw new Error(error.message);
      await mirrorTask(id, tz);
      return {
        result: JSON.stringify({ id }),
        action: {
          tool: name,
          summary: `Moved "${title}" to inbox`,
          verb: "moved",
          ref: { kind: "task", id },
          undo: undoTask(before, "status", "do_date", "start_time", "completed_at"),
        },
      };
    }

    case "update_task": {
      const before = await resolveTaskId(userId, args as { task_id?: string; task_title?: string });
      const { id, title } = before;
      const patch: Record<string, unknown> = {};
      if (args.title) patch.title = args.title;
      if (args.notes !== undefined) patch.notes = args.notes;
      if (args.priority) patch.priority = args.priority;
      if (args.deadline !== undefined) patch.deadline = args.deadline || null;
      if (args.duration_minutes !== undefined) {
        const mins = Number(args.duration_minutes);
        if (!Number.isFinite(mins) || mins <= 0) throw new Error("duration_minutes must be a positive number");
        patch.duration_minutes = Math.round(mins);
      }
      if (args.energy !== undefined) patch.energy = args.energy || null;
      // Filing carries the whole chain. Setting project_id and leaving the
      // initiative/domain stale is the exact shape of D-088 — four projects'
      // hours credited to the wrong domains because a denormalized copy went
      // stale — so the parent's values are read and written together.
      if (args.project_id !== undefined) {
        const pid = String(args.project_id || "");
        if (pid) {
          const { data: proj } = await admin
            .from("projects")
            .select("initiative_id, domain_id")
            .eq("id", pid)
            .eq("user_id", userId)
            .maybeSingle();
          if (!proj) throw new Error(`Project not found: ${pid}`);
          patch.project_id = pid;
          patch.initiative_id = proj.initiative_id ?? null;
          patch.domain_id = proj.domain_id ?? null;
        } else {
          patch.project_id = null;
          patch.initiative_id = null;
        }
      } else if (args.domain_id !== undefined) {
        patch.domain_id = String(args.domain_id || "") || null;
      }
      if (!Object.keys(patch).length) throw new Error("No fields to update");
      const { error } = await admin.from("tasks").update(patch).eq("id", id);
      if (error) throw new Error(error.message);
      if (Object.keys(patch).some((k) => MIRROR_FIELDS.has(k))) await mirrorTask(id, tz);
      return {
        result: JSON.stringify({ id, patch }),
        action: {
          tool: name,
          summary: `Updated "${title}"`,
          verb: "updated",
          ref: { kind: "task", id },
          undo: undoTask(before, ...Object.keys(patch)),
        },
      };
    }

    case "find_contact": {
      const query = ((args.query as string | undefined) ?? "").trim();
      const candidates = await searchContacts(userId, query);
      return {
        result: JSON.stringify({
          query,
          candidates: candidates.slice(0, 8).map((c) => ({
            email: c.email,
            name: c.displayName,
            // Where we know them from — an address book is a stronger claim than
            // "turned up on an event", and the user is entitled to that
            // distinction before mail goes out in their name.
            sources: c.sources,
            metCount: c.freq,
          })),
          note: candidates.length
            ? "Read-only. To invite any of them, call propose_invite — you cannot send mail yourself."
            : "No match in their address books. Ask for the address; never guess one.",
        }),
      };
    }

    case "propose_invite":
      return await stageInvite(userId, args, tz);

    case "create_calendar_event": {
      const title = (args.title as string)?.trim();
      const attendees = (args.attendees as string[] | undefined) ?? [];
      // Guests make this an outbound-mail act, and this tool has no consent
      // step. Rather than fail the turn, hand it to the staging path — the user
      // sees the same card either way, and there is no wording the model can
      // choose that emails someone straight from a create call.
      if (attendees.length) {
        return await stageInvite(userId, { ...args, attendees }, tz);
      }
      if (!title) throw new Error("title is required");

      const startLocal = args.start_local as string;
      const endLocal = args.end_local as string;
      if (!startLocal || !endLocal) throw new Error("start_local and end_local are required");

      const start_at = localToUtc(startLocal, tz);
      const end_at = localToUtc(endLocal, tz);
      const location = (args.location as string | undefined)?.trim() || undefined;

      const writable = await loadWritableCalendars(userId);
      let target: WritableCal | null = null;
      const calendarName = (args.calendar_name as string | undefined)?.trim();
      if (calendarName) {
        target = resolveCalendarByName(writable, calendarName);
      } else {
        // Unnamed → the user's default. Never a hidden calendar, never "first
        // row wins": that's how "Call with Tiffany Souers" landed on Women's.
        target = pickDefaultCalendar(writable);
      }

      // Safety net: the model often re-creates instead of moving. If the same
      // title already sits at this time, relocate (or no-op) instead of duplicating.
      const existing = await findNearDuplicate(userId, title, start_at, target);
      if (existing) {
        if (target) {
          return moveEventToTarget(userId, existing, target, userToken);
        }
        const provider = existing.calendar_accounts?.provider ?? "google";
        const where = calendarLabel(writable, existing.account_id, existing.calendar_id, provider);
        return {
          result: JSON.stringify({
            alreadyExists: true,
            id: existing.id,
            calendar: where,
            title: existing.title,
          }),
          action: {
            tool: name,
            summary: `"${existing.title}" is already on ${where}`,
            verb: "moved",
            ref: { kind: "event", id: existing.id },
          },
        };
      }

      if (!target) {
        throw new Error(
          writable.length
            ? "Every writable calendar is hidden — ask which one this should go on, then pass calendar_name."
            : "No writable calendar connected",
        );
      }

      const provider = target.provider;
      const fn = eventsFnFor(provider);
      // Both write-back providers accept RRULE lines on create (Google expands
      // the series natively; icloud-events writes them into the VEVENT) — same
      // shape the calendar UI's repeat picker sends via toGoogleRRULE.
      const recurrenceRule = recurrenceRuleFromArgs(args, startLocal);
      const recurrence = recurrenceRule ? toGoogleRRULE(recurrenceRule, { tz }) : undefined;
      const res = await invokeFnJson(
        fn,
        {
          action: "create",
          title,
          start_at,
          end_at,
          ...(location ? { location } : {}),
          ...(recurrence ? { recurrence } : {}),
          // The zone the user said the time in. A series is anchored to it,
          // so "every Wednesday 6pm" repeats on the local Wednesday — not on
          // whatever weekday 6pm Pacific is in UTC (Tuesday, at 01:00Z).
          timeZone: tz,
          // No attendees ever reach here — a guest list is routed to
          // stageInvite above, so this call can never put mail on the wire.
          // Omitted → the account's auto_add_meet preference decides, the same
          // rule the grid composer starts from, so booking by chat and booking
          // by drag produce the same event.
          ...(typeof args.add_meet === "boolean" && provider === "google"
            ? { addMeet: args.add_meet as boolean }
            : {}),
          accountId: target.accountId,
          calendarId: target.calendarId,
        },
        userToken,
        userId,
      );
      if (!res) {
        throw new Error(`Failed to create event on "${target.name}" — is that ${provider} account connected?`);
      }

      const eventId = (res.event as { id?: string } | null)?.id;
      const meetUrl = (res.meetUrl as string | null) ?? null;
      return {
        result: JSON.stringify({
          created: true,
          title,
          start_at,
          calendar: target.name,
          account: target.accountEmail,
          isDefault: target.isDefault,
          provider,
          // Told, not assumed: the model can only say "with a Meet link" when
          // Google actually returned one.
          ...(meetUrl ? { meetUrl } : {}),
          ...(recurrenceRule ? { recurring: describeRule(recurrenceRule, startLocal.slice(0, 10)) } : {}),
        }),
        action: {
          tool: name,
          summary: `Added "${title}" to ${target.name} at ${fmtZonedTime(start_at, tz)}${recurrenceRule ? ` (${describeRule(recurrenceRule, startLocal.slice(0, 10))})` : ""}`,
          verb: "created",
          ...(eventId ? { ref: { kind: "event" as const, id: eventId } } : {}),
        },
      };
    }

    case "move_event": {
      const calendarName = (args.calendar_name as string)?.trim();
      if (!calendarName) throw new Error("calendar_name is required");

      let eventId = args.event_id as string | undefined;
      if (!eventId) {
        const resolved = await resolveEventId(userId, {
          event_id: args.event_id as string | undefined,
          event_title: args.event_title as string | undefined,
        });
        eventId = resolved.id;
      }

      const { data: evt, error } = await admin
        .from("external_events")
        .select("id, title, start_at, end_at, location, account_id, calendar_id, raw, calendar_accounts(provider)")
        .eq("id", eventId)
        .eq("user_id", userId)
        .single();
      if (error || !evt) throw new Error(`Event not found: ${eventId}`);

      const target = resolveCalendarByName(await loadWritableCalendars(userId), calendarName);
      return moveEventToTarget(userId, evt as EventRow, target, userToken);
    }

    case "reschedule_event": {
      let eventId = args.event_id as string | undefined;
      if (!eventId && args.event_title) {
        const { data } = await admin
          .from("external_events")
          .select("id, title")
          .eq("user_id", userId)
          .ilike("title", `%${args.event_title}%`)
          .limit(5);
        if (!data?.length) throw new Error(`No event matching "${args.event_title}"`);
        if (data.length > 1) {
          throw new Error(
            `Multiple events match: ${data.map((e) => `"${e.title}" (${e.id})`).join(", ")}`,
          );
        }
        eventId = data[0].id;
      }
      if (!eventId) throw new Error("Provide event_id or event_title");

      const patch: Record<string, string> = {
        start_at: args.start_at as string,
        end_at: args.end_at as string,
      };
      if (args.title) patch.title = args.title as string;

      const { data: evt, error } = await admin
        .from("external_events")
        .select("id, title, account_id, calendar_accounts(provider)")
        .eq("id", eventId)
        .eq("user_id", userId)
        .single();
      if (error || !evt) throw new Error("Event not found");

      const provider = (evt.calendar_accounts as { provider: string } | null)?.provider;
      if (provider !== "google") throw new Error("Only Google events can be rescheduled");

      const { error: updErr } = await admin.from("external_events").update(patch).eq("id", eventId);
      if (updErr) throw new Error(updErr.message);

      await invokeFn("google-events", { eventId, patch }, userToken, userId);

      return {
        result: JSON.stringify({ id: eventId, patch }),
        action: {
          tool: name,
          summary: `Rescheduled event "${evt.title}" to ${fmtZonedTime(patch.start_at, tz)}`,
          verb: "moved",
          ref: { kind: "event", id: eventId },
          // No undo on calendar writes: reversing means another round-trip to
          // Google (and possibly re-notifying attendees). The card shows the
          // event; reversing it is a fresh instruction, not a one-tap.
        },
      };
    }

    case "cancel_event": {
      const { id, title } = await resolveEventId(userId, args as { event_id?: string; event_title?: string });
      const ok = await invokeFn(
        "google-events",
        { eventId: id, action: "delete", sendUpdates: args.notify ? "all" : "none" },
        userToken,
        userId,
      );
      if (!ok) throw new Error(`Couldn't cancel "${title}" — only Google events can be cancelled.`);
      return {
        result: JSON.stringify({ id, cancelled: true }),
        action: { tool: name, summary: `Cancelled "${title}"${args.notify ? " (attendees notified)" : ""}` },
      };
    }

    case "decline_event": {
      const { id, title } = await resolveEventId(userId, args as { event_id?: string; event_title?: string });
      const fn = await eventsFunctionForEvent(userId, id);
      const ok = await invokeFn(
        fn,
        { eventId: id, action: "rsvp", responseStatus: "declined", sendNotifications: Boolean(args.notify) },
        userToken,
        userId,
      );
      if (!ok) throw new Error(`Couldn't decline "${title}".`);
      return {
        result: JSON.stringify({ id, declined: true }),
        action: { tool: name, summary: `Declined "${title}"${args.notify ? " (organizer notified)" : ""}` },
      };
    }

    case "duplicate_event": {
      const { id } = await resolveEventId(userId, args as { event_id?: string; event_title?: string });
      const { data: src } = await admin
        .from("external_events")
        .select("account_id, calendar_id, title, start_at, end_at, all_day, location, raw")
        .eq("id", id)
        .eq("user_id", userId)
        .maybeSingle();
      if (!src) throw new Error("Event not found");
      const row = src as {
        account_id: string; calendar_id: string; title: string;
        start_at: string; end_at: string; all_day: boolean; location: string | null;
        raw: { description?: string } | null;
      };

      const lengthMs = Date.parse(row.end_at) - Date.parse(row.start_at);
      const start_at = args.start_local ? localToUtc(args.start_local as string, tz) : row.start_at;
      const end_at = args.end_local
        ? localToUtc(args.end_local as string, tz)
        : new Date(Date.parse(start_at) + lengthMs).toISOString();

      const title = ((args.title as string | undefined) ?? row.title ?? "").trim() || "(no title)";
      const fn = await eventsFunctionForEvent(userId, id);
      // No attendees, no recurrence — see the tool description. `notifyGuests`
      // is moot with no guests, and passing false makes that explicit.
      const created = await invokeFnJson(
        fn,
        {
          action: "create",
          title,
          start_at,
          end_at,
          all_day: row.all_day,
          location: row.location ?? undefined,
          description: row.raw?.description,
          accountId: row.account_id,
          calendarId: row.calendar_id,
          // No `notifyGuests`: the copy carries no attendees, so there is
          // nobody to mail — and whether guests get told is a decision that
          // belongs to a human on the invite card, never to a tool argument
          // (tests/invites.test.ts enforces that the agent can't name it).
        },
        userToken,
        userId,
      );
      if (!created) throw new Error(`Couldn't duplicate "${row.title}"`);
      return {
        result: JSON.stringify({ copiedFrom: id, title, start_local: args.start_local ?? null }),
        action: {
          tool: name,
          summary: `Copied "${row.title}"`,
          verb: "created",
        },
      };
    }

    case "rsvp_event": {
      // The counterpart the agent never had: it could say no and never yes.
      const response = String(args.response ?? "");
      if (response !== "accepted" && response !== "tentative") {
        throw new Error('response must be "accepted" or "tentative" — to decline, call decline_event.');
      }
      const { id, title } = await resolveEventId(userId, args as { event_id?: string; event_title?: string });
      const fn = await eventsFunctionForEvent(userId, id);
      const ok = await invokeFn(
        fn,
        { eventId: id, action: "rsvp", responseStatus: response, sendNotifications: args.notify !== false },
        userToken,
        userId,
      );
      if (!ok) throw new Error(`Couldn't answer "${title}".`);
      return {
        result: JSON.stringify({ id, response }),
        action: {
          tool: name,
          summary: response === "accepted" ? `Accepted "${title}"` : `Marked "${title}" tentative`,
          verb: "updated",
        },
      };
    }

    case "list_tasks": {
      // The chat asks the list the SAME question the filter panel asks — one
      // `matchesQuery`, so "what's overdue" in the chat and the Overdue chip in
      // the rail can never return different sets. A title-only search still
      // works; the filters simply narrow it.
      const q = typeof args.query === "string" ? args.query.trim() : "";
      const labelNames = (args.label_names as string[] | undefined) ?? [];
      const labelIds = await resolveLabelIds(userId, labelNames);
      if (labelNames.length && !labelIds.length) {
        return { result: JSON.stringify({ tasks: [], note: `No label named ${labelNames.join(" or ")}.` }) };
      }

      const completed = parseCompletedArg(args.completed);
      const query: TaskQuery = {
        text: q || undefined,
        labelIds: labelIds.length ? labelIds : undefined,
        priorities: (args.priority as string[] | undefined)?.length ? (args.priority as string[]) : undefined,
        status: (args.status as TaskQuery["status"]) ?? (completed ? "done" : undefined),
        when: (args.when as TaskQuery["when"]) ?? undefined,
        dateField: (args.date_field as TaskQuery["dateField"]) ?? undefined,
        completed,
      };

      const today = todayIn(tz);
      const weekStart = planningWeekStart(today);
      const clock = { today, weekStart, weekEnd: isoOf(dayMs(weekStart) + 6 * 86_400_000), nowMs: Date.now() };

      // Steps are excluded here as they are from every other task read — the
      // load-bearing line of the subtasks fix. A checklist row is not a task.
      let rows = admin
        .from("tasks")
        .select("id, title, notes, status, priority, energy, do_date, deadline, start_time, duration_minutes, completed_at, project_id, domain_id, initiative_id, task_labels(label_id)")
        .eq("user_id", userId)
        .is("parent_task_id", null)
        .neq("status", "trashed")
        .limit(400);
      // Push status / completion into the query so a lived-in inbox of open
      // work cannot crowd finished tasks out of the 400-row window — that is
      // how "done this week but dated last month" used to vanish.
      if (query.status === "done") rows = rows.eq("status", "done");
      if (completed) {
        const { fromISO, toExclusive } = completionBounds(completed, today, tz);
        rows = rows.gte("completed_at", fromISO).lt("completed_at", toExclusive).order("completed_at", { ascending: false });
      }
      if (q) rows = rows.ilike("title", `%${q}%`);
      const { data } = await rows;

      const cap = Math.min(Math.max(Number(args.limit ?? 20) || 20, 1), 50);
      const matched = (data ?? [])
        .filter((t) => {
          const row = t as Record<string, unknown>;
          const completedAt = typeof row.completed_at === "string" ? row.completed_at : null;
          return matchesQuery({
            ...row,
            completed_on: completedAt ? localDateISO(completedAt, tz) : null,
          } as never, query, {
            labelIds: ((row.task_labels as { label_id: string }[] | null) ?? []).map((l) => l.label_id),
            // The domain a task's hours COUNT toward. The agent's snapshot
            // doesn't carry the project graph here, so an unparented task uses
            // its own id and a parented one abstains rather than asserting the
            // stale copy (D-088) — domain filtering stays a UI facet for now.
            domainId: row.project_id || row.initiative_id ? null : ((row.domain_id as string) ?? null),
          }, clock);
        })
        .slice(0, cap)
        .map((t) => {
          const { task_labels: _labels, notes: _notes, ...rest } = t as Record<string, unknown>;
          return rest;
        });

      return { result: JSON.stringify({ tasks: matched, count: matched.length }) };
    }

    case "list_completed": {
      // "What did I finish this week" — by completion time, grouped. list_tasks
      // with when=this_week asks do_date and hides work dated earlier; the
      // snapshot only carries done tasks that still sit on today / the loaded
      // schedule. This is the read that closes that gap.
      const today = todayIn(tz);
      const filter = parseCompletedArg(args.completed) ?? "this_week";
      const { range, fromISO, toExclusive } = completionBounds(filter, today, tz);
      const [tasksRes, projectsRes, domainsRes] = await Promise.all([
        admin
          .from("tasks")
          .select("id, title, completed_at, duration_minutes, project_id, domain_id")
          .eq("user_id", userId)
          .eq("status", "done")
          .is("parent_task_id", null)
          .gte("completed_at", fromISO)
          .lt("completed_at", toExclusive)
          .order("completed_at", { ascending: false })
          .limit(400),
        admin.from("projects").select("id, name, domain_id").eq("user_id", userId),
        admin.from("domains").select("id, name").eq("user_id", userId),
      ]);
      if (tasksRes.error) throw new Error(tasksRes.error.message);
      if (projectsRes.error) throw new Error(projectsRes.error.message);
      if (domainsRes.error) throw new Error(domainsRes.error.message);

      const grouped = groupCompletedWork(
        (tasksRes.data ?? []) as { id: string; title: string; completed_at: string; duration_minutes: number | null; project_id: string | null; domain_id: string | null }[],
        (projectsRes.data ?? []) as { id: string; name: string; domain_id: string | null }[],
        (domainsRes.data ?? []) as { id: string; name: string }[],
      );
      return {
        result: JSON.stringify({
          window: { ...range, label: typeof filter === "string" ? filter : "range" },
          timezone: tz,
          ...grouped,
          note: grouped.count
            ? "Grouped by project, then the domain those hours count toward. Tasks without a completed_at stamp are omitted — updated_at is not a finish time."
            : "Nothing with a completion stamp in this window. Older done rows may have a null completed_at; they are omitted, not guessed.",
        }),
      };
    }

    case "add_step": {
      const parent = await resolveTaskId(userId, args as { task_id?: string; task_title?: string });
      const titles = ((args.steps as string[] | undefined) ?? [])
        .map((t) => String(t ?? "").trim())
        .filter(Boolean);
      if (!titles.length) throw new Error("Give at least one step title.");
      // A step is not a task: it carries a title, a done state and an order, and
      // NOTHING that would make it schedulable. The DB enforces this (migration
      // 60) — the omission here is deliberate, not an oversight.
      const { data: existing } = await admin
        .from("tasks")
        .select("sort_order")
        .eq("parent_task_id", parent.id)
        .eq("user_id", userId)
        .order("sort_order", { ascending: false })
        .limit(1);
      const base = ((existing?.[0] as { sort_order?: number } | undefined)?.sort_order ?? -1) + 1;
      const rows = titles.map((title, i) => ({
        user_id: userId,
        parent_task_id: parent.id,
        title,
        status: "backlog" as const,
        sort_order: base + i,
      }));
      const { error } = await admin.from("tasks").insert(rows);
      if (error) throw new Error(error.message);
      return {
        result: JSON.stringify({ task: parent.title, added: titles }),
        action: {
          tool: name,
          summary: titles.length === 1 ? `Added a step to "${parent.title}"` : `Added ${titles.length} steps to "${parent.title}"`,
          verb: "updated",
          ref: { kind: "task", id: parent.id },
        },
      };
    }

    case "list_steps": {
      const parent = await resolveTaskId(userId, args as { task_id?: string; task_title?: string });
      const { data } = await admin
        .from("tasks")
        .select("id, title, status")
        .eq("parent_task_id", parent.id)
        .eq("user_id", userId)
        .neq("status", "trashed")
        .order("sort_order");
      const steps = (data ?? []) as { id: string; title: string; status: string }[];
      return {
        result: JSON.stringify({
          task: parent.title,
          steps: steps.map((s) => ({ title: s.title, done: s.status === "done" })),
          note: steps.length ? undefined : "This task has no steps yet.",
        }),
      };
    }

    case "complete_step":
    case "remove_step": {
      const parent = await resolveTaskId(userId, args as { task_id?: string; task_title?: string });
      const wanted = ((args.step_title as string | undefined) ?? "").trim();
      if (!wanted) throw new Error("Which step? Pass step_title.");
      // Scoped to THIS task's steps — a title match across the whole account
      // could tick a step of someone else's checklist entirely.
      const { data } = await admin
        .from("tasks")
        .select("id, title")
        .eq("parent_task_id", parent.id)
        .eq("user_id", userId)
        .neq("status", "trashed")
        .ilike("title", `%${wanted}%`)
        .limit(5);
      const matches = (data ?? []) as { id: string; title: string }[];
      if (!matches.length) throw new Error(`"${parent.title}" has no step matching "${wanted}".`);
      if (matches.length > 1) {
        throw new Error(`Several steps match "${wanted}": ${matches.map((m) => m.title).join(", ")}. Be more specific.`);
      }
      const step = matches[0];

      if (name === "remove_step") {
        const { error } = await admin.from("tasks").delete().eq("id", step.id).eq("user_id", userId);
        if (error) throw new Error(error.message);
        return {
          result: JSON.stringify({ task: parent.title, removed: step.title }),
          action: { tool: name, summary: `Removed "${step.title}"`, verb: "updated", ref: { kind: "task", id: parent.id } },
        };
      }

      const done = args.done !== false;
      const { error } = await admin
        .from("tasks")
        .update({ status: done ? "done" : "backlog", ...completionStamp(done ? "done" : "backlog", new Date().toISOString()) })
        .eq("id", step.id)
        .eq("user_id", userId);
      if (error) throw new Error(error.message);
      return {
        result: JSON.stringify({ task: parent.title, step: step.title, done }),
        action: {
          tool: name,
          summary: done ? `Ticked "${step.title}"` : `Unticked "${step.title}"`,
          verb: "updated",
          ref: { kind: "task", id: parent.id },
        },
      };
    }

    case "bulk_update_tasks": {
      // The chat's twin of the app's bulk bar. Same acts, same filing rule —
      // the whole chain moves together, because writing project_id and leaving
      // the denormalized initiative/domain stale is D-088 exactly.
      // A model copying five UUIDs into one array will eventually drop a
      // character — observed in the battery: six ids where five were meant, one
      // of them malformed. So the ids are validated here and the RESULT reports
      // what actually changed. A bulk act that says "updated 6" when one row
      // silently didn't match is the dishonesty this whole product refuses.
      const raw = ((args.task_ids as string[] | undefined) ?? []).map(String).map((v) => v.trim()).filter(Boolean);
      const ids = [...new Set(raw)].filter((id) =>
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id),
      );
      const malformed = [...new Set(raw)].filter((id) => !ids.includes(id));
      if (ids.length < 2) throw new Error("Name at least two real task ids — a single one is update_task.");
      if (ids.length > 50) throw new Error("50 tasks at a time is the cap.");

      const patch: Record<string, unknown> = {};
      if (args.do_date !== undefined) {
        const d = String(args.do_date || "");
        if (d) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error("do_date must be YYYY-MM-DD");
          patch.do_date = d;
          patch.status = "planned";
          Object.assign(patch, completionStamp("planned", new Date().toISOString()));
          // A new day means the old block is wrong; clear it rather than
          // silently leaving 9am on a day the user never chose.
          patch.start_time = null;
          patch.slot_id = null;
        } else {
          patch.do_date = null;
          patch.start_time = null;
          patch.slot_id = null;
        }
      }
      if (args.priority !== undefined) patch.priority = String(args.priority);
      if (args.status === "done") {
        patch.status = "done";
        Object.assign(patch, completionStamp("done", new Date().toISOString()));
      } else if (args.status === "inbox") {
        patch.status = "inbox";
        Object.assign(patch, completionStamp("inbox", new Date().toISOString()));
        patch.do_date = null;
        patch.start_time = null;
        patch.slot_id = null;
      }
      if (args.project_id !== undefined) {
        const pid = String(args.project_id || "");
        if (pid) {
          const { data: proj } = await admin
            .from("projects")
            .select("initiative_id, domain_id")
            .eq("id", pid)
            .eq("user_id", userId)
            .maybeSingle();
          if (!proj) throw new Error(`Project not found: ${pid}`);
          patch.project_id = pid;
          patch.initiative_id = proj.initiative_id ?? null;
          patch.domain_id = proj.domain_id ?? null;
        } else {
          patch.project_id = null;
          patch.initiative_id = null;
        }
      }

      const labelNames = (args.label_names as string[] | undefined) ?? [];
      const labelIds = await resolveLabelIds(userId, labelNames);
      if (!Object.keys(patch).length && !labelIds.length) throw new Error("Nothing to change.");

      let changed = ids.length;
      let missed: string[] = [];
      if (Object.keys(patch).length) {
        // Scoped to the caller AND to real tasks — a step id slipped into the
        // list must not become a scheduled row (migration 60 would reject it,
        // but refusing here keeps the error honest). `select` so we can count
        // what actually matched rather than assuming.
        const { data: hit, error } = await admin
          .from("tasks")
          .update(patch)
          .in("id", ids)
          .eq("user_id", userId)
          .is("parent_task_id", null)
          .select("id");
        if (error) throw new Error(error.message);
        const touched = new Set((hit ?? []).map((r) => (r as { id: string }).id));
        changed = touched.size;
        missed = ids.filter((id) => !touched.has(id));
        if (!changed) throw new Error("None of those ids matched a task of yours. Nothing was changed.");
      }
      if (labelIds.length) {
        const rows = ids.flatMap((task_id) => labelIds.map((label_id) => ({ task_id, label_id })));
        // Additive, and idempotent — re-adding a label a task already has is
        // not an error the user should ever hear about.
        await admin.from("task_labels").upsert(rows, { onConflict: "task_id,label_id", ignoreDuplicates: true });
      }

      return {
        result: JSON.stringify({
          changed,
          patch,
          labels: labelNames,
          // Named, never swallowed. If some ids didn't land, the model has to
          // say so rather than report a round number it didn't earn.
          ...(missed.length || malformed.length
            ? {
                not_changed: missed.length + malformed.length,
                warning:
                  `${missed.length + malformed.length} of the ids you sent didn't match a task. ` +
                  `Tell the user how many actually changed — do not round up.`,
              }
            : {}),
        }),
        action: {
          tool: name,
          summary: `Updated ${changed} task${changed === 1 ? "" : "s"}`,
          verb: "updated",
        },
      };
    }

    case "list_trashed_tasks": {
      const limit = Math.min(50, Math.max(1, Number(args.limit) || 20));
      let q = admin
        .from("tasks")
        .select("id, title, trashed_at, updated_at")
        .eq("user_id", userId)
        .eq("status", "trashed")
        .order("trashed_at", { ascending: false, nullsFirst: false })
        .limit(limit);
      const query = ((args.query as string | undefined) ?? "").trim();
      if (query) q = q.ilike("title", `%${query}%`);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      const rows = (data ?? []) as { id: string; title: string; trashed_at: string | null }[];
      return {
        result: JSON.stringify({
          trashed: rows.map((t) => ({
            id: t.id,
            title: t.title,
            deleted_on: t.trashed_at ? dateInTz(t.trashed_at, tz) : null,
          })),
          note: rows.length
            ? "restore_task brings one back. purge_task deletes it forever and cannot be undone."
            : "The trash is empty — nothing was deleted, so nothing is recoverable this way.",
        }),
      };
    }

    case "restore_task": {
      const before = await resolveTrashedTask(userId, args);
      // The destination is the undated resting status, not "wherever it was" —
      // the same rule the UI's Restore uses (`restoreFromTrashPatch` in
      // lib/types.ts). A task deleted three weeks ago must not come back dated
      // to a day that passed, so the schedule fields clear with the trash stamp.
      const resting = restingTaskStatus({ ...before, do_date: null });
      const { error } = await admin
        .from("tasks")
        .update({
          status: resting,
          trashed_at: null,
          do_date: null,
          start_time: null,
          slot_id: null,
          ...completionStamp(resting, new Date().toISOString()),
        })
        .eq("id", before.id)
        .eq("user_id", userId);
      if (error) throw new Error(error.message);
      return {
        result: JSON.stringify({ id: before.id, title: before.title, status: resting }),
        action: {
          tool: name,
          summary: `Restored "${before.title}"`,
          verb: "updated",
          ref: { kind: "task", id: before.id },
          undo: { kind: "task", patch: { status: "trashed" } },
        },
      };
    }

    case "purge_task": {
      const before = await resolveTrashedTask(userId, args);
      const { error } = await admin.from("tasks").delete().eq("id", before.id).eq("user_id", userId);
      if (error) throw new Error(error.message);
      // No `undo` on the action, deliberately: there is nothing to undo to, and
      // offering an Undo button that silently fails would be worse than none.
      return {
        result: JSON.stringify({ id: before.id, title: before.title, permanent: true }),
        action: {
          tool: name,
          summary: `Deleted "${before.title}" permanently`,
          verb: "deleted",
        },
      };
    }

    case "search_events": {
      const raw = ((args.query as string | undefined) ?? "").trim();
      // The same sanitize the app does: PostgREST's `or()` reads commas and
      // parens as filter syntax, so they cannot reach it as search text.
      const q = raw.replace(/[,()%*\\]/g, " ").replace(/\s+/g, " ").trim();
      if (q.length < 2) throw new Error("Give at least two characters to search for.");
      const direction = (args.direction as string | undefined) ?? "both";
      const limit = Math.min(25, Math.max(1, Number(args.limit) || 10));
      const nowISO = new Date().toISOString();
      const filter = `title.ilike.%${q}%,location.ilike.%${q}%`;
      const cols = "id, title, start_at, end_at, all_day, location";

      const wants = (d: string) => direction === "both" || direction === d;
      const [ahead, behind] = await Promise.all([
        wants("upcoming")
          ? admin.from("external_events").select(cols).eq("user_id", userId).or(filter)
              .gte("start_at", nowISO).order("start_at", { ascending: true }).limit(limit)
          : Promise.resolve({ data: [], error: null }),
        wants("past")
          ? admin.from("external_events").select(cols).eq("user_id", userId).or(filter)
              .lt("start_at", nowISO).order("start_at", { ascending: false }).limit(limit)
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (ahead.error) throw new Error(ahead.error.message);
      if (behind.error) throw new Error(behind.error.message);

      // Times go back in the USER's zone, not the server's — Deno runs in UTC
      // and an evening meeting would otherwise read as tomorrow (D-082).
      const shape = (rows: unknown[]) =>
        (rows as { id: string; title: string; start_at: string; end_at: string; all_day: boolean; location: string | null }[])
          .map((e) => ({
            id: e.id,
            title: e.title,
            date: dateInTz(e.start_at, tz),
            start_local: e.all_day ? null : localTimeInTz(e.start_at, tz),
            all_day: e.all_day,
            location: e.location,
          }));

      const upcoming = shape(ahead.data ?? []);
      const past = shape(behind.data ?? []);
      return {
        result: JSON.stringify({
          query: q,
          upcoming,
          past,
          note:
            upcoming.length + past.length === 0
              ? "Nothing on their calendar matches. Say so plainly — don't guess a date."
              : "Dates are in the user's own time zone. Name the date, not just that it exists.",
        }),
      };
    }

    // The Year view's twin. Every number below comes from the same kernel the
    // grid shades with (`dayLoad` / `spanLoad` / `longestClearRun` in
    // `_shared/dayShape.ts`) over the same busy rule (`busyIntervalsFor`), so
    // the chat cannot call a month quiet that the Year paints dark.
    case "read_calendar_load": {
      const today = todayIn(tz);
      const start = (args.start_date as string | undefined)?.trim() || today;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) throw new Error("start_date must be YYYY-MM-DD.");
      const startMs = Date.parse(`${start}T00:00:00Z`);
      const defaultEnd = new Date(startMs + 89 * 86_400_000).toISOString().slice(0, 10);
      const end = (args.end_date as string | undefined)?.trim() || defaultEnd;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(end)) throw new Error("end_date must be YYYY-MM-DD.");
      const days = Math.floor((Date.parse(`${end}T00:00:00Z`) - startMs) / 86_400_000) + 1;
      if (days < 1) throw new Error("end_date must not be before start_date.");
      if (days > 400) throw new Error("That span is over 400 days — ask about a year or less at a time.");

      const dates = Array.from({ length: days }, (_, i) =>
        new Date(startMs + i * 86_400_000).toISOString().slice(0, 10),
      );
      // A whole day either side of the span in UTC terms, so an evening event on
      // the last local day is still inside the fetch.
      const fetchStart = new Date(startMs - 86_400_000).toISOString();
      const fetchEnd = new Date(startMs + days * 86_400_000 + 86_400_000).toISOString();

      // Paginated, not capped. PostgREST tops out at 1000 rows, and a year of a
      // real calendar is several times that — a truncated read here would
      // report an empty December and send someone to book over their own week.
      const pageAll = async <T>(
        build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
      ): Promise<T[]> => {
        const PAGE = 1000;
        const out: T[] = [];
        for (let from = 0; ; from += PAGE) {
          const { data, error } = await build(from, from + PAGE - 1);
          if (error) throw new Error(error.message);
          const rows = data ?? [];
          out.push(...rows);
          if (rows.length < PAGE) break;
        }
        return out;
      };

      const [eventRows, taskRows, slotRows, settingsRes] = await Promise.all([
        pageAll<Record<string, unknown>>((f, t) =>
          admin
            .from("external_events")
            .select("id, title, start_at, end_at, all_day, busy, calendar_id, account_id, provider_event_id, recurring_event_id, location")
            .eq("user_id", userId)
            .lt("start_at", fetchEnd)
            .gt("end_at", fetchStart)
            .order("start_at")
            .order("id")
            .range(f, t),
        ),
        pageAll<Record<string, unknown>>((f, t) =>
          admin
            .from("tasks")
            .select("id, title, status, do_date, start_time, duration_minutes, deadline, priority, notes, roll_count")
            .eq("user_id", userId)
            .not("start_time", "is", null)
            .in("status", ["planned", "done"])
            .gte("start_time", fetchStart)
            .lt("start_time", fetchEnd)
            .order("start_time")
            .order("id")
            .range(f, t),
        ),
        pageAll<Record<string, unknown>>((f, t) =>
          admin
            .from("slots")
            .select("id, title, do_date, start_time, duration_minutes, project_id, domain_id")
            .eq("user_id", userId)
            .gte("start_time", fetchStart)
            .lt("start_time", fetchEnd)
            .order("start_time")
            .order("id")
            .range(f, t),
        ),
        admin
          .from("user_settings")
          .select("work_start_minutes, work_end_minutes, hidden_calendar_ids, hidden_events")
          .eq("user_id", userId)
          .maybeSingle(),
      ]);
      if (settingsRes.error) throw new Error(settingsRes.error.message);

      // Hidden is out of the ledger — the same rule every other reader applies.
      const visibility = makeEventVisibility(settingsRes.data);
      const nowMs = Date.now();
      const events = visibleEventRows(eventRows, visibility).map((e) => fmtEvent(e, today, nowMs, tz));
      const scheduled = taskRows.map((t) => fmtTask(t, today, nowMs, tz));
      const slotChildren = slotRows.length
        ? ((
            await admin
              .from("tasks")
              .select("id, title, status, slot_id")
              .eq("user_id", userId)
              .in("slot_id", slotRows.map((r) => r.id as string))
              .neq("status", "trashed")
          ).data ?? [])
        : [];
      const slots = buildSlotSummaries(slotRows, slotChildren, tz, nowMs);

      const workStart = (settingsRes.data?.work_start_minutes as number | null) ?? 480;
      const workEnd = (settingsRes.data?.work_end_minutes as number | null) ?? 990;

      const loads = dates.map((date) => {
        const busy = busyIntervalsFor(events, scheduled, slots, date);
        const count =
          busy.length + events.filter((e) => e.localDate === date && e.allDay).length;
        return dayLoad(busy, zonedInstant(date, workStart, tz), zonedInstant(date, workEnd, tz), count);
      });

      const summary = spanLoad(loads);
      const run = longestClearRun(loads);
      // Only the bands worth naming ride back — 400 rows of "clear" is the wall
      // of numbers this view exists to replace, and it would crowd out the run.
      const notable = loads
        .map((l, i) => ({ date: dates[i], band: l.band, claimed: fmtMins(l.claimedMins) }))
        .filter((d) => d.band === "full" || d.band === "over");

      return {
        result: JSON.stringify({
          span: { start, end, days },
          summary: {
            band: summary.band,
            clear_days: summary.clearDays,
            heavy_days: summary.heavyDays,
            claimed: fmtMins(summary.claimedMins),
          },
          longest_clear_run:
            run.length > 0
              ? { start: dates[run.startIndex], days: run.length, end: dates[run.startIndex + run.length - 1] }
              : null,
          heaviest_days: notable.slice(0, 20),
          note:
            "Bands: clear (nothing on) · light · busy · full · over (promised more than the day holds). " +
            (run.length > 0
              ? "Lead with the clear RUN and its dates — that is the answer to 'where could this go'. A count of free days is not."
              : "There is no unbroken clear stretch in this span. Say so plainly rather than offering the scattered free days as if they were one."),
        }),
      };
    }

    case "set_reminder": {
      const leads = parseLeads(args.leads ?? args.lead_minutes);
      if (leads === undefined) {
        throw new Error(
          `lead_minutes must be minutes before (0–${REMINDER_MAX_LEAD_MINUTES}), a comma-separated list, or "off" — got "${String(args.lead_minutes ?? args.leads)}"`,
        );
      }
      const target = await resolveReminderTarget(userId, args);
      const existing = await findReminderRow(userId, target);

      if (existing) {
        const { error } = await admin
          .from("reminders")
          .update({ leads })
          .eq("id", existing.id)
          .eq("user_id", userId);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await admin.from("reminders").insert({
          id: crypto.randomUUID(),
          user_id: userId,
          target_kind: target.kind,
          anchor: target.anchor,
          target_id: target.kind === "event" ? null : target.id,
          event_key: target.kind === "event" ? target.eventKey : null,
          leads,
        });
        if (error) throw new Error(error.message);
      }

      const said =
        leads.length === 0
          ? `No reminder for "${target.title}"`
          : `${leads.map(describeLead).join(", ")} — "${target.title}"`;
      return {
        result: JSON.stringify({
          target: target.kind,
          title: target.title,
          anchor: target.anchor,
          leads,
          lead_minutes: leads.length === 1 ? leads[0] : leads.length === 0 ? "off" : leads,
        }),
        action: {
          tool: name,
          summary: said,
          verb: "updated",
          ref: target.kind === "task" ? { kind: "task", id: target.id! } : undefined,
        },
      };
    }

    case "clear_reminder": {
      const target = await resolveReminderTarget(userId, args);
      const existing = await findReminderRow(userId, target);
      if (!existing) {
        return {
          result: JSON.stringify({
            title: target.title,
            changed: false,
            note: "No override on this one — it already follows the defaults.",
          }),
        };
      }
      const { error } = await admin.from("reminders").delete().eq("id", existing.id).eq("user_id", userId);
      if (error) throw new Error(error.message);
      return {
        result: JSON.stringify({ title: target.title, changed: true }),
        action: {
          tool: name,
          summary: `"${target.title}" follows your default reminder again`,
          verb: "updated",
          ref: target.kind === "task" ? { kind: "task", id: target.id! } : undefined,
        },
      };
    }

    case "list_reminders": {
      const { data: settings } = await admin
        .from("user_settings")
        .select("reminder_prefs")
        .eq("user_id", userId)
        .maybeSingle();
      const prefs = normalizeReminderPrefs(settings?.reminder_prefs);
      const { data: rows } = await admin
        .from("reminders")
        .select("target_kind, anchor, target_id, event_key, leads")
        .eq("user_id", userId);
      return {
        result: JSON.stringify({
          enabled: prefs.enabled,
          defaults: {
            before_a_meeting: describeLeadsShort(prefs.event_leads),
            before_an_all_day_event: describeLeadsShort(prefs.all_day_leads),
            before_a_block: describeLeadsShort(prefs.block_leads),
            on_a_deadline: describeLeadsShort(prefs.deadline_leads),
            on_the_day_at_minutes_after_midnight: prefs.deadline_time_minutes,
          },
          overrides: (rows ?? []).map((r) => ({
            kind: r.target_kind,
            anchor: r.anchor,
            id: r.target_id ?? r.event_key,
            leads: describeLeadsShort(leadsFromRow(r as { leads?: number[] | null })),
          })),
          note: prefs.enabled
            ? "Everything not listed as an override follows the defaults."
            : "Reminders are OFF. Nothing will fire until the user turns them on in Settings → Reminders.",
        }),
      };
    }

    case "create_priority": {
      const { weekStart, rocks } = await getSprintRocks(userId, tz);
      const title = (args.title as string)?.trim();
      if (!title) throw new Error("Priority title is required");
      // Naming a priority = bringing its project into the week. Without this the
      // rock is a phantom: the week's own surfaces derive the slate from project
      // spans, so a rock with no committed project shows up nowhere.
      const project = await findProjectForPriority(userId, weekStart, args as { project_id?: string; title?: string });
      const brought = project ? await bringProjectIntoWeek(userId, weekStart, project) : null;
      const existing = project ? rocks.find((r) => r.project_id === project.id) ?? null : null;
      if (existing) {
        return {
          result: JSON.stringify({ id: existing.id, title: existing.title, alreadyOnSlate: project!.name, weekStart }),
          action: {
            tool: name,
            summary: brought
              ? `Brought "${brought}" into this week`
              : `"${project!.name}" is already this week's`,
            verb: brought ? "slotted" : "updated",
            ref: { kind: "priority", id: existing.id },
          },
        };
      }
      const newRock: BigRock = {
        id: crypto.randomUUID(),
        title,
        win: (args.win as string)?.trim() || "",
        initiative_id: (args.initiative_id as string) ?? null,
        project_id: project?.id ?? (args.project_id as string) ?? null,
        done_at: null,
        roll_count: 0,
      };
      await saveSprintRocks(userId, weekStart, [...rocks, newRock]);
      return {
        result: JSON.stringify({
          id: newRock.id,
          title: newRock.title,
          projectId: newRock.project_id,
          broughtIntoWeek: brought,
          weekStart,
          note: newRock.project_id
            ? undefined
            : "No project matched, so this priority is a note on the week only — it will not appear on the week's slate. Offer to create a project for it.",
        }),
        action: {
          tool: name,
          summary: brought ? `Brought "${brought}" into this week` : `Added priority "${newRock.title}"`,
          verb: brought ? "slotted" : "created",
          ref: { kind: "priority", id: newRock.id },
          undo: { kind: "priority", id: newRock.id, restore: null },
        },
      };
    }

    case "update_priority": {
      const { weekStart, rocks } = await getSprintRocks(userId, tz);
      const rock = resolvePriority(rocks, args as { priority_id?: string; priority_title?: string });
      const updated = rocks.map((r) => {
        if (r.id !== rock.id) return r;
        const patch: Partial<BigRock> = {};
        if (args.title) patch.title = (args.title as string).trim();
        if (args.win !== undefined) patch.win = (args.win as string).trim();
        if ("initiative_id" in args) patch.initiative_id = (args.initiative_id as string | null) ?? null;
        if ("project_id" in args) patch.project_id = (args.project_id as string | null) ?? null;
        return { ...r, ...patch };
      });
      await saveSprintRocks(userId, weekStart, updated);
      return {
        result: JSON.stringify({ id: rock.id }),
        action: {
          tool: name,
          summary: `Updated priority "${rock.title}"`,
          verb: "updated",
          ref: { kind: "priority", id: rock.id },
          undo: { kind: "priority", id: rock.id, restore: rock },
        },
      };
    }

    case "complete_priority": {
      const { weekStart, rocks } = await getSprintRocks(userId, tz);
      // Most of the week's priorities have no stored rock yet — they're derived
      // from the project's span, and the rock is written the first time a verdict
      // is recorded. So checking one off may have to create it.
      const known = rocks.find(
        (r) =>
          r.id === args.priority_id ||
          (args.priority_title != null && r.title.toLowerCase().includes(String(args.priority_title).toLowerCase())),
      );
      if (!known) {
        const project = await findProjectForPriority(userId, weekStart, args as { project_id?: string; priority_title?: string });
        if (project && worksThisWeek(fromProjectRow(project), weekStart)) {
          const landed: BigRock = {
            id: crypto.randomUUID(),
            title: project.name,
            win: "",
            initiative_id: null,
            project_id: project.id,
            done_at: new Date().toISOString(),
            roll_count: 0,
          };
          await saveSprintRocks(userId, weekStart, [...rocks, landed]);
          return {
            result: JSON.stringify({ id: landed.id, done: true, project: project.name }),
            action: {
              tool: name,
              summary: `Marked "${project.name}" landed this week`,
              verb: "done",
              ref: { kind: "priority", id: landed.id },
              undo: { kind: "priority", id: landed.id, restore: null },
            },
          };
        }
      }
      const rock = resolvePriority(rocks, args as { priority_id?: string; priority_title?: string });
      const updated = rocks.map((r) =>
        r.id === rock.id ? { ...r, done_at: new Date().toISOString() } : r,
      );
      await saveSprintRocks(userId, weekStart, updated);
      return {
        result: JSON.stringify({ id: rock.id, done: true }),
        action: {
          tool: name,
          summary: `Completed priority "${rock.title}"`,
          verb: "done",
          ref: { kind: "priority", id: rock.id },
          undo: { kind: "priority", id: rock.id, restore: rock },
        },
      };
    }

    case "delete_priority": {
      const { weekStart, rocks } = await getSprintRocks(userId, tz);
      const known = rocks.find(
        (r) =>
          r.id === args.priority_id ||
          (args.priority_title != null && r.title.toLowerCase().includes(String(args.priority_title).toLowerCase())),
      );
      // Taking a priority off the week is taking its PROJECT off the week — the
      // span goes back to "needs a sprint", same as dragging its card off the deck.
      const project = await findProjectForPriority(
        userId,
        weekStart,
        { project_id: (args.project_id as string) ?? known?.project_id ?? undefined, priority_title: args.priority_title as string | undefined },
      );
      const off = project ? await pushProjectOutOfWeek(userId, weekStart, project, tz) : null;
      const pushedOut = off?.name ?? null;
      // What came off the calendar with it — said in the receipt, and handed to
      // the model so the reply can say it too rather than imply nothing moved.
      const cleared = off ? clearedPhrase(off.cleared) : "";
      const offSummary = cleared
        ? `Took "${pushedOut}" off this week — ${cleared} off the calendar`
        : `Took "${pushedOut}" off this week`;
      if (!known && off) {
        return {
          result: JSON.stringify({ pushedOutOfWeek: pushedOut, weekStart, clearedFromCalendar: off.cleared }),
          action: { tool: name, summary: offSummary, verb: "unslotted" },
        };
      }
      const rock = resolvePriority(rocks, args as { priority_id?: string; priority_title?: string });
      await saveSprintRocks(userId, weekStart, rocks.filter((r) => r.id !== rock.id));
      return {
        result: JSON.stringify({ id: rock.id, deleted: true, pushedOutOfWeek: pushedOut, clearedFromCalendar: off?.cleared ?? null }),
        action: {
          tool: name,
          summary: pushedOut ? offSummary : `Removed priority "${rock.title}"`,
          verb: "trashed",
          // The rock is gone from the sprint — the card carries the only copy
          // left, which is exactly why it renders from `restore` and not a ref.
          ref: { kind: "priority", id: rock.id },
          undo: { kind: "priority", id: rock.id, restore: rock },
        },
      };
    }

    case "point_at": {
      // A UI-only tool: it mutates nothing, it just relays where to point. The
      // tool's enum (built per-request from the client's manifest) already
      // constrained `target` to a real key, so the client resolves the surface.
      const target = String(args.target ?? "");
      if (!target) throw new Error("point_at needs a target");
      const ref = typeof args.ref === "string" && args.ref.trim() ? args.ref.trim() : undefined;
      const caption =
        typeof args.caption === "string" && args.caption.trim()
          ? args.caption.trim().slice(0, 60)
          : undefined;
      return {
        result: JSON.stringify({ shown: target, ref }),
        ui: { spotlight: [{ target, ref }], caption },
      };
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}
