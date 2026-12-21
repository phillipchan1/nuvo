// Writes that keep a standing slot's queue from being stranded when its series
// or an occurrence goes away (D-263 · docs/slot-queue.md §6, I3 and I4). Split
// from useStandingQueue so useRecurrence can call them without an import cycle.

import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import { makeOp, queueWrite } from "../lib/sync";
import type { Task } from "../lib/types";
import { dequeuePatch, queueFront, uncommitPatch } from "../../supabase/functions/_shared/planningRules.ts";
import { patchCaches } from "./useTasks";

const TASK_COLS = "*, task_labels(label_id)";

/** Every open row homed by a series: the queue and its committed work. */
export const standingKey = (seriesId: string | null) => ["tasks", "standing", seriesId] as const;
/** What a slot's page offers to queue (narrowed to its domain by the page). */
export const standingPoolKey = ["tasks", "standing-pool"] as const;

export async function fetchStanding(seriesId: string): Promise<Task[]> {
  const { data, error } = await supabase
    .from("tasks")
    .select(TASK_COLS)
    .eq("standing_id", seriesId)
    .in("status", ["inbox", "backlog", "planned"])
    .is("parent_task_id", null);
  if (error) throw error;
  return data as Task[];
}

/**
 * Release a series' whole queue (I4) — before a series is stopped or deleted.
 * Reads the server, not the cache: a queue the device hasn't loaded must not be
 * stranded on a series nobody can open any more. Committed (dated) work keeps
 * its date and just loses the home; waiting work goes to its project or the
 * Inbox. The DB trigger on `recurrences` is the floor under any path that
 * forgets.
 */
export async function releaseQueue(qc: QueryClient, seriesId: string): Promise<void> {
  let rows: Task[] = [];
  try {
    rows = await fetchStanding(seriesId);
  } catch {
    rows = qc.getQueryData<Task[]>(standingKey(seriesId)) ?? [];
  }
  for (const t of rows) {
    const patch: Partial<Task> = t.do_date
      ? { standing_id: null, standing_order: null }
      : dequeuePatch(t);
    patchCaches(qc, t.id, patch);
    await queueWrite(makeOp("tasks", "update", t.id, patch as Record<string, unknown>));
  }
}

/** Send a doomed occurrence's committed work back to the front of its queue
 *  (I3) — called before the slot row is deleted, so the FK never strands it on a
 *  dead date. */
export async function returnSittingToQueue(qc: QueryClient, slotId: string): Promise<void> {
  const seen = new Map<string, Task>();
  for (const [, list] of qc.getQueriesData<Task[]>({ queryKey: ["tasks"] })) {
    if (Array.isArray(list)) for (const t of list) if (t.slot_id === slotId && t.standing_id) seen.set(t.id, t);
  }
  for (const t of seen.values()) {
    const others = (qc.getQueryData<Task[]>(standingKey(t.standing_id!)) ?? []).filter((r) => !r.do_date);
    const patch = uncommitPatch(queueFront(others.map((r) => r.standing_order)));
    patchCaches(qc, t.id, patch);
    await queueWrite(makeOp("tasks", "update", t.id, patch as Record<string, unknown>));
  }
}
