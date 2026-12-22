// Standing slots — recurring time with an affinity that the weekly plan fills.
// See docs/standing-slots.md. This is "layer 0" of the plan: before clustering
// or placement, route matching in-play work INTO the user's standing slots
// (cap, don't cram; spill across occurrences), then hand the remainder to the
// composer. A slot magnetizes work iff it recurs AND declares an affinity —
// a domain (a "domain slot") or a project.
//
// (Distinct from lib/standing.ts, which is the Project/Initiative "Standing"
// assessment — unrelated.)

import { forecastSittings } from "../../supabase/functions/_shared/planningRules.ts";
import type { Slot, Task } from "./types";
import { resolveDomainId } from "./batch";
import type { VerticalData } from "./vertical";

export interface StandingAssignment {
  slot: Slot;
  taskIds: string[];
  /** minutes of work routed into this occurrence (for the surfacing summary) */
  addedMins: number;
}

export interface StandingRouting {
  assignments: StandingAssignment[];
  routedTaskIds: Set<string>;
}

const PRIORITY_RANK: Record<Task["priority"], number> = { high: 0, medium: 1, low: 2, none: 3 };

/** A slot magnetizes work iff it recurs AND declares an affinity. A one-off or
 *  affinity-less slot is just a labeled container — no surprise pulls. */
/** Any repeating slot's occurrence has a queue (D-263, amended 2026-12-20). A
 *  domain or project is not needed to hold work — only to pull unqueued work in
 *  by affinity, which is what `isStandingSlot` still decides. */
export function hasQueue(s: Slot): boolean {
  return !!s.recurrence_id;
}

export function isStandingSlot(s: Slot): boolean {
  return !!s.recurrence_id && (!!s.domain_id || !!s.project_id);
}

/** Match rule: a project slot takes that project's tasks; a domain slot takes
 *  anything whose resolved domain (task → project → initiative) is the slot's. */
function matches(task: Task, slot: Slot, data: VerticalData): boolean {
  if (slot.project_id) return task.project_id === slot.project_id;
  if (slot.domain_id) return resolveDomainId(data, task) === slot.domain_id;
  return false;
}

/**
 * Route in-play `tasks` into the planning week's standing `slots`.
 *  - `slots`         : the week's slot occurrences (we filter to standing ones)
 *  - `occupiedMins`  : minutes already inside each slot (existing children), so a
 *                      part-full slot only takes what it still has room for
 *  - fill order      : project-affinity slots first, then earliest occurrence
 *                      first — so a daily block fills today before tomorrow, and
 *                      overflow naturally spills to the next occurrence
 *  - within a slot   : match by deadline, then priority; assign until the slot's
 *                      duration is reached (CAP — never cram past reserved time)
 *
 * Tasks not routed stay in the caller's pool for normal placement.
 */
export function routeToStanding(
  tasks: Task[],
  slots: Slot[],
  occupiedMins: Map<string, number>,
  data: VerticalData,
  /** D-263 — work queued in these slots' series. It goes FIRST, in the queue's
   *  order, by the same fill the slot's page forecasts (`forecastSittings`), so
   *  what the page promised is what Sunday commits. What doesn't fit stays
   *  queued — it never falls into the general pool. */
  queued: Task[] = [],
): StandingRouting {
  // Every repeating slot takes its queue; only affinity slots also pull from
  // the pool (`matches` is false without a domain or project).
  const standing = slots.filter(hasQueue).sort((a, b) => {
    const pa = a.project_id ? 0 : 1;
    const pb = b.project_id ? 0 : 1;
    return pa - pb || a.start_time.localeCompare(b.start_time);
  });

  const occupied = new Map(occupiedMins);
  const fromQueue = new Map<string, { taskIds: string[]; mins: number }>();
  const queuedIds = new Set(queued.map((t) => t.id));
  const bySeries = new Map<string, Task[]>();
  for (const t of queued) {
    if (!t.standing_id || t.do_date) continue;
    const list = bySeries.get(t.standing_id) ?? [];
    list.push(t);
    bySeries.set(t.standing_id, list);
  }
  for (const [seriesId, list] of bySeries) {
    const sittings = standing
      .filter((s) => s.recurrence_id === seriesId)
      .sort((a, b) => a.start_time.localeCompare(b.start_time));
    if (!sittings.length) continue;
    const order = [...list].sort(
      (a, b) => (a.standing_order ?? 0) - (b.standing_order ?? 0) || (a.created_at ?? "").localeCompare(b.created_at ?? ""),
    );
    const f = forecastSittings(
      order.map((t) => ({ id: t.id, minutes: t.duration_minutes })),
      sittings.map((s) => ({ key: s.id, minutes: s.duration_minutes, used: occupied.get(s.id) ?? 0 })),
    );
    for (const fs of f.sittings) {
      if (!fs.ids.length) continue;
      const before = occupied.get(fs.key) ?? 0;
      fromQueue.set(fs.key, { taskIds: fs.ids, mins: fs.used - before });
      occupied.set(fs.key, fs.used);
    }
  }

  const pool = [...tasks].sort((a, b) => {
    const da = a.deadline ?? "9999-12-31";
    const db = b.deadline ?? "9999-12-31";
    return da.localeCompare(db) || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  });

  const routedTaskIds = new Set<string>();
  const assignments: StandingAssignment[] = [];

  for (const slot of standing) {
    let used = occupied.get(slot.id) ?? 0;
    const cap = slot.duration_minutes;
    const q = fromQueue.get(slot.id);
    const taskIds: string[] = q ? [...q.taskIds] : [];
    let added = q?.mins ?? 0;
    for (const id of taskIds) routedTaskIds.add(id);
    for (const t of used >= cap ? [] : pool) {
      if (routedTaskIds.has(t.id)) continue;
      if (queuedIds.has(t.id) || t.standing_id) continue; // queued work waits in its own queue
      if (!matches(t, slot, data)) continue;
      const mins = t.duration_minutes ?? 30;
      if (used + mins > cap) continue; // leave it for the next occurrence / general placement
      routedTaskIds.add(t.id);
      taskIds.push(t.id);
      used += mins;
      added += mins;
    }
    if (taskIds.length) assignments.push({ slot, taskIds, addedMins: added });
  }

  return { assignments, routedTaskIds };
}
