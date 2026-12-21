// A standing slot's queue — the read model and its acts (D-263,
// docs/slot-queue.md). Every surface that shows a slot's queue (the slot's page
// on the desktop, its phone screen, the Schedule popover, the Domain's Standing
// time) reads it HERE, and every move writes a kernel patch. Never re-derive
// the queue or the forecast in a surface — that is how the week's slate drifted
// between two shells (D-110).

import { useMemo } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import type { Recurrence, Slot, Task } from "../lib/types";
import {
  mondayOf,
  planningWeekStart,
  DEFAULT_TASK_MINUTES,
  dequeuePatch,
  forecastSittings,
  queueBack,
  queueFront,
  queueTaskPatch,
  uncommitPatch,
  type Forecast,
} from "../../supabase/functions/_shared/planningRules.ts";
import { useTaskMutations } from "./useTasks";
import { fetchStanding, standingKey, standingPoolKey } from "./standingRelease";
export { releaseQueue, returnSittingToQueue, standingKey, standingPoolKey } from "./standingRelease";
import { useSlots } from "./useSlots";
import { REC_COLS } from "./useRecurrence";
import { useVertical } from "./useVertical";
import { taskDomainId } from "../lib/vertical";
import { todayISO } from "../lib/dates";

const TASK_COLS = "*, task_labels(label_id)";

async function fetchPool(): Promise<Task[]> {
  const { data, error } = await supabase
    .from("tasks")
    .select(TASK_COLS)
    .in("status", ["inbox", "backlog"])
    .is("do_date", null)
    .is("standing_id", null)
    .is("parent_task_id", null)
    .order("sort_order")
    .order("created_at");
  if (error) throw error;
  return data as Task[];
}

/** Lower `standing_order` first; ties by creation. */
export function byQueueOrder(a: Task, b: Task): number {
  const oa = a.standing_order ?? 0;
  const ob = b.standing_order ?? 0;
  if (oa !== ob) return oa - ob;
  return (a.created_at ?? "").localeCompare(b.created_at ?? "");
}

const minutesOf = (t: Task) => t.duration_minutes ?? DEFAULT_TASK_MINUTES;

export interface Sitting {
  slot: Slot;
  /** Committed work in this sitting (this week only). */
  tasks: Task[];
  used: number;
  /** This week's sittings are real; later ones are a forecast. */
  committed: boolean;
}

export interface StandingQueue {
  series: Recurrence | null;
  loading: boolean;
  /** Undated work waiting, in queue order. */
  queue: Task[];
  /** This week's sittings still ahead (today included), with what's committed. */
  thisWeek: Sitting[];
  /** Later sittings, filled from the queue's order. Computed — never written. */
  later: { slot: Slot; tasks: Task[]; used: number }[];
  /** Queue items past the last materialized sitting. */
  beyond: Task[];
  /** Waiting work, counted. */
  waitingCount: number;
  waitingMinutes: number;
  /** The domain's unqueued work: Inbox captures and project tasks. */
  pool: { inbox: Task[]; projects: Task[] };
}

/** How far ahead the page draws sittings (occurrences are stamped 35 days out). */
const HORIZON_DAYS = 35;
const FORECAST_SITTINGS = 3;

function addDaysISO(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Every standing slot series — repeating slots with an affinity — INCLUDING
 *  paused ones: a paused series still homes its queue, so its work must stay
 *  reachable (I4). Under ["recurrences"] so every series write refreshes it. */
export function useStandingSeries() {
  return useQuery({
    queryKey: ["recurrences", "standing"],
    queryFn: async (): Promise<Recurrence[]> => {
      const { data, error } = await supabase.from("recurrences").select(REC_COLS).eq("kind", "slot");
      if (error) throw error;
      // Every repeating slot has a queue — a domain or project only narrows
      // which unqueued work it offers (D-263, amended 2026-12-20).
      return data as Recurrence[];
    },
  });
}

/** The queue read model for one standing slot series. */
export function useStandingQueue(seriesId: string | null): StandingQueue {
  const { data: recurrences } = useStandingSeries();
  const series = useMemo(() => recurrences?.find((r) => r.id === seriesId) ?? null, [recurrences, seriesId]);
  const today = todayISO();
  const range = useMemo(() => {
    const start = new Date(`${today}T00:00:00`);
    const end = new Date(start);
    end.setDate(end.getDate() + HORIZON_DAYS);
    return [start.toISOString(), end.toISOString()] as const;
  }, [today]);
  const { data: slots } = useSlots(range[0], range[1]);
  const homed = useQuery({
    queryKey: standingKey(seriesId),
    enabled: Boolean(seriesId),
    queryFn: () => fetchStanding(seriesId!),
  });
  const poolQ = useQuery({ queryKey: standingPoolKey, enabled: Boolean(seriesId), queryFn: fetchPool });
  const { data: vertical } = useVertical();

  return useMemo<StandingQueue>(() => {
    const rows = homed.data ?? [];
    const occurrences = (slots ?? [])
      .filter((s) => s.recurrence_id === seriesId && s.do_date >= today)
      .sort((a, b) => a.start_time.localeCompare(b.start_time));
    // "This week" is the week being planned (planningWeekStart, D-199's
    // handover): on a Sunday the coming Tuesday is committable, not a forecast.
    const weekEnd = addDaysISO(planningWeekStart(today), 7);
    const weekSlots = occurrences.filter((s) => s.do_date < weekEnd);
    const laterSlots = occurrences.filter((s) => s.do_date >= weekEnd);

    const thisWeek: Sitting[] = weekSlots.map((slot) => {
      const tasks = rows.filter((t) => t.slot_id === slot.id).sort(byQueueOrder);
      return { slot, tasks, used: tasks.reduce((n, t) => n + minutesOf(t), 0), committed: true };
    });
    const committedIds = new Set(thisWeek.flatMap((s) => s.tasks.map((t) => t.id)));
    // Waiting = homed, undated, not in a sitting. (Dated homed work outside a
    // sitting — moved by hand to another day — is committed elsewhere and
    // shows on that day; it is not waiting.)
    const queue = rows.filter((t) => !t.do_date && !committedIds.has(t.id)).sort(byQueueOrder);
    const byId = new Map(queue.map((t) => [t.id, t]));
    const f: Forecast = forecastSittings(
      queue.map((t) => ({ id: t.id, minutes: t.duration_minutes })),
      laterSlots.slice(0, FORECAST_SITTINGS).map((s) => ({ key: s.id, minutes: s.duration_minutes })),
    );
    const later = f.sittings.map((s, i) => ({
      slot: laterSlots[i],
      tasks: s.ids.map((id) => byId.get(id)!).filter(Boolean),
      used: s.used,
    }));
    const beyond = f.later.map((id) => byId.get(id)!).filter(Boolean);

    const domainId = series?.domain_id ?? (series?.project_id ? vertical.projects.find((p) => p.id === series.project_id)?.domainId ?? null : null);
    // A slot with no domain or project still has a queue (any repeating slot
    // does): its pool is the whole Inbox, and it has no projects to draw from.
    const free = !series?.project_id && domainId == null;
    const mine = (poolQ.data ?? []).filter((t) => {
      if (series?.project_id) return t.project_id === series.project_id;
      if (free) return t.status === "inbox";
      return taskDomainId(vertical, t) === domainId;
    });
    return {
      series,
      loading: homed.isLoading,
      queue,
      thisWeek,
      later,
      beyond,
      waitingCount: queue.length,
      waitingMinutes: queue.reduce((n, t) => n + minutesOf(t), 0),
      pool: {
        inbox: mine.filter((t) => t.status === "inbox"),
        projects: mine.filter((t) => t.status === "backlog"),
      },
    };
  }, [homed.data, homed.isLoading, slots, seriesId, today, series, poolQ.data, vertical]);
}

/** The queue's acts. Each writes ONE kernel patch through the task outbox. */
export function useStandingActs(seriesId: string | null) {
  const { patchTask } = useTaskMutations();
  const { assignToStanding } = useVertical();
  const qc = useQueryClient();
  const orders = () => (qc.getQueryData<Task[]>(standingKey(seriesId)) ?? []).filter((t) => !t.do_date).map((t) => t.standing_order);

  return useMemo(
    () => ({
      /** Put a task in the queue — at the back, or right after `afterId`. */
      queue: (t: Task, at?: { afterId?: string | null; front?: boolean }) => {
        if (!seriesId) return;
        const rows = (qc.getQueryData<Task[]>(standingKey(seriesId)) ?? []).filter((r) => !r.do_date && r.id !== t.id).sort(byQueueOrder);
        let order: number;
        if (at?.front) order = queueFront(rows.map((r) => r.standing_order));
        else if (at?.afterId) {
          const i = rows.findIndex((r) => r.id === at.afterId);
          const a = rows[i]?.standing_order ?? 0;
          const b = rows[i + 1]?.standing_order;
          order = b == null ? a + 1 : (a + b) / 2;
        } else order = queueBack(rows.map((r) => r.standing_order));
        patchTask(t.id, queueTaskPatch(seriesId, order), { label: `Queued — ${t.title}` });
      },
      /** Commit to one of this week's sittings. */
      commit: async (t: Task, slot: Slot) => {
        await assignToStanding([{ slotId: slot.id, doDateISO: slot.do_date, taskIds: [t.id] }], {
          weekStartISO: mondayOf(slot.do_date),
        });
      },
      /** Back out of a sitting, to the front of the queue. */
      uncommit: (t: Task) => patchTask(t.id, uncommitPatch(queueFront(orders())), { label: `Back in the queue — ${t.title}` }),
      /** Out of the slot entirely: to its project, or the Inbox. */
      dequeue: (t: Task) => patchTask(t.id, dequeuePatch(t), { label: `Taken out — ${t.title}` }),
      /** Move one queued task earlier (−1) or later (+1). Writes only it. */
      nudge: (t: Task, by: -1 | 1) => {
        const rows = (qc.getQueryData<Task[]>(standingKey(seriesId)) ?? []).filter((r) => !r.do_date).sort(byQueueOrder);
        const i = rows.findIndex((r) => r.id === t.id);
        const j = i + by;
        if (i < 0 || j < 0 || j >= rows.length) return;
        const n = rows[j];
        const next = rows[j + by];
        const a = n.standing_order ?? 0;
        const order = next == null ? a + by : (a + (next.standing_order ?? 0)) / 2;
        patchTask(t.id, { standing_order: order }, { undo: false });
      },
    }),
    [seriesId, patchTask, assignToStanding, qc],
  );
}


/** Just the queue, in order — for a surface that shows its head (the Schedule
 *  popover, the phone's block sheet, the Domain's Standing time). One fetch,
 *  the same key the page reads, so the two never disagree. */
export function useQueuedHead(seriesId: string | null): { queue: Task[]; committed: Task[] } {
  const q = useQuery({ queryKey: standingKey(seriesId), enabled: Boolean(seriesId), queryFn: () => fetchStanding(seriesId!) });
  return useMemo(() => {
    const rows = q.data ?? [];
    return { queue: rows.filter((t) => !t.do_date).sort(byQueueOrder), committed: rows.filter((t) => t.do_date) };
  }, [q.data]);
}

/** Every waiting task across several series — Sunday's layer 0 reads this, on
 *  the same per-series keys the page does, so a queue edit lands in both. */
export function useQueuedForSeries(seriesIds: string[]): Task[] {
  const results = useQueries({
    queries: seriesIds.map((id) => ({ queryKey: standingKey(id), queryFn: () => fetchStanding(id) })),
  });
  const datas = results.map((r) => r.data);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => datas.flatMap((d) => (d ?? []).filter((t) => !t.do_date)), datas);
}

/** Queue several tasks at the BACK of a slot's queue, in the order given — the
 *  Move menu's act and the phone sheet's. Reads the queue from the server when
 *  it isn't cached yet (the slot's page may never have opened), so a new item
 *  never lands at order 0 in front of work already waiting. Returns the
 *  patches it chose, for the caller's own undo. */
export function useQueueInto() {
  const qc = useQueryClient();
  return async (seriesId: string, targets: Task[]): Promise<{ t: Task; patch: ReturnType<typeof queueTaskPatch> }[]> => {
    const rows = await qc.fetchQuery({ queryKey: standingKey(seriesId), queryFn: () => fetchStanding(seriesId), staleTime: 30_000 });
    const moving = new Set(targets.map((t) => t.id));
    let order = queueBack(rows.filter((r) => !r.do_date && !moving.has(r.id)).map((r) => r.standing_order));
    return targets.map((t) => ({ t, patch: queueTaskPatch(seriesId, order++) }));
  };
}
