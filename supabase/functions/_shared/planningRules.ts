// The planning kernel — ONE definition of the week's rules, for BOTH runtimes.
//
// Nuvo answers "what is my week" on two surfaces that run in different places:
// the SPA (browser, `src/lib/*`) and the agent (Deno, `supabase/functions/*`).
// Every rule written twice has drifted at least once:
//
//   · the agent read the sprint's `big_rocks` while every UI surface derived the
//     slate from project spans — so Nuvo said "no priorities set" over a full deck
//   · `planningWeekStart` shifted Saturday to next Monday in the app and to *this*
//     Monday on the server — so on Saturdays the two planned different weeks
//   · `_shared/nlp.ts` is a 92-line re-implementation of the 207-line
//     `src/lib/nlp.ts`, so the same capture parses differently in the two paths
//
// So: the rules live here, once, and both sides import this file. It is checked
// by `tests/planning-kernel.test.ts`, which fails if any surface defines its own
// copy of a rule named here.
//
// Constraints that keep it importable from both runtimes — don't break them:
//   1 · ZERO imports. Deno resolves no bare specifiers here (no date-fns), and
//       the browser bundle should not grow a dependency for four date rules.
//   2 · Pure. No `Deno`, no `window`, no `supabase`, no I/O. A rule returns a
//       value or a PATCH; each side applies the patch with its own client.
//   3 · It lives under `supabase/functions/_shared/` because the edge bundler
//       only guarantees that path; Vite can import from anywhere in the repo.
//       Read it as "shared kernel", not as "server code".

// ── when a block didn't happen (D-207) ─────────────────────────────────────

/** Grace after a block's END before it counts as missed. Short, because the
 *  point is to say it while it can still be put back today; long enough that a
 *  block you're finishing late isn't flagged mid-act. (Was an hour for Overdue
 *  and zero for Repair — two clocks for one fact, docs/rail-line.md §4.3.) */
export const MISSED_GRACE_MS = 15 * 60_000;

/** The moment a block that ended undone counts as missed: its end plus the
 *  grace — or, sooner, the start of your next block that day, because once
 *  you've moved on, the block is behind you. */
export function missedAtMs(endMs: number, nextStartMs?: number | null): number {
  const grace = endMs + MISSED_GRACE_MS;
  return nextStartMs != null && nextStartMs >= endMs && nextStartMs < grace ? nextStartMs : grace;
}

/** **The** missed rule — Repair, Overdue and the crown's line all read it. */
export function isMissed(endMs: number, nowMs: number, nextStartMs?: number | null): boolean {
  return nowMs >= missedAtMs(endMs, nextStartMs);
}

// ── the vocabulary ───────────────────────────────────────────────────────────

/** Everything a week rule needs to know about a project. Both runtimes map into
 *  this: the client's `Project` already matches structurally, the server's row
 *  goes through `fromProjectRow`. */
export interface SpanProject {
  startDate: string | null;
  targetDate: string | null;
  status: string;
  shippedAt: string | null;
}

/** A Supabase `projects` row, as far as the week rules care. */
export interface ProjectRow {
  start_date?: string | null;
  target_date?: string | null;
  status?: string | null;
  shipped_at?: string | null;
}

export function fromProjectRow(row: ProjectRow): SpanProject {
  return {
    startDate: row.start_date ?? null,
    targetDate: row.target_date ?? null,
    status: row.status ?? "",
    shippedAt: row.shipped_at ?? null,
  };
}

/** The project-status vocabulary. `done` is a legacy synonym for `complete`;
 *  `dropped` for `cancelled`. Mirrors `isProjectComplete` / `isOpenStatus`. */
export const isCompleteStatus = (s: string): boolean => s === "complete" || s === "done";
export const isDroppedStatus = (s: string): boolean => s === "cancelled" || s === "dropped";
export const isOpenProjectStatus = (s: string): boolean => !isCompleteStatus(s) && !isDroppedStatus(s);

/**
 * **The tasks decide whether a project is complete** — the status every week
 * rule below must be handed, in BOTH runtimes. Finish every task and the project
 * IS complete; untick one and a stored `complete` yields to the live work
 * (`in_progress`). The app derived this in `buildVertical` while the agent fed
 * the raw row into the slate, so a project whose last task was ticked read
 * "shipped" on the crown and still open in the chat.
 *
 * Guards: it takes at least ONE task (an empty project is unstarted, not
 * finished — a hand-set status is the only way there), and parked (`waiting`)
 * or dropped are yours and win outright. The backlog ↔ in_progress line is never
 * touched — "not started yet" is a stored distinction.
 *
 * @param openCount non-done, non-trashed tasks filed under the project
 * @param total     non-trashed tasks filed under the project
 */
export function effectiveProjectStatus(stored: string, openCount: number, total: number): string {
  if (stored === "waiting" || isDroppedStatus(stored) || total <= 0) return stored;
  if (openCount <= 0) return "complete";
  return isCompleteStatus(stored) ? "in_progress" : stored; // reopened — live work outvotes the old seal
}

// ── dates: pure UTC arithmetic over YYYY-MM-DD ───────────────────────────────
// Date-only values compared in one fixed zone. UTC, not local: a rule that
// parses "2026-07-20" as local midnight gives a different answer either side of
// a DST boundary depending on where the runtime is, which is precisely the class
// of bug this file exists to remove.

const DAY_MS = 86_400_000;

/** ms at UTC midnight of a YYYY-MM-DD date. NaN when unparseable. */
export function dayMs(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** YYYY-MM-DD for a UTC-midnight timestamp. */
export function isoOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday, for a date-only ISO string. */
export function dayOfWeek(iso: string): number {
  return new Date(dayMs(iso)).getUTCDay();
}

/** Monday of the week a date falls in — the plain containment rule, with no
 *  weekend shift. `planningWeekStart` is this plus "the weekend plans ahead". */
export function mondayOf(iso: string): string {
  const base = dayMs(iso);
  if (Number.isNaN(base)) return iso;
  const sinceMonday = (new Date(base).getUTCDay() + 6) % 7;
  return isoOf(base - sinceMonday * DAY_MS);
}

/**
 * Monday of the week you are planning, from the calendar date you are standing
 * in. **The weekend plans the week ahead** — on Saturday and Sunday "this week"
 * means the one that starts Monday, because the week you are in is over.
 *
 * The server used to shift only Sunday, so from Saturday the agent planned the
 * week that was ending while the app planned the week ahead. One rule now.
 */
export function planningWeekStart(todayISO: string): string {
  const base = dayMs(todayISO);
  if (Number.isNaN(base)) return todayISO;
  const dow = new Date(base).getUTCDay();
  const shift = dow === 0 ? 1 : dow === 6 ? 2 : 0; // weekend → next Monday
  return mondayOf(isoOf(base + shift * DAY_MS));
}

/** How much of the working day must be left on the week's last working day
 *  for "the rest of this week" to still be worth planning. */
export const WEEK_HANDOVER_MINS = 120;

/**
 * The week a PLANNING SESSION opens on — `planningWeekStart`, plus the clock.
 * On your last working day, once less than `WEEK_HANDOVER_MINS` of it is left
 * (or once that day is behind you), there is nothing of this week to shape and
 * the plan opens on the next one. Before then it opens on this week, so a
 * Friday morning can still be filled.
 *
 * Measured against YOUR day's end and YOUR working days, not a fixed "Friday
 * 3pm": the same rule is ~2:30pm for a 4:30 finish and 5pm for a 7pm one (P16).
 * `planningWeekStart` stays the date-only answer to "what is this week" — the
 * crown, the sprint and the agent read that; only the plan's default moves.
 *
 * @param nowMin      minutes past midnight, in the user's zone
 * @param workEndMin  the working day's end, minutes past midnight
 * @param workingDays 0 = Sunday … 6 = Saturday
 */
export function planSessionWeekStart(
  todayISO: string,
  nowMin: number,
  workEndMin: number,
  workingDays: readonly number[] = [1, 2, 3, 4, 5],
): string {
  const week = planningWeekStart(todayISO);
  if (Number.isNaN(dayMs(todayISO)) || week !== mondayOf(todayISO)) return week; // the weekend already plans ahead
  const fromMonday = (d: number) => (d + 6) % 7;
  const days = workingDays.filter((d) => d >= 0 && d <= 6).map(fromMonday);
  if (!days.length) return week;
  const last = Math.max(...days);
  const today = fromMonday(dayOfWeek(todayISO));
  const left = today < last ? Infinity : today > last ? 0 : workEndMin - nowMin;
  return left < WEEK_HANDOVER_MINS ? isoOf(dayMs(week) + 7 * DAY_MS) : week;
}

/**
 * The span a project takes when it is committed to a week: Monday → Friday,
 * widened by whole weeks for anything that already spanned several. This is the
 * ONE placement formula — the desktop deck's drag, the phone's drop, the sprint
 * picker in the record, "bring it in" on the Priorities editor, and the agent's
 * create_priority all land identically because they all come through here.
 */
export function weekSpanFor(weekStartISO: string, widthWeeks = 1): { startDate: string; targetDate: string } {
  const w = Math.max(1, Math.floor(widthWeeks));
  return { startDate: weekStartISO, targetDate: isoOf(dayMs(weekStartISO) + ((w - 1) * 7 + 4) * DAY_MS) };
}

/** How many whole weeks a project currently occupies (1 without a start). */
export function spanWidthWeeks(p: Pick<SpanProject, "startDate" | "targetDate">): number {
  if (!p.startDate || !p.targetDate) return 1;
  const d = dayMs(p.targetDate) - dayMs(p.startDate);
  if (Number.isNaN(d)) return 1;
  return Math.max(1, Math.floor(d / (7 * DAY_MS)) + 1);
}

// ── the two membership rules ─────────────────────────────────────────────────

/**
 * Does the project's committed span cover any of this week's WORKING days
 * (Mon–Fri)?
 *
 * Weekdays, not the whole 7, on purpose: the deck anchors a span to its own
 * column's week start, which a user's `week_start` setting can put on a Sunday —
 * while the sprint week here is always Monday-based. Testing all 7 makes those
 * grids share a boundary day, so a project committed to *next* week leaks into
 * this one through that single overlapping Sunday.
 */
export function spansWeek(p: Pick<SpanProject, "startDate" | "targetDate">, weekStartISO: string): boolean {
  const monday = dayMs(weekStartISO);
  const saturday = monday + 5 * DAY_MS; // exclusive — Mon 00:00 → Sat 00:00
  if (!p.targetDate) return false; // no finish line = still needs a sprint
  const end = dayMs(p.targetDate) + DAY_MS - 1; // through the end of that day
  const start = p.startDate ? dayMs(p.startDate) : end;
  if (Number.isNaN(monday) || Number.isNaN(end) || Number.isNaN(start)) return false;
  return start < saturday && end >= monday;
}

/** Did the project ship *inside* this week? `shippedAt` is the only honest
 *  answer — `targetDate` is when it was DUE. */
export function shippedInWeek(p: Pick<SpanProject, "status" | "shippedAt">, weekStartISO: string): boolean {
  if (!isCompleteStatus(p.status) || !p.shippedAt) return false;
  const monday = dayMs(weekStartISO);
  const at = new Date(p.shippedAt).getTime();
  if (Number.isNaN(monday) || Number.isNaN(at)) return false;
  return at >= monday && at < monday + 7 * DAY_MS;
}

/** Parked. Named here because the carry rule below turns on it: parking is the
 *  explicit "not now", and it is how you stop a project following you forward. */
const PARKED_STATUS = "waiting";

/**
 * CARRYING — an open project whose committed week has already passed, and which
 * you never finished. It is not this week's *decision* and it is not gone: it's
 * work you still owe, on a week that is behind you.
 *
 * Without this rule an unfinished project fell off every week surface the moment
 * its span lapsed — the rail crown, the Week's Plan, the pull, the chat's slate —
 * while the On Deck deck went on drawing it in the "This week" column, because
 * the deck clamps a past due-date to column 0. Two surfaces, two answers to "is
 * this on my week", and the honest one was the one that made the work vanish.
 *
 * Deliberately NOT a write: nothing re-dates the project behind your back
 * (P3 — Nuvo proposes, you promote). The span still says what you committed to;
 * this only refuses to pretend the commitment expired quietly. The row carries
 * `carriedWeeks` so it reads as carried rather than as freshly chosen, and the
 * four ways out are all yours: ship it, give it another week, move it out, or
 * park it.
 *
 * Parked projects never carry — that IS the off-ramp. So does clearing the span
 * ("take it off the week"), which sends it back to needing a sprint.
 */
export function isCarrying(p: SpanProject, weekStartISO: string): boolean {
  if (!isOpenProjectStatus(p.status)) return false; // shipped / dropped are settled
  if (p.status === PARKED_STATUS) return false; // deliberately resting
  if (!p.targetDate) return false; // no finish line = needs a sprint, not carrying
  if (spansWeek(p, weekStartISO)) return false; // already committed to this week
  const monday = dayMs(weekStartISO);
  const end = dayMs(p.targetDate) + DAY_MS - 1;
  if (Number.isNaN(monday) || Number.isNaN(end)) return false;
  return end < monday; // its week is behind us
}

/** How many whole weeks past its committed week an open project has been
 *  carrying — 0 when it isn't. 1 = "its week was last week". The rail crown and
 *  the Week's Plan row render it as `wk N+1` ("this is its Nth+1 week"). */
export function carriedWeeks(p: SpanProject, weekStartISO: string): number {
  if (!isCarrying(p, weekStartISO)) return 0;
  const committed = dayMs(mondayOf(p.targetDate!));
  const monday = dayMs(weekStartISO);
  if (Number.isNaN(committed) || Number.isNaN(monday)) return 0;
  return Math.max(1, Math.round((monday - committed) / (7 * DAY_MS)));
}

/**
 * The week's WORK SET — committed to this week, or carrying into it. The union
 * both membership rules below are built on, so "on my week" cannot mean one
 * thing on the scoreboard and another in the pull.
 */
export function worksThisWeek(p: SpanProject, weekStartISO: string): boolean {
  return spansWeek(p, weekStartISO) || isCarrying(p, weekStartISO);
}

/**
 * THE SLATE — what this week owes, for the scoreboard.
 *
 * Keeps a project that shipped *inside* this week: finishing your biggest thing
 * on Wednesday must not erase it from the week's plan and quietly shrink
 * "N of M landed". One that shipped in an earlier week is correctly gone.
 *
 * Keeps an unfinished project whose week has passed, for the mirror reason: a
 * project you *didn't* finish must not erase itself either. It arrives marked
 * (`carriedWeeks`), never as a fresh choice.
 */
export function isOnSlate(p: SpanProject, weekStartISO: string): boolean {
  if (isDroppedStatus(p.status)) return false;
  if (!worksThisWeek(p, weekStartISO)) return false;
  return isCompleteStatus(p.status) ? shippedInWeek(p, weekStartISO) : true;
}

/**
 * ON DECK — what you can still WORK on this week. The planning/pull question, so
 * shipped and dropped projects are correctly gone. (For the scoreboard, which
 * must keep what you shipped, use `isOnSlate`.)
 */
export function isOnDeckThisWeek(p: SpanProject, weekStartISO: string): boolean {
  if (!isOpenProjectStatus(p.status)) return false;
  return worksThisWeek(p, weekStartISO);
}

/** A project that exists but has no week yet — the "needs a sprint" pool, the
 *  candidates any surface offers when you're adding to the slate. */
export function needsASprint(p: SpanProject): boolean {
  return isOpenProjectStatus(p.status) && !p.targetDate;
}

/** Render order for a week: what you chose for THIS week first, then what is
 *  carrying, longest-carrying last. Stable, so equal ranks keep the order they
 *  arrived in. Here rather than in a surface so the chat lists the week in the
 *  same order the rail crown draws it. */
export function slateOrder(a: SpanProject, b: SpanProject, weekStartISO: string): number {
  const ca = carriedWeeks(a, weekStartISO);
  const cb = carriedWeeks(b, weekStartISO);
  if (ca > 0 !== cb > 0) return ca > 0 ? 1 : -1;
  return ca - cb;
}

/** Ids on the slate, in slate order. The whole derivation in one call, so a
 *  surface can never "nearly" implement it. */
export function deriveSlateIds<T extends SpanProject & { id: string }>(projects: T[], weekStartISO: string): string[] {
  return projects
    .filter((p) => isOnSlate(p, weekStartISO))
    .sort((a, b) => slateOrder(a, b, weekStartISO))
    .map((p) => p.id);
}

/** Ids workable this week, in the order given. */
export function deriveOnDeckIds<T extends SpanProject & { id: string }>(projects: T[], weekStartISO: string): string[] {
  return projects.filter((p) => isOnDeckThisWeek(p, weekStartISO)).map((p) => p.id);
}

// ── the two write acts ───────────────────────────────────────────────────────
// A patch, not a write. Each runtime applies it with its own client (the browser
// through `useVertical.updateProject`, the agent through the service role), but
// what the act MEANS is decided once, here — so "bring it into the week" cannot
// mean one thing on a thumb and another in the chat.

/** Bring a project onto a week's slate. `null` when it is already there — the
 *  caller can then say "already this week's" instead of writing a no-op. */
export function bringIntoWeekPatch(
  p: SpanProject,
  weekStartISO: string,
  // The literal type (not `string`) keeps the patch assignable to the client's
  // `Partial<Project>` without the kernel importing the client's status union.
): { startDate: string; targetDate: string; status?: "in_progress" } | null {
  if (spansWeek(p, weekStartISO)) return null;
  const span = weekSpanFor(weekStartISO, spanWidthWeeks(p));
  // A backlog project being pulled into a week is being started.
  return p.status === "backlog" ? { ...span, status: "in_progress" } : span;
}

/** Take a project off the week — back to "needs a sprint", work intact. The
 *  exact inverse of the above, and the same act as dragging its card off. */
export function takeOffWeekPatch(): { startDate: null; targetDate: null } {
  return { startDate: null, targetDate: null };
}

/**
 * Give a project **another week** — keep it starting where it starts, push its
 * finish out by one. The remediation when a week has room for some of a
 * project's work but not all of it: the same project simply runs longer, which
 * is what an On Deck span already means. One project, one outcome, one pace
 * number — a second "Part 2" *project* would be a new object with a near-identical
 * name and no outcome of its own, and would split the ship and pace math in two.
 *
 * "Another week" always means **at least through the week you're standing in.**
 * For a project that lapsed weeks ago, widening by one from its own start landed
 * the new finish line still in the past — the act ran, the row didn't move, and
 * the only remedy a carried project is offered did nothing.
 */
export function spanAnotherWeekPatch(
  p: Pick<SpanProject, "startDate" | "targetDate">,
  weekStartISO: string,
): { startDate: string; targetDate: string } {
  const start = p.startDate ?? weekStartISO;
  const widened = spanWidthWeeks({ startDate: start, targetDate: p.targetDate }) + 1;
  // Weeks from its start to the asked week, +1 so the span reaches through it.
  const reachesHere = Math.round((dayMs(mondayOf(weekStartISO)) - dayMs(mondayOf(start))) / (7 * DAY_MS)) + 1;
  return weekSpanFor(start, Math.max(widened, reachesHere));
}

/**
 * Move a project **out to the next week**, keeping how long it runs. The
 * remediation when none of it fits: it isn't dropped and it isn't half-done, it's
 * deliberately later — the honest answer to "this week can't carry it".
 */
export function pushToNextWeekPatch(
  p: Pick<SpanProject, "startDate" | "targetDate">,
  weekStartISO: string,
): { startDate: string; targetDate: string } {
  const nextMonday = isoOf(dayMs(weekStartISO) + 7 * DAY_MS);
  return weekSpanFor(nextMonday, spanWidthWeeks(p));
}

// ── a project's time on the calendar ─────────────────────────────────────────
// Deferring a project used to write its span and stop. The sitting stayed on the
// grid and its tasks kept their dates, so the calendar went on promising a
// Thursday the week no longer owed — and the nightly rollover then carried those
// tasks into Today every morning, for a project that was on no week at all.
//
// So leaving a week is two writes, decided once: the span patch above, and this
// — WHICH blocks and WHICH work come off the calendar. A plan, not a write: the
// browser applies it through the outbox with one undo, the agent through the
// service role, and a tap and a chat message clear exactly the same things.

/** A task, as far as "is it on the calendar" cares. */
export interface TimedTask {
  id: string;
  projectId: string | null;
  status: string;
  /** YYYY-MM-DD — the day it's planned for, timed or not */
  doDate: string | null;
  slotId: string | null;
}

/** A slot, as far as the same question cares. */
export interface TimedSlot {
  id: string;
  projectId: string | null;
  doDate: string;
  /** one occurrence of a series — a standing dedication, never this act's to delete */
  recurring: boolean;
}

/** What comes off the calendar. `removeSlotIds` are deleted; `emptySlotIds` are
 *  recurring occurrences that stay standing and lose only their contents;
 *  `taskIds` go back to the project with no day and no time. */
export interface TimeClearing {
  removeSlotIds: string[];
  emptySlotIds: string[];
  taskIds: string[];
}

/** The days an act clears. `toISO: null` is open-ended — everything ahead. */
export interface ClearRange {
  fromISO: string;
  toISO: string | null;
}

const isLiveTask = (t: TimedTask): boolean => t.status !== "done" && t.status !== "trashed";

/**
 * The range each deferral clears — always **from today forward**. What already
 * happened this week is the record of the week and stays where it is.
 *
 *  - `take_off`  → everything ahead: the project has no week, so no day of it
 *                  is still owed.
 *  - `next_week` → the rest of the week it is leaving. Time already placed in
 *                  the week it's moving to is exactly where it should be.
 */
export function deferralClearRange(
  act: "take_off" | "next_week",
  weekStartISO: string,
  todayISO: string,
): ClearRange {
  if (act === "take_off") return { fromISO: todayISO, toISO: null };
  const monday = mondayOf(weekStartISO);
  const fromISO = dayMs(todayISO) > dayMs(monday) ? todayISO : monday;
  return { fromISO, toISO: isoOf(dayMs(monday) + 6 * DAY_MS) };
}

/**
 * Which of a project's blocks and work come off the calendar in a range.
 *
 * Done work never moves — a completed block is evidence (P6). A recurring slot
 * is emptied, not deleted: it is time you protect every week, and one week's
 * deferral is no reason to cut a hole in the series.
 */
export function clearProjectTime(
  projectId: string,
  range: ClearRange,
  tasks: TimedTask[],
  slots: TimedSlot[],
): TimeClearing {
  const from = dayMs(range.fromISO);
  const to = range.toISO == null ? Infinity : dayMs(range.toISO);
  const inRange = (iso: string | null): boolean => {
    if (!iso) return false;
    const ms = dayMs(iso);
    return ms >= from && ms <= to;
  };

  const mine = slots.filter((s) => s.projectId === projectId && inRange(s.doDate));
  const cleared = new Set(mine.map((s) => s.id));

  return {
    removeSlotIds: mine.filter((s) => !s.recurring).map((s) => s.id),
    emptySlotIds: mine.filter((s) => s.recurring).map((s) => s.id),
    taskIds: tasks
      .filter(
        (t) =>
          t.projectId === projectId &&
          isLiveTask(t) &&
          ((t.slotId != null && cleared.has(t.slotId)) || inRange(t.doDate)),
      )
      .map((t) => t.id),
  };
}

/** Free ONE block: the project stays on its week and the work inside goes loose.
 *  Everything live in the slot is released, whoever it belongs to — a task left
 *  on the day with its block gone is the calendar half-telling the truth. */
export function clearSlotTime(slot: Pick<TimedSlot, "id" | "recurring">, tasks: TimedTask[]): TimeClearing {
  return {
    removeSlotIds: slot.recurring ? [] : [slot.id],
    emptySlotIds: slot.recurring ? [slot.id] : [],
    taskIds: tasks.filter((t) => t.slotId === slot.id && isLiveTask(t)).map((t) => t.id),
  };
}

/** Where an open task rests when it has no day (D-260): dated → planned; under a
 *  project or initiative, or committed to a week → backlog; anything else → the
 *  Inbox. **A domain tag alone is not a home** — a task with only a domain and no
 *  date showed in no list (not the Inbox, not a day, not the week), so a cleared
 *  date or a `#domain` capture made work vanish. Every write that un-dates,
 *  un-completes, restores or creates a task decides its status here. */
export function restingTaskStatus(t: {
  do_date?: string | null;
  project_id?: string | null;
  initiative_id?: string | null;
  sprint_id?: string | null;
  standing_id?: string | null;
}): "planned" | "backlog" | "inbox" {
  if (t.do_date) return "planned";
  return hasHome(t) ? "backlog" : "inbox";
}

/** Does an undated task have a list that shows it? A project, an initiative,
 *  the week — or, since D-263, a standing slot's queue (`standing_id`, the
 *  slot's SERIES). A domain tag alone is still not a home (D-260). */
export function hasHome(t: {
  project_id?: string | null;
  initiative_id?: string | null;
  sprint_id?: string | null;
  standing_id?: string | null;
}): boolean {
  return Boolean(t.project_id || t.initiative_id || t.sprint_id || t.standing_id);
}

/** Where released work rests, in row shape (both runtimes write `tasks` rows).
 *  Work with a home (a project, or a standing slot's queue — pass `hasHome(t)`)
 *  goes back to it; a capture that was only riding the block goes back to the
 *  inbox — the same rule as `backToInbox`. */
export function releasedTaskPatch(homed: boolean): {
  do_date: null;
  start_time: null;
  slot_id: null;
  status: "backlog" | "inbox";
} {
  return { do_date: null, start_time: null, slot_id: null, status: homed ? "backlog" : "inbox" };
}

// ── A standing slot's queue (D-263, docs/slot-queue.md) ─────────────────────
// A standing slot is a HOME, like a project: work put in it waits in the
// backlog for a time, and counts only once it is committed to a week. The queue
// hangs on the slot's SERIES (`tasks.standing_id` → `recurrences.id`), never on
// an occurrence — a repeat edit deletes and re-stamps every future occurrence,
// and a queue kept on them would go with them. Later sittings are therefore a
// FORECAST computed from the order (`forecastSittings`), never stored.

/** What an un-estimated task weighs when a sitting is filled. The same 30 the
 *  week's router and the batcher have always assumed. */
export const DEFAULT_TASK_MINUTES = 30;

/** A position at the FRONT of a queue, given the orders already in it. */
export function queueFront(orders: (number | null | undefined)[]): number {
  const xs = orders.filter((o): o is number => typeof o === "number");
  return xs.length ? Math.min(...xs) - 1 : 0;
}

/** A position at the BACK of a queue. */
export function queueBack(orders: (number | null | undefined)[]): number {
  const xs = orders.filter((o): o is number => typeof o === "number");
  return xs.length ? Math.max(...xs) + 1 : 0;
}

/** Put a task in a standing slot's queue: it leaves wherever it was timed or
 *  weeked and WAITS — backlog, homed by the series. Sorting an Inbox capture
 *  into a slot is exactly this patch. */
export function queueTaskPatch(standingId: string, order: number): {
  standing_id: string;
  standing_order: number;
  do_date: null;
  start_time: null;
  slot_id: null;
  sprint_id: null;
  status: "backlog";
} {
  return {
    standing_id: standingId,
    standing_order: order,
    do_date: null,
    start_time: null,
    slot_id: null,
    sprint_id: null,
    status: "backlog",
  };
}

/** Commit a queued task to one sitting (an occurrence) of this week. The queue
 *  membership stays — commit only ADDS the placement, so taking it back out
 *  never has to remember where it came from. */
export function commitToSittingPatch(
  occurrence: { id: string; do_date: string },
  sprintId: string | null,
): { slot_id: string; do_date: string; start_time: null; sprint_id: string | null; status: "planned" } {
  return { slot_id: occurrence.id, do_date: occurrence.do_date, start_time: null, sprint_id: sprintId, status: "planned" };
}

/** Work placed straight into a standing slot's sitting — dropped on the block,
 *  or picked in the phone's "Put in a slot" — joins that slot's queue as
 *  committed work, so if it isn't done it comes back to the queue, not the
 *  Inbox. `standing_order` stays null: the rollover gives it the queue's front
 *  when it returns. An occurrence of a plain repeating slot (no domain or
 *  project) is not a home, and a task already homed there keeps its place. */
export function joinSittingPatch(
  occurrence: { recurrence_id?: string | null; domain_id?: string | null; project_id?: string | null },
  task: { standing_id?: string | null },
): { standing_id: string } | Record<string, never> {
  const series = occurrence.recurrence_id;
  if (!series || !(occurrence.domain_id || occurrence.project_id)) return {};
  if (task.standing_id === series) return {};
  return { standing_id: series };
}

/** A committed task goes back to the queue — to the FRONT by default: it was
 *  first in line for that sitting, so it is first in line for the next. Used by
 *  "take out of this sitting", a deleted occurrence, and the rollover. */
export function uncommitPatch(frontOrder: number): {
  slot_id: null;
  do_date: null;
  start_time: null;
  sprint_id: null;
  standing_order: number;
  status: "backlog";
} {
  return { slot_id: null, do_date: null, start_time: null, sprint_id: null, standing_order: frontOrder, status: "backlog" };
}

/** Take a task out of a standing slot altogether. It rests wherever it still
 *  has a home (its project), else in the Inbox — never in a backlog nobody lists. */
export function dequeuePatch(t: { project_id?: string | null; initiative_id?: string | null }): {
  standing_id: null;
  standing_order: null;
  slot_id: null;
  do_date: null;
  start_time: null;
  sprint_id: null;
  status: "backlog" | "inbox";
} {
  return {
    standing_id: null,
    standing_order: null,
    slot_id: null,
    do_date: null,
    start_time: null,
    sprint_id: null,
    status: hasHome({ project_id: t.project_id, initiative_id: t.initiative_id }) ? "backlog" : "inbox",
  };
}

export interface ForecastItem {
  id: string;
  minutes: number | null | undefined;
}
export interface ForecastSitting {
  /** Usually the occurrence's date (or id); opaque to the rule. */
  key: string;
  /** How long the sitting is. */
  minutes: number;
  /** Minutes it already holds (committed work). A part-full sitting never
   *  takes an oversize item — only an empty one does. */
  used?: number;
}
export interface Forecast {
  sittings: { key: string; ids: string[]; used: number; minutes: number }[];
  /** Queue items past the last sitting given. */
  later: string[];
}

/** Lay a queue, in order, over the coming sittings. Cap, don't cram
 *  (docs/standing-slots.md decision 1): an item that would overflow a sitting
 *  that already holds work starts the next one; an item longer than a whole
 *  sitting gets one to itself rather than being dropped. Pure; nothing it
 *  returns is ever written — moving a task "into" a later sitting is only a
 *  reorder. */
export function forecastSittings(
  queue: ForecastItem[],
  sittings: ForecastSitting[],
  fallbackMinutes: number = DEFAULT_TASK_MINUTES,
): Forecast {
  const out: Forecast = { sittings: sittings.map((s) => ({ key: s.key, ids: [] as string[], used: s.used ?? 0, minutes: s.minutes })), later: [] };
  let k = 0;
  for (const item of queue) {
    const m = item.minutes != null && item.minutes > 0 ? item.minutes : fallbackMinutes;
    while (k < out.sittings.length && out.sittings[k].used > 0 && out.sittings[k].used + m > out.sittings[k].minutes) k++;
    if (k >= out.sittings.length) {
      out.later.push(item.id);
      continue;
    }
    out.sittings[k].ids.push(item.id);
    out.sittings[k].used += m;
  }
  return out;
}

/** The same two patches in row shape, for the runtime that speaks snake_case. */
export function toRowPatch(patch: { startDate: string | null; targetDate: string | null; status?: string }): Record<string, unknown> {
  const out: Record<string, unknown> = { start_date: patch.startDate, target_date: patch.targetDate };
  if (patch.status) out.status = patch.status;
  return out;
}

// ── Significant — did the finished hours go toward an initiative? (D-203) ────
// The fourth reading (docs/outcome-readings.md §2). A finished minute is
// SIGNIFICANT when the work belongs to a project that is attached to an
// initiative: work that ladders up to a bet you made, not merely work you
// scheduled. Everything else is OTHER — loose tasks, upkeep, projects with no
// initiative, meetings that count toward nothing.
//
// Here, not in `src/lib`, because it is a week rule over plain data and the
// assistant may one day be asked "was I just busy?" — it must answer from the
// same arithmetic the crown draws (one rule, two runtimes).
//
// The parent rule holds: a parented task belongs to its PARENT's initiative,
// read off the project, never off the task's own denormalized copy (D-088). A
// task with no project is other, whatever its own initiative copy says — the
// settled definition is "a project attached to an initiative".
//
// `null` when the account has no initiatives at all (P7, P16): a stranger is
// never scored against a ladder they haven't built.

/** A task, as far as "where did its finished minutes go" cares. */
export interface SignificanceTask {
  projectId: string | null;
  status: string;
  /** ISO instant it was completed */
  completedAt: string | null;
  /** its estimate, in minutes */
  estimateMins: number;
  /** the length of the block it was placed in, when it had one — preferred */
  blockMins?: number | null;
}

/** An attended event, already filtered to the week and to what counts as an
 *  actual. `projectId` is the project its *Counts toward* resolves to, when it
 *  resolves to one — today D-142 resolves to a DOMAIN, so callers pass null and
 *  every meeting is other. */
export interface SignificanceEvent {
  mins: number;
  projectId: string | null;
}

export interface WeekSignificance {
  /** finished minutes on work whose project belongs to an initiative */
  initiativeMins: number;
  /** every other finished minute */
  otherMins: number;
}

/** THE rule, once: the projects whose work counts toward an initiative — a
 *  project attached to an initiative that exists. Both readings below (hours
 *  and tasks) ask it; nothing else may decide it. */
export function ladderedProjectIds(
  projects: readonly { id: string; initiativeId: string | null }[],
  initiativeIds: readonly string[],
): Set<string> {
  const bets = new Set(initiativeIds);
  return new Set(projects.filter((p) => p.initiativeId != null && bets.has(p.initiativeId)).map((p) => p.id));
}

export function weekSignificance(input: {
  /** the week's window, [startMs, endMs) — the caller owns which week */
  startMs: number;
  endMs: number;
  tasks: SignificanceTask[];
  projects: { id: string; initiativeId: string | null }[];
  initiativeIds: string[];
  events?: SignificanceEvent[];
}): WeekSignificance | null {
  if (input.initiativeIds.length === 0) return null;
  const laddered = ladderedProjectIds(input.projects, input.initiativeIds);
  const counts = (projectId: string | null) => projectId != null && laddered.has(projectId);

  let initiativeMins = 0;
  let otherMins = 0;
  for (const t of input.tasks) {
    if (t.status !== "done" && !isCompleteStatus(t.status)) continue;
    if (!t.completedAt) continue;
    const at = Date.parse(t.completedAt);
    if (!(at >= input.startMs && at < input.endMs)) continue;
    const mins = Math.max(0, t.blockMins != null && t.blockMins > 0 ? t.blockMins : t.estimateMins || 0);
    if (counts(t.projectId)) initiativeMins += mins;
    else otherMins += mins;
  }
  for (const e of input.events ?? []) {
    const mins = Math.max(0, e.mins || 0);
    if (counts(e.projectId)) initiativeMins += mins;
    else otherMins += mins;
  }
  return { initiativeMins, otherMins };
}

/** Significant, counted in TASKS (D-206) — the week crown's split. Of the done
 *  tasks handed in (the caller owns which: the crown hands its slate's pieces),
 *  how many belong to a project that ladders to an initiative. The same rule as
 *  `weekSignificance` (`ladderedProjectIds`), the parent rule included: a task
 *  with no project is other. Meetings never enter it — they can't point at a
 *  project. Hours stay `weekSignificance`'s, for the Review.
 *
 *  `null` when the account has no initiatives (P7, P16). */
export function doneTaskSignificance(input: {
  tasks: readonly { projectId: string | null; status: string }[];
  projects: readonly { id: string; initiativeId: string | null }[];
  initiativeIds: readonly string[];
}): { initiativeTasks: number; otherTasks: number } | null {
  if (input.initiativeIds.length === 0) return null;
  const laddered = ladderedProjectIds(input.projects, input.initiativeIds);
  let initiativeTasks = 0;
  let otherTasks = 0;
  for (const t of input.tasks) {
    if (!isCompleteStatus(t.status)) continue;
    if (t.projectId != null && laddered.has(t.projectId)) initiativeTasks++;
    else otherTasks++;
  }
  return { initiativeTasks, otherTasks };
}

// ── readiness, from the day to the season (D-209, docs/readiness-ladder.md) ─

/** The quarter a date falls in, as its first day ('YYYY-MM-DD'). UTC date math
 *  on the calendar date, like every rule here. */
export function quarterStartISO(dateISO: string): string {
  const [y, m] = dateISO.split("-").map(Number);
  const q = Math.floor((m - 1) / 3) * 3 + 1;
  return `${y}-${String(q).padStart(2, "0")}-01`;
}

/** A key result as far as "is this bet moving" cares. */
export interface MovingKr {
  baseline: number | null;
  current: number | null;
  updatedAt: string | null;
}

/** Has this key result's number moved this quarter? A key result keeps no
 *  history, only its current value, so "moved" is read as: the number differs
 *  from where it started AND the row was written this quarter. A stand-in until
 *  a dedicated value-changed stamp exists (docs/readiness-ladder.md §7). */
export function krMovedSince(kr: MovingKr, sinceISO: string): boolean {
  if (kr.current == null || kr.updatedAt == null) return false;
  if (kr.baseline != null && kr.current === kr.baseline) return false;
  return kr.updatedAt.slice(0, 10) >= sinceISO;
}

/** **Moving**: the initiatives whose number moved this quarter. Significance
 *  counts only work toward these (D-209: "toward a moving bet"), so busywork on
 *  a stalled bet stays grey until you record progress. */
export function movingInitiativeIds(
  initiatives: readonly { id: string; keyResults: readonly MovingKr[] }[],
  todayISO: string,
): string[] {
  const since = quarterStartISO(todayISO);
  return initiatives.filter((i) => i.keyResults.some((kr) => krMovedSince(kr, since))).map((i) => i.id);
}

/** What the day is made of — the tasks dated today, as far as closing it cares. */
export interface DayTask {
  id: string;
  status: string;
  completedAt: string | null;
  rollCount: number;
  recurrenceId: string | null;
  /** an agent's task (D-250) — handed off, open or done by it — isn't the
   *  operator's day */
  handedTo?: string | null;
}

export interface DayReadiness {
  total: number;
  done: number;
  /** every one of today's own tasks is done */
  closed: boolean;
  /** when the last of them was finished (ISO), once the day is closed */
  closedAt: string | null;
}

/** **The day** (D-209): today's own tasks — everything dated today, except a
 *  repeating task's occurrence that rolled in from an earlier day. A pile-up
 *  never makes the day unwinnable; finishing one still counts. Closes when the
 *  last one is done, at whatever hour that is. An empty day never closes (P7:
 *  nothing to finish is not a win). */
export function dayReadiness(tasks: readonly DayTask[]): DayReadiness {
  const own = tasks.filter(
    (t) =>
      t.status !== "trashed" &&
      !t.handedTo &&
      (isCompleteStatus(t.status) || !(t.recurrenceId != null && t.rollCount > 0)),
  );
  const done = own.filter((t) => isCompleteStatus(t.status));
  const closed = own.length > 0 && done.length === own.length;
  const closedAt = closed
    ? done.reduce<string | null>((m, t) => (t.completedAt && (!m || t.completedAt > m) ? t.completedAt : m), null)
    : null;
  return { total: own.length, done: done.length, closed, closedAt };
}

/** **Fits** (D-209): the week's project hours against capacity close inside
 *  70–100%. Under is room, over is overflow; neither is a verdict. */
export const FITS_LOW = 0.7;
export function fitsCapacity(demandMins: number, capacityMins: number): "under" | "fits" | "over" {
  if (capacityMins <= 0) return demandMins > 0 ? "over" : "under";
  const r = demandMins / capacityMins;
  return r > 1 ? "over" : r >= FITS_LOW ? "fits" : "under";
}

/** Is this task with an agent right now (D-250)? A handed task is no longer
 *  the operator's hour, so it leaves the week's demand — on both runtimes.
 *  Done work isn't "with" anyone; `handed_to` stays on it only so the row can
 *  say who finished it. */
export function isHandedOff(task: { handed_to?: string | null; status?: string | null }): boolean {
  return Boolean(task.handed_to) && task.status !== "done" && task.status !== "trashed";
}
