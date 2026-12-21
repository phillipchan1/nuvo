import { CALENDAR_RANGE_STALE_MS } from "../lib/scheduleRange";
import { noteOwnAct } from "../lib/moments";
import { useEffect, useRef } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { mirrorTask, supabase } from "../lib/supabase";
import { holdFetchesBehindWrite, invalidateWhenSafe, makeOp, queueWrite, runWithoutOwingPreserve, settleWrite } from "../lib/sync";
import { feedStaleTime } from "../lib/sync/feed";
import { fetchWithDelta } from "../lib/sync/rangeDelta";
import { DEFAULT_DURATION_MINUTES, restoreFromTrashPatch, restingStatus, type Recurrence, type Slot, type Task, type TaskPriority, type TaskStatus } from "../lib/types";
import { todayISO } from "../lib/dates";
import { needsGrooming } from "../lib/grooming";
import { orderPatches, type Ordered, type OrderPatch } from "../lib/taskOrder";
import { useOptionalUndoStack } from "./useUndoStack";
import { useSettings } from "./useSettings";
import { useStableActions } from "./useStableActions";
import { joinSittingPatch } from "../../supabase/functions/_shared/planningRules.ts";
import {
  COALESCE,
  resolveUndoTier,
  TASK_UNDO_DEFAULT,
  undoLabel,
  undoShortLabel,
  type UndoOpts,
} from "../lib/undoTiers";

const TASK_COLS = "*, task_labels(label_id)";

/**
 * Steps are not tasks.
 *
 * Every list below applies this. It is the single most load-bearing line of the
 * checklist feature: a step is an ordinary `tasks` row, so a query that forgets
 * it would put checklist items in the inbox, on the calendar, in capacity and in
 * the funnel's rollups — which is exactly the fifth pool Principle 10 refuses.
 * `tests/task-steps.test.ts` walks this file and fails when a task query
 * appears without it.
 */
/** The filter every list applies, named so a search finds all of them. */
export const NOT_A_STEP_FILTER = '.is("parent_task_id", null)';

/** Fields a place/triage act moves — same four D-063a restores. */
type PlaceSnapshot = Pick<Task, "status" | "do_date" | "start_time" | "slot_id">;
type ScheduleSnapshot = PlaceSnapshot & Pick<Task, "duration_minutes">;
type CompleteSnapshot = Pick<Task, "status" | "completed_at">;

function placeSnap(t: Task): PlaceSnapshot {
  return { status: t.status, do_date: t.do_date, start_time: t.start_time, slot_id: t.slot_id };
}

function scheduleSnap(t: Task): ScheduleSnapshot {
  return { ...placeSnap(t), duration_minutes: t.duration_minutes };
}

function completeSnap(t: Task): CompleteSnapshot {
  return { status: t.status, completed_at: t.completed_at };
}

export function useInboxTasks() {
  return useQuery({
    queryKey: ["tasks", "inbox"],
    queryFn: async (): Promise<Task[]> => {
      const { data, error } = await supabase
        .from("tasks")
        .select(TASK_COLS)
        .eq("status", "inbox")
        .is("parent_task_id", null)
        .order("sort_order")
        .order("created_at");
      if (error) throw error;
      return data as Task[];
    },
  });
}

/** All tasks for a given day (the Today list when date = today). */
export function useDayTasks(dateISO: string) {
  return useQuery<Task[]>({
    queryKey: ["tasks", "day", dateISO],
    queryFn: async ({ client, queryKey }): Promise<Task[]> => {
      const search = new URLSearchParams();
      search.set("select", TASK_COLS);
      search.set("do_date", `eq.${dateISO}`);
      search.set("status", "in.(planned,done)");
      search.set("parent_task_id", "is.null");
      search.set("slot_id", "is.null");
      search.set("order", "sort_order.asc,created_at.asc");
      return fetchWithDelta<Task>({
        table: "tasks",
        search,
        cursorKey: `tasks:day:${dateISO}`,
        identity: (row) => row.id,
        prev: client.getQueryData<Task[]>(queryKey),
        full: async () => {
          const { data, error } = await supabase
            .from("tasks")
            .select(TASK_COLS)
            .eq("do_date", dateISO)
            .in("status", ["planned", "done"])
            .is("parent_task_id", null)
            .is("slot_id", null) // slot children show inside their slot, not here
            .order("sort_order")
            .order("created_at");
          if (error) throw error;
          return data as Task[];
        },
      });
    },
  });
}

/** Scheduled (time-blocked) tasks intersecting a calendar range. */
export const scheduledTasksKey = (rangeStartISO: string, rangeEndISO: string) =>
  ["tasks", "scheduled", rangeStartISO, rangeEndISO] as const;

/** Outside the hook so a range can be warmed before it is displayed — see
 *  `useCalendarRangePrefetch`. */
export async function fetchScheduledTasksRange(
  rangeStartISO: string,
  rangeEndISO: string,
  prev?: Task[],
): Promise<Task[]> {
  const search = new URLSearchParams();
  search.set("select", TASK_COLS);
  search.append("start_time", "not.is.null");
  search.append("start_time", `gte.${rangeStartISO}`);
  search.append("start_time", `lt.${rangeEndISO}`);
  search.append("status", "in.(planned,done)");
  search.append("parent_task_id", "is.null");
  return fetchWithDelta<Task>({
    table: "tasks",
    search,
    cursorKey: `tasks:scheduled:${rangeStartISO}:${rangeEndISO}`,
    identity: (row) => row.id,
    prev,
    full: async () => {
      const { data, error } = await supabase
        .from("tasks")
        .select(TASK_COLS)
        .not("start_time", "is", null)
        .in("status", ["planned", "done"])
        .is("parent_task_id", null)
        .gte("start_time", rangeStartISO)
        .lt("start_time", rangeEndISO);
      if (error) throw error;
      return data as Task[];
    },
  });
}

export function useScheduledTasks(rangeStartISO: string, rangeEndISO: string) {
  return useQuery<Task[]>({
    queryKey: scheduledTasksKey(rangeStartISO, rangeEndISO),
    // A scheduled task IS a time block, so this blanking on a range change was
    // half of the calendar emptying itself mid-swipe. See useExternalEvents.
    staleTime: feedStaleTime(CALENDAR_RANGE_STALE_MS),
    placeholderData: (prev) => prev,
    queryFn: ({ client, queryKey }) =>
      fetchScheduledTasksRange(rangeStartISO, rangeEndISO, client.getQueryData<Task[]>(queryKey)),
  });
}

/** Planned anytime tasks (do_date set, no start_time) within a date range.
 *  These appear as chips in the calendar's anytime row but are invisible to
 *  useScheduledTasks which requires start_time IS NOT NULL. */
// do_date is a date column — the key and the query both take the date-only
// part of the ISO range, so a warmed range and the live hook agree on it.
export const plannedAnytimeKey = (rangeStartISO: string, rangeEndISO: string) =>
  ["tasks", "anytime", rangeStartISO.substring(0, 10), rangeEndISO.substring(0, 10)] as const;

/** Outside the hook so a range can be warmed before it is displayed — see
 *  `useCalendarRangePrefetch`. */
export async function fetchPlannedAnytimeRange(
  rangeStartISO: string,
  rangeEndISO: string,
  prev?: Task[],
): Promise<Task[]> {
  const from = rangeStartISO.substring(0, 10);
  const to = rangeEndISO.substring(0, 10);
  const search = new URLSearchParams();
  search.set("select", TASK_COLS);
  search.append("start_time", "is.null");
  search.append("parent_task_id", "is.null");
  search.append("slot_id", "is.null");
  search.append("do_date", "not.is.null");
  search.append("do_date", `gte.${from}`);
  search.append("do_date", `lt.${to}`);
  search.append("status", "in.(planned)");
  return fetchWithDelta<Task>({
    table: "tasks",
    search,
    cursorKey: `tasks:anytime:${from}:${to}`,
    identity: (row) => row.id,
    prev,
    full: async () => {
      const { data, error } = await supabase
        .from("tasks")
        .select(TASK_COLS)
        .is("start_time", null)
        .is("parent_task_id", null)
        .is("slot_id", null) // slot children ride their slot, not the anytime row
        .not("do_date", "is", null)
        .in("status", ["planned"])
        .gte("do_date", from)
        .lt("do_date", to);
      if (error) throw error;
      return data as Task[];
    },
  });
}

export function usePlannedAnytimeTasks(rangeStartISO: string, rangeEndISO: string) {
  return useQuery<Task[]>({
    queryKey: plannedAnytimeKey(rangeStartISO, rangeEndISO),
    staleTime: feedStaleTime(CALENDAR_RANGE_STALE_MS),
    placeholderData: (prev) => prev,
    queryFn: ({ client, queryKey }) =>
      fetchPlannedAnytimeRange(rangeStartISO, rangeEndISO, client.getQueryData<Task[]>(queryKey)),
  });
}

/** Every non-trashed task, done included — same query key the vertical store
 *  fills, so this shares its cache (no second fetch). The Plan flow needs the
 *  raw rows to feed the composer; `VTask` drops the deadline ISO it relies on. */
/** Every non-trashed task, paged to completion. A bare select is silently
 *  capped at PostgREST's max_rows (1000 on this project) — the same silent
 *  truncation that produced the D-085 wrong-ledger bug — so this walks
 *  .range() pages until a short page proves the set is complete. The id
 *  tiebreak makes the page order total, so rows can't dup or skip across a
 *  page seam when sort_order values collide. */
const TASK_PAGE = 1000;
export async function fetchAllTasks(ctx?: { signal?: AbortSignal }): Promise<Task[]> {
  const out: Task[] = [];
  for (let from = 0; ; from += TASK_PAGE) {
    let q = supabase
      .from("tasks")
      .select("*")
      .neq("status", "trashed")
      .is("parent_task_id", null)
      .order("sort_order")
      .order("created_at")
      .order("id")
      .range(from, from + TASK_PAGE - 1);
    if (ctx?.signal) q = q.abortSignal(ctx.signal);
    const { data, error } = await q;
    if (error) throw error;
    const rows = (data ?? []) as Task[];
    out.push(...rows);
    if (rows.length < TASK_PAGE) return out;
  }
}

export function useAllTasks() {
  return useQuery({
    queryKey: ["tasks", "all"],
    queryFn: fetchAllTasks,
  });
}

/** How many trashed rows the trash face will ever show. A trash that scrolls
 *  forever is an archive, and this isn't one — it is a floor under delete. */
export const TRASH_LIMIT = 100;

/** Trashed tasks older than this are hard-deleted by the nightly cron job. */
export const TRASH_RETENTION_DAYS = 30;

/**
 * The trash.
 *
 * Deliberately its OWN query rather than a widening of `fetchAllTasks`: every
 * other surface's correctness depends on `neq("status","trashed")`, and the one
 * screen that wants them is the one screen that asks for them. Newest first —
 * a trash view is read from the top ("where did the thing I just deleted go").
 */
export function useTrashedTasks() {
  return useQuery({
    queryKey: ["tasks", "trashed"],
    queryFn: async (): Promise<Task[]> => {
      const { data, error } = await supabase
        .from("tasks")
        .select(TASK_COLS)
        .eq("status", "trashed")
        .is("parent_task_id", null)
        // `trashed_at` is null for rows trashed before migration 58 backfilled
        // it; `nullsFirst: false` keeps those at the bottom instead of on top.
        .order("trashed_at", { ascending: false, nullsFirst: false })
        .order("updated_at", { ascending: false })
        .limit(TRASH_LIMIT);
      if (error) throw error;
      return data as Task[];
    },
  });
}

/**
 * The steps of one task — its checklist, in order.
 *
 * Its own query for the same reason `useSlotTasks` is: every other list
 * deliberately excludes these rows, and the one surface that wants them asks
 * for them. Keyed under ["tasks", …] so the realtime `tasks` invalidation
 * refreshes it like everything else.
 */
export function useTaskSteps(parentId: string | null) {
  return useQuery({
    queryKey: ["tasks", "steps", parentId],
    enabled: Boolean(parentId),
    queryFn: async (): Promise<Task[]> => {
      const { data, error } = await supabase
        .from("tasks")
        .select(TASK_COLS)
        .eq("parent_task_id", parentId!)
        .neq("status", "trashed")
        .order("sort_order")
        .order("created_at");
      if (error) throw error;
      return data as Task[];
    },
  });
}

/** Every task committed to a sprint (the Week pool), done included. */
export function useSprintTasks(sprintId: string | null) {
  return useQuery<Task[]>({
    queryKey: ["tasks", "sprint", sprintId],
    enabled: Boolean(sprintId),
    queryFn: async ({ client, queryKey }): Promise<Task[]> => {
      const search = new URLSearchParams();
      search.set("select", TASK_COLS);
      search.set("sprint_id", `eq.${sprintId}`);
      search.set("status", "neq.trashed");
      search.set("parent_task_id", "is.null");
      search.set("order", "sort_order.asc,created_at.asc");
      return fetchWithDelta<Task>({
        table: "tasks",
        search,
        cursorKey: `tasks:sprint:${sprintId}`,
        identity: (row) => row.id,
        prev: client.getQueryData<Task[]>(queryKey),
        full: async () => {
          const { data, error } = await supabase
            .from("tasks")
            .select(TASK_COLS)
            .eq("sprint_id", sprintId!)
            .neq("status", "trashed")
            .is("parent_task_id", null)
            .order("sort_order")
            .order("created_at");
          if (error) throw error;
          return data as Task[];
        },
      });
    },
  });
}

/**
 * Patch a task across every cached task list. Filtered lists (inbox / day /
 * anytime / slot / scheduled) are membership-sensitive: a naive `.map` leaves
 * ghosts when a task *leaves* a list (e.g. assignToSlot stamps `slot_id` but
 * the day query still holds the row), and the rail then concatenates that
 * ghost with the slot-children fetch → duplicate rows. Drop or insert so each
 * cache matches what its queryFn would return.
 */
/** Fields that constitute a manual re-filing — see `patchTask`'s suggestion-dismiss guard. */
const REFILE_FIELDS = ["domain_id", "project_id", "initiative_id"] as const;

/** Best-effort lookup of a task's current cached row, from whichever `tasks`-
 *  prefixed query already has it (mirrors `patchCaches`'s own resolution). */
function findCachedTask(qc: QueryClient, id: string): Task | undefined {
  for (const [, data] of qc.getQueriesData<Task[]>({ queryKey: ["tasks"] })) {
    const hit = data?.find((t) => t.id === id);
    if (hit) return hit;
  }
  return undefined;
}

/** Insert a newly minted task row into the `tasks` lists it belongs to. This
 *  used to append to *every* fragment and turn an unfetched one into `[task]`,
 *  which is how a disabled list (`["tasks","sprint",null]`) came to hold data
 *  at all — membership lives in `putTaskInCaches`, so go through it. */
export function insertTaskCache(qc: QueryClient, task: Task) {
  putTaskInCaches(qc, task.id, task);
}

/**
 * `useSlotTasks` is keyed on the *current* id set (`["tasks","slot", ids]`).
 * Creating a slot remounts that query under a new key. Seed the new list
 * *before* observers see the slot (and before assignToSlot tries to join it)
 * so the children have a cache to land in — otherwise they leave the inbox
 * and the block reads "empty" until the drain refetch, often many seconds later.
 */
export function seedSlotChildrenQuery(qc: QueryClient, slotId: string) {
  runWithoutOwingPreserve(() => {
    const lists: { ids: string[]; data: Task[] | undefined }[] = [];
    for (const [key, data] of qc.getQueriesData<Task[]>({ queryKey: ["tasks", "slot"] })) {
      const ids = key[2];
      if (!Array.isArray(ids)) continue;
      lists.push({ ids: ids as string[], data });
    }
    // Only the maximal sets. Extending every historical key — including the
    // ones this function just created — doubles the cache per new slot, and a
    // series lays down a month of them at once.
    const maximal = lists.filter(
      (a) => !lists.some((b) => b.ids.length > a.ids.length && a.ids.every((id) => b.ids.includes(id))),
    );
    let seeded = false;
    for (const { ids, data } of maximal) {
      if (ids.includes(slotId)) {
        seeded = true;
        continue;
      }
      const nextIds = [...ids, slotId].sort();
      // An older key (without this slot) must not clobber a list that
      // assignToSlot has already started filling.
      if (qc.getQueryData(["tasks", "slot", nextIds])) {
        seeded = true;
        continue;
      }
      qc.setQueryData(["tasks", "slot", nextIds], Array.isArray(data) ? data : []);
      seeded = true;
    }
    if (!seeded) qc.setQueryData<Task[]>(["tasks", "slot", [slotId]], []);
  });
}

/**
 * Place a task's post-image into every mounted `tasks` query, inserting or
 * dropping so membership matches what that queryFn would return. `next === null`
 * removes it everywhere — a Realtime DELETE, not a trash (trash keeps the row
 * in the unfiltered pool so undo can find it).
 *
 * A Realtime payload can land a row that this device has never cached (Friday
 * scheduling an overdue task onto the grid). Passing the full row here is what
 * lets it appear on the Schedule without waiting for a refetch.
 */
export function putTaskInCaches(qc: QueryClient, id: string, next: Task | null) {
  runWithoutOwingPreserve(() => {
  if (next?.slot_id) seedSlotChildrenQuery(qc, next.slot_id);
  for (const [key, data] of qc.getQueriesData<Task[]>({ queryKey: ["tasks"] })) {
    if (!Array.isArray(data)) continue;
    const existing = data.find((t) => t.id === id);
    // The Realtime echo of our own write carries what the optimistic patch
    // already painted. Membership is a function of the row's content, so an
    // unchanged row cannot move lists either — leave the array identity alone
    // and nothing downstream (buildVertical, every list) re-renders.
    if (existing && next && sameTaskContent(existing, next)) continue;
    const kind = key[1];

    // A step lives in its parent's `steps` list and nowhere else — every other
    // queryFn filters `parent_task_id is null`. Without this, a checklist added
    // to two recurring occurrences landed in the Week board's "Needs a day" tray
    // as eleven loose tasks the inbox had never heard of.
    if (next?.parent_task_id != null && kind !== "steps" && kind !== "record") {
      if (existing) qc.setQueryData(key, data.filter((t) => t.id !== id));
      continue;
    }

    let updated: Task[] | undefined;
    if (kind === "inbox") {
      const belongs = next != null && next.status === "inbox";
      if (!belongs) updated = data.filter((t) => t.id !== id);
      else if (existing) updated = data.map((t) => (t.id === id ? next! : t));
      else if (next) updated = [...data, next];
    } else if (kind === "day") {
      const dateISO = key[2] as string;
      const belongs =
        next != null &&
        !next.slot_id &&
        next.do_date === dateISO &&
        (next.status === "planned" || next.status === "done");
      if (!belongs) updated = data.filter((t) => t.id !== id);
      else if (existing) updated = data.map((t) => (t.id === id ? next! : t));
      else if (next) {
        // Leaving a slot: the slot cache drops it; insert here so the day rail
        // and all-day row don't flash empty until the refetch returns.
        updated = [...data, next];
      }
    } else if (kind === "anytime") {
      const startDate = key[2] as string;
      const endDate = key[3] as string;
      const belongs =
        next != null &&
        !next.start_time &&
        !next.slot_id &&
        next.do_date != null &&
        next.status === "planned" &&
        next.do_date >= startDate &&
        next.do_date < endDate;
      if (!belongs) updated = data.filter((t) => t.id !== id);
      else if (existing) updated = data.map((t) => (t.id === id ? next! : t));
      else if (next) updated = [...data, next];
    } else if (kind === "scheduled") {
      const rangeStart = key[2] as string;
      const rangeEnd = key[3] as string;
      const belongs =
        next != null &&
        next.start_time != null &&
        (next.status === "planned" || next.status === "done") &&
        next.start_time >= rangeStart &&
        next.start_time < rangeEnd;
      if (!belongs) updated = data.filter((t) => t.id !== id);
      else if (existing) updated = data.map((t) => (t.id === id ? next! : t));
      else if (next) updated = [...data, next];
    } else if (kind === "slot") {
      const slotIds = key[2] as string[];
      const belongs =
        next != null &&
        next.slot_id != null &&
        slotIds.includes(next.slot_id) &&
        next.status !== "trashed";
      if (!belongs) {
        updated = data.filter((t) => t.id !== id);
      } else if (existing) {
        updated = data.map((t) => (t.id === id ? next! : t));
      } else if (next) {
        // Entering a slot: the day/anytime caches drop it; insert here so the
        // rail doesn't flash empty while the slot query refetches.
        updated = [...data, next];
      }
    } else if (kind === "standing") {
      // D-263 — a standing slot's queue (and its committed work): every open
      // row homed by the series. Done and trashed rows leave it.
      const seriesId = key[2] as string | null;
      const belongs =
        seriesId != null && next != null && next.standing_id === seriesId &&
        next.status !== "trashed" && next.status !== "done";
      if (!belongs) updated = data.filter((t) => t.id !== id);
      else if (existing) updated = data.map((t) => (t.id === id ? next! : t));
      else if (next) updated = [...data, next];
    } else if (kind === "standing-pool") {
      // D-263 — what a standing slot's page offers to queue: open, undated,
      // un-queued work (the Inbox and project backlogs). The page narrows it
      // to the slot's domain.
      const belongs =
        next != null && !next.standing_id && !next.do_date &&
        (next.status === "inbox" || next.status === "backlog");
      if (!belongs) updated = data.filter((t) => t.id !== id);
      else if (existing) updated = data.map((t) => (t.id === id ? next! : t));
      else if (next) updated = [...data, next];
    } else if (kind === "steps") {
      const parentId = key[2] as string | null;
      // A null-keyed list is a disabled query (no parent open), not "the tasks
      // with no parent" — it never fetches, so nothing may accumulate in it.
      const belongs =
        parentId != null && next != null && next.parent_task_id === parentId && next.status !== "trashed";
      if (!belongs) updated = data.filter((t) => t.id !== id);
      else if (existing) updated = data.map((t) => (t.id === id ? next! : t));
      else if (next) updated = [...data, next];
    } else if (kind === "trashed") {
      // The trash is membership-sensitive in BOTH directions: a task that is
      // trashed has to appear here (so the face isn't empty right after the
      // delete), and a restored one has to leave (so Restore doesn't leave a
      // ghost row you can restore twice).
      const belongs = next != null && next.status === "trashed";
      if (!belongs) updated = data.filter((t) => t.id !== id);
      else if (existing) updated = data.map((t) => (t.id === id ? next! : t));
      else if (next) updated = [next, ...data];
    } else if (kind === "sprint") {
      const sprintId = key[2] as string | null;
      // `["tasks","sprint",null]` is the disabled query of a week with no sprint
      // row — not "every task with no sprint". Matching null to null there made
      // it collect every sprintless echo, and since it never refetches (and the
      // cache is persisted) they stayed on the Week board for good.
      const belongs =
        sprintId != null && next != null && next.sprint_id === sprintId && next.status !== "trashed";
      if (!belongs) updated = data.filter((t) => t.id !== id);
      else if (existing) updated = data.map((t) => (t.id === id ? next : t));
      else updated = [...data, next];
    } else if (kind === "record") {
      const belongs = next != null && next.id === key[2];
      if (!belongs) updated = data.filter((t) => t.id !== id);
      else if (existing) updated = data.map((t) => (t.id === id ? next : t));
      else updated = [...data, next];
    } else {
      // "all" and any other list under ["tasks"]. A trashed row stays in the
      // unfiltered pool so undo can find it (`buildVertical` filters it out).
      // A Realtime DELETE (`next === null`) is gone for good — drop it.
      if (next == null) updated = data.filter((t) => t.id !== id);
      else if (existing) updated = data.map((t) => (t.id === id ? next : t));
      else updated = [...data, next];
    }

    if (updated) qc.setQueryData(key, updated);
  }
  });
}

/** Bookkeeping columns that change on every write without changing what the row says. */
const TASK_BOOKKEEPING = new Set(["updated_at", "field_ts"]);
const TASK_INSTANTS = new Set(["created_at", "start_time", "completed_at", "trashed_at", "suggested_at", "prework_at"]);

/** True when two images of a task say the same thing (bookkeeping aside). */
export function sameTaskContent(a: Task, b: Task): boolean {
  if (a === b) return true;
  const ra = a as unknown as Record<string, unknown>;
  const rb = b as unknown as Record<string, unknown>;
  const keys = new Set([...Object.keys(ra), ...Object.keys(rb)]);
  for (const k of keys) {
    if (TASK_BOOKKEEPING.has(k)) continue;
    const va = ra[k] ?? null;
    const vb = rb[k] ?? null;
    if (va === vb) continue;
    // PostgREST says `…+00:00`, the Realtime path normalises to `….000Z`.
    if (TASK_INSTANTS.has(k) && typeof va === "string" && typeof vb === "string" && Date.parse(va) === Date.parse(vb)) continue;
    if (typeof va === "object" && typeof vb === "object" && JSON.stringify(va) === JSON.stringify(vb)) continue;
    return false;
  }
  return true;
}

export function patchCaches(qc: QueryClient, id: string, patch: Partial<Task>) {
  // A refetch already on the wire read the row before this edit; let it land
  // after the patch and the task moves back (see holdFetchesBehindWrite).
  holdFetchesBehindWrite(qc, "tasks", ["tasks"]);
  // Resolve the post-patch row from any cache that already has it — needed when
  // inserting into a list the task is newly joining (slot children, etc.).
  let resolved: Task | null = null;
  for (const [, data] of qc.getQueriesData<Task[]>({ queryKey: ["tasks"] })) {
    if (!Array.isArray(data)) continue;
    const hit = data.find((t) => t.id === id);
    if (hit) {
      // Stamp now so the rail/calendar merge (`mergeTaskLists`) and the owing
      // same-id compare can tell this write from a stale fragment / refetch.
      resolved = { ...hit, ...patch, updated_at: new Date().toISOString() };
      break;
    }
  }

  putTaskInCaches(qc, id, resolved);
}

/**
 * Domain is a series-level attribute — `recurrences.domain_id` is part of the
 * template (see `SeriesTemplate` in useRecurrence.ts), not a per-occurrence
 * schedule detail the way start_time/title legitimately are. Editing one
 * occurrence's domain re-homes the whole series, silently: every sibling task
 * row plus the recurrence template, so future materializations and the
 * domain time-ledger agree. Pure field cascade over rows that already exist —
 * no rule change, no regeneration (contrast updateSeries/clearFuture in
 * useRecurrence.ts). Cascades regardless of `recurrence_overridden` (that
 * flag pins schedule fields against rule regeneration; domain identity is
 * unrelated) and regardless of status (done occurrences feed the ledger too).
 */
function cascadeDomainToSeries(qc: QueryClient, id: string, domainId: string | null) {
  // The unfiltered pool is the only cache that can authoritatively answer
  // "does this task have siblings" — null means it hasn't loaded, and unknown
  // must mean skip (see occurrenceDates in useRecurrence.ts): guessing "no
  // series" here would silently strand the rest of the series un-rehomed.
  const pool = qc.getQueryData<Task[]>(["tasks", "all"]);
  if (!pool) return;
  const recurrenceId = pool.find((t) => t.id === id)?.recurrence_id;
  if (!recurrenceId) return;

  for (const sibling of pool) {
    if (sibling.id === id || sibling.recurrence_id !== recurrenceId) continue;
    patchCaches(qc, sibling.id, { domain_id: domainId });
    void queueWrite(makeOp("tasks", "update", sibling.id, { domain_id: domainId }));
  }

  qc.setQueryData<Recurrence[]>(["recurrences"], (old) =>
    old?.map((r) => (r.id === recurrenceId ? { ...r, domain_id: domainId } : r)),
  );
  void queueWrite(makeOp("recurrences", "update", recurrenceId, { domain_id: domainId })).then(() =>
    invalidateWhenSafe(qc, "recurrences", ["recurrences"]),
  );
}

// NOTE: the old unconditional `invalidateTasks` is gone. An outright
// invalidation is unsafe now that writes can be queued: the refetch returns
// server rows that predate everything still in the outbox, so the user's
// offline edits vanish from the screen one query at a time. Mutations call
// `invalidateWhenSafe`, which refetches immediately when the table owes the
// server nothing and defers until the drain when it does.

/**
 * Write a manual order. Every cache patch runs before the first write is
 * queued — no await between rows — so React paints the new order once, and the
 * list can't settle through half-written intermediate orders.
 */
export function applyTaskOrder(qc: QueryClient, patches: OrderPatch[]): void {
  if (!patches.length) return;
  for (const p of patches) patchCaches(qc, p.id, { sort_order: p.sort_order });
  for (const p of patches) void queueWrite(makeOp("tasks", "update", p.id, { sort_order: p.sort_order }));
  settleWrite(qc, "tasks", ["tasks"]);
}

/** Fields whose change requires re-syncing the Google mirror event. */
const MIRROR_FIELDS: (keyof Task)[] = ["start_time", "duration_minutes", "title", "status", "do_date"];

export interface NewTaskInput {
  title: string;
  notes?: string;
  do_date?: string | null;
  start_time?: string | null;
  duration_minutes?: number | null;
  deadline?: string | null;
  priority?: TaskPriority;
  labelIds?: string[];
  slot_id?: string | null;
  project_id?: string | null;
  initiative_id?: string | null;
  domain_id?: string | null;
  /** Creates this row as a STEP of another task rather than as a task. */
  parent_task_id?: string | null;
  sort_order?: number;
  /** D-263 — born in a standing slot's queue (its series) at this position. */
  standing_id?: string | null;
  standing_order?: number | null;
  energy?: Task["energy"];
  /** Resting status for an undated task. Filed work (a project, a bet, a
   *  domain) rests in "backlog"; a bare capture defaults to the inbox. */
  status?: Extract<TaskStatus, "inbox" | "backlog">;
  /** Internal: the optimistic temp id, so the wrapper can track this create's
   *  promise and defer any patch fired before the row is persisted. Stripped
   *  before the insert. */
  clientId?: string;
}

export function useTaskMutations() {
  const qc = useQueryClient();
  const { recordUndo } = useOptionalUndoStack();
  const { settings } = useSettings();
  const defaultDurationMins = settings?.default_task_duration_minutes ?? DEFAULT_DURATION_MINUTES;

  // NOTE: the temp-id machinery this hook used to carry is gone. It existed
  // because the server minted the row id, so a patch fired in the ~150ms before
  // the insert round-tripped had no real id to address and had to be deferred
  // and re-targeted. Ids are now generated on the client (the outbox needs them
  // for idempotent replay anyway), so the id a task is created with is the id it
  // keeps — there is no window to race, online or off.

  /**
   * Create a task.
   *
   * The row is built in full on the client — id included — written to the
   * caches, and handed to the outbox. It does not wait for Postgres and it is
   * never rolled back: once `queueWrite` resolves the capture is in IndexedDB
   * and will land whenever the network next allows, including after a
   * force-quit. That is the entire point of the layer, and the reason a capture
   * typed in a tunnel is no longer a capture the user loses.
   */
  /** `opts` is opt-in: a task drawn on the calendar or duplicated passes it, so
   *  ⌘Z right after making one takes it away. Without it, that ⌘Z undid some
   *  older act instead — the newest thing on screen was the one thing the undo
   *  stack had never heard of. Undo trashes (recoverable); redo brings it back. */
  const createTask = async (input: NewTaskInput, opts?: UndoOpts): Promise<Task> => {
    const id = input.clientId ?? crypto.randomUUID();
    const { labelIds, clientId: _clientId, status: restingAs, ...fields } = input;
    // A step is never an inbox capture: it is already filed, on its parent. Any
    // other status would put a checklist line in triage.
    const isStep = Boolean(input.parent_task_id);
    const status: TaskStatus = isStep ? "backlog" : input.do_date ? "planned" : (restingAs ?? "inbox");
    const duration =
      input.start_time != null
        ? (input.duration_minutes ?? defaultDurationMins)
        : input.duration_minutes;

    const optimistic: Task = {
      id,
      user_id: "",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      title: input.title,
      notes: input.notes ?? "",
      status,
      do_date: input.do_date ?? null,
      start_time: input.start_time ?? null,
      duration_minutes: duration ?? null,
      deadline: input.deadline ?? null,
      priority: input.priority ?? "none",
      roll_count: 0,
      completed_at: null,
      trashed_at: null,
      project_id: input.project_id ?? null,
      initiative_id: input.initiative_id ?? null,
      domain_id: input.domain_id ?? null,
      key_result_id: null,
      sprint_id: null,
      big_rock_id: null,
      energy: input.energy ?? null,
      assignee: "me",
      prework: "",
      prework_at: null,
      suggestion: null,
      suggested_at: null,
      google_event_id: null,
      parent_task_id: input.parent_task_id ?? null,
      sort_order: input.sort_order ?? 9999,
      slot_id: input.slot_id ?? null,
      recurrence_id: null,
      recurrence_date: null,
      recurrence_overridden: false,
      task_labels: labelIds?.map((label_id) => ({ label_id })) ?? [],
      // Only when set: a row written before the column exists stays writable.
      ...(input.standing_id ? { standing_id: input.standing_id, standing_order: input.standing_order ?? 0 } : {}),
    };

    holdFetchesBehindWrite(qc, "tasks", ["tasks"]);
    if (isStep) {
      // Only its parent's checklist. Seeding a step into the other task lists
      // would flash a checklist line in the inbox until the refetch corrected
      // it (and, if the write were queued offline, leave it there).
      runWithoutOwingPreserve(() => {
        qc.setQueryData<Task[]>(["tasks", "steps", input.parent_task_id], (old) =>
          old ? [...old, optimistic] : [optimistic],
        );
      });
    } else {
      putTaskInCaches(qc, id, optimistic);
    }

    const tier = opts ? resolveUndoTier("silent", opts) : false;
    if (tier) {
      recordUndo({
        label: opts?.label ?? `Added — ${input.title}`,
        shortLabel: "Added",
        tier,
        undo: () => patchTask(id, { status: "trashed", trashed_at: new Date().toISOString() }, { undo: false }),
        redo: () => patchTask(id, { status, trashed_at: null }, { undo: false }),
      });
    }

    await queueWrite(
      makeOp("tasks", "insert", id, {
        ...fields,
        duration_minutes: duration ?? null,
        status,
      }),
    );

    for (const label_id of labelIds ?? []) {
      await queueWrite(makeOp("task_labels", "insert", `${id}|${label_id}`, { }));
    }

    // The Google mirror is a server-side echo of a time block, not user data —
    // if we are offline it simply re-syncs after the drain, so there is nothing
    // to queue and nothing to lose by skipping it.
    if (optimistic.start_time && navigator.onLine) mirrorTask(id);

    settleWrite(qc, "tasks", ["tasks"]);
    return optimistic;
  };

  const patchTask = (id: string, patch: Partial<Task>, opts?: UndoOpts & {
    /** When set, record a silent/toast undo that restores these fields. */
    before?: Partial<Task>;
    kind?: keyof typeof TASK_UNDO_DEFAULT;
    title?: string;
  }) => {
    // A manual re-file (domain/project/initiative picker) is itself a placement
    // decision, so any live suggestion it disagrees with is moot — leaving it
    // live let a stale AI guess outrank the filing the user just made by hand
    // (the row showed the guess as the active pill and the just-set domain
    // struck through). `acceptPatch`/`dismissPatch` already dismiss explicitly
    // (they set `suggestion` themselves), so only step in when the caller didn't.
    if (!("suggestion" in patch) && REFILE_FIELDS.some((f) => f in patch)) {
      const current = findCachedTask(qc, id);
      if (current?.suggestion && !current.suggestion.dismissed) {
        // The refile is itself the verdict on the guess: the same domain agrees
        // with it, anything else corrects it. That outcome is the router's only
        // feedback, so it is recorded here rather than inferred later.
        const s = current.suggestion;
        const agrees = "domain_id" in patch ? patch.domain_id === s.domainId : false;
        patch = {
          ...patch,
          suggestion: { ...s, dismissed: true, outcome: s.outcome ?? (agrees ? (s.auto ? "confirmed" : "accepted") : "corrected") },
        };
      }
    }

    // No temp-id dance: `id` is the real, client-minted primary key from the
    // moment the task exists, so a patch fired one tick after a create targets
    // the same row the insert will create. The outbox folds the two into a
    // single insert before either leaves the device.
    patchCaches(qc, id, patch);

    // `"domain_id" in patch` (not `patch.domain_id != null`) so an explicit
    // clear (`domain_id: null`) cascades too — domain is a series identity,
    // and "no domain" is as much a series-level choice as any other value.
    if ("domain_id" in patch) {
      cascadeDomainToSeries(qc, id, patch.domain_id ?? null);
    }

    // `invalidateWhenSafe` must run after `owing` reflects this op (queueWrite's
    // own awaits), not right after it's kicked off — fired synchronously here it
    // always saw the table as owing nothing yet and refetched immediately, ahead
    // of the write it was supposed to be waiting for. The server's pre-drag row
    // then failed the just-changed membership filter (e.g. a task that just
    // picked up a start_time missing from the scheduled-tasks query) and the
    // task vanished from the calendar until the real write landed.
    void queueWrite(makeOp("tasks", "update", id, patch as Record<string, unknown>)).then(() =>
      settleWrite(qc, "tasks", ["tasks"]),
    );

    if (MIRROR_FIELDS.some((f) => f in patch) && navigator.onLine) {
      mirrorTask(id);
    }

    // Field edits default to no undo (native input undo wins). Callers that
    // move/resize pass `before` + `undo` tier.
    if (opts?.before && opts.undo !== false) {
      const tier = opts.undo === "toast" || opts.undo === "silent"
        ? opts.undo
        : "silent";
      const before = opts.before;
      const kind = opts.kind;
      const title = opts.title ?? "";
      recordUndo({
        label: opts.label ?? (kind ? undoLabel(kind, title) : "Change"),
        shortLabel: kind ? undoShortLabel(kind) : "Change",
        batchLabel: kind ? (n) => undoLabel(kind, title, n) : undefined,
        batchShortLabel: kind ? (n) => undoShortLabel(kind, n) : undefined,
        tier,
        coalesceKey: opts.coalesceKey,
        undo: () => patchTask(id, before, { undo: false }),
        // Every task act is a patch, so its redo is free: re-apply the same
        // patch. ⇧⌘Z therefore works for the whole task vocabulary rather than
        // for a hand-picked few.
        redo: () => patchTask(id, patch, { undo: false }),
      });
    }
  };

  /**
   * Apply a named task act, and record BOTH directions.
   *
   * It takes the forward patch rather than a closure that applies it, because
   * redo needs the patch itself — a closure can only be run, not inverted, and
   * ⇧⌘Z has to re-apply exactly what ⌘Z took back.
   */
  const track = (
    kind: keyof typeof TASK_UNDO_DEFAULT,
    t: Task,
    before: Partial<Task>,
    patch: Partial<Task>,
    opts?: UndoOpts,
  ) => {
    const tier = resolveUndoTier(TASK_UNDO_DEFAULT[kind], opts);
    patchTask(t.id, patch, { undo: false });
    if (tier === false) return;
    recordUndo({
      label: opts?.label ?? undoLabel(kind, t.title),
      shortLabel: undoShortLabel(kind),
      batchLabel: (n) => undoLabel(kind, t.title, n),
      batchShortLabel: (n) => undoShortLabel(kind, n),
      tier,
      coalesceKey: opts?.coalesceKey ?? (
        kind === "complete" || kind === "uncomplete" || kind === "trash"
          ? COALESCE[kind]
          : kind === "planFor" || kind === "backToInbox"
            ? COALESCE.plan
            : COALESCE.move
      ),
      undo: () => patchTask(t.id, before, { undo: false }),
      redo: () => patchTask(t.id, patch, { undo: false }),
    });
  };

  return useStableActions({
    create: createTask,
    patchTask,

    /**
     * Put a list in the order the user asked for. `rows` is the list as it
     * stands; `nextIds` the new order. Writes only the rows that moved (see
     * `orderPatches`) and records one undo for the whole move. Returns false
     * when nothing needed to change.
     */
    reorder: (rows: Ordered[], nextIds: string[], opts?: { undo?: false }): boolean => {
      const patches = orderPatches(rows, nextIds);
      if (!patches.length) return false;
      const before = new Map(rows.map((r) => [r.id, r.sort_order]));
      applyTaskOrder(qc, patches);
      if (opts?.undo !== false) {
        const back = patches.map((p) => ({ id: p.id, sort_order: before.get(p.id) ?? p.sort_order }));
        recordUndo({
          label: "Reordered",
          shortLabel: "Reordered",
          tier: "silent",
          coalesceKey: "reorder",
          undo: () => applyTaskOrder(qc, back),
          redo: () => applyTaskOrder(qc, patches),
        });
      }
      return true;
    },

    /** Plan a task for a day without a time block (and out of any slot). */
    planFor: (t: Task, dateISO: string, opts?: UndoOpts) =>
      track("planFor", t, placeSnap(t), { status: "planned", do_date: dateISO, start_time: null, slot_id: null },
      opts),

    /** Block a task on the calendar at a concrete start (and out of any slot). */
    block: (t: Task, start: Date, durationMinutes?: number, opts?: UndoOpts) =>
      track("block", t, scheduleSnap(t), {
          status: "planned",
          do_date: todayLocalISO(start),
          start_time: start.toISOString(),
          slot_id: null,
          duration_minutes: durationMinutes ?? t.duration_minutes ?? defaultDurationMins,
        },
      opts),

    /** Remove from calendar but keep planned for its day. */
    unblock: (t: Task, opts?: UndoOpts) =>
      track("unblock", t, placeSnap(t), { start_time: null },
      opts),

    /** Move a task into a slot: it drops its own block and rides the slot's day. */
    // A standing slot's sitting is a home (D-263): work put in it — dropped
    // on the block, gathered, merged, picked on the phone — joins that slot's
    // queue, so unfinished it comes back to the queue and not the Inbox.
    assignToSlot: (t: Task, slot: Slot, opts?: UndoOpts) =>
      track("assignToSlot", t, { ...placeSnap(t), standing_id: t.standing_id ?? null }, {
          slot_id: slot.id,
          start_time: null,
          do_date: slot.do_date,
          status: "planned",
          ...joinSittingPatch(slot, t),
        },
      opts),

    /** Pull a task out of its slot — keeps its day, still has no time block. */
    removeFromSlot: (t: Task, opts?: UndoOpts) =>
      track("removeFromSlot", t, placeSnap(t), { slot_id: null },
      opts),

    complete: (t: Task, opts?: UndoOpts) => {
      // the user's own hand — a finish this tick reaches may play (D-237)
      noteOwnAct();
      return track("complete", t, completeSnap(t), { status: "done", completed_at: new Date().toISOString() },
      opts);
    },

    uncomplete: (t: Task, opts?: UndoOpts) =>
      track("uncomplete", t, completeSnap(t), { status: restingStatus(t), completed_at: null },
      opts),

    trash: (t: Task, opts?: UndoOpts) =>
      track("trash", t, { status: t.status, trashed_at: t.trashed_at }, { status: "trashed", trashed_at: new Date().toISOString() },
      opts),

    /**
     * Bring a trashed task back.
     *
     * The destination is the undated resting place (inbox or backlog), not
     * "wherever it was" — see `restoreFromTrashPatch` / D-104. Clearing the
     * schedule fields is load-bearing: passing the row through `restingStatus`
     * with its old `do_date` still set would put it back on a day that may
     * have passed, and the trash face's "restore then kick to Today" would
     * leave an inbox-bound row nowhere visible.
     */
    restore: (t: Task, opts?: UndoOpts) => {
      const { before, patch } = restoreFromTrashPatch(t);
      const home =
        patch.status === "inbox"
          ? "Inbox"
          : t.project_id
            ? "its project's backlog"
            : "backlog";
      track("restore", t, before, patch, {
        ...opts,
        label: opts?.label ?? `Restored to ${home} — ${t.title}`,
      });
    },

    /**
     * Delete for real. The one act in the app with no undo, so every caller
     * confirms first — and the trash face says so in words before it offers it.
     */
    purge: async (t: Task) => {
      patchCaches(qc, t.id, { status: "trashed" }); // keep it out of every list…
      qc.setQueryData<Task[]>(["tasks", "trashed"], (old) => old?.filter((x) => x.id !== t.id));
      await queueWrite(makeOp("tasks", "delete", t.id));
      settleWrite(qc, "tasks", ["tasks"]);
    },

    /** Hard-delete every trashed task currently in the trash face. No undo. */
    purgeAll: async (tasks: Task[]) => {
      if (tasks.length === 0) return;
      for (const t of tasks) patchCaches(qc, t.id, { status: "trashed" });
      qc.setQueryData<Task[]>(["tasks", "trashed"], []);
      await Promise.all(tasks.map((t) => queueWrite(makeOp("tasks", "delete", t.id))));
      settleWrite(qc, "tasks", ["tasks"]);
    },

    /** Release a task from its time. A task inside a PROJECT has a home and rests
     *  there — it must never land in the inbox, which is for captures with no home
     *  (forcing "inbox" here stranded project work in triage AND out of
     *  backlogTasks, which requires !inbox, so it nagged from the inbox about a
     *  project slotted to a different week entirely).
     *
     *  A domain tag is deliberately NOT a home: an SCE-tagged capture is still
     *  unsorted. restingStatus() now agrees (D-260) — it once counted a domain as
     *  "parked = someday", and a domain-only task with no date showed in no list. */
    backToInbox: (t: Task, opts?: UndoOpts) =>
      track("backToInbox", t, placeSnap(t), {
          status: t.project_id ? "backlog" : "inbox",
          do_date: null,
          start_time: null,
          slot_id: null,
        },
      opts),

    /** Reverse of backToInbox: file an inbox task back under its project/initiative/domain. */
    fileToProject: (t: Task, opts?: UndoOpts) =>
      track("fileToProject", t, { status: t.status }, { status: restingStatus({ ...t, do_date: null }) },
      opts),

    /** An over-planned day degrades into the week pool, not into guilt-rolling:
     *  drop the date (and any slot), keep the sprint commitment. */
    backToWeek: (t: Task, opts?: UndoOpts) =>
      track("backToWeek", t, placeSnap(t), {
          status: restingStatus({ ...t, do_date: null }),
          do_date: null,
          start_time: null,
          slot_id: null,
        },
      opts),

    // ── Steps — the checklist inside a task ───────────────────────────────
    // Deliberately a small, closed set of acts. A step can be added, renamed,
    // ticked and removed, and that is all: every other verb a task has would
    // make it the fifth pool this design exists to avoid (see migration 60).

    /** Add a step to the end of a task's checklist. */
    addStep: (parent: Task, title: string, position: number) =>
      createTask({
        title: title.trim(),
        parent_task_id: parent.id,
        sort_order: position,
      }),

    toggleStep: (step: Task) =>
      patchTask(
        step.id,
        step.status === "done"
          ? { status: "backlog", completed_at: null }
          : { status: "done", completed_at: new Date().toISOString() },
        { undo: false },
      ),

    renameStep: (step: Task, title: string) => patchTask(step.id, { title }, { undo: false }),

    /** Remove a step outright. Steps are not archived — a checklist line you
     *  didn't need is not a deleted task, and routing them to the trash would
     *  fill it with fragments nobody is ever looking for. */
    removeStep: async (step: Task) => {
      // Every task cache, not just the checklist: a step is a tasks row, and the
      // unfiltered pool holds it too.
      putTaskInCaches(qc, step.id, null);
      await queueWrite(makeOp("tasks", "delete", step.id));
      settleWrite(qc, "tasks", ["tasks"]);
    },

    /**
     * Replace a task's labels.
     *
     * Expressed as a diff rather than the old delete-all-then-reinsert. That
     * pattern is not safe to replay: if the queue delivered the delete and then
     * lost the connection, the task came back with *no* labels — a destructive
     * intermediate state that a retry might never repair. Queuing only the rows
     * that actually changed means every op is independently idempotent and the
     * worst interruption leaves a partially-applied set, never an emptied one.
     */
    setLabels: async (taskId: string, labelIds: string[]) => {
      const current = new Set<string>();
      for (const [, data] of qc.getQueriesData<Task[]>({ queryKey: ["tasks"] })) {
        const hit = data?.find((t) => t.id === taskId);
        if (hit?.task_labels) {
          for (const l of hit.task_labels) current.add(l.label_id);
          break;
        }
      }
      const next = new Set(labelIds);

      patchCaches(qc, taskId, { task_labels: labelIds.map((label_id) => ({ label_id })) });

      for (const label_id of next) {
        if (!current.has(label_id)) {
          await queueWrite(makeOp("task_labels", "insert", `${taskId}|${label_id}`, {}));
        }
      }
      for (const label_id of current) {
        if (!next.has(label_id)) {
          await queueWrite(makeOp("task_labels", "delete", `${taskId}|${label_id}`));
        }
      }

      settleWrite(qc, "tasks", ["tasks"]);
    },
  });
}

/** Local calendar date of an instant (the user lives in APP_TZ). */
function todayLocalISO(d: Date): string {
  const y = d.getFullYear();
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Passive inbox grooming. While the app is open, quietly ask the `enrichInbox`
 * edge path to guess a home / duration / energy for every capture that lacks a
 * fresh suggestion, so the inbox is already thought-about by the time the user
 * looks. All pending captures go out in ONE batched request (the edge function
 * fans them into at most two LLM completions) rather than one call per capture.
 * Server-side `sig` caching means each capture is groomed once until its text
 * changes, so this stays cheap across re-renders.
 */
export function useGroomInbox(inbox: Task[], enabled = true) {
  const qc = useQueryClient();
  const running = useRef(false);

  useEffect(() => {
    if (!enabled || running.current) return;
    // Skip optimistic rows (empty user_id) — they aren't persisted server-side yet.
    const pending = inbox.filter((t) => t.user_id && needsGrooming(t));
    if (!pending.length) return;

    running.current = true;
    let cancelled = false;
    (async () => {
      const { error } = await supabase.functions.invoke("agent", {
        body: { enrichInbox: { taskIds: pending.map((t) => t.id) } },
      });
      // Deferred while the outbox owes tasks: the enrich response predates
      // anything still queued here, and refetching over it takes the user's
      // own capture off the screen to show a groom of an older row.
      if (!error && !cancelled) invalidateWhenSafe(qc, "tasks", ["tasks", "inbox"]);
      running.current = false;
    })();

    return () => {
      cancelled = true;
      running.current = false;
    };
  }, [inbox, enabled, qc]);
}

/**
 * Defensive client-side rollover: if the cron missed (laptop asleep, etc.),
 * the first app open of a new day triggers the same edge function.
 */
export function useRolloverGuard(lastRolloverDate: string | null | undefined) {
  const qc = useQueryClient();
  const run = async () => {
    const today = todayISO();
    if (lastRolloverDate === today) return;
    const { error } = await supabase.functions.invoke("rollover", { body: {} });
    if (!error) {
      // The first open of a new day is exactly when a device is most likely to
      // be carrying yesterday's unsent edits, so this refetch defers behind the
      // drain rather than painting the pre-rollover server list over them.
      invalidateWhenSafe(qc, "tasks", ["tasks"]);
      invalidateWhenSafe(qc, "user_settings", ["settings"]);
    }
  };
  return run;
}
