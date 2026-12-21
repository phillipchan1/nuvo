import { useCallback, useMemo } from "react";
import { releaseQueue, returnSittingToQueue } from "./standingRelease";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { invokeQuiet, mirrorTask, supabase } from "../lib/supabase";
import { invalidateWhenSafe, makeOp, queueWrite } from "../lib/sync";
import { insertTaskCache, patchCaches } from "./useTasks";
import { fetchSlotOccurrences, insertSlotCache, patchSlotCaches, putSlotInCaches, SLOT_OCCURRENCES_KEY, type SlotOccurrenceRef } from "./useSlots";
import {
  DEFAULT_DURATION_MINUTES,
  type Recurrence,
  ruleOf,
  type Slot,
  type Task,
} from "../lib/types";
import { HORIZON_DAYS, expandRule, shouldClearOccurrence, type RecurrenceRule } from "../lib/recurrence";
import { addDays } from "date-fns";
import { parseDateISO, toDateISO, todayISO } from "../lib/dates";
import { useSettings } from "./useSettings";

export { HORIZON_DAYS } from "../lib/recurrence";

export const REC_COLS =
  "id, user_id, kind, freq, interval, byweekday, bymonthday, bysetpos, bymonth, anchor_date, until_date, max_count, exdates, title, duration_minutes, time_of_day_minutes, project_id, domain_id, priority, color, active, last_materialized";

/** Local ISO instant for a date + minutes-after-midnight (app lives in APP_TZ). */
function occurrenceStartISO(dateISO: string, minutes: number): string {
  const [y, m, d] = dateISO.split("-").map(Number);
  return new Date(y, m - 1, d, Math.floor(minutes / 60), minutes % 60, 0, 0).toISOString();
}

function buildOccurrenceTask(rec: Recurrence, dateISO: string, id: string): Task {
  return {
    id,
    user_id: "",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    title: rec.title,
    notes: "",
    status: "planned",
    do_date: dateISO,
    start_time:
      rec.time_of_day_minutes != null ? occurrenceStartISO(dateISO, rec.time_of_day_minutes) : null,
    duration_minutes: rec.duration_minutes,
    deadline: null,
    priority: rec.priority,
    roll_count: 0,
    completed_at: null,
    trashed_at: null,
    project_id: rec.project_id,
    initiative_id: null,
    domain_id: rec.domain_id,
    key_result_id: null,
    sprint_id: null,
    big_rock_id: null,
    energy: null,
    assignee: "me",
    prework: "",
    prework_at: null,
    suggestion: null,
    suggested_at: null,
    google_event_id: null,
    sort_order: 9999,
    slot_id: null,
    parent_task_id: null,
    recurrence_id: rec.id,
    recurrence_date: dateISO,
    recurrence_overridden: false,
    task_labels: [],
  };
}

function buildOccurrenceSlot(rec: Recurrence, dateISO: string, id: string): Slot {
  const minutes = rec.time_of_day_minutes ?? 9 * 60;
  return {
    id,
    user_id: "",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    title: rec.title,
    do_date: dateISO,
    start_time: occurrenceStartISO(dateISO, minutes),
    duration_minutes: rec.duration_minutes,
    project_id: rec.project_id,
    domain_id: rec.domain_id,
    color: rec.color,
    google_event_id: null,
    recurrence_id: rec.id,
    recurrence_date: dateISO,
    recurrence_overridden: false,
  };
}

/** The template payload shared by both create paths. */
export interface SeriesTemplate {
  title: string;
  duration_minutes: number;
  /** Start minutes-after-midnight; null = a dated to-do with no block (tasks). */
  time_of_day_minutes: number | null;
  project_id?: string | null;
  domain_id?: string | null;
  priority?: Task["priority"];
  color?: string | null;
}


/**
 * Which dates a series already has occupied, read from the caches the rest of
 * the app already fills. This is the local answer to the
 * `select recurrence_date where recurrence_id = …` that used to gate
 * materialisation on the network.
 *
 * Tasks are answered by `["tasks", "all"]`. Slots have no such pool — every
 * slot query is a date range — so their authority is `["slot-occurrences"]`,
 * loaded on demand. A range fragment under-reports dates outside its window;
 * null when the authority has not loaded means skip, never "empty".
 *
 * `fresh` is the one exception: the series id was minted in this call, so it
 * cannot already occupy a date. A missing pool is an empty set, plus whatever
 * this id was just patched onto (the anchor a convert adopts).
 *
 * Loaded fragments are always unioned in. A freshly queued occurrence lands in
 * whichever list it joins, and missing it would materialise that date twice.
 */
function datesInFragments(
  qc: QueryClient,
  root: "tasks" | "slots",
  recurrenceId: string,
): Set<string> {
  const dates = new Set<string>();
  for (const [, rows] of qc.getQueriesData<{ recurrence_id?: string | null; recurrence_date?: string | null }[]>({
    queryKey: [root],
  })) {
    if (!Array.isArray(rows)) continue;
    for (const r of rows) {
      if (r.recurrence_id === recurrenceId && r.recurrence_date) dates.add(r.recurrence_date);
    }
  }
  return dates;
}

function occurrenceDates(
  qc: QueryClient,
  kind: "task" | "slot",
  recurrenceId: string,
  opts?: { fresh?: boolean },
): Set<string> | null {
  if (kind === "task") {
    const pool = qc.getQueryData(["tasks", "all"]);
    if (!pool && !opts?.fresh) return null;
    return datesInFragments(qc, "tasks", recurrenceId);
  }

  const pool = qc.getQueryData<SlotOccurrenceRef[]>(SLOT_OCCURRENCES_KEY);
  if (!pool) {
    if (!opts?.fresh) return null;
    return datesInFragments(qc, "slots", recurrenceId);
  }
  const dates = new Set<string>();
  for (const r of pool) {
    if (r.recurrence_id === recurrenceId && r.recurrence_date) dates.add(r.recurrence_date);
  }
  for (const d of datesInFragments(qc, "slots", recurrenceId)) dates.add(d);
  return dates;
}

/** Load the slot occurrence index when it is not already in cache. A failure
 *  (offline, never cached) leaves it unknown — callers skip unless the series
 *  was just minted. */
async function ensureSlotOccurrenceIndex(qc: QueryClient): Promise<void> {
  if (qc.getQueryData(SLOT_OCCURRENCES_KEY)) return;
  try {
    await qc.fetchQuery({
      queryKey: SLOT_OCCURRENCES_KEY,
      queryFn: fetchSlotOccurrences,
      staleTime: Infinity,
    });
  } catch {
    // Unknown stays unknown.
  }
}

/** Every active series — drives top-up materialization and rule lookups. */
export function useRecurrences() {
  return useQuery({
    queryKey: ["recurrences"],
    queryFn: async (): Promise<Recurrence[]> => {
      const { data, error } = await supabase.from("recurrences").select(REC_COLS).eq("active", true);
      if (error) throw error;
      return data as Recurrence[];
    },
  });
}

export function useRecurrenceMutations() {
  const qc = useQueryClient();
  const { settings } = useSettings();
  const defaultDurationMins = settings?.default_task_duration_minutes ?? DEFAULT_DURATION_MINUTES;

  const invalidate = useCallback(() => {
    invalidateWhenSafe(qc, "tasks", ["tasks"]);
    invalidateWhenSafe(qc, "slots", ["slots"]);
    invalidateWhenSafe(qc, "recurrences", ["recurrences"]);
  }, [qc]);

  /**
   * Fill in every missing occurrence of one series within [from, horizon],
   * skipping exdates and dates that already have a row.
   *
   * Note: occurrences are NOT pushed to the Google "Nuvo" mirror here. Firing
   * one mirror write per occurrence meant ~25 concurrent edge-function calls,
   * which race on the shared OAuth token refresh and cascade into 500s. The
   * rows live in Nuvo regardless; phone-mirroring a series is a follow-up.
   */
  /**
   * Fill in a series' missing occurrences, entirely from the cache.
   *
   * This used to ask the server which dates already existed, and that single
   * read is what kept recurrences online-only (N-15): queued offline, you got a
   * series row with no occurrences — a commitment that displayed but did not
   * exist. The client already holds every task and slot with its
   * `recurrence_id` / `recurrence_date`, so the question is answerable locally
   * and materialisation becomes a pure computation plus queued writes.
   *
   * Resolves true only when it actually wrote occurrences — see `materializeAll`.
   */
  const materializeSeries = useCallback(async (
    rec: Recurrence,
    fromISO: string,
    /** A series id minted in this call. Its dates cannot already exist, so a
     *  missing occurrence pool is empty rather than unknown. */
    opts?: { fresh?: boolean },
  ): Promise<boolean> => {
    const toISO = toDateISO(addDays(parseDateISO(todayISO()), HORIZON_DAYS));
    const dates = expandRule(ruleOf(rec), rec.anchor_date, fromISO, toISO, rec.exdates);
    if (dates.length === 0) return false;

    // "I cannot see any occurrences" and "there are no occurrences" are
    // different facts, and conflating them is catastrophic here: materialise
    // runs on app open, potentially before the task query has resolved, so an
    // unloaded cache made every date in the horizon look missing and queued a
    // fresh insert for each one. Observed: 385 ops, every one rejected by
    // `tasks_recurrence_occurrence_uniq` and parked. Unknown must mean skip.
    // A just-minted id is the exception — see `occurrenceDates`.
    if (rec.kind === "slot") await ensureSlotOccurrenceIndex(qc);
    const have = occurrenceDates(qc, rec.kind, rec.id, opts);
    if (!have) return false;
    const missing = dates.filter((d) => !have.has(d));
    if (missing.length === 0) return false;

    if (rec.kind === "task") {
      // One op per occurrence with a client-minted id. A batch insert has no
      // safe retry — a half-landed batch leaves the series with holes and the
      // replay cannot tell which rows made it. Per-row upserts are each
      // idempotent, so a partial delivery simply completes on the next drain.
      for (const d of missing) {
        const id = crypto.randomUUID();
        insertTaskCache(qc, buildOccurrenceTask(rec, d, id));
        await queueWrite(
          makeOp("tasks", "insert", id, {
            title: rec.title,
            status: "planned",
            do_date: d,
            start_time: rec.time_of_day_minutes != null ? occurrenceStartISO(d, rec.time_of_day_minutes) : null,
            duration_minutes: rec.duration_minutes,
            priority: rec.priority,
            project_id: rec.project_id,
            domain_id: rec.domain_id,
            recurrence_id: rec.id,
            recurrence_date: d,
          }),
        );
      }
    } else {
      const minutes = rec.time_of_day_minutes ?? 9 * 60;
      for (const d of missing) {
        const id = crypto.randomUUID();
        insertSlotCache(qc, buildOccurrenceSlot(rec, d, id));
        await queueWrite(
          makeOp("slots", "insert", id, {
            title: rec.title,
            do_date: d,
            start_time: occurrenceStartISO(d, minutes),
            duration_minutes: rec.duration_minutes,
            project_id: rec.project_id,
            domain_id: rec.domain_id,
            color: rec.color,
            recurrence_id: rec.id,
            recurrence_date: d,
          }),
        );
      }
    }

    await queueWrite(makeOp("recurrences", "update", rec.id, { last_materialized: toISO }));
    return true;
  }, [qc]);

  /**
   * Top up every active series — called on app open and after rollover.
   *
   * Returns **false when it declined to run** because the occurrence pool had
   * not loaded yet. Callers must not record it as done in that case: the mobile
   * shell materialises at most once per day, so treating a cold-cache skip as a
   * completed run would mean no occurrences appear for the rest of the day.
   */
  const materializeAll = useCallback(async (): Promise<boolean> => {
    const { data } = await supabase.from("recurrences").select(REC_COLS).eq("active", true);
    const recs = (data ?? []) as Recurrence[];
    if (!recs.length) return true;

    // Bail before writing anything if we cannot see what already exists —
    // guessing "nothing" here is what queued 385 duplicate occurrences.
    const kinds = new Set(recs.map((r) => r.kind));
    // Slots have no unfiltered pool. Load their occurrence index first; if
    // that cannot be answered, skip the whole pass rather than guess empty.
    if (kinds.has("slot")) await ensureSlotOccurrenceIndex(qc);
    for (const kind of kinds) {
      if (occurrenceDates(qc, kind, "__probe__") === null) return false;
    }

    const today = todayISO();
    // Series are independent — each reads and tops up only its own occurrences.
    // Awaiting them one at a time cost a full round-trip per series on every app
    // open (measured: three series = ~330ms of pure serialization) and, worse,
    // pushed the task queries that actually render the screen behind all of it.
    // `allSettled` keeps the existing per-series error tolerance: one bad series
    // must not stop the rest from topping up.
    const results = await Promise.allSettled(recs.map((rec) => materializeSeries(rec, today)));
    results.forEach((r, i) => {
      if (r.status === "rejected") {
        console.warn("[nuvo] materialize failed for series", recs[i].id, r.reason);
      }
    });
    // Only when something was actually written. This used to invalidate on
    // `recs.length` — i.e. on every app open for any account with an active
    // series — which re-ran the whole task and slot query set a second time for
    // no reason. Measured: 27 boot requests instead of 16, with the duplicate
    // round landing ~450ms after the first and re-rendering everything.
    if (results.some((r) => r.status === "fulfilled" && r.value)) invalidate();
    return true;
  }, [materializeSeries, invalidate, qc]);

  /** Insert just the series row (no occurrences yet). */
  const insertRecurrence = useCallback(
    async (input: {
      kind: "task" | "slot";
      rule: RecurrenceRule;
      anchorISO: string;
      template: SeriesTemplate;
    }): Promise<Recurrence> => {
      const { kind, rule, anchorISO, template } = input;
      const id = crypto.randomUUID();
      const row: Record<string, unknown> = {
        kind,
        freq: rule.freq,
        interval: rule.interval,
        byweekday: rule.byweekday ?? [],
        bymonthday: rule.bymonthday ?? null,
        // Positional and by-date are exclusive; writing both would leave a row
        // the DB check rejects and the engine would have to guess about.
        bysetpos: rule.bysetpos ?? null,
        bymonth: rule.bymonth ?? null,
        anchor_date: anchorISO,
        until_date: rule.until ?? null,
        max_count: rule.count ?? null,
        title: template.title,
        duration_minutes: template.duration_minutes || defaultDurationMins,
        time_of_day_minutes: template.time_of_day_minutes,
        project_id: template.project_id ?? null,
        domain_id: template.domain_id ?? null,
        priority: template.priority ?? "none",
        color: template.color ?? null,
      };

      const rec = { id, active: true, exdates: [], last_materialized: null, ...row } as unknown as Recurrence;
      qc.setQueryData<Recurrence[]>(["recurrences"], (old) => (old ? [...old, rec] : [rec]));
      await queueWrite(makeOp("recurrences", "insert", id, row));
      return rec;
    },
    [qc, defaultDurationMins],
  );

  /** Create a brand-new repeating series and lay down its first occurrences. */
  const createSeries = useCallback(
    async (input: {
      kind: "task" | "slot";
      rule: RecurrenceRule;
      anchorISO: string;
      template: SeriesTemplate;
    }): Promise<Recurrence> => {
      const rec = await insertRecurrence(input);
      await materializeSeries(rec, input.anchorISO, { fresh: true });
      invalidate();
      return rec;
    },
    [insertRecurrence, materializeSeries, invalidate],
  );

  /** Turn a single existing task/slot into the anchor of a new series. */
  const convertToSeries = useCallback(
    async (kind: "task" | "slot", row: Task | Slot, rule: RecurrenceRule, template: SeriesTemplate) => {
      const anchorISO = row.do_date ?? todayISO();
      const rec = await insertRecurrence({ kind, rule, anchorISO, template });
      // Adopt the existing row as occurrence #1 *before* materializing, so the
      // anchor date is already taken and never gets a duplicate.
      const link = { recurrence_id: rec.id, recurrence_date: anchorISO };
      if (kind === "task") patchCaches(qc, row.id, link);
      else patchSlotCaches(qc, row.id, link);
      await queueWrite(
        makeOp(kind === "task" ? "tasks" : "slots", "update", row.id, link),
      );
      await materializeSeries(rec, anchorISO, { fresh: true });
      invalidate();
    },
    [insertRecurrence, materializeSeries, invalidate],
  );

  /**
   * Detach + tear down future, non-pinned, non-done occurrences of a series.
   *
   * The four predicates this used to send to the server (`recurrence_id`,
   * `recurrence_overridden`, `status`, `do_date >=`) are evaluated against the
   * cache instead. A predicate the server resolves days later would match a
   * different set than the user saw when they edited the rule — and could trash
   * occurrences they created in between.
   */
  const clearFuture = useCallback(async (
    recurrenceId: string,
    fromISO: string,
    /** `deleteFollowing` tears down pinned occurrences too — an explicit
     *  "delete this and everything after" outranks a per-occurrence override,
     *  where a rule *edit* deliberately leaves them alone. */
    opts?: { includeOverridden?: boolean },
  ) => {
    const rows = <T extends { id: string }>(root: string): T[] => {
      const seen = new Map<string, T>();
      for (const [, list] of qc.getQueriesData<T[]>({ queryKey: [root] })) {
        for (const r of list ?? []) seen.set(r.id, r);
      }
      return [...seen.values()];
    };

    // tasks → trash (the status patch makes task-mirror delete the Google event)
    const doomedTasks = rows<Task>("tasks").filter((t) =>
      shouldClearOccurrence(t, recurrenceId, fromISO, {
        includeOverridden: opts?.includeOverridden,
        kind: "task",
      }),
    );
    for (const t of doomedTasks) {
      patchCaches(qc, t.id, { status: "trashed", recurrence_id: null, recurrence_date: null });
      await queueWrite(
        makeOp("tasks", "update", t.id, {
          status: "trashed",
          recurrence_id: null,
          recurrence_date: null,
        }),
      );
      // Not gated on google_event_id any more: an iCloud mirror has no stored
      // id (its CalDAV resource is derived from the task id — see
      // _shared/mirror.ts), so the old gate silently left every iCloud-mirrored
      // occurrence on the user's phone after the series was cancelled.
      // task-mirror is a reconciler: telling it about a trashed task with no
      // mirror anywhere is a cheap no-op.
      if (navigator.onLine) mirrorTask(t.id);
    }

    // slots → delete (children orphan back to normal tasks via FK)
    const doomedSlots = rows<Slot>("slots").filter((sl) =>
      shouldClearOccurrence(sl, recurrenceId, fromISO, {
        includeOverridden: opts?.includeOverridden,
        kind: "slot",
      }),
    );
    for (const sl of doomedSlots) {
      // Drop it from the range caches (and the occurrence index) before the
      // delete is queued, so a regenerate in this same call does not see the
      // date as still taken.
      // D-263 I3 — committed queue work goes back to the front of its queue
      // before the FK would strand it on a date with no block.
      await returnSittingToQueue(qc, sl.id);
      putSlotInCaches(qc, sl.id, null);
      // Same reason as the tasks above — an iCloud mirror carries no stored id,
      // so gating the teardown on one stranded the block on the phone.
      if (navigator.onLine) {
        invokeQuiet("slot-mirror", { slotId: sl.id, deleted: true, googleEventId: sl.google_event_id });
      }
      await queueWrite(makeOp("slots", "delete", sl.id));
    }
  }, [qc]);

  /** Change the rule and/or template of a series — regenerates from today. */
  const updateSeries = useCallback(
    async (rec: Recurrence, rule: RecurrenceRule, template?: Partial<SeriesTemplate>) => {
      const today = todayISO();
      await clearFuture(rec.id, today);
      const patch: Record<string, unknown> = {
        freq: rule.freq,
        interval: rule.interval,
        byweekday: rule.byweekday ?? [],
        bymonthday: rule.bymonthday ?? null,
        // Positional and by-date are exclusive; writing both would leave a row
        // the DB check rejects and the engine would have to guess about.
        bysetpos: rule.bysetpos ?? null,
        bymonth: rule.bymonth ?? null,
        until_date: rule.until ?? null,
        max_count: rule.count ?? null,
        ...(template ?? {}),
      };
      qc.setQueryData<Recurrence[]>(["recurrences"], (old) =>
        old?.map((r) => (r.id === rec.id ? ({ ...r, ...patch } as Recurrence) : r)),
      );
      await queueWrite(makeOp("recurrences", "update", rec.id, patch));
      // Materialise from the locally-merged series rather than a returned row —
      // there is no returned row when the patch is still in the outbox.
      await materializeSeries({ ...rec, ...patch } as Recurrence, today);
      invalidate();
    },
    [clearFuture, materializeSeries, invalidate, qc],
  );

  /** Stop repeating from `fromISO` on: keep this & earlier as normal items. */
  const stopSeries = useCallback(
    async (rec: Recurrence, fromISO: string) => {
      // A retired standing slot is no longer a home (D-263 I4): its queue goes
      // back to its projects or the Inbox first.
      if (rec.kind === "slot") await releaseQueue(qc, rec.id);
      // remove everything strictly after this date…
      await clearFuture(rec.id, toDateISO(addDays(parseDateISO(fromISO), 1)));
      // …detach what remains so it lives on as ordinary tasks/slots…
      const root = rec.kind === "task" ? "tasks" : "slots";
      const seen = new Set<string>();
      for (const [, list] of qc.getQueriesData<{ id: string; recurrence_id?: string | null }[]>({
        queryKey: [root],
      })) {
        for (const r of list ?? []) if (r.recurrence_id === rec.id) seen.add(r.id);
      }
      for (const id of seen) {
        if (root === "tasks") patchCaches(qc, id, { recurrence_id: null, recurrence_date: null });
        await queueWrite(makeOp(root, "update", id, { recurrence_id: null, recurrence_date: null }));
      }
      // …and retire the series.
      await queueWrite(makeOp("recurrences", "update", rec.id, { active: false }));
      invalidate();
    },
    [clearFuture, invalidate, qc],
  );

  /** Delete this occurrence and every later one; truncate (or drop) the rule. */
  const deleteFollowing = useCallback(
    async (rec: Recurrence, fromISO: string) => {
      // Was a near-copy of clearFuture with one predicate changed. Same act,
      // same teardown — the only difference is that an explicit "and
      // everything after" also takes the pinned occurrences.
      await clearFuture(rec.id, fromISO, { includeOverridden: true });
      const until = toDateISO(addDays(parseDateISO(fromISO), -1));
      if (until < rec.anchor_date) {
        if (rec.kind === "slot") await releaseQueue(qc, rec.id);
        await queueWrite(makeOp("recurrences", "delete", rec.id));
      } else {
        await queueWrite(makeOp("recurrences", "update", rec.id, { until_date: until, active: true }));
      }
      invalidate();
    },
    [clearFuture, invalidate, qc],
  );

  /** Delete just one occurrence and never regenerate it (exdate). */
  const skipOccurrence = useCallback(
    async (rec: Recurrence, dateISO: string) => {
      // `rec` is whatever the caller rendered with — two quick skips both read
      // the same stale list and the second write dropped the first exdate. Fold
      // in what the cache already holds, and write it back before queueing so
      // the next skip reads this one.
      const cached = qc.getQueryData<Recurrence[]>(["recurrences"])?.find((r) => r.id === rec.id);
      const exdates = [...new Set([...(cached?.exdates ?? []), ...(rec.exdates ?? []), dateISO])];
      qc.setQueryData<Recurrence[]>(["recurrences"], (old) =>
        old?.map((r) => (r.id === rec.id ? { ...r, exdates } : r)),
      );
      await queueWrite(makeOp("recurrences", "update", rec.id, { exdates }));
      invalidate();
    },
    [invalidate, qc],
  );

  /** Delete the whole series: retire the rule + drop all non-done occurrences. */
  const deleteSeries = useCallback(
    async (rec: Recurrence) => {
      if (rec.kind === "slot") await releaseQueue(qc, rec.id);
      await clearFuture(rec.id, "1900-01-01", { includeOverridden: true });
      // Whatever survived the teardown (done occurrences) is detached so it
      // lives on as ordinary work rather than dangling at a deleted series.
      const root = rec.kind === "task" ? "tasks" : "slots";
      const survivors = new Set<string>();
      for (const [, list] of qc.getQueriesData<{ id: string; recurrence_id?: string | null }[]>({
        queryKey: [root],
      })) {
        for (const r of list ?? []) if (r.recurrence_id === rec.id) survivors.add(r.id);
      }
      for (const id of survivors) {
        if (root === "tasks") patchCaches(qc, id, { recurrence_id: null, recurrence_date: null });
        await queueWrite(makeOp(root, "update", id, { recurrence_id: null, recurrence_date: null }));
      }
      await queueWrite(makeOp("recurrences", "delete", rec.id));
      invalidate();
    },
    [clearFuture, invalidate, qc],
  );

  const pauseSeries = useCallback(
    async (recurrenceId: string) => {
      await queueWrite(makeOp("recurrences", "update", recurrenceId, { active: false }));
      invalidate();
    },
    [invalidate],
  );

  // Every member is a useCallback over `qc`/`invalidate`; the bag around them
  // was the only fresh identity, and it is a prop of the memo'd CalendarPane.
  return useMemo(
    () => ({
      materializeSeries,
      materializeAll,
      createSeries,
      convertToSeries,
      updateSeries,
      stopSeries,
      skipOccurrence,
      deleteFollowing,
      deleteSeries,
      pauseSeries,
    }),
    [materializeSeries, materializeAll, createSeries, convertToSeries, updateSeries, stopSeries, skipOccurrence, deleteFollowing, deleteSeries, pauseSeries],
  );
}
