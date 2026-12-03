import { duplicateEventInput } from "../lib/eventActs";
import { deleteSlotScoped, duplicateSlotInput, duplicateTaskInput } from "../lib/taskActs";
import { format } from "date-fns";
import { Icon } from "./Icon";
import { Button, Dot, IconButton, Kbd, Menu, MenuItem, MenuSeparator, PageBar, Popover, Tabs, usePageTabKeys, withPageTabKeys } from "./kit";
import type { MemoryApi } from "./memory/MemoryPage";
import { RhythmList } from "./memory/RhythmList";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/timegrid";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin, { Draggable } from "@fullcalendar/interaction";
import type { DatesSetArg, DateSelectArg, DayCellContentArg, EventApi, EventClickArg, EventContentArg, EventDropArg, EventInput, EventMountArg } from "@fullcalendar/core";
import type { DateClickArg, EventReceiveArg, EventResizeDoneArg, EventDragStopArg } from "@fullcalendar/interaction";
import { restingStatus, type CalendarAccount, type ExternalEvent, type RecurrenceScope, type Slot, type Task, type UserSettings } from "../lib/types";
import { DEFAULT_DURATION_MINUTES } from "../lib/types";
import { firstDayOfWeek } from "../hooks/useSettings";
import { allDayDates, allDayRangeFromStart, allowAnytimeLanding, endOf, isOverdue, parseDateISO, spanFromCalendarDrop, toDateISO, todayISO, toFcInstant } from "../lib/dates";
import { focusStore } from "../hooks/useFocus";
import { resolveCompleteTarget } from "../lib/completeTarget";
import { addDays, startOfDay } from "date-fns";
import { eventRRule, expandRule } from "../lib/recurrence";
import type { useTaskMutations } from "../hooks/useTasks";
import { useEventDetails, useHiddenEvents, usePrefetchEventDetails, type useExternalEventMutations } from "../hooks/useCalendar";
import { eventSeriesKey, isExternalEventRecurring, resolveRecurringEventId } from "../lib/now";
import { clearCalendarReveal, onCalendarReveal, pendingCalendarReveal } from "../lib/calendarReveal";
import { synClass } from "../lib/syntax";
import { createDefaults, isWritableAccount, isWritableCalendar, pickCreateTarget, providerLabel, writableCalendarTargets, type CreateTarget } from "../lib/calendarWrite";
import { isPendingEventCreate } from "../lib/eventWriteback";
import type { useSlotMutations } from "../hooks/useSlots";
import { HORIZON_DAYS, useRecurrences, type useRecurrenceMutations } from "../hooks/useRecurrence";
import DraftComposer, { type CreateDraft, type CreateKind } from "./DraftComposer";
import { CalendarTargetList, useCreateTargets } from "./calendar/EventCalendarPicker";
import { DeferCard } from "./DeferCard";
import { at, span } from "./mobile/dayPlan";
import TaskActionsMenu from "./tasks/TaskActionsMenu";
import { TaskDateMenu, TaskMoveMenu } from "./tasks/TaskMenus";
import { RecurMark } from "./ui";
import WeekBoard from "./floors/WeekBoard";
import CalendarYear from "./CalendarYear";
import { useWeather, indexWeather, type WeatherDay } from "../hooks/useWeather";
import WeatherIcon from "./WeatherIcon";
import WeatherPopover from "./WeatherPopover";
import TimeZoneChip from "./TimeZoneChip";
import { fixedCssPx, useUiScale } from "../hooks/useUiScale";
import { useOptionalUndoStack } from "../hooks/useUndoStack";
import { consumeCalendarClickHandled } from "../lib/calendarDismissGuard";
import { isTypingIn } from "../lib/a11y";
import { announce } from "../lib/announce";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useTaskListKeys } from "./tasks/useTaskListKeys";
import { claimKeys, handKeysTo, keyOwner, onKeysHanded } from "./tasks/keyOwner";
import { useRenameAct } from "./tasks/TaskMenus";
import { PLAN_EVENT_PREFIX, PLAN_GHOST_PREFIX, type PlanOverlay } from "./plan/planOverlay";
import {
  DRAFT_PREVIEW_ID,
  besideForKey,
  blockBeside,
  gridBlocks,
  homeBlockId,
  shiftForKey,
  shiftSpan,
  type BlockShift,
  type GridBlock,
} from "./calendar/blockKeys";
import { createGestureCancel, type GestureCancel } from "./calendar/gestureCancel";
import { DRAG_MIRROR_ATTR, selectionLost, sweepStrayGhosts } from "./calendar/strayGhosts";
import { rangeBetween } from "../lib/selection";
import { useUnschedule, type SlotToClear } from "../hooks/useUnschedule";
import type { LeftAlone } from "../lib/unschedule";
// One rule for "how big is this block", shared with the chat's `create_slot`.
import { sizeSlotToContents } from "../../supabase/functions/_shared/slotSizing.ts";
import { skipWhenAsleep } from "./KeepAlive";
import { useStableHandler } from "../hooks/useStableHandler";
import { consumeLanding, landBlock, markLanding, reachToCrown } from "../lib/motion";
import { syncCalendarEvents, type CalendarBlockInput } from "../lib/syncCalendarEvents";
import { gridSyncPlan } from "../lib/calendarGridSync";
import { useFadePastDays } from "../hooks/useCalendarPrefs";
import { getLocate, subscribeLocate } from "../lib/locate";
// One spelling for what a block IS — shared with Plan the week's grid.
import {
  blockDesignation,
  blockDropZoneFromPointer,
  COMBINE_DWELL_MS,
  gatherActFor,
  planMakeSlot,
  resolveBlockDrop,
  slotMinutesFor,
  type BlockDropIntent,
  type BlockDropZone,
  type DragPayload,
  type GatherAct,
} from "../lib/slots";

/** Hoisted. A fresh array literal here re-created the `<FullCalendar>` element on
 *  every render, and FullCalendar re-measures the entire grid on every render. */
const FC_PLUGINS = [timeGridPlugin, dayGridPlugin, interactionPlugin];

export type CalView = "timeGridWeek" | "timeGridDay" | "dayGridMonth" | "board" | "year";

// The view switch's five faces — the bar's tabs, in the same slot as every
// page's views (D-190, D-208), on 1–5 like every page's views (kit/pageTabKeys).
// Week is first because Week is home: 1 is always the page's default view.
// A tight bar says the phone ladder's letters instead.
const CAL_VIEWS = withPageTabKeys([
  { value: "timeGridWeek", label: "Week", short: "W" },
  { value: "timeGridDay", label: "Day", short: "D" },
  { value: "dayGridMonth", label: "Month", short: "M" },
  { value: "year", label: "Year", short: "Y" },
  { value: "board", label: "Spread", short: "S" },
] as const satisfies readonly { value: CalView; label: string; short: string }[]);

/** Views that aren't FullCalendar at all — they own their own canvas, so every
 *  `calRef.getApi()` path (paging, today, resize, drag wiring) has to stand
 *  down for them. Named once so a third one can't half-join the family. */
const NON_FC_VIEWS: CalView[] = ["board", "year"];
const isFcView = (v: CalView) => !NON_FC_VIEWS.includes(v);

/** Draft preview sorts ahead of real blocks in month overflow. */
function draftPreviewFirst(a: unknown, b: unknown): number {
  const ai = (a as EventApi).id;
  const bi = (b as EventApi).id;
  if (ai === DRAFT_PREVIEW_ID) return -1;
  if (bi === DRAFT_PREVIEW_ID) return 1;
  return 0;
}

/** Sun…Sat, indexed by day-of-week, in the viewer's locale. Built off a known
 *  Sunday read in UTC so the label can never slide a day on either side of the
 *  date line — Month's headers are weekday names, and this is the only place
 *  that spells them. Sentence case: the grid's header voice (D-190). */
const DOW_LABELS = Array.from({ length: 7 }, (_, i) =>
  new Date(Date.UTC(2024, 0, 7 + i)).toLocaleDateString([], { weekday: "short", timeZone: "UTC" }),
);

type ExtendedProps = {
  kind: "task" | "google" | "m365" | "ics" | "icloud" | "slot" | "plan" | "planghost";
  refId: string;
  calColor?: string;
  /** Solid color of the 3px accent bar (domain / calendar / slot color). */
  barColor?: string;
  recurringEventId?: string;
  /** Part of a repeating series (task/slot occurrence or Google instance). */
  recurring?: boolean;
  /** Baked-in done state so FC re-renders event content when status toggles. */
  done?: boolean;
  /** Project-backed task — renders as a "project slot" (thicker bar + ▸ marker). */
  projectBacked?: boolean;
  /** The project a sitting is FOR — carried so the block can wear its
   *  designation (`PROJECT · Frontier Site`) when its own title doesn't say it. */
  projectName?: string | null;
  slotDone?: number;
  slotTotal?: number;
  slotChildren?: { title: string; done: boolean }[];
  /** User's own RSVP on this event. Null/undefined = organizer (treat as confirmed). */
  selfRsvp?: string | null;
};

/** A block's identity hue, handed to its shell as `--evt-hue` (index.css,
 *  `.evt-shell`, draws every kind from it: an event's tint and 2px edge, a
 *  task's check ring, a slot's hatch). Pulled ~15% toward the theme's neutral
 *  so a saturated provider colour sits with the domain hues around it, and
 *  never set as FullCalendar's own `backgroundColor` — the shell paints, the
 *  `.fc-event` only carries state (selected, done, dragged). */
function hueVar(c: string | undefined): React.CSSProperties | undefined {
  return c ? ({ ["--evt-hue" as string]: `color-mix(in srgb, ${c} 85%, var(--muted))` } as React.CSSProperties) : undefined;
}

// Google's web client accepts a base64 "{event_id} {calendar_id}" eid — no
// official API for it, but the format is stable and widely relied on.
function googleEventUrl(eventId: string, calendarId: string): string {
  const eid = btoa(`${eventId} ${calendarId}`).replace(/=+$/, "");
  return `https://calendar.google.com/calendar/event?eid=${encodeURIComponent(eid)}`;
}

/** The delete menu's rows, in the order ↑↓ walks them. */
const DELETE_SCOPES: RecurrenceScope[] = ["THIS", "FOLLOWING", "ALL"];

// ── Recurrence scope dialog ────────────────────────────────────────────────
function RecurrenceDialog({
  onConfirm,
  onCancel,
}: {
  onConfirm: (scope: RecurrenceScope) => void;
  onCancel: () => void;
}) {
  const [scope, setScope] = useState<RecurrenceScope>("THIS");

  const options: { value: RecurrenceScope; label: string }[] = [
    { value: "THIS", label: "Just this event" },
    { value: "FOLLOWING", label: "This and following events" },
    { value: "ALL", label: "All events in series" },
  ];

  // A keyboard nudge of a series (⌥↓ on its block, D-158) lands here, so the
  // question answers the keyboard: ↑↓ pick, ↵ done, Esc cancel.
  const live = useRef({ scope, onConfirm, onCancel });
  live.current = { scope, onConfirm, onCancel };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { scope, onConfirm, onCancel } = live.current;
      if (e.key === "Escape") onCancel();
      else if (e.key === "Enter") onConfirm(scope);
      else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        const order: RecurrenceScope[] = ["THIS", "FOLLOWING", "ALL"];
        const step = e.key === "ArrowDown" ? 1 : order.length - 1;
        setScope((s) => order[(order.indexOf(s) + step) % order.length]);
      }
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  // The kit's dialog (k-scrim / k-dialog), drawn here rather than through
  // <Dialog> because this one owns its keys: ↑↓ ↵ Esc are answered in the
  // capture listener above, before anything beneath can hear them.
  return (
    <div
      data-nested-surface=""
      // `fixed inset-0` restates k-scrim's box: it's a click-outside dismiss
      // whose keyboard twin is Escape (tests/keyboard-operability.test.ts).
      className="k-scrim fixed inset-0"
      data-align="center"
      onClick={(e) => e.target === e.currentTarget && onCancel()}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="recurrence-scope-title" className="k-dialog" style={{ maxWidth: 340 }}>
        <div className="k-dialog-head">
          <h2 id="recurrence-scope-title">Edit this event or the whole series?</h2>
        </div>
        <div className="k-dialog-body" role="radiogroup" aria-labelledby="recurrence-scope-title">
          <div className="grid gap-px">
            {options.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={scope === opt.value}
                onClick={() => setScope(opt.value)}
                className="sched-choice"
              >
                <span className="sched-radio" aria-hidden />
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div className="k-dialog-foot">
          <Button kind="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button kind="primary" shortcut="↵" onClick={() => onConfirm(scope)}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}

// The time-grid's date + scroll survive CalendarPane remounting (the Year
// isn't an FC view, so drilling out remounts the grid on `initialDate`). Floors
// used to unmount the whole pane; they now hide it. One CalendarPane per shell.
const remountCache: { dateISO: string | null; scrollTop: number | null } = {
  dateISO: null,
  scrollTop: null,
};

/** Paint a block's done state on the event element this frame.
 *
 *  Checking a box used to wait for React to rebuild `fcEvents` and FullCalendar
 *  to reconcile the whole grid — a hundred-millisecond hitch with the check
 *  appearing after it. `.evt-done` on the harness is the whole visual (fill,
 *  mark, strike, dim), so this class toggle is the click. The cache write is
 *  deferred until after paint so it cannot steal the frame. */
function paintCalendarTaskDone(el: HTMLElement, done: boolean) {
  el.classList.toggle("evt-done", done);
  const btn = el.querySelector<HTMLElement>("[data-done-toggle]");
  if (!btn) return;
  btn.classList.remove("bloom");
  if (done) {
    void btn.offsetWidth;
    btn.classList.add("bloom");
  }
}

/** Keep a floating menu on screen by MEASURING it. The menus here used to clamp
 *  against a guessed height, so a writable recurring event's menu (~300px)
 *  near the bottom edge lost "Delete all events in series" off-screen. Client
 *  px in; CSS px out (UI zoom corrected, like every fixed layer here). `key`
 *  re-measures when the menu's body changes shape (a step expanding in place). */
function useOnScreen(ref: React.RefObject<HTMLElement | null>, x: number, y: number, key: string) {
  const [pos, setPos] = useState({ left: x, top: y });
  useLayoutEffect(() => {
    const el = ref.current;
    const { width, height } = el ? el.getBoundingClientRect() : { width: 0, height: 0 };
    const left = Math.max(8, Math.min(x, window.innerWidth - width - 8));
    const top = Math.max(8, Math.min(y, window.innerHeight - height - 8));
    setPos((p) => (p.left === left && p.top === top ? p : { left, top }));
  }, [ref, x, y, key]);
  return { left: fixedCssPx(pos.left), top: fixedCssPx(pos.top) };
}

// ── Main component ─────────────────────────────────────────────────────────
function CalendarPane({
  yours,
  learned,
  onOpenMemory,
  rhythm,
  onRhythmChange,
  view,
  tasks,
  events,
  slots,
  slotTasks,
  accounts,
  settings,
  now,
  taskAccent,
  taskDomain,
  slotTitle,
  slotProject,
  taskProject,
  mutations,
  eventMutations,
  slotMutations,
  recurrenceMutations,
  onRefreshCalendars,
  onFullRefreshCalendars,
  refreshingCalendars = false,
  onOpenTask,
  onOpenEvent,
  onOpenSlot,
  onRangeChange,
  railRef,
  railEl,
  onWeekWorkPlaced,
  resolveDropTask,
  onConvertTaskToEvent,
  onConvertEventToTask,
  onViewChange,
  hotkeysEnabled = true,
  barSlot,
  domains = [],
  onOpenUpkeep,
  onShareTimes,
  plan,
}: {
  view: CalView;
  onViewChange?: (v: CalView) => void;
  /** Schedule hotkeys (view switch + paging) stand down while a modal owns the screen. */
  hotkeysEnabled?: boolean;
  /** Where the page bar goes: the Planner's slot over the rail AND the grid, so
   *  the bar spans the panel like every page's (D-208). Omitted (harnesses): the
   *  bar draws in place, over the grid. */
  barSlot?: HTMLElement | null;
  /** False while a floor covers the Schedule — skip reconciling the grid. */
  live?: boolean;
  tasks: Task[];
  events: ExternalEvent[];
  slots: Slot[];
  /** Child tasks grouped by slot id — drives the in-block progress read. */
  slotTasks: Record<string, Task[]>;
  accounts: CalendarAccount[];
  settings: UserSettings | undefined;
  /** Memory, when the host has it — draws the Rhythm view (docs/memory.md §5.2).
   *  Omitted (harnesses, tests): no Rhythm button. */
  learned?: MemoryApi | null;
  /** Opens the Memory page (the Rhythm popover's "See everything"). */
  onOpenMemory?: () => void;
  /** The Rhythm view, owned by the host (D-206): there is no Rhythm button on
   *  the Schedule — Memory's "Show on the Schedule" turns it on. While it is on,
   *  the bar carries a pressed "Rhythm" that takes it off again. */
  rhythm?: boolean;
  /** The day is done (D-209): the rest of the working day, drawn as a band
   *  that says "Yours". Null while the day is open. */
  yours?: { start: Date; end: Date } | null;
  onRhythmChange?: (on: boolean) => void;
  now: Date;
  /** Domain color per task — blocks carry their thread up the vertical. */
  taskAccent: (t: Task) => string | null;
  /** Display title for a slot — derived from its contents when unnamed. */
  slotTitle: (s: Slot) => string;
  /** The project a slot is reserved for, and the hue it inherits — so a project
   *  sitting can name its kind on the grid instead of wearing a bare `▸`. */
  slotProject?: (s: Slot) => { name: string; color: string | null } | null;
  /** The project a task belongs to, by name — worn on its block's second line. */
  taskProject?: (t: Task) => string | null;
  mutations: ReturnType<typeof useTaskMutations>;
  eventMutations: ReturnType<typeof useExternalEventMutations>;
  slotMutations: ReturnType<typeof useSlotMutations>;
  recurrenceMutations: ReturnType<typeof useRecurrenceMutations>;
  onRefreshCalendars?: () => void;
  onFullRefreshCalendars?: () => void;
  refreshingCalendars?: boolean;
  onOpenTask: (t: Task, anchor: DOMRect, anchorEl?: HTMLElement | null) => void;
  onOpenEvent: (e: ExternalEvent, anchor: DOMRect, anchorEl?: HTMLElement | null) => void;
  /** `focusTitle` opens the popover with the name selected — used when a drop
   *  just MADE the block, so naming it is the same gesture, not a second one. */
  onOpenSlot: (
    s: Slot,
    anchor: DOMRect,
    anchorEl?: HTMLElement | null,
    opts?: { focusTitle?: boolean },
  ) => void;
  /** Where a task's hours actually count (`taskDomainId`) — the affinity a
   *  block picks up from its contents. Never `task.domain_id` (D-088). */
  taskDomain: (t: Task) => string | null;
  onRangeChange: (startISO: string, endISO: string) => void;
  railRef: React.MutableRefObject<HTMLDivElement | null>;
  /** The element `railRef` holds right now (`useTrackedRef`). The rail is
   *  swapped for PlanRail and back while Plan the week opens and closes; the
   *  rail's drag source re-binds when this changes, or it stays on the detached
   *  rail and Today/Inbox rows stop dragging onto the grid. */
  railEl?: HTMLElement | null;
  /** Rows carrying `data-task-week` are this week's project work being placed by
   *  hand. Commit them to the week alongside the block, or the placement writes a
   *  `do_date` with no `sprint_id` and slips past the Week gate (P2). */
  onWeekWorkPlaced?: (taskIds: string[]) => void;
  /** Last-resort lookup for a dropped row that isn't in `tasks`.
   *
   *  `tasks` is the RENDER set — inbox · today · sprint · scheduled · anytime ·
   *  slot children. A project's backlog work is in none of those (no `do_date`,
   *  no `start_time`, no `sprint_id`), so when the week crown started offering it
   *  for drag, every drop resolved to nothing and silently reverted: the row
   *  looked draggable and could not be scheduled. Kept separate from `tasks`
   *  rather than folded into it, because that set also drives `fcEvents` — widening
   *  it to fix a lookup would start rendering work that has no time yet. */
  resolveDropTask?: (id: string) => Task | undefined;
  /** Task → Event. `target` is the calendar picked in the menu; omitted when
   *  there is only one calendar to offer. */
  onConvertTaskToEvent?: (task: Task, target?: CreateTarget) => void;
  onConvertEventToTask?: (event: ExternalEvent) => void;
  /** Domains offered on the Slot create dialog (standing "domain slots"). */
  domains?: Array<{ id: string; name: string; color: string }>;
  onOpenUpkeep?: () => void;
  /** Share times — the capture door on Event → Let them pick (D-261). */
  onShareTimes?: () => void;
  /** Plan the week, drawn over this calendar (docs/plan-the-week-v2.md §4). */
  plan?: PlanOverlay | null;
}) {
  const calRef = useRef<FullCalendar>(null);
  const [fadePast] = useFadePastDays();
  const { scale: uiScale } = useUiScale();
  const { recordUndo } = useOptionalUndoStack();
  const [utilsOpen, setUtilsOpen] = useState(false);
  const utilsBtn = useRef<HTMLButtonElement>(null);
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const eventsRef = useRef(events);
  eventsRef.current = events;
  const slotsRef = useRef(slots);
  slotsRef.current = slots;
  const slotTasksRef = useRef(slotTasks);
  slotTasksRef.current = slotTasks;
  const slotTitleRef = useRef(slotTitle);
  slotTitleRef.current = slotTitle;
  // While a drag is live, defer FullCalendar reconciles and freeze the clock
  // used for overdue tints — both were moving blocks under the pointer.
  const gridSyncPausedRef = useRef(false);
  const pendingGridSyncRef = useRef<readonly CalendarBlockInput[] | null>(null);
  const [fcNow, setFcNow] = useState(now);
  const fcNowRef = useRef(fcNow);
  fcNowRef.current = fcNow;
  // Mount-only for FullCalendar, but the element may be rebuilt later (a month
  // toggle) — a ref keeps it current without making `view` a memo dependency.
  const viewRef = useRef(view);
  viewRef.current = view;
  const fcFirstDay = firstDayOfWeek(settings);
  const pauseGridSync = useCallback(() => {
    gridSyncPausedRef.current = true;
  }, []);
  // `now` through a ref, so this — and the FullCalendar handlers built on it —
  // keep one identity for the pane's life. It used to depend on `now`, which
  // ticks every 30s, and `onFcResizeStop` sat in `calendarElement`'s deps: the
  // whole <FullCalendar> was re-created and re-measured twice a minute, drags
  // included (the 09-03 memo fix, quietly undone one callback away).
  const nowRef = useRef(now);
  nowRef.current = now;
  const resumeGridSync = useCallback(() => {
    if (!gridSyncPausedRef.current) return;
    gridSyncPausedRef.current = false;
    // The overdue clock catches up AFTER the drop's cache patch has rendered.
    // Setting it here scheduled a render that ran first, with the pre-drop
    // tasks, and the sync put the block back at its old time for a frame.
    if (fcNowRef.current !== nowRef.current) {
      window.setTimeout(() => {
        if (!gridSyncPausedRef.current) setFcNow(nowRef.current);
      }, 300);
    }
    const api = calRef.current?.getApi();
    const pending = pendingGridSyncRef.current;
    pendingGridSyncRef.current = null;
    if (api && pending) syncCalendarEvents(api, pending);
  }, []);
  const pauseGridSyncRef = useRef(pauseGridSync);
  pauseGridSyncRef.current = pauseGridSync;
  const resumeGridSyncRef = useRef(resumeGridSync);
  resumeGridSyncRef.current = resumeGridSync;
  useEffect(() => {
    if (!gridSyncPausedRef.current) setFcNow(now);
  }, [now]);
  // The block under the pointer during a drag — which one, and what letting go
  // there does (`act`, null = beside it). The drop handlers read this to prefer
  // the highlighted target over time-range math, which can't see an edge.
  const blockDropIntentRef = useRef<BlockDropIntent | null>(null);
  // Frozen at pointer-up so async FullCalendar drops still read it.
  const committedBlockDropIntentRef = useRef<BlockDropIntent | null>(null);
  // The multi-selection being dragged, captured at drag START rather than read
  // off the DOM at drop time. The rail clears `selectedIds` when the gesture
  // ends, which re-renders the rows without their `data-task-drag-group` — a
  // race that made a four-row drag land as one task. What the user picked up is
  // decided once, when they pick it up.
  const dragGroupRef = useRef<string[] | null>(null);
  // Where the pointer last was during a drag — `eventReceive` carries no mouse
  // event, and a popover opened by a drop has to appear where the drop landed.
  const dropPointRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const mutationsRef = useRef(mutations);
  mutationsRef.current = mutations;
  const resolveDropTaskRef = useRef(resolveDropTask);
  resolveDropTaskRef.current = resolveDropTask;

  /** The block a drag was let go over — recomputed from the last pointer
   *  position if FullCalendar consumed the live ref before firing. The fallback
   *  can only see a slot's middle (join) or an edge (beside): it never knows
   *  whether a task's pause had finished, so it never makes a slot. */
  const takeBlockDropIntent = (): BlockDropIntent | null => {
    const intent = committedBlockDropIntentRef.current ?? blockDropIntentRef.current;
    committedBlockDropIntentRef.current = null;
    blockDropIntentRef.current = null;
    if (intent) return intent;
    const { x, y } = dropPointRef.current;
    for (const el of document.querySelectorAll<HTMLElement>(".fc-event.evt-slot[data-slot-id][data-block-id]")) {
      const zone = blockDropZoneFromPointer(el.getBoundingClientRect(), x, y);
      const id = el.getAttribute("data-slot-id");
      if (zone && id) return { kind: "slot", id, act: zone === "inside" ? "join" : null };
    }
    return null;
  };

  /** A dropped id → its task. The render set first, then the wider lookup for
   *  rows that live outside it (project backlog offered by the week crown).
   *  Reads only refs, so it's safe to call from a long-lived drag listener. */
  const resolveDroppedTask = (id: string): Task | undefined =>
    tasksRef.current.find((t) => t.id === id) ?? resolveDropTaskRef.current?.(id);

  // Month and Year have no other orientation cue (Week/Day are covered by the
  // "THIS WEEK" rail label) — without a title, paging ‹ › leaves no way to
  // tell which span you're looking at. The Year's numeral lives here, not as
  // an in-pane masthead, so the chrome says the year once (D-123 / D-129).
  const [monthTitle, setMonthTitle] = useState("");
  // What's drawn (activeStart → activeEnd) — where j / k start from (D-158).
  const [visibleSpan, setVisibleSpan] = useState({ start: 0, end: 0 });
  // Rhythm (docs/memory.md §5.2): a view of this week with your hours and what
  // Memory noticed drawn underneath it. Off by default; answers in its popover.
  const [rhythmLocal, setRhythmLocal] = useState(false);
  const rhythmOn = rhythm ?? rhythmLocal;
  const setRhythmOn = onRhythmChange ?? setRhythmLocal;
  const [rhythmOpen, setRhythmOpen] = useState(false);
  const [rhythmHot, setRhythmHot] = useState<string | null>(null);
  // Turned on from Memory: its list opens with it, once.
  useEffect(() => {
    if (rhythm) setRhythmOpen(true);
    else if (rhythm === false) {
      setRhythmOpen(false);
      setRhythmHot(null);
    }
  }, [rhythm]);
  const rhythmBtnRef = useRef<HTMLButtonElement | null>(null);
  const memory = learned ?? null;

  // Hidden events (Fantastical-style): kept off the board + out of the busy math.
  // `showHidden` reveals them dimmed so you can bring one back. The context menu /
  // popover toggle the per-event hidden state.
  const { keys: hiddenKeys, isHidden, hiddenKeyFor, hide, unhide } = useHiddenEvents();
  const prefetchEventDetails = usePrefetchEventDetails();
  const [showHidden, setShowHidden] = useState(false);
  // `intent: "delete"` — opened by ⌫ on the block: straight to the delete step
  // (the series' scope, or the confirm that says who gets told).
  const [eventMenu, setEventMenu] = useState<{
    x: number;
    y: number;
    event: ExternalEvent;
    el: HTMLElement;
    intent?: "delete";
  } | null>(null);
  const eventMenuAccountEmail = accounts.find((a) => a.id === eventMenu?.event.account_id)?.email;
  const { data: eventMenuDetails } = useEventDetails(eventMenu?.event.id ?? null, eventMenuAccountEmail);
  const eventMenuOtherGuests = useMemo(
    () => (eventMenuDetails?.attendees ?? []).filter((a) => !a.self),
    [eventMenuDetails],
  );
  const eventMenuCancelNotifies =
    eventMenuDetails?.organizer?.self === true && eventMenuOtherGuests.length > 0;
  const eventMenuHasInvitees = eventMenuOtherGuests.length > 0;
  // Delete is a hard API call — confirm in-place rather than firing on one click.
  const [eventDeleteConfirm, setEventDeleteConfirm] = useState<RecurrenceScope | null>(null);
  // Right-click "Move to…" — expands to a grouped calendar/account list in place;
  // a lossy cross-account pick asks to confirm the copy.
  const [eventMoveMode, setEventMoveMode] = useState(false);
  const [eventMoveConfirm, setEventMoveConfirm] = useState<{ accountId: string; calendarId: string; name: string } | null>(null);
  // A project was just sat on the week, and some of its work already had a time
  // somewhere else. The sitting is placed; this asks whether to bring the rest
  // in. Nothing that's already on the grid moves until it's pressed (P3).
  const [gatherOffer, setGatherOffer] = useState<{
    point: { x: number; y: number };
    slot: Slot;
    name: string;
    tasks: Task[];
  } | null>(null);
  // A block's right-click is the SAME menu every task list offers
  // (TaskActionsMenu) — the calendar used to carry a five-item copy.
  // `startInDelete` — ⌫ on a series' block opens the menu on its scope question.
  const [taskMenu, setTaskMenu] = useState<{
    x: number;
    y: number;
    task: Task;
    el: HTMLElement;
    startInDelete?: boolean;
  } | null>(null);
  const closeTaskMenu = useCallback(() => setTaskMenu(null), []);
  // Its `t` / `v` menus, anchored on the block.
  // `t` / `v` on a selection hit every task in it, as in a list.
  const [taskRowMenu, setTaskRowMenu] = useState<{ kind: "date" | "move"; targets: Task[]; anchor: DOMRect } | null>(null);
  const closeTaskRowMenu = useCallback(() => setTaskRowMenu(null), []);
  // Task → Event asking which calendar (D-152), opened from the menu's item.
  const [taskEventPick, setTaskEventPick] = useState<{ x: number; y: number; task: Task } | null>(null);
  const [slotMenu, setSlotMenu] = useState<{ x: number; y: number; slot: Slot; el: HTMLElement; startInDelete?: boolean } | null>(null);
  // The slot menu's delete step — Delete on a slot that holds work, or repeats,
  // asks HERE (what happens to the tasks · which occurrences) rather than
  // opening the slot to ask there. `alsoTasks` is that question's one toggle.
  const [slotDeleteStep, setSlotDeleteStep] = useState<{ alsoTasks: boolean } | null>(null);
  const { data: recurrenceRows = [] } = useRecurrences();

  // Can the user create real calendar events? True when any writable account
  // (Google or iCloud two-way) is connected.
  const canCreateEvents = useMemo(
    () => accounts.some((a) => isWritableAccount(a)),
    [accounts],
  );
  // Where Task → Event may put the event, and where it goes unasked.
  const createTargets = useCreateTargets();

  // What a plain (no-modifier) click-drag creates. ⌥-drag forces event,
  // ⌘/Ctrl-drag forces slot regardless of this.
  // Plain drag always creates a task now (the segmented control was removed for
  // calm). Power overrides still apply: ⌥-drag = event, ⌘-drag = slot.
  const [createMode] = useState<CreateKind>("task");

  // The in-flight click-drag draft → renders the DraftComposer card.
  const [draft, setDraft] = useState<{
    start: Date;
    end: Date;
    kind: CreateKind;
    point: { x: number; y: number };
    allDay?: boolean;
  } | null>(null);

  // Highlight the anytime row cell for the draft's day while the composer is open.
  useEffect(() => {
    if (!draft?.allDay) return;
    const dateStr = toDateISO(draft.start);
    const cell = document.querySelector<HTMLElement>(`.fc-daygrid-day[data-date="${dateStr}"]`);
    cell?.classList.add("anytime-active");
    return () => cell?.classList.remove("anytime-active");
  }, [draft]);

  // FullCalendar preventDefaults mousedown (so a drag can't select text), which
  // also means a press on the grid never takes focus away from a text field —
  // capture a task in the rail, click the calendar, press `w`, and the `w` went
  // into the capture box. A press in the grid is a move to the grid: let go of
  // a field that isn't part of it.
  useEffect(() => {
    const root = wrapRef.current;
    if (!root) return;
    const onDown = () => {
      const active = document.activeElement as HTMLElement | null;
      if (active && active !== document.body && !root.contains(active) && isTypingIn(active)) active.blur();
    };
    root.addEventListener("pointerdown", onDown, true);
    return () => root.removeEventListener("pointerdown", onDown, true);
  }, []);

  // Pending recurrence scope choice — set when a recurring event is
  // dropped or resized; cleared on confirm/cancel.
  const [recurrencePrompt, setRecurrencePrompt] = useState<null | {
    onConfirm: (scope: RecurrenceScope) => void;
  }>(null);

  // Surfaced when a grid create (task/event/slot, incl. repeats) fails, so a
  // server-side error never silently swallows the thing you just made.
  const [createError, setCreateError] = useState<string | null>(null);

  // ── Vertical density: "how many hours fill the screen" ──────────────────
  // Fewer hours = taller rows (more scroll); more hours = everything fits.
  const wrapRef = useRef<HTMLDivElement>(null);
  const [availH, setAvailH] = useState(0);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      setAvailH(el.clientHeight);
      // FullCalendar caches its own width and only reflows on a WINDOW resize,
      // so a container that changes width on its own — the Nuvo panel sliding
      // open or shut — leaves the grid stranded at its old width, with a blank
      // strip where the days should be, until something else nudges it. This
      // observer already fires for that; it just never told FC. Coalesced to
      // one call per frame so the slide reflows smoothly instead of thrashing.
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => calRef.current?.getApi()?.updateSize());
    });
    ro.observe(el);
    setAvailH(el.clientHeight);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  // ── The grid's selection (D-158) ───────────────────────────────────────────
  // A block is selected by ID — never only by a class on its element. The lift
  // used to be `classList.add("evt-focused")` on whatever element was clicked,
  // and FullCalendar re-renders a block whenever the reconcile patches it: the
  // class it didn't put there was gone, so a block dropped its lift the moment
  // its own write landed, and no key could act on "the selected block" because
  // there wasn't one. The selection is state. It is painted two ways, both off
  // `gridSelRef`: imperatively on change (the lift lands the frame you click —
  // no re-parse of every event, which is what made the old event-model route
  // feel late), and through `eventClassNames`, so any render FullCalendar does
  // of its own keeps it. The cursor lifts to the front at full column width
  // (`evt-focused`, readable over its neighbours); the rest of a ⇧/⌘-click
  // selection lift in place (`evt-selected`).
  const [gridCursor, setGridCursor] = useState<string | null>(null);
  const [gridSelected, setGridSelected] = useState<ReadonlySet<string>>(() => new Set());
  const gridSelRef = useRef<{ cursor: string | null; ids: ReadonlySet<string> }>({ cursor: null, ids: new Set() });
  const paintGridSelection = (cursor: string | null, ids: ReadonlySet<string>) => {
    gridSelRef.current = { cursor, ids };
    const root = wrapRef.current;
    if (!root) return;
    root.querySelectorAll(".evt-focused, .evt-selected").forEach((el) => el.classList.remove("evt-focused", "evt-selected"));
    const mark = (id: string, cls: string) =>
      root.querySelectorAll(`[data-block-id="${CSS.escape(id)}"]`).forEach((el) => el.classList.add(cls));
    ids.forEach((id) => id !== cursor && mark(id, "evt-selected"));
    if (cursor) mark(cursor, "evt-focused");
  };
  useLayoutEffect(() => {
    paintGridSelection(gridCursor, gridSelected);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gridCursor, gridSelected]);
  /** Light one block (a click, j / k, a fresh copy) — painted now, not next render. */
  const selectBlock = (id: string | null) => {
    const none: ReadonlySet<string> = new Set();
    gridAnchorRef.current = id;
    paintGridSelection(id, none);
    setGridCursor(id);
    setGridSelected(none);
  };
  /** Where a ⇧-click range starts: the last block picked by a plain click or a
   *  ⌘-click. It stays put through ⇧-clicks, so a second one re-draws the range
   *  rather than stacking on it — the rail's rule (D-248). */
  const gridAnchorRef = useRef<string | null>(null);
  /** ⌘-click: add the block to the selection, or take it back out. */
  const toggleBlock = (id: string) => {
    const { cursor, ids } = gridSelRef.current;
    const next = new Set(ids);
    if (cursor) next.add(cursor);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    const nextCursor = next.has(id) ? id : ([...next].pop() ?? null);
    gridAnchorRef.current = nextCursor;
    paintGridSelection(nextCursor, next);
    setGridCursor(nextCursor);
    setGridSelected(next);
  };
  const clearGridSelection = () => {
    const { cursor, ids } = gridSelRef.current;
    if (cursor || ids.size) selectBlock(null);
  };

  // A press anywhere that isn't a block — empty grid, the rail, the toolbar,
  // another floor — moves on from the selection, and a press in this pane hands
  // it the keyboard (`keyOwner`; the rail puts its own cursor down for the same
  // press). The block's popover and any floating surface (a menu, the rename
  // field) count as still being on the block: dropping the lift under an open
  // popover shifted the popover anchored to it.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest?.("[data-calendar-pane]")) claimKeys("grid");
      if (t?.closest?.(".fc-event, [data-block-popover], [data-nested-surface]")) return;
      clearGridSelection();
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Esc mid-drag (#32) — one controller for every gesture on the grid.
  const gestureRef = useRef<GestureCancel | null>(null);
  if (!gestureRef.current && typeof document !== "undefined") gestureRef.current = createGestureCancel();
  useEffect(() => () => gestureRef.current?.dispose(), []);

  // Live ghost while dragging any all-day range — the month grid, or the
  // anytime row in week/day view (both render `.fc-daygrid-day` cells under
  // the hood, month via dayGrid, the anytime row via the same daygrid table
  // FC's timeGrid view reuses for its all-day section). FullCalendar's own
  // selectMirror only draws a flat cell tint for dayGrid (verified empirically —
  // it never renders a mirror event there, only for timeGrid), so without this
  // an all-day drag looks like nothing until you release. Runs a plain
  // mousedown/mousemove/mouseup watch alongside FC's own (untouched) selection
  // handling — same pointer-tracking idiom as the Timeline/board drag pattern,
  // since this is a visual overlay FC doesn't offer here, not a replacement for
  // FC's own `select`/`onSelect` (still the source of truth on release).
  const [allDayDragRange, setAllDayDragRange] = useState<{ start: Date; end: Date } | null>(null);
  useEffect(() => {
    if (!isFcView(view)) return; // no FullCalendar canvas at all
    const root = wrapRef.current;
    if (!root) return;

    const onMouseDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest(".fc-event")) return;
      // Snapshot every cell's rect once, up front, and hit-test against those —
      // not `elementFromPoint`, which during the drag resolves to whatever FC's
      // own `.fc-highlight` selection overlay (or our ghost) is sitting on top
      // of at that pixel, not the day cell actually under the cursor. In
      // week/day view this only ever finds the anytime row's cells — the timed
      // columns are `.fc-timegrid-col`, a different structure entirely.
      const cells = Array.from(root.querySelectorAll<HTMLElement>(".fc-daygrid-day[data-date]")).map((el) => ({
        date: el.dataset.date!,
        rect: el.getBoundingClientRect(),
      }));
      const cellAt = (x: number, y: number) =>
        cells.find((c) => x >= c.rect.left && x < c.rect.right && y >= c.rect.top && y < c.rect.bottom)?.date ?? null;
      const anchor = cellAt(e.clientX, e.clientY);
      if (!anchor) return;
      pauseGridSyncRef.current();
      let current = anchor;
      let lastKey = "";
      let dragRaf = 0;
      let pendingRange: { start: Date; end: Date } | null = null;
      const flushAllDay = () => {
        dragRaf = 0;
        if (pendingRange) setAllDayDragRange(pendingRange);
      };
      const onMove = (ev: MouseEvent) => {
        const date = cellAt(ev.clientX, ev.clientY);
        if (date) current = date;
        const startISO = anchor <= current ? anchor : current;
        const endISO = !canCreateEvents ? startISO : anchor <= current ? current : anchor;
        const key = `${startISO}:${endISO}`;
        if (key === lastKey) return;
        lastKey = key;
        pendingRange = { start: parseDateISO(startISO), end: parseDateISO(endISO) };
        if (!dragRaf) dragRaf = requestAnimationFrame(flushAllDay);
      };
      const onUp = () => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
        if (dragRaf) cancelAnimationFrame(dragRaf);
        setAllDayDragRange(null);
        resumeGridSyncRef.current();
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    };

    root.addEventListener("mousedown", onMouseDown);
    return () => root.removeEventListener("mousedown", onMouseDown);
  }, [view, canCreateEvents]);

  const defaultDurationMins = settings?.default_task_duration_minutes ?? DEFAULT_DURATION_MINUTES;
  const showWeather = settings?.show_weather ?? false;
  const { data: weatherData } = useWeather(showWeather);
  const weatherIndex = useMemo(() => indexWeather(weatherData?.days), [weatherData]);
  const [wxPopover, setWxPopover] = useState<{ day: WeatherDay; anchor: { x: number; y: number } } | null>(null);

  const dayStart = settings?.day_start_hour ?? 6;
  const dayEnd = settings?.day_end_hour ?? 24;
  // An hour of headroom around the working window so an early (or late) event
  // is always reachable instead of jammed against the top edge of the grid.
  const viewStart = Math.max(0, dayStart - 1);
  const viewEnd = Math.min(24, dayEnd < 24 ? dayEnd + 1 : 24);
  const windowHours = Math.max(1, viewEnd - viewStart);
  const fitClamped = Math.min(Math.max(6, settings?.calendar_fit_hours ?? 13), windowHours);
  // px-per-hour that makes `fitClamped` hours fill the viewport; the rest
  // scrolls. (~16px chrome padding + ~52px day header subtracted.)
  // −28: the anytime row's resting height. Ignoring it made "fit N hours"
  // always fit a little under N.
  const pxPerHour =
    availH > 160 ? Math.max(26, Math.min(190, (availH - 16 - 52 - 28) / fitClamped)) : 52;
  const densityRef = useRef(pxPerHour);
  densityRef.current = pxPerHour;

  // ── Year state ────────────────────────────────────────────────────────────
  // Declared up here, above the hotkey effect, because the paging keys have to
  // reach it: the Year has no FullCalendar api, so ‹ › and ⌘T move a cursor
  // instead. The Year itself draws no calendar data (D-128) — just the map.
  const [yearCursor, setYearCursor] = useState(() => now.getFullYear());
  // Mount the Year on first use and never unmount it again. 365 cells cost
  // ~150ms to build, which is fine once and awful per click — but mounting it
  // eagerly would move that onto app boot, where nobody has asked for a year
  // yet. Latched, never cleared: the second visit is a class toggle.
  const [yearEverOpened, setYearEverOpened] = useState(view === "year");
  /** Host size FullCalendar was last laid out at, so a reveal only reflows when
   *  the box really changed. See the changeView effect. */
  const fcSizeRef = useRef({ w: 0, h: 0 });
  useEffect(() => {
    if (view === "year") setYearEverOpened(true);
  }, [view]);

  // One place paging is decided, so the toolbar buttons, the hotkeys and the
  // trackpad gesture can't drift into three different ideas of "next".
  const pageBy = (dir: -1 | 1) => {
    if (view === "year") setYearCursor((y) => y + dir);
    else calRef.current?.getApi()?.[dir === 1 ? "next" : "prev"]();
  };
  const pageToday = () => {
    if (view === "year") setYearCursor(now.getFullYear());
    else calRef.current?.getApi()?.today();
  };

  // 1–5 — the views in the bar's order, the keys every page's views take.
  usePageTabKeys(CAL_VIEWS, onViewChange, hotkeysEnabled);

  // Schedule hotkeys. Views always win on bare s / w / d / m / y (the rail's
  // triage letters moved off these). = / - page the period, as do ⌘→ / ⌘←; ⌘T
  // returns to today. In Spread there's nothing to page; the Year pages by year.
  useEffect(() => {
    if (!hotkeysEnabled) return;
    const onKey = (e: KeyboardEvent) => {
      // One guard for "typing" app-wide (it includes <select>, which this used
      // to miss), and nothing under a floating surface: `w` behind a block's
      // menu used to swap the view out from under it.
      if (isTypingIn(e.target) || e.defaultPrevented) return;
      if (document.querySelector("[data-nested-surface]")) return;

      if (e.metaKey || e.ctrlKey) {
        if (e.key === "ArrowLeft") { e.preventDefault(); pageBy(-1); }
        else if (e.key === "ArrowRight") { e.preventDefault(); pageBy(1); }
        else if (e.key.toLowerCase() === "t") { e.preventDefault(); pageToday(); }
        return;
      }
      if (e.altKey) return;

      switch (e.key) {
        case "s": e.preventDefault(); onViewChange?.("board"); break;
        case "y": e.preventDefault(); onViewChange?.("year"); break;
        case "w": e.preventDefault(); onViewChange?.("timeGridWeek"); break;
        case "d": e.preventDefault(); onViewChange?.("timeGridDay"); break;
        case "m": e.preventDefault(); onViewChange?.("dayGridMonth"); break;
        case "=":
        case "+": e.preventDefault(); pageBy(1); break;
        case "-":
        case "_": e.preventDefault(); pageBy(-1); break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hotkeysEnabled, onViewChange, view, now]);

  // Trackpad horizontal swipe pages the period (Fantastical/Google Calendar
  // convention) — a mostly-horizontal wheel gesture goes to next/prev instead
  // of doing nothing (the grid has no native horizontal scroll to hijack).
  // Fires once per gesture: crossing the threshold locks further paging until
  // the gesture pauses (deltaX events stop for a beat), so one swipe = one page.
  useEffect(() => {
    if (!isFcView(view)) return; // no FC api to page
    const el = wrapRef.current;
    if (!el) return;
    const THRESHOLD = 60;
    let accumX = 0;
    let locked = false;
    let endTimer: ReturnType<typeof setTimeout> | null = null;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; // vertical scroll — let it through
      e.preventDefault();
      if (endTimer) clearTimeout(endTimer);
      endTimer = setTimeout(() => { accumX = 0; locked = false; }, 150);
      if (locked) return;
      accumX += e.deltaX;
      const api = calRef.current?.getApi();
      if (accumX > THRESHOLD) { api?.next(); locked = true; }
      else if (accumX < -THRESHOLD) { api?.prev(); locked = true; }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      if (endTimer) clearTimeout(endTimer);
    };
  }, [view]);

  // External drag: any [data-task-drag] row in the left rail can be dropped
  // onto the grid — and, since the crown's rows are projects, any
  // [data-project-drag] row too. FullCalendar owns the drop geometry; we own the
  // state. In the board ("Spread") view there's no grid — WeekBoard owns rail-row
  // drags itself, so this FC draggable must stand down or it fights for the same rows.
  useEffect(() => {
    if (!railRef.current || !isFcView(view)) return;
    const draggable = new Draggable(railRef.current, {
      itemSelector: "[data-task-drag], [data-project-drag]",
      // A few px of slop so a click (or a cmd/shift multi-select) on a rail row
      // isn't misread as the start of a drag onto the grid.
      minDistance: 6,
      eventData: (el) => {
        // ── a PROJECT, dragged whole ──────────────────────────────────────
        // The preview has to be the thing you're about to get, not a generic
        // ghost: the in-grid mirror renders through the same `eventContent` as
        // a real block, so handing it slot-shaped props draws the sitting —
        // designation, project hue, the pieces it will hold — under the cursor
        // before you commit to a time.
        const projectId = el.getAttribute("data-project-drag");
        if (projectId) {
          dragGroupRef.current = null;
          const name = el.getAttribute("data-project-title") ?? "project";
          const hue = el.getAttribute("data-project-color") || "var(--slot)";
          const pieces = (el.getAttribute("data-project-tasks") ?? "")
            .split(",")
            .filter(Boolean)
            .map(resolveDroppedTask)
            .filter((t): t is Task => Boolean(t));
          return {
            title: name,
            duration: minutesToDuration(
              pieces.length > 0
                ? sizeSlotToContents(pieces.map((t) => t.duration_minutes))
                : defaultDurationMins,
            ),
            // Same paint as the sitting it becomes (domain hue, not --slot) —
            // the shell reads `barColor`.
            classNames: ["evt-slot"],
            extendedProps: {
              kind: "slot" as const,
              refId: "",
              calColor: "var(--slot)",
              barColor: hue,
              projectBacked: true,
              // The preview's title IS the project's name, so the designation
              // doesn't repeat it — the ghost has to read exactly like the block
              // it becomes, or the drop looks like it changed something.
              projectName: null,
              slotDone: 0,
              slotTotal: pieces.length,
              slotChildren: pieces.map((t) => ({ title: t.title, done: false })),
            },
            create: true,
          };
        }

        const taskId = el.getAttribute("data-task-drag");
        const groupAttr = el.getAttribute("data-task-drag-group");
        const groupIds = groupAttr?.split(",").filter(Boolean) ?? [];
        // Remember the selection now, while the rows are still rendered with it.
        dragGroupRef.current = groupIds.length > 1 ? groupIds : null;
        const group = dragGroupRef.current;
        return {
          // For single-task drops, give the FC event the same id that fcEvents
          // will generate ("task:<id>"). That way FC keeps the event exactly where
          // the user dropped it and fcEvents reconciles it in-place — no snap-back.
          ...(!group && taskId ? { id: `task:${taskId}` } : {}),
          title: group ? `${group.length} tasks` : (el.getAttribute("data-task-title") ?? "task"),
          // The ghost has to be the size of the block you're about to get, or it
          // lies about how much of the morning this claims. A group is one slot
          // sized to its contents; a single row is its own length.
          duration: minutesToDuration(
            group
              ? sizeSlotToContents(
                  group.map((id) => resolveDroppedTask(id)?.duration_minutes ?? null),
                )
              : Number(el.getAttribute("data-task-duration")) || defaultDurationMins,
          ),
          create: true,
          allDay: false,
          // Same paint as a real task block (the shell draws it from `kind`).
          // Without it the drop ghost reads as a second calendar event if the
          // reconcile misses it for a frame.
          ...(!group ? { classNames: ["evt-task"] } : {}),
          ...(!group && taskId
            ? {
                extendedProps: {
                  kind: "task" as const,
                  refId: taskId,
                  barColor: "var(--accent)",
                  recurring: false,
                  done: false,
                  projectBacked: Boolean(el.getAttribute("data-task-project")),
                },
              }
            : {}),
        };
      },
    });
    return () => draggable.destroy();
  }, [railRef, view, railEl]);

  // Live drop-target feedback while a task, project or slot is being dragged.
  // Classes are toggled imperatively (no React state) so a drag never
  // re-renders CalendarPane mid-gesture (which could disturb FullCalendar's own
  // drag/drop):
  //   body.cal-dragging           → drag is live (drop-hover styles may apply)
  //   body.over-slot              → fade the drag ghost (it's going INTO a block)
  //   body.over-anytime           → fade FC's mirror; our anytime pill is the read
  //   .evt-slot.slot-drop-target  → the hovered slot lifts, ready to accept
  //   .block-combine-pending      → a task's middle, waiting out the pause
  //   .block-combine-armed        → … armed: letting go makes a slot of the two
  //   .block-beside-left / -right → an edge: letting go places beside it
  //   .block-gather-preview       → the slot you're about to get, at its size
  //   .fc-daygrid-day.anytime-drop-target → the anytime cell under the pointer
  //   .anytime-drop-preview       → titled pill preview of the anytime chip
  //   .rail-drop-active           → the left rail is highlighted as the Inbox zone
  // Blocks, the anytime row and the rail are hit-tested per move against rects
  // measured once (the ghost is pointer-events:none). CSS :hover alone was too
  // quiet on the anytime row — the frame covered the day wash, so dropping
  // there felt like nowhere. Dragging an EVENT stays quiet: an event is never
  // anyone's child, so a drop can only move it.
  //
  // What letting go on a block does is `gatherActFor`'s (lib/slots), decided
  // per target as the pointer reaches it: the edges always place beside; the
  // middle of a slot gathers at once; the middle of a task waits out
  // COMBINE_DWELL_MS first, because that drop MAKES a slot.
  useEffect(() => {
    let armed = false;
    let active = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let overAnytime: HTMLElement | null = null;
    let dragId: string | null = null; // external [data-task-drag] id (rail / slot popover row)
    let dragTitle: string | null = null; // frozen at pointerdown — DOM lookup mid-drag can miss
    let fromRail = false; // did this drag start inside the rail itself?
    let calTask = false; // calendar block being dragged (inbox via eventDragStop, not here)
    let calSlotId: string | null = null; // calendar slot being dragged
    let overRail = false; // is the pointer currently over the rail?
    let returnLabel = "↩ Back to Inbox"; // what letting go over the rail does
    let dragTaskId: string | null = null; // the calendar block being moved, if a task
    // What's in hand, read once at pickup — the same moment the group is (D-098).
    let payload: DragPayload = { kind: "other" };
    const chip = document.createElement("div");
    chip.className = "slot-drop-chip";
    chip.setAttribute("aria-hidden", "true");
    document.body.appendChild(chip);
    // The slot a drop is about to make (or grow), drawn at its real size from
    // the target's start — so a block that will now run over your 10:00 says so
    // before you let go (D-109: the ghost is the block you'll get).
    const preview = document.createElement("div");
    preview.className = "block-gather-preview";
    preview.innerHTML =
      '<span class="block-gather-preview-eyebrow"></span><span class="block-gather-preview-title"></span><span class="block-gather-preview-items"></span>';
    preview.setAttribute("aria-hidden", "true");
    document.body.appendChild(preview);
    const previewEyebrow = preview.querySelector(".block-gather-preview-eyebrow") as HTMLElement;
    const previewTitle = preview.querySelector(".block-gather-preview-title") as HTMLElement;
    const previewItems = preview.querySelector(".block-gather-preview-items") as HTMLElement;
    const anytimePreview = document.createElement("div");
    anytimePreview.className = "anytime-drop-preview";
    anytimePreview.innerHTML =
      '<span class="anytime-drop-preview-dot" aria-hidden="true"></span><span class="anytime-drop-preview-title"></span>';
    anytimePreview.setAttribute("aria-hidden", "true");
    document.body.appendChild(anytimePreview);
    const anytimePreviewTitle = anytimePreview.querySelector(".anytime-drop-preview-title") as HTMLElement;
    // Esc mid-gesture (#32): the drag can't be stopped, so the cursor says what
    // letting go will now do — nothing.
    const cancelChip = document.createElement("div");
    cancelChip.className = "slot-drop-chip drop-chip-cancel";
    cancelChip.textContent = "Release to cancel";
    cancelChip.setAttribute("aria-hidden", "true");
    document.body.appendChild(cancelChip);
    let lastX = 0;
    let lastY = 0;
    const gesture = gestureRef.current;

    const dragLabel = (): string => {
      if (dragTitle) return dragTitle;
      if (dragId) {
        const dragEl = document.querySelector<HTMLElement>(`[data-task-drag="${CSS.escape(dragId)}"]`);
        const group = dragEl?.getAttribute("data-task-drag-group");
        if (group) return `${group.split(",").filter(Boolean).length} tasks`;
        return dragEl?.getAttribute("data-task-title")?.trim() || "Task";
      }
      const mirror = document.querySelector(".fc-event-mirror .fc-event-main, .fc-event-dragging .fc-event-main");
      return mirror?.textContent?.trim() || "Task";
    };

    const showChip = (text: string, act = false) => {
      chip.textContent = text;
      chip.classList.toggle("drop-chip-act", act);
      chip.style.left = `${fixedCssPx(lastX + 14)}px`;
      chip.style.top = `${fixedCssPx(lastY + 16)}px`;
      chip.classList.add("is-visible");
    };
    const hideChip = () => chip.classList.remove("is-visible", "drop-chip-act");

    const hideAnytimePreview = () => {
      anytimePreview.classList.remove("is-visible");
    };
    const clearAnytimeTarget = () => {
      overAnytime?.classList.remove("anytime-drop-target");
      overAnytime = null;
      document.body.classList.remove("over-anytime");
      hideAnytimePreview();
    };

    type RectSnap = Pick<DOMRect, "left" | "right" | "top" | "bottom" | "width" | "height">;
    type BlockTarget = { el: HTMLElement; kind: "task" | "slot"; id: string; rect: RectSnap };
    type DayTarget = { el: HTMLElement; rect: RectSnap };
    type Over = BlockTarget & { zone: BlockDropZone; act: GatherAct | null; side: "left" | "right" };

    // The block under the pointer, and the pause a task's middle is waiting out.
    let over: Over | null = null;
    let dwell = 0;

    const hidePreview = () => preview.classList.remove("is-visible");

    /** Light nothing: the block under the pointer goes back to rest. */
    const clearOver = () => {
      if (dwell) {
        window.clearTimeout(dwell);
        dwell = 0;
      }
      over?.el.classList.remove(
        "slot-drop-target",
        "block-combine-pending",
        "block-combine-armed",
        "block-beside-left",
        "block-beside-right",
      );
      over = null;
      blockDropIntentRef.current = null;
      document.body.classList.remove("over-slot");
      hidePreview();
    };

    /** The drop feedback, off — the glow, the chip, the previews. */
    const clearFeedback = () => {
      document.body.classList.remove("cal-dragging", "over-anytime");
      clearOver();
      clearAnytimeTarget();
      hideChip();
      railRef.current?.classList.remove("rail-drop-active", "rail-return-armed");
      if (moveRaf) {
        cancelAnimationFrame(moveRaf);
        moveRaf = 0;
      }
      pendingMove = null;
    };
    const hideCancel = () => {
      cancelChip.classList.remove("is-visible");
      document.body.classList.remove("drag-cancelled");
    };
    const reset = () => {
      clearFeedback();
      resumeGridSyncRef.current();
    };

    /** What's in hand, as `gatherActFor` reads it. Refs only — this runs on
     *  every press, so it must cost a lookup, not a render. */
    const payloadAt = (el: HTMLElement | null): DragPayload => {
      if (el?.closest?.("[data-project-drag]")) return { kind: "project" };
      if (dragId) {
        const dragEl = el?.closest?.("[data-task-drag]") as HTMLElement | null;
        const ids = dragEl?.getAttribute("data-task-drag-group")?.split(",").filter(Boolean) ?? [dragId];
        return { kind: "tasks", tasks: ids.map(resolveDroppedTask).filter((t): t is Task => Boolean(t)) };
      }
      if (dragTaskId) {
        const t = tasksRef.current.find((x) => x.id === dragTaskId);
        return t ? { kind: "tasks", tasks: [t] } : { kind: "other" };
      }
      if (calSlotId) {
        const slot = slotsRef.current.find((s) => s.id === calSlotId);
        return slot ? { kind: "slot", slot, children: slotTasksRef.current[slot.id] ?? [] } : { kind: "other" };
      }
      return { kind: "other" };
    };

    const onDown = (e: PointerEvent) => {
      const el = e.target as HTMLElement | null;
      committedBlockDropIntentRef.current = null;
      // A resize handle or the checkbox is a press inside a block that isn't a
      // move — arming on it faded the resize ghost over slots and offered
      // "↳ Drop into…" for a gesture that can't drop anything.
      // The draft's ghost isn't a task: moving it adjusts the draft, and it can't
      // drop into a slot or go back to the Inbox.
      armed =
        Boolean(el?.closest?.("[data-task-drag], [data-project-drag], .evt-task, .evt-slot[data-slot-id]")) &&
        !el?.closest?.(".fc-event-resizer, [data-done-toggle], .evt-draft-preview");
      // A project row is a rail-origin drag like any other — it just has no task
      // id to return to the Inbox. Resolving `dragEl` off both attributes is what
      // makes `fromRail` true for it, which is what eats the phantom click that
      // would otherwise open the project record the moment you let go.
      const dragEl = el?.closest?.("[data-task-drag], [data-project-drag]") as HTMLElement | null;
      dragId = dragEl?.getAttribute("data-task-drag") ?? null;
      const group = dragEl?.getAttribute("data-task-drag-group");
      dragTitle = group
        ? `${group.split(",").filter(Boolean).length} tasks`
        : dragEl?.getAttribute("data-task-title")?.trim()
          || dragEl?.getAttribute("data-project-title")?.trim()
          || null;
      if (!dragTitle) {
        const calEl = el?.closest?.(".evt-task") as HTMLElement | null;
        dragTitle =
          calEl?.querySelector?.("[data-evt-title]")?.textContent?.trim()
          || calEl?.textContent?.trim()
          || null;
      }
      fromRail = Boolean(dragEl && railRef.current?.contains(dragEl));
      calTask = Boolean(el?.closest?.(".evt-task"));
      calSlotId = dragEl
        ? null
        : ((el?.closest?.(".evt-slot[data-slot-id]") as HTMLElement | null)?.getAttribute("data-slot-id") ?? null);
      const homeId =
        dragId ?? (el?.closest?.(".evt-task") as HTMLElement | null)?.getAttribute("data-task-id") ?? null;
      const home = homeId ? tasksRef.current.find((t) => t.id === homeId) : undefined;
      dragTaskId = dragId ? null : homeId;
      returnLabel = home?.project_id ? "↩ Back to its project" : "↩ Back to Inbox";
      payload = armed ? payloadAt(el) : { kind: "other" };
      startX = e.clientX;
      startY = e.clientY;
      moved = false;
    };

    let blockTargets: BlockTarget[] = [];
    let dayTargets: DayTarget[] = [];
    let moveRaf = 0;
    let pendingMove: PointerEvent | null = null;

    const toSnap = (r: DOMRect): RectSnap => ({
      left: r.left,
      right: r.right,
      top: r.top,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
    });

    // One measuring pass per drag (and per scroll) — never per move. Only real
    // blocks: a mirror carries the ids of the thing it's a ghost OF, so
    // `[data-block-id]` (never stamped on a mirror) keeps a drag from aiming at
    // itself, and the block being moved is skipped by id.
    const snapshotDragTargets = () => {
      blockTargets = [];
      for (const el of document.querySelectorAll<HTMLElement>(".fc-event.evt-slot[data-slot-id][data-block-id]")) {
        const id = el.getAttribute("data-slot-id");
        if (!id || id === calSlotId) continue;
        blockTargets.push({ el, kind: "slot", id, rect: toSnap(el.getBoundingClientRect()) });
      }
      for (const el of document.querySelectorAll<HTMLElement>(
        ".fc-timegrid-event.evt-task[data-task-id][data-block-id]:not(.evt-draft-preview)",
      )) {
        const id = el.getAttribute("data-task-id");
        if (!id || id === dragTaskId) continue;
        blockTargets.push({ el, kind: "task", id, rect: toSnap(el.getBoundingClientRect()) });
      }
      dayTargets = [];
      if (calSlotId) return; // a slot can't land on the anytime row
      for (const el of document.querySelectorAll<HTMLElement>(".fc-daygrid-body .fc-daygrid-day")) {
        dayTargets.push({ el, rect: toSnap(el.getBoundingClientRect()) });
      }
    };

    const hitBlockAt = (x: number, y: number): (BlockTarget & { zone: BlockDropZone }) | null => {
      for (const t of blockTargets) {
        const zone = blockDropZoneFromPointer(t.rect, x, y);
        if (zone) return { ...t, zone };
      }
      return null;
    };

    const hitDayAt = (x: number, y: number): HTMLElement | null => {
      for (const t of dayTargets) {
        const r = t.rect;
        if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return t.el;
      }
      return null;
    };

    const actFor = (t: BlockTarget): GatherAct | null => {
      if (t.kind === "slot") {
        const slot = slotsRef.current.find((s) => s.id === t.id);
        return slot ? gatherActFor(payload, { kind: "slot", slot }) : null;
      }
      const task = tasksRef.current.find((x) => x.id === t.id);
      return task ? gatherActFor(payload, { kind: "task", task }) : null;
    };

    const quote = (s: string) => `“${s.length > 28 ? `${s.slice(0, 27)}…` : s}”`;
    const titleOf = (t: BlockTarget): string => {
      if (t.kind === "slot") {
        const slot = slotsRef.current.find((s) => s.id === t.id);
        return slot ? slotTitleRef.current(slot) : "this slot";
      }
      return tasksRef.current.find((x) => x.id === t.id)?.title ?? "this task";
    };

    /**
     * Draw the slot the drop makes (combine), moves here (absorb) or grows
     * (merge): the target's column, from the target's top, at the size it will
     * be — the minutes come from the same `slotMinutesFor` the write uses.
     */
    const showPreview = (o: Over) => {
      let startISO: string | null = null;
      let ownMins = 0; // the target's own length — the px-per-minute ruler
      let pieces: Pick<Task, "title" | "duration_minutes">[] = [];
      let atLeast = 0;
      let kind: "slot" | "project" = "slot";
      let title = "";
      if (o.kind === "task") {
        const t = tasksRef.current.find((x) => x.id === o.id);
        if (!t?.start_time) return;
        startISO = t.start_time;
        ownMins = t.duration_minutes ?? defaultDurationMins;
        if (payload.kind === "tasks") {
          const all = [t, ...payload.tasks.filter((x) => x.id !== t.id)];
          pieces = all;
          const projects = new Set(all.map((p) => p.project_id ?? null));
          if (projects.size === 1 && [...projects][0]) kind = "project";
        } else if (payload.kind === "slot") {
          pieces = [...payload.children.filter((c) => c.status !== "trashed"), t];
          atLeast = payload.slot.duration_minutes;
          title = slotTitleRef.current(payload.slot);
          if (payload.slot.project_id) kind = "project";
        }
      } else {
        const into = slotsRef.current.find((s) => s.id === o.id);
        if (!into || payload.kind !== "slot") return;
        startISO = into.start_time;
        ownMins = into.duration_minutes;
        atLeast = into.duration_minutes;
        pieces = [
          ...(slotTasksRef.current[into.id] ?? []),
          ...payload.children.filter((c) => c.status !== "trashed"),
        ];
        title = slotTitleRef.current(into);
        if (into.project_id) kind = "project";
      }
      if (!startISO || !pieces.length) return;
      const mins = slotMinutesFor(pieces.map((p) => p.duration_minutes), new Date(startISO), atLeast);
      const pxPerMin = o.rect.height / Math.max(ownMins, 1);
      preview.style.left = `${fixedCssPx(o.rect.left)}px`;
      preview.style.top = `${fixedCssPx(o.rect.top)}px`;
      preview.style.width = `${fixedCssPx(o.rect.width)}px`;
      preview.style.height = `${fixedCssPx(Math.max(pxPerMin * mins, o.rect.height))}px`;
      previewEyebrow.textContent = blockDesignation({ kind, holds: pieces.length });
      previewTitle.textContent = title;
      previewTitle.hidden = !title;
      previewItems.textContent = pieces.map((p) => p.title).join("\n");
      preview.classList.add("is-visible");
    };

    /** The pause is over: letting go in this task's middle now gathers. */
    const arm = () => {
      dwell = 0;
      const o = over;
      if (!o?.act) return;
      o.el.classList.remove("block-combine-pending");
      o.el.classList.add("block-combine-armed");
      blockDropIntentRef.current = { kind: o.kind, id: o.id, act: o.act };
      document.body.classList.add("over-slot");
      showPreview(o);
      const name = quote(titleOf(o));
      showChip(o.act === "absorb" ? `↳ Take ${name} into this slot` : `↳ Make a slot with ${name}`, true);
    };

    /** The pointer reached a block (or left one, or crossed into another zone). */
    const setOver = (hit: (BlockTarget & { zone: BlockDropZone }) | null) => {
      clearOver();
      if (!hit) return;
      const act = hit.zone === "inside" ? actFor(hit) : null;
      const side: "left" | "right" = lastX < hit.rect.left + hit.rect.width / 2 ? "left" : "right";
      over = { ...hit, act, side };
      // Until it gathers, a drop here lands beside — a null act is still an
      // answer, and it keeps the time-range fallback from joining a slot you
      // aimed beside.
      blockDropIntentRef.current = { kind: hit.kind, id: hit.id, act: null };
      clearAnytimeTarget();
      if (act && hit.kind === "slot") {
        // A slot gathers at once — joining it makes nothing new.
        blockDropIntentRef.current = { kind: hit.kind, id: hit.id, act };
        hit.el.classList.add("slot-drop-target");
        document.body.classList.add("over-slot");
        if (act === "merge") {
          showPreview(over);
          showChip(`↳ Merge into ${quote(titleOf(hit))}`, true);
        } else {
          showChip(`↳ Drop into ${quote(titleOf(hit))}`);
        }
      } else if (act) {
        // A task's middle MAKES a slot, so it waits out the pause first.
        hit.el.classList.add("block-combine-pending");
        dwell = window.setTimeout(arm, COMBINE_DWELL_MS);
        hideChip();
      } else if (hit.zone === "beside") {
        hit.el.classList.add(side === "left" ? "block-beside-left" : "block-beside-right");
        showChip(`Beside ${quote(titleOf(hit))}`);
      } else {
        hideChip();
      }
    };

    const flushMove = () => {
      moveRaf = 0;
      const e = pendingMove;
      if (!e || !armed) return;
      const clientX = e.clientX;
      const clientY = e.clientY;

      const hit = hitBlockAt(clientX, clientY);
      if (hit?.el !== over?.el || hit?.zone !== over?.zone) setOver(hit);
      else if (chip.classList.contains("is-visible")) {
        chip.style.left = `${fixedCssPx(clientX + 14)}px`;
        chip.style.top = `${fixedCssPx(clientY + 16)}px`;
      }

      let anytimeEl: HTMLElement | null = null;
      if (!hit) anytimeEl = hitDayAt(clientX, clientY);
      if (anytimeEl !== overAnytime) {
        overAnytime?.classList.remove("anytime-drop-target");
        overAnytime = anytimeEl;
        anytimeEl?.classList.add("anytime-drop-target");
      }
      document.body.classList.toggle("over-anytime", Boolean(anytimeEl));
      if (!anytimeEl) hideAnytimePreview();

      if (anytimeEl) {
        const frame =
          anytimeEl.querySelector<HTMLElement>(".fc-daygrid-day-events") ??
          anytimeEl.querySelector<HTMLElement>(".fc-daygrid-day-frame") ??
          anytimeEl;
        const r = frame.getBoundingClientRect();
        const padX = 6;
        const padY = 3;
        let top = r.top + padY;
        for (const existing of anytimeEl.querySelectorAll<HTMLElement>(".fc-daygrid-event")) {
          if (existing.classList.contains("fc-event-mirror") || existing.classList.contains("fc-event-dragging")) continue;
          const er = existing.getBoundingClientRect();
          if (er.bottom > top) top = er.bottom + 2;
        }
        if (top + 22 > r.bottom - 2) top = Math.max(r.top + padY, r.bottom - 24);
        const label = dragLabel();
        anytimePreview.style.left = `${fixedCssPx(r.left + padX)}px`;
        anytimePreview.style.top = `${fixedCssPx(top)}px`;
        anytimePreview.style.width = "auto";
        anytimePreview.style.maxWidth = `${fixedCssPx(Math.max(120, r.width - padX * 2))}px`;
        anytimePreviewTitle.textContent = label;
        anytimePreview.classList.add("is-visible");
        const dateStr = anytimeEl.getAttribute("data-date");
        const dayBit = dateStr ? ` · ${format(parseDateISO(dateStr), "EEE")}` : "";
        showChip(`↳ Plan anytime${dayBit}`, true);
      } else if (!hit) {
        hideChip();
      }
      const rail = railRef.current;
      if (rail) {
        const rr = rail.getBoundingClientRect();
        const onRail =
          clientX >= rr.left && clientX <= rr.right && clientY >= rr.top && clientY <= rr.bottom;
        overRail = onRail && !hit && !anytimeEl;
        const railArmed = !fromRail && overRail && (Boolean(dragId) || calTask);
        rail.classList.toggle("rail-drop-active", railArmed);
        // The rail lighting up said "something happens here", not what. The
        // chip says it — and for project work, that it isn't the Inbox.
        if (railArmed) showChip(returnLabel, true);
      }
    };

    const onMove = (e: PointerEvent) => {
      lastX = e.clientX;
      lastY = e.clientY;
      if (gesture?.cancelled && gesture.live) {
        cancelChip.style.left = `${fixedCssPx(e.clientX + 14)}px`;
        cancelChip.style.top = `${fixedCssPx(e.clientY + 16)}px`;
        return;
      }
      if (!armed) return;
      // The same slop as whatever owns the drag: the rail's Draggable starts at
      // 6px, FullCalendar's block drag at 5. A 5px wobble used to arm this for a
      // rail click that never became a drag, and the click was then swallowed.
      if (!moved && Math.hypot(e.clientX - startX, e.clientY - startY) < (fromRail ? 6 : 5)) return;
      if (!moved) {
        moved = true;
        active = true;
        gesture?.begin();
        document.body.classList.add("cal-dragging");
        pauseGridSyncRef.current();
        snapshotDragTargets();
      }
      dropPointRef.current = { x: e.clientX, y: e.clientY };
      pendingMove = e;
      if (!moveRaf) moveRaf = requestAnimationFrame(flushMove);
    };
    const onUp = () => {
      // Capture drag state before resetting — needed to suppress the phantom
      // click the browser fires on the original element after any drag gesture.
      const swallowClick = moved && fromRail;
      armed = false;
      // The pointer is up; FullCalendar's drop handlers run on the mouseup
      // after this and ask the gesture whether it was called off.
      hideCancel();
      gesture?.end();
      if (active && moved) {
        active = false;
        // Freeze intent before FullCalendar's async drop handlers run. A task's
        // middle that hadn't armed yet froze as "beside" — let go mid-pause and
        // the drop is the ordinary one.
        committedBlockDropIntentRef.current = blockDropIntentRef.current;
        const dropInbox = Boolean(dragId) && !fromRail && overRail && !gesture?.take();
        if (dropInbox) {
          const dragEl = document.querySelector<HTMLElement>(`[data-task-drag="${dragId}"]`);
          const group = dragEl?.getAttribute("data-task-drag-group");
          const ids = group ? group.split(",") : [dragId];
          ids.forEach((id) => {
            const task = tasksRef.current.find((t) => t.id === id);
            if (task) mutationsRef.current.backToInbox(task, backHomeUndo(task));
          });
        }
        reset();
      } else if (!moved) {
        reset();
      }
      dragId = null;
      dragTitle = null;
      fromRail = false;
      calTask = false;
      calSlotId = null;
      moved = false;
      overRail = false;
      payload = { kind: "other" };
      // After dragging from the rail (whether dropped, cancelled, or returned),
      // the browser fires a click on the original TaskRow. Eat it once so the
      // task popover doesn't open when the user changes their mind mid-drag.
      // Expires on the next task (as calendarDismissGuard does): if no click
      // follows — the dragged row left the DOM first — it used to wait and eat
      // the NEXT click anywhere, usually on the block you'd just placed.
      if (swallowClick) {
        const swallow = (e: MouseEvent) => e.stopPropagation();
        document.addEventListener("click", swallow, { capture: true, once: true });
        window.setTimeout(() => document.removeEventListener("click", swallow, { capture: true }), 0);
      }
    };
    // Abandoning a drag must clear the glow too. Without these, Escape (which
    // the rail's reorder honours) or a cancelled pointer left `cal-dragging` on
    // the body — every day cell still lit for a drag that had already ended.
    // `dragGroupRef` is NOT cleared here: what the user picked up is decided
    // at pickup and consumed by the drop handler — clearing it on abort is how a
    // cancelled four-row drag used to land as one task.
    const onAbort = () => {
      armed = false;
      active = false;
      moved = false;
      dragId = null;
      dragTitle = null;
      fromRail = false;
      calTask = false;
      calSlotId = null;
      overRail = false;
      payload = { kind: "other" };
      committedBlockDropIntentRef.current = null;
      blockDropIntentRef.current = null;
      hideCancel();
      gesture?.end();
      reset();
    };
    // Esc while something is in hand calls the gesture off: the feedback goes,
    // the cursor says "Release to cancel", and the release writes nothing (every
    // drop handler asks `gesture.take()`). Grid sync stays paused until the
    // release — resuming mid-drag would move blocks under the pointer.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !gesture?.escape()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      armed = false;
      clearFeedback();
      committedBlockDropIntentRef.current = null;
      cancelChip.style.left = `${fixedCssPx(lastX + 14)}px`;
      cancelChip.style.top = `${fixedCssPx(lastY + 16)}px`;
      cancelChip.classList.add("is-visible");
      document.body.classList.add("drag-cancelled");
      announce("Drag cancelled — release to put it back");
    };
    // The targets were measured once, at the drag's first move. FullCalendar
    // autoscrolls the grid when you drag near its edge (and the wheel scrolls
    // it too), which left those rects pointing at where the blocks USED to be:
    // "↳ Drop into Morning block" over empty 4pm, and the drop joined a slot
    // hours away. Re-measure whenever anything scrolls mid-drag. The block
    // under the pointer keeps its pause — only its rect went stale — or aiming
    // at a block near the grid's edge, where FullCalendar autoscrolls, would
    // restart the pause on every scroll and never arm.
    const onScroll = () => {
      if (!active || !moved) return;
      snapshotDragTargets();
      if (over) {
        const fresh = blockTargets.find((t) => t.el === over!.el);
        if (!fresh) setOver(null);
        else {
          over.rect = fresh.rect;
          if (preview.classList.contains("is-visible")) showPreview(over);
        }
      }
      if (pendingMove && !moveRaf) moveRaf = requestAnimationFrame(flushMove);
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointermove", onMove, true);
    document.addEventListener("pointerup", onUp, true);
    document.addEventListener("pointercancel", onAbort, true);
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointermove", onMove, true);
      document.removeEventListener("pointerup", onUp, true);
      document.removeEventListener("pointercancel", onAbort, true);
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("keydown", onKey, true);
      reset();
      chip.remove();
      preview.remove();
      anytimePreview.remove();
      cancelChip.remove();
    };
  }, [railRef, defaultDurationMins]);

  useEffect(() => {
    if (!isFcView(view)) return; // the board and the Year aren't FullCalendar views
    const api = calRef.current?.getApi();
    if (!api) return;
    if (api.view.type !== view) api.changeView(view);
    // FullCalendar is hidden rather than unmounted now (see the render), and a
    // re-measure of the whole grid is expensive — ~100ms — so it must not be
    // paid on every reveal. `invisible` over a stable `absolute inset-0` keeps
    // the box it already had, so usually there is nothing to re-measure; the
    // exception is the Spread, which collapses the whole stack to `display:none`
    // and does return a zero box. Measure, and only reflow when it actually
    // moved. rAF so the class change has landed first.
    const raf = requestAnimationFrame(() => {
      const el = wrapRef.current;
      if (!el) return;
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w === 0 || h === 0) return; // still hidden — nothing meaningful to measure
      if (w === fcSizeRef.current.w && h === fcSizeRef.current.h) return;
      fcSizeRef.current = { w, h };
      calRef.current?.getApi()?.updateSize();
    });
    return () => cancelAnimationFrame(raf);
  }, [view]);

  // Restore the remembered time-grid scroll on (re)mount, then keep the cache
  // current so the next remount lands where the user left. rAF because the FC
  // React wrapper builds its DOM after our effect runs; when the scroller isn't
  // found this quietly falls back to `scrollTime` (open at now).
  useEffect(() => {
    if (!isFcView(view) || view === "dayGridMonth") return;
    let detach: (() => void) | undefined;
    const raf = requestAnimationFrame(() => {
      const scroller = wrapRef.current?.querySelector<HTMLElement>(
        ".fc-scroller-liquid-absolute",
      );
      if (!scroller) return;
      if (remountCache.scrollTop != null) scroller.scrollTop = remountCache.scrollTop;
      const onScroll = () => {
        remountCache.scrollTop = scroller.scrollTop;
      };
      scroller.addEventListener("scroll", onScroll, { passive: true });
      detach = () => scroller.removeEventListener("scroll", onScroll);
    });
    return () => {
      cancelAnimationFrame(raf);
      detach?.();
    };
  }, [view]);

  // The hour gutter and the blocks must be measured against the SAME slot
  // height. `--nuvo-hour` (above) resizes the slats in CSS, but FullCalendar
  // positions every block in px from slat coordinates it measured ONCE — and
  // neither `updateSize()` nor a window resize re-reads them for a height-only
  // change. So whenever the density moved after that measure (the pane's real
  // height arriving after the 52px first paint, the "hours on screen" setting
  // loading, a window or panel resize), the gutter said 9am where a block
  // drawn for 9:05 sat at ~8:20 — every block on the grid in the wrong place,
  // growing with the hour. Setting an option makes FullCalendar re-measure
  // its slats and re-place the blocks — but only if the value CHANGES (a
  // repeat is deduped), so `longPressDelay`, an interaction-only option with
  // no visual effect, alternates 1000 ↔ 1001ms. It must follow the CSS
  // commit, one call per frame (a window drag changes this every frame).
  // `tests/calendar-density-remeasure.test.ts` pins it.
  const remeasureFlip = useRef(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      remeasureFlip.current = !remeasureFlip.current;
      calRef.current?.getApi()?.setOption("longPressDelay", remeasureFlip.current ? 1001 : 1000);
    });
    return () => cancelAnimationFrame(raf);
  }, [pxPerHour, uiScale]);

  // Document CSS zoom breaks FullCalendar pointer → date math. The calendar host
  // counters it (see wrap style) so interactions run at effective scale 1 —
  // tell FC to reflow whenever the UI zoom changes.
  useEffect(() => {
    calRef.current?.getApi()?.updateSize();
  }, [uiScale]);

  const accountById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const hidden = useMemo(
    () => new Set(settings?.hidden_calendar_ids ?? []),
    [settings],
  );

  // Which blocks are late, as a set whose identity only changes when its
  // MEMBERSHIP does. `fcEvents` used to depend on `fcNow` itself, so the 30s
  // clock rebuilt every block and re-ran the grid reconcile twice a minute to
  // find, nearly always, that nothing had turned late.
  const overdueKey = useMemo(
    () =>
      tasks
        .filter((t) => t.start_time && t.status !== "done" && isOverdue(t, fcNow))
        .map((t) => t.id)
        .join(","),
    [tasks, fcNow],
  );
  const overdueIds = useMemo(() => new Set(overdueKey ? overdueKey.split(",") : []), [overdueKey]);

  const fcEvents = useMemo(() => {
    const taskEvents = tasks
      .filter((t) => t.start_time)
      .map((t) => {
        const overdue = overdueIds.has(t.id);
        // A task is a white card on the grid ("this is my work", against the
        // calendar's tinted events); its domain lives in the check ring. Late
        // work keeps `evt-overdue` as a hook but no ember of its own: the
        // now-line is the only `--signal` on the grid (D-190), and a block
        // above it with an empty ring already says it wasn't done.
        const bar = taskAccent(t) ?? "var(--accent)";
        const start = toFcInstant(t.start_time!);
        return {
          id: `task:${t.id}`,
          title: t.title,
          start,
          end: endOf({ start_time: start, duration_minutes: t.duration_minutes }).toISOString(),
          allDay: false,
          editable: true,
          // Stated, not inherited: the all-day "planned" chip below is
          // `durationEditable: false`, and when you drag it onto the grid the
          // reconcile moves the SAME FullCalendar event (`setDates`), which only
          // re-patches a flag the new input names. Left implicit, the block kept
          // the chip's `false` and came up with no resize handles.
          durationEditable: true,
          // evt-overdue carries the ember to CSS: the inline `fill` above is
          // enough on Warm Paper, but a mono skin restyles the block wholesale
          // (!important), so without a class the "this is late" signal is lost.
          classNames: [
            "evt-task",
            overdue ? "evt-overdue" : "",
            t.status === "done" ? "evt-done" : "",
          ].filter(Boolean),
          extendedProps: {
            kind: "task" as const,
            refId: t.id,
            barColor: bar,
            recurring: Boolean(t.recurrence_id),
            done: t.status === "done",
            projectBacked: !!t.project_id,
            projectName: t.project_id ? taskProject?.(t) ?? null : null,
          },
        };
      });

    // Planned for a day but not yet time-blocked → an all-day chip at the top of
    // its day. Drag it down to a time to block it, or onto another day's all-day
    // row to re-plan it. Dropping a task on the all-day row (vs a time slot) is
    // how you say "do it that day, time TBD".
    const plannedTaskEvents = tasks
      .filter(
        (t) =>
          !t.start_time &&
          t.do_date &&
          !t.slot_id &&
          t.status !== "done" &&
          t.status !== "trashed",
      )
      .map((t) => {
        return {
          id: `task:${t.id}`,
          title: t.title,
          start: t.do_date!,
          allDay: true,
          editable: true,
          durationEditable: false,
          // Always open (done is filtered above) — `evt-open` keeps its ink
          // when "Fade past days" quiets the rest of a past column.
          classNames: ["evt-task", "evt-allday", "evt-open"],
          extendedProps: {
            kind: "task" as const,
            refId: t.id,
            barColor: taskAccent(t) ?? "var(--accent)",
            recurring: Boolean(t.recurrence_id),
          },
        };
      });

    const externalEvents = events
      // Hidden events drop off the board entirely — unless "show hidden" is on,
      // when they return dimmed (and dashed) so you can bring one back.
      .filter((e) => !hidden.has(e.calendar_id) && (showHidden || !isHidden(e)))
      .map((e) => {
        const account = accountById.get(e.account_id);
        const eventHidden = isHidden(e);
        const isGoogle = account?.provider === "google";
        const isIcs = account?.provider === "ics";
        const isIcloud = account?.provider === "icloud";
        // Writable events (Google or iCloud two-way) can be dragged / resized.
        // The calendar itself must be writable too — a Family iCloud import
        // on a two-way Google account used to drag, then snap back. A create
        // still on the wire has no row to write to yet: drawn as itself, held
        // still until the real row replaces it (lib/eventWriteback).
        const writable = isWritableCalendar(account, e.calendar_id) && !isPendingEventCreate(e.id);
        const calColor =
          account?.calendars?.find((c) => c.id === e.calendar_id)?.color ?? "var(--event-default)";
        // Dim events where the user hasn't confirmed yet.
        const rsvp = e.self_rsvp ?? null;
        const rsvpClass =
          rsvp === "needsAction" ? "evt-pending"
          : rsvp === "tentative" ? "evt-tentative"
          : rsvp === "declined" ? "evt-declined"
          : null;

        return {
          id: `evt:${e.id}`,
          title: e.title,
          // An all-day row is a pair of dates, not two instants (see allDayDates).
          ...(e.all_day ? allDayDates(e.start_at, e.end_at) : { start: e.start_at, end: e.end_at }),
          allDay: e.all_day,
          // Same gestures as Google / Fantastical / Apple Calendar: drag the
          // chip to another day, or pull the left/right handles to grow or
          // shrink the span. Read-only calendars stay locked. Timed → all-day
          // conversion is refused in `eventAllow` / `onDrop` so a slip onto
          // the anytime row cannot turn a meeting into a day chip.
          editable: writable,
          durationEditable: writable,
          classNames: [
            isGoogle || isIcloud ? "evt-google" : isIcs ? "evt-ics" : "evt-m365",
            ...(e.all_day ? ["evt-allday"] : []),
            // Quantises this calendar onto the terminal skin's syntax ramp, so
            // each calendar keeps a distinct ink drawn from the active editor
            // theme instead of every block collapsing to one accent. Inert on
            // every other skin (see src/lib/syntax.ts).
            synClass(e.calendar_id),
            ...(rsvpClass ? [rsvpClass] : []),
            ...(eventHidden ? ["evt-hidden"] : []),
          ],
          // Google / iCloud / ICS render as quiet tinted blocks (the "given"
          // calendar, so your white task cards read on top); only M365 keeps
          // the hatch. The shell paints both from `kind` + `calColor`.
          extendedProps: {
            kind: isGoogle ? ("google" as const) : isIcloud ? ("icloud" as const) : isIcs ? ("ics" as const) : ("m365" as const),
            refId: e.id,
            calColor,
            barColor: calColor,
            selfRsvp: rsvp,
            // Prefer the DB-derived field (post-migration); fall back to
            // detecting the Google instance ID pattern: base_YYYYMMDDTHHMMSSZ
            recurringEventId: resolveRecurringEventId(e, { provider: isGoogle ? "google" : isIcloud ? "icloud" : isIcs ? "ics" : "m365" }),
            recurring: isExternalEventRecurring(e, { provider: isGoogle ? "google" : isIcloud ? "icloud" : isIcs ? "ics" : "m365" }),
          },
        };
      });

    const slotEvents = slots.map((s) => {
      const end = new Date(new Date(s.start_time).getTime() + s.duration_minutes * 60_000);
      // The container reads as a slot (teal) regardless of domain; the thin bar
      // still carries the project/domain thread when one is set — including the
      // project's own domain hue, which the bar used to drop on the floor
      // (every unpainted slot came out teal, project or not).
      const project = s.project_id ? slotProject?.(s) ?? null : null;
      const barColor = s.color ?? project?.color ?? "var(--slot)";
      const children = (slotTasks[s.id] ?? [])
        .filter((t) => t.status !== "trashed")
        .map((t) => ({ title: t.title, done: t.status === "done" }))
        // completed tasks sink to the bottom
        .sort((a, b) => Number(a.done) - Number(b.done));
      const done = children.filter((c) => c.done).length;
      return {
        id: `slot:${s.id}`,
        title: slotTitle(s),
        start: s.start_time,
        end: end.toISOString(),
        editable: true,
        durationEditable: true,
        // A plain slot is hatched `--slot` — open time held for several things.
        // A project's sitting is CLAIMED time, so its hatch, ring and edge wear
        // the project's domain hue instead (D-109). The shell reads `barColor`.
        // `evt-open`: a child is still unticked — "Fade past days" leaves it lit.
        classNames: done < children.length ? ["evt-slot", "evt-open"] : ["evt-slot"],
        extendedProps: {
          kind: "slot" as const,
          refId: s.id,
          calColor: "var(--slot)",
          barColor,
          recurring: Boolean(s.recurrence_id),
          projectBacked: !!s.project_id,
          // Only when the block's own title isn't already the project's name —
          // `PROJECT · Frontier Site` over a block titled "Frontier Site" is the
          // same word twice.
          projectName:
            project && project.name !== slotTitle(s) ? project.name : null,
          slotDone: done,
          slotTotal: children.length,
          slotChildren: children,
        },
      };
    });

    return [...taskEvents, ...plannedTaskEvents, ...externalEvents, ...slotEvents];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, events, slots, slotTasks, hidden, hiddenKeys, showHidden, accountById, overdueIds, taskAccent, slotTitle, slotProject, taskProject]);

  // Ghost block shown while dragging an all-day range (allDayDragRange, live)
  // or while the DraftComposer popover is open (draft, on release/click) — for
  // an all-day drag this is the only visual (dayGrid's own selection highlight
  // is a flat cell tint, not an event-shaped bar); for a timed drag it layers
  // over FC's own selectMirror/highlight. `end` is the INCLUSIVE last day for
  // all-day ranges (see onSelect/onDateClick/allDayDragRange), so it needs
  // bumping to FC's exclusive convention to span the full multi-day range.
  const previewRange = draft
    ? { start: draft.start, end: draft.end, allDay: Boolean(draft.allDay) }
    : allDayDragRange
      ? { start: allDayDragRange.start, end: allDayDragRange.end, allDay: true }
      : null;
  // A timed draft's ghost is adjustable (#33): drag it, pull its edges — the
  // composer's time follows (onDrop / onResize), and ↑↓ / ⇧↑↓ nudge it from the
  // card. The all-day ghosts stay put: one is a live drag, the other a day.
  const draftPreviewEvent = previewRange
    ? {
        id: DRAFT_PREVIEW_ID,
        title: "",
        start: previewRange.start.toISOString(),
        end: (previewRange.allDay ? addDays(previewRange.end, 1) : previewRange.end).toISOString(),
        allDay: previewRange.allDay,
        editable: Boolean(draft) && !previewRange.allDay,
        durationEditable: Boolean(draft) && !previewRange.allDay,
        classNames: ["evt-task", "evt-draft-preview"],
        extendedProps: { kind: "task" as const, refId: "", barColor: "var(--accent)", recurring: false },
      }
    : null;

  // Plan the week's draft — one more event source on THIS grid, never a second
  // calendar (docs/plan-the-week-v2.md §4). Draft blocks drag like any block and
  // report the move back; ghosts are the selected block's other fits.
  const planRef = useRef(plan);
  planRef.current = plan;
  const planEvents = useMemo(() => {
    if (!plan) return [];
    const blocks = plan.blocks.map((b) => {
      const hue = b.color ?? "var(--accent)";
      return {
        id: `${PLAN_EVENT_PREFIX}${b.key}`,
        title: b.title,
        start: b.start,
        end: b.end,
        allDay: false,
        editable: true,
        durationEditable: Boolean(plan.onResize),
        classNames: ["evt-plan", b.held ? "evt-plan-held" : "", b.selected ? "evt-plan-selected" : "", b.quiet ? "evt-plan-quiet" : ""].filter(Boolean),
        extendedProps: { kind: "plan" as const, refId: b.key, barColor: hue, calColor: hue, held: b.held, count: b.count ?? 0, items: b.items ?? [] },
      };
    });
    const ghosts = plan.ghosts.map((g) => ({
      id: `${PLAN_GHOST_PREFIX}${g.id}`,
      title: g.label,
      start: g.start,
      end: g.end,
      allDay: false,
      editable: false,
      // A ghost is accent (a fit for the selected block); a gap is `--slot`
      // (open time it could claim). index.css draws both off these classes.
      classNames: g.kind === "gap" ? ["evt-plan-ghost", "evt-plan-gap"] : ["evt-plan-ghost"],
      extendedProps: { kind: "planghost" as const, refId: g.id },
    }));
    const clears = (plan.clears ?? []).map((c) => ({
      id: `plan-clear:${c.id}`,
      title: c.label,
      start: c.start,
      end: c.end,
      allDay: false,
      display: "background",
      classNames: ["evt-plan-clear"],
      extendedProps: { kind: "planghost" as const, refId: "" },
    }));
    return [...clears, ...blocks, ...ghosts];
  }, [plan]);

  // Background events only — they cost no layout among the blocks, and they
  // never move: nothing here is draggable (§5.2's drag-to-adjust is not built).
  const rhythmEvents = useMemo(() => {
    if (!rhythmOn || !visibleSpan.start) return [];
    const out: EventInput[] = [];
    const startMin = settings?.work_start_minutes ?? 480;
    const endMin = settings?.work_end_minutes ?? 990;
    if (!memory) return [];
    const learnedHours = memory.items.some((i) => i.section === "kept" && i.key.startsWith("hours:"));
    // A habit that is already a repeating event is already drawn by the calendar
    // itself; a second band over it is noise (seen on a real account, 2026-11-13).
    const ghosts = memory.items.filter(
      (i) =>
        i.section === "new" &&
        i.observation &&
        ((i.observation.kind === "habit" && !i.observation.fromSeries) || i.observation.kind === "window"),
    );
    const at = (day: Date, min: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, min);
    for (let t = visibleSpan.start; t < visibleSpan.end; t += 86_400_000) {
      const day = new Date(t);
      const wd = (day.getDay() + 6) % 7;
      const key = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`;
      // Only hours you kept are drawn — a default isn't yours, and hatching
      // every workday buried the week under it.
      if (wd < 5 && learnedHours) {
        out.push({
          id: `rhythm-hours:${key}`,
          title: "",
          start: at(day, startMin),
          end: at(day, endMin),
          display: "background",
          classNames: ["evt-rhythm-hours"],
          extendedProps: { kind: "planghost" as const, refId: "" },
        });
      }
      for (const g of ghosts) {
        const o = g.observation;
        if (!o || (o.kind !== "habit" && o.kind !== "window") || !o.weekdays.includes(wd)) continue;
        out.push({
          id: `rhythm-ghost:${g.key}:${key}`,
          title: g.described.title,
          start: at(day, o.startMin),
          end: at(day, o.endMin),
          display: "background",
          classNames: ["evt-rhythm-ghost", rhythmHot === g.key ? "evt-rhythm-hot" : ""].filter(Boolean),
          extendedProps: { kind: "planghost" as const, refId: "" },
        });
      }
    }
    return out;
  }, [rhythmOn, visibleSpan, settings?.work_start_minutes, settings?.work_end_minutes, memory, rhythmHot]);

  // The day closed (D-209): what's left of the working day is yours. One
  // background event — no layout among the blocks, nothing draggable.
  const yoursEvents = useMemo<EventInput[]>(
    () =>
      yours
        ? [
            {
              id: "day-yours",
              title: "Yours",
              start: yours.start,
              end: yours.end,
              display: "background",
              classNames: ["evt-yours"],
              extendedProps: { kind: "planghost" as const, refId: "" },
            },
          ]
        : [],
    [yours],
  );

  const gridEvents = useMemo(() => {
    const withPlan = planEvents.length ? [...fcEvents, ...planEvents] : fcEvents;
    const withYours = yoursEvents.length ? [...yoursEvents, ...withPlan] : withPlan;
    const base = rhythmEvents.length ? [...rhythmEvents, ...withYours] : withYours;
    return draftPreviewEvent ? [...base, draftPreviewEvent] : base;
  }, [fcEvents, planEvents, rhythmEvents, yoursEvents, draftPreviewEvent]);

  // FullCalendar treats a new `events` array as a new source and re-parses
  // every block. Keep the option stable, then reconcile only the blocks whose
  // cache-backed inputs changed. The event FullCalendar already moved stays
  // exactly under the pointer while its task/event write persists.
  const eventsOptionRef = useRef<EventInput[] | null>(null);
  if (eventsOptionRef.current === null) eventsOptionRef.current = gridEvents as EventInput[];

  useLayoutEffect(() => {
    const api = calRef.current?.getApi();
    if (!api) return;
    const plan = gridSyncPlan(gridSyncPausedRef.current, gridEvents as CalendarBlockInput[]);
    if (!plan.run) {
      pendingGridSyncRef.current = plan.stash;
      return;
    }
    pendingGridSyncRef.current = null;
    syncCalendarEvents(api, gridEvents as CalendarBlockInput[]);
  }, [gridEvents]);

  // What a gesture leaves behind (see strayGhosts.ts): once the grid has synced
  // and nothing is in hand, put away any "in hand" leftover and drop a selection
  // whose block was just deleted. Reload used to be the only cure.
  const pressedRef = useRef(false);
  useEffect(() => {
    const down = () => {
      pressedRef.current = true;
    };
    const up = () => {
      pressedRef.current = false;
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointerup", up, true);
    document.addEventListener("pointercancel", up, true);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointerup", up, true);
      document.removeEventListener("pointercancel", up, true);
    };
  }, []);
  const gridIdsRef = useRef<ReadonlySet<string>>(new Set());
  useLayoutEffect(() => {
    const next = new Set((gridEvents as { id?: string }[]).map((e) => String(e.id)));
    const prev = gridIdsRef.current;
    gridIdsRef.current = next;
    if (selectionLost(prev, next, gridSelRef.current.cursor)) clearGridSelection();
  }, [gridEvents]);

  // Once nothing is in hand, whatever a gesture left behind goes: a grid sync
  // that was paused and never resumed (its stash held the removal, so a deleted
  // block stayed up as an empty shell), FullCalendar's select-mirror with no
  // composer open, and any "in hand" drag leftover. Runs after every sync and
  // whenever the composer closes — the moments the grid is supposed to be calm.
  const draftOpenRef = useRef(false);
  draftOpenRef.current = Boolean(draft);
  useEffect(() => {
    const settle = () => {
      const root = wrapRef.current;
      const api = calRef.current?.getApi();
      if (!root || !api || pressedRef.current || gestureRef.current?.live) return;
      if (document.body.classList.contains("cal-dragging")) return;
      if (gridSyncPausedRef.current) resumeGridSync();
      if (!draftOpenRef.current) api.unselect();
      sweepStrayGhosts(root);
    };
    const raf = requestAnimationFrame(settle);
    const late = window.setTimeout(settle, 400);
    // …and after any press ends, once its own handlers (a drop, a composer
    // opening) have had their turn.
    let afterPress = 0;
    const onUp = () => {
      window.clearTimeout(afterPress);
      afterPress = window.setTimeout(settle, 350);
    };
    document.addEventListener("pointerup", onUp, true);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(late);
      window.clearTimeout(afterPress);
      document.removeEventListener("pointerup", onUp, true);
    };
  }, [gridEvents, draft, resumeGridSync]);

  const findTask = (id: string) => tasksRef.current.find((t) => t.id === id);
  const findEvent = (id: string) => eventsRef.current.find((e) => e.id === id);
  const findSlot = (id: string) => slotsRef.current.find((s) => s.id === id);

  // Where is it (D-226): the rail points at a task or a project, and its blocks
  // take a ring — a task's own block or the slot it sits in; for a project,
  // every block of its work and its own sittings. The day each sits on takes
  // the accent in the header, with ↑ / ↓ when the block is scrolled out of
  // sight (the grid never scrolls under a pointer that is on the rail).
  // Class toggles on elements FullCalendar already drew — no event reset, and
  // only the lit blocks are measured, once per target.
  const paneRef = useRef<HTMLDivElement>(null);
  const applyLocate = useStableHandler(() => {
    const pane = paneRef.current;
    if (!pane) return;
    for (const el of pane.querySelectorAll(".is-located")) el.classList.remove("is-located");
    for (const el of pane.querySelectorAll("[data-located]")) el.removeAttribute("data-located");
    const t = getLocate();
    if (!t) return;
    const ids = new Set(t.taskIds);
    const slotIds = new Set([...t.taskIds.map((id) => findTask(id)?.slot_id).filter((s): s is string => !!s), ...(t.slotIds ?? [])]);
    const lit: HTMLElement[] = [];
    for (const el of pane.querySelectorAll<HTMLElement>(".fc-event[data-task-id], .fc-event[data-slot-id]")) {
      if (el.hasAttribute(DRAG_MIRROR_ATTR)) continue;
      if (t.dayISO && el.closest<HTMLElement>("[data-date]")?.getAttribute("data-date") !== t.dayISO) continue;
      const taskId = el.getAttribute("data-task-id");
      const slotId = el.getAttribute("data-slot-id");
      const on = taskId
        ? ids.has(taskId) || (!!t.projectId && findTask(taskId)?.project_id === t.projectId)
        : !!slotId && (slotIds.has(slotId) || (!!t.projectId && findSlot(slotId)?.project_id === t.projectId));
      if (on) lit.push(el);
    }
    const days = new Map<string, "in" | "above" | "below">();
    for (const el of lit) {
      el.classList.add("is-located");
      const day = el.closest<HTMLElement>("[data-date]")?.getAttribute("data-date");
      if (!day) continue;
      const scroller = el.closest<HTMLElement>(".fc-scroller");
      let where: "in" | "above" | "below" = "in";
      if (scroller && el.closest(".fc-timegrid-body")) {
        const s = scroller.getBoundingClientRect();
        const r = el.getBoundingClientRect();
        where = r.bottom <= s.top ? "above" : r.top >= s.bottom ? "below" : "in";
      }
      // one block in view is enough to say "here"
      if (days.get(day) !== "in") days.set(day, where);
    }
    for (const [day, where] of days) {
      pane.querySelector(`.fc-col-header-cell[data-date="${day}"]`)?.setAttribute("data-located", where);
    }
  });
  useEffect(() => subscribeLocate(applyLocate), [applyLocate]);
  // FullCalendar redraws blocks on a refetch or a page; a ring outlives that.
  const locateFrame = useRef(0);
  const reapplyLocate = useCallback(() => {
    if (!getLocate() || locateFrame.current) return;
    locateFrame.current = requestAnimationFrame(() => {
      locateFrame.current = 0;
      applyLocate();
    });
  }, [applyLocate]);

  /** Instant check, then the write. The paint is the click; the mutation is
   *  scheduled as a macrotask so React/FullCalendar cannot take this frame. */
  const toggleCalendarTaskDone = (clicked: Task, el?: HTMLElement | null) => {
    const goingDone = clicked.status !== "done";
    // A series can put this Thursday and next Thursday on the grid as two
    // rows. Checking the chip a week ahead (easy: the rail still says "this
    // week") used to complete that future row while Today kept today's.
    const task = goingDone
      ? resolveCompleteTarget(clicked, tasksRef.current, todayISO(now))
      : clicked;
    const redirected = task.id !== clicked.id;
    if (redirected) pageToday();
    else if (el) paintCalendarTaskDone(el, goingDone);
    const nextStatus = goingDone ? "done" : restingStatus(task);
    tasksRef.current = tasksRef.current.map((t) =>
      t.id === task.id
        ? { ...t, status: nextStatus, completed_at: goingDone ? new Date().toISOString() : null }
        : t,
    );
    window.setTimeout(() => {
      goingDone ? mutations.complete(task) : mutations.uncomplete(task);
    }, 0);
  };

  // ── Hide / show (Fantastical "hide", not delete) ─────────────────────────
  const hideEvent = (event: ExternalEvent, scope: RecurrenceScope) => {
    hide(event, scope);
    setEventMenu(null);
  };
  const showEvent = (event: ExternalEvent) => {
    const key = hiddenKeyFor(event);
    if (key) unhide(key);
    setEventMenu(null);
  };
  // Hard delete — writable calendars only (Google + iCloud two-way). M365/ICS stay read-only.
  const deleteEventNow = (
    event: ExternalEvent,
    scope: RecurrenceScope,
    notifyGuests?: boolean,
  ) => {
    eventMutations.deleteEvent(
      {
        id: event.id,
        scope,
        ...(notifyGuests === undefined ? {} : { notifyGuests }),
      },
      // A refused delete puts the block back (the rollback re-adds it), still
      // wearing the selection ring of a block that's about to be deleted — which
      // reads as a leftover outline. It's just a block again.
      { onError: () => clearGridSelection() },
    );
    setEventDeleteConfirm(null);
    setEventMenu(null);
  };

  // Right-click a calendar event → the hide/show menu (events only — tasks and
  // slots have their own editing paths). The listener is attached per element as
  // FullCalendar mounts it.
  const handleEventDidMount = useCallback((arg: EventMountArg) => {
    const { kind, refId } = arg.event.extendedProps as ExtendedProps;
    reapplyLocate();
    // The plan's draft and its ghosts belong to the plan, not the selection,
    // the context menus or the drag-to-rail watch.
    if (kind === "plan" || kind === "planghost") return;
    // A mirror of a REAL block is "in hand"; FullCalendar's select-mirror (the
    // composer's ghost, no kind) is not — only the first is ever swept away.
    if (arg.isMirror && kind) arg.el.setAttribute(DRAG_MIRROR_ATTR, "");
    // LAND (D-187): a block you just placed may be redrawn as a fresh element
    // once the optimistic write lands — whichever element draws it first takes
    // the mark and settles. Only a drop marks; a refetch never lands anything.
    if (!arg.isMirror && consumeLanding(refId)) landBlock(arg.el);
    // The selection's handle (D-158): which element(s) draw this block — a
    // multi-day chip is several. Never on a drag mirror, which isn't the block.
    if (!arg.isMirror) arg.el.setAttribute("data-block-id", arg.event.id);
    // A right-click is pointing at this block: the menu acts on what's lit. On a
    // block that's already part of a lit selection, the selection stays — the
    // menu then also offers what only a selection can do (Make one slot, ⌘G).
    const pointAt = () => {
      if (arg.isMirror || arg.event.id === DRAFT_PREVIEW_ID) return;
      const { cursor, ids } = gridSelRef.current;
      const inSelection = ids.size > 1 && (ids.has(arg.event.id) || cursor === arg.event.id);
      if (!inSelection) selectBlock(arg.event.id);
    };
    if (kind === "task") {
      // The id, for the pointer-level drag watch (where the block would go
      // back to if it's let go over the rail). Ids never change under a block.
      if (refId) arg.el.setAttribute("data-task-id", refId);
      arg.el.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        const task = findTask(refId);
        if (!task) return;
        pointAt();
        setTaskMenu({ x: e.clientX, y: e.clientY, task, el: arg.el });
      });
      return;
    }
    if (kind === "slot") {
      // Only a REAL slot gets the handle. The drag preview for a project mounts
      // through here too (it is drawn as the sitting it will become) with no id
      // of its own — stamping an empty one made the drop hit-test find the
      // ghost, which then offered to drop the project into itself.
      if (refId) arg.el.setAttribute("data-slot-id", refId);
      arg.el.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        const slot = findSlot(refId);
        if (!slot) return;
        pointAt();
        setSlotMenu({ x: e.clientX, y: e.clientY, slot, el: arg.el });
      });
      return;
    }
    arg.el.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      const evt = findEvent(refId);
      if (!evt) return;
      pointAt();
      setEventMenu({ x: e.clientX, y: e.clientY, event: evt, el: arg.el });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** `eventClassNames` — the selection survives any render FullCalendar does of
   *  its own (see `gridSelRef`). Reads a ref, so the element memo never moves. */
  const blockClassNames = useCallback((arg: { event: EventApi; isMirror: boolean }) => {
    if (arg.isMirror) return [];
    const { cursor, ids } = gridSelRef.current;
    const id = arg.event.id;
    return id === cursor ? ["evt-focused"] : ids.has(id) ? ["evt-selected"] : [];
  }, []);

  // Dismiss the menu on any outside interaction or Escape (a press inside the
  // menu is a selection, not a dismissal).
  const eventMenuRef = useRef<HTMLDivElement | null>(null);
  const eventMenuPos = useOnScreen(
    eventMenuRef,
    eventMenu?.x ?? 0,
    eventMenu?.y ?? 0,
    `${eventMenu?.event.id}:${eventDeleteConfirm}:${eventMoveMode}:${Boolean(eventMoveConfirm)}:${eventMenuOtherGuests.length}`,
  );
  // ⌫ on a one-off event opens straight on its confirm — the step that says
  // who gets told. A series opens on its scope (rendered below).
  const [eventDeleteLit, setEventDeleteLit] = useState<0 | 1 | 2>(0);
  useEffect(() => {
    setEventDeleteConfirm(
      eventMenu?.intent === "delete" && !eventSeriesKey(eventMenu.event) ? "THIS" : null,
    );
    setEventDeleteLit(0);
    setEventMoveMode(false);
    setEventMoveConfirm(null);
  }, [eventMenu]);
  // The delete step answers the keyboard that opened it: ↑↓ pick the scope,
  // ↵ runs the lit one — or the confirm's primary. (The rest of this menu
  // waits for the one menu primitive; this is the part ⌫ lands on.)
  const eventDeleteKeysRef = useRef<{ confirm?: () => void; pick?: boolean }>({});
  useEffect(() => {
    if (!eventMenu) return;
    const onKey = (e: KeyboardEvent) => {
      const k = eventDeleteKeysRef.current;
      if (e.key === "Enter" && k.confirm) {
        e.preventDefault();
        e.stopImmediatePropagation();
        k.confirm();
      } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && k.pick) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const step = e.key === "ArrowDown" ? 1 : 2;
        setEventDeleteLit((l) => ((l + step) % 3) as 0 | 1 | 2);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [eventMenu]);
  useEffect(() => {
    if (!eventMenu) return;
    const onDown = (e: PointerEvent) => {
      if (eventMenuRef.current?.contains(e.target as Node)) return;
      setEventMenu(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setEventMenu(null);
    const onBlur = () => setEventMenu(null);
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", onBlur);
    };
  }, [eventMenu]);

  // The calendar picker for Task → Event closes like every floating thing here.
  const taskEventPickRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!taskEventPick) return;
    const onDown = (e: PointerEvent) => {
      if (taskEventPickRef.current?.contains(e.target as Node)) return;
      setTaskEventPick(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setTaskEventPick(null);
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [taskEventPick]);

  const [deferOffer, setDeferOffer] = useState<{ x: number; y: number; slot: Slot } | null>(null);
  const closeDeferOffer = useCallback(() => setDeferOffer(null), []);
  const slotMenuRef = useRef<HTMLDivElement | null>(null);
  const slotMenuPos = useOnScreen(slotMenuRef, slotMenu?.x ?? 0, slotMenu?.y ?? 0, `${slotMenu?.slot.id}:${slotDeleteStep ? 1 : 0}`);
  useEffect(() => {
    setSlotDeleteStep(slotMenu?.startInDelete ? { alsoTasks: false } : null);
  }, [slotMenu]);
  useEffect(() => {
    if (!slotMenu) return;
    const onDown = (e: PointerEvent) => {
      if (slotMenuRef.current?.contains(e.target as Node)) return;
      setSlotMenu(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSlotMenu(null);
    const onBlur = () => setSlotMenu(null);
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", onBlur);
    };
  }, [slotMenu]);

  // The gather offer closes like every other floating thing on this pane —
  // Escape, or a press anywhere else. Declining is silence, not a second button
  // to hunt for: what it offered is still true, and the sitting is already there.
  const gatherOfferRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!gatherOffer) return;
    const onDown = (e: PointerEvent) => {
      if (gatherOfferRef.current?.contains(e.target as Node)) return;
      setGatherOffer(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setGatherOffer(null);
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [gatherOffer]);

  // If the event is part of a recurring series, revert immediately and
  // surface the scope dialog. On confirm the caller gets scope + executes.
  const withRecurrenceScope = (
    extProps: ExtendedProps,
    revert: () => void,
    action: (scope: RecurrenceScope) => void,
  ) => {
    const recurring = Boolean(extProps.recurringEventId || extProps.recurring);
    if ((extProps.kind !== "google" && extProps.kind !== "icloud") || !recurring) {
      action("THIS");
      return;
    }
    revert();
    setRecurrencePrompt({
      onConfirm: (scope) => {
        setRecurrencePrompt(null);
        action(scope);
      },
    });
  };


  // ── Block keys (D-158) ─────────────────────────────────────────────────────
  // The grid speaks the rail's grammar — the SAME hook (`useTaskListKeys`), over
  // the grid's blocks in time order, so `e` on a block and `e` on a row are one
  // act and can't drift (the D-111 lesson, a third time). What only a grid has
  // rides in through `extra`: ⌥↑/⌥↓ a quarter hour, ⌥←/⌥→ a day, ⌥⇧↑/⌥⇧↓ the
  // length, and the ⌫ cases that have to ask first (a series' scope, an event's
  // guests). Every move records undo, as a drag does.
  const qc = useQueryClient();
  const renameTask = useRenameAct(mutations);
  const gridRows = useMemo(() => gridBlocks(fcEvents as CalendarBlockInput[]), [fcEvents]);
  const homeId = useMemo(
    () => homeBlockId(gridRows, visibleSpan.start, visibleSpan.end, now.getTime()),
    [gridRows, visibleSpan, now],
  );
  const blockById = (id: string) => gridRows.find((b) => b.id === id);
  const blockEl = (id: string) =>
    wrapRef.current?.querySelector<HTMLElement>(`[data-block-id="${CSS.escape(id)}"]`) ?? null;
  const blockRect = (id: string): DOMRect => {
    const el = blockEl(id);
    if (el) return el.getBoundingClientRect();
    const r = wrapRef.current?.getBoundingClientRect();
    return r ? new DOMRect(r.left + r.width / 2, r.top + r.height / 3, 0, 0) : new DOMRect(480, 240, 0, 0);
  };
  const taskOf = (b: GridBlock) => (b.kind === "task" ? findTask(b.refId) : undefined);
  const tasksOf = (bs: readonly GridBlock[]) => bs.map(taskOf).filter((t): t is Task => Boolean(t));
  const unschedule = useUnschedule(mutations, slotMutations);
  const leftAloneIn = (bs: readonly GridBlock[]): LeftAlone => ({
    events: bs.filter((b) => b.kind === "event").length,
  });
  /** The slots among some blocks, each with the tasks sitting in it. */
  const slotsOf = (bs: readonly GridBlock[]): SlotToClear[] =>
    bs.flatMap((b) => {
      const slot = b.kind === "slot" ? findSlot(b.refId) : undefined;
      return slot ? [{ slot, children: slotTasks[slot.id] ?? [] }] : [];
    });
  const eventWritable = (ev: ExternalEvent) => isWritableCalendar(accountById.get(ev.account_id), ev.calendar_id);
  const extPropsOf = (b: GridBlock): ExtendedProps =>
    (calRef.current?.getApi().getEventById(b.id)?.extendedProps as ExtendedProps | undefined) ?? {
      kind: "google",
      refId: b.refId,
    };

  /** On screen: j past the week's last block pages to the next week. */
  const revealAt = (id: string, start: number, end: number) => {
    const api = calRef.current?.getApi();
    if (!api) return;
    const { activeStart, activeEnd } = api.view;
    if (start >= activeEnd.getTime() || end <= activeStart.getTime()) api.gotoDate(new Date(start));
    requestAnimationFrame(() => blockEl(id)?.scrollIntoView({ block: "nearest", inline: "nearest" }));
  };
  const revealBlock = (id: string) => {
    const b = blockById(id);
    if (b) revealAt(id, b.start, b.end);
  };

  const openBlock = (b: GridBlock) => {
    const el = blockEl(b.id);
    const rect = blockRect(b.id);
    if (b.kind === "task") {
      const task = findTask(b.refId);
      if (task) onOpenTask(task, rect, el);
    } else if (b.kind === "slot") {
      const slot = findSlot(b.refId);
      if (slot) onOpenSlot(slot, rect, el);
    } else {
      const ev = findEvent(b.refId);
      if (ev) onOpenEvent(ev, rect, el);
    }
  };

  /** `.` — the block's own right-click menu, at the block. */
  const openBlockMenu = (b: GridBlock, intent?: "delete") => {
    const el = blockEl(b.id);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = r.left + Math.min(24, r.width / 2);
    const y = r.top + Math.min(r.height, 28);
    if (b.kind === "task") {
      const task = findTask(b.refId);
      if (task) setTaskMenu({ x, y, task, el, startInDelete: intent === "delete" });
    } else if (b.kind === "slot") {
      const slot = findSlot(b.refId);
      if (slot) setSlotMenu({ x, y, slot, el });
    } else {
      const event = findEvent(b.refId);
      if (event) setEventMenu({ x, y, event, el, intent });
    }
  };

  // ── duplicate — the menu's Duplicate and ⌘D are one act, and both select the copy
  const duplicateTask = (task: Task): string => {
    const clientId = crypto.randomUUID();
    void mutations.create(
      duplicateTaskInput(task, clientId),
      {
        // The copy lands exactly on the original, so without a word it
        // looks like nothing happened. Say it, and make it one ⌘Z away.
        undo: "toast",
        label: `Duplicated — ${task.title}`,
      },
    );
    return `task:${clientId}`;
  };
  const duplicateSlot = (slot: Slot): string => {
    const made = slotMutations.createSlot(duplicateSlotInput(slot));
    recordUndo({
      label: `Duplicated — ${slotTitle(slot)}`,
      shortLabel: "Duplicated",
      tier: "toast",
      undo: () => slotMutations.removeSlot(made),
    });
    return `slot:${made.id}`;
  };
  /** Guests and recurrence deliberately do NOT carry: a copy that silently
   *  re-invited eight people would be the app mailing on the user's behalf, and
   *  a copied series is two series. Resolves to the copy's block id. */
  const duplicateEvent = async (ev: ExternalEvent): Promise<string | null> => {
    const data = await eventMutations.createEvent(duplicateEventInput(ev));
    const id = (data as { event?: { id?: string } } | null)?.event?.id ?? (data as { id?: string } | null)?.id;
    return id ? `evt:${id}` : null;
  };
  const duplicateBlocks = (targets: readonly GridBlock[]) => {
    const copies: string[] = [];
    for (const b of targets) {
      if (b.kind === "task") {
        const task = findTask(b.refId);
        if (task) copies.push(duplicateTask(task));
      } else if (b.kind === "slot") {
        const slot = findSlot(b.refId);
        if (slot) copies.push(duplicateSlot(slot));
      } else {
        const ev = findEvent(b.refId);
        if (!ev || !eventWritable(ev)) continue;
        // An event's copy is named by the server; select it when it lands.
        void duplicateEvent(ev)
          .then((id) => id && targets.length === 1 && selectBlock(id))
          .catch(() => toast.error(`Couldn't copy ${ev.title || "the event"}`));
      }
    }
    if (copies.length === 1) selectBlock(copies[0]);
    else if (copies.length > 1) {
      setGridCursor(copies[copies.length - 1]);
      setGridSelected(new Set(copies));
    }
  };

  // ── delete — ⌫ on what needs no question goes now; the rest asks, as the menu does
  /** Guests on an event, if we know: an invite (self RSVP) means someone else
   *  is on it; otherwise only the details payload says, and it's null until
   *  fetched — unknown counts as "ask". */
  const knownGuests = (ev: ExternalEvent): number | null => {
    if (ev.self_rsvp) return 1;
    const details = qc.getQueryData<{ attendees?: { self?: boolean }[] } | null>(["event_details", ev.id]);
    if (details === undefined) return null;
    return (details?.attendees ?? []).filter((a) => !a.self).length;
  };
  type DeletePlan = "now" | "ask" | "locked";
  const deletePlan = (b: GridBlock): DeletePlan => {
    if (b.kind === "task") return taskOf(b)?.recurrence_id ? "ask" : "now";
    if (b.kind === "slot") {
      const slot = findSlot(b.refId);
      if (!slot) return "locked";
      return slot.recurrence_id || (slotTasks[slot.id]?.length ?? 0) > 0 ? "ask" : "now";
    }
    const ev = findEvent(b.refId);
    if (!ev || !eventWritable(ev)) return "locked";
    return eventSeriesKey(ev) || knownGuests(ev) !== 0 ? "ask" : "now";
  };
  const deleteNow = (b: GridBlock) => {
    if (b.kind === "task") {
      const task = taskOf(b);
      if (task) mutations.trash(task);
    } else if (b.kind === "slot") {
      const slot = findSlot(b.refId);
      if (!slot) return;
      slotMutations.removeSlot(slot);
      // An empty one-off — so putting it back IS the same block (new id).
      recordUndo({
        label: `Deleted — ${slotTitle(slot)}`,
        shortLabel: "Deleted",
        tier: "toast",
        undo: () => {
          const back = slotMutations.createSlot({
            title: slot.title,
            do_date: slot.do_date,
            start_time: slot.start_time,
            duration_minutes: slot.duration_minutes,
            project_id: slot.project_id,
            domain_id: slot.domain_id,
            color: slot.color,
          });
          selectBlock(`slot:${back.id}`);
        },
      });
    } else {
      const ev = findEvent(b.refId);
      if (ev) deleteEventNow(ev, "THIS");
    }
  };
  /** The question, asked where the menu asks it. A slot with work in it (or a
   *  series) opens its own menu on the delete step, which says what happens to
   *  the work — the same route the slot's menu takes. */
  const askToDelete = (b: GridBlock) => {
    if (b.kind === "slot") {
      const slot = findSlot(b.refId);
      if (slot) {
        const el = blockEl(b.id);
        if (el) {
          const r = el.getBoundingClientRect();
          setSlotMenu({ x: r.left + Math.min(24, r.width / 2), y: r.top + Math.min(r.height, 28), slot, el, startInDelete: true });
        }
      }
      return;
    }
    openBlockMenu(b, "delete");
  };
  /** ⌫ through `extra`: true when handled here (a question was asked, or a mixed
   *  selection was split); false hands a plain delete to the hook, which trashes
   *  and steps the cursor to the next block. */
  const deleteKey = (targets: readonly GridBlock[]): boolean => {
    if (!targets.length) return false;
    const plans = targets.map((b) => ({ b, plan: deletePlan(b) }));
    if (plans.every((p) => p.plan === "now")) return false;
    if (targets.length === 1) {
      if (plans[0].plan === "locked") announce("This calendar is read-only");
      else askToDelete(targets[0]);
      return true;
    }
    // A mixed selection: what needs no question goes now; what does stays lit,
    // to be asked one at a time — never a scope or a guest notice decided in bulk.
    const now = plans.filter((p) => p.plan === "now").map((p) => p.b);
    const left = plans.filter((p) => p.plan === "ask").map((p) => p.b);
    now.forEach(deleteNow);
    if (left.length) {
      setGridCursor(left[0].id);
      setGridSelected(left.length > 1 ? new Set(left.map((b) => b.id)) : new Set());
      toast(`${left.length} still selected — a series or an invite asks first. Press ⌫ on each.`);
    } else {
      selectBlock(null);
    }
    return true;
  };

  // ── ⌘E — the title, edited where it's drawn
  const [renaming, setRenaming] = useState<{ block: GridBlock; title: string; rect: DOMRect } | null>(null);
  const startRename = (b: GridBlock) => {
    const title =
      b.kind === "task"
        ? findTask(b.refId)?.title
        : b.kind === "slot"
          ? findSlot(b.refId)?.title
          : (() => {
              const ev = findEvent(b.refId);
              if (ev && !eventWritable(ev)) {
                announce("This calendar is read-only");
                return undefined;
              }
              return ev?.title;
            })();
    if (title === undefined) return;
    setRenaming({ block: b, title, rect: blockRect(b.id) });
  };
  const commitRename = (b: GridBlock, title: string | null) => {
    setRenaming(null);
    const next = title?.trim();
    if (!next) return;
    if (b.kind === "task") {
      const task = findTask(b.refId);
      if (task && task.title !== next) renameTask(task, next);
    } else if (b.kind === "slot") {
      const slot = findSlot(b.refId);
      if (!slot || slot.title === next) return;
      const before = slot.title;
      slotMutations.updateSlot({ id: slot.id, patch: { title: next } });
      recordUndo({
        label: `Renamed — ${next}`,
        shortLabel: "Renamed",
        tier: "silent",
        undo: () => slotMutations.updateSlot({ id: slot.id, patch: { title: before } }),
      });
    } else {
      const ev = findEvent(b.refId);
      if (!ev || ev.title === next) return;
      withRecurrenceScope(extPropsOf(b), () => {}, (scope) => {
        eventMutations.updateEvent({ id: ev.id, patch: { title: next }, scope });
        if (scope === "THIS") {
          recordUndo({
            label: `Renamed — ${next}`,
            shortLabel: "Renamed",
            tier: "silent",
            undo: () => eventMutations.updateEvent({ id: ev.id, patch: { title: ev.title }, scope: "THIS" }),
          });
        }
      });
    }
  };

  // ── ⌥ arrows — a quarter hour, a day, the length
  /** One block, one press. Null = nothing to do; "locked" = a read-only calendar. */
  const shiftBlock = (b: GridBlock, how: BlockShift): { start: Date; end: Date } | "locked" | null => {
    const span = shiftSpan({ start: new Date(b.start), end: new Date(b.end), allDay: b.allDay }, how);
    if (!span) return null;
    const resize = how === "shorter" || how === "longer";
    const verb = resize ? "Resized" : "Moved";
    const mins = Math.max(15, Math.round((span.end.getTime() - span.start.getTime()) / 60_000));
    if (b.kind === "task") {
      const task = findTask(b.refId);
      if (!task) return null;
      if (b.allDay) {
        // An anytime chip has a day and no clock — it moves days, and stays anytime.
        mutations.planFor(task, toDateISO(span.start), {
          undo: "silent",
          coalesceKey: "move",
          label: `${verb} — ${task.title}`,
        });
        return span;
      }
      // A patch, not `block`: `block` re-plans the row, which would reopen a
      // finished task for being nudged.
      mutations.patchTask(
        task.id,
        {
          start_time: span.start.toISOString(),
          do_date: toDateISO(span.start),
          duration_minutes: mins,
          ...(task.recurrence_id && !task.recurrence_overridden ? { recurrence_overridden: true } : {}),
        },
        {
          undo: "silent",
          before: {
            start_time: task.start_time,
            do_date: task.do_date,
            duration_minutes: task.duration_minutes,
            recurrence_overridden: task.recurrence_overridden,
          },
          title: task.title,
          label: `${verb} — ${task.title}`,
          coalesceKey: "move",
        },
      );
      return span;
    }
    if (b.kind === "slot") {
      const slot = findSlot(b.refId);
      if (!slot) return null;
      const before = {
        start_time: slot.start_time,
        do_date: slot.do_date,
        duration_minutes: slot.duration_minutes,
        recurrence_overridden: slot.recurrence_overridden,
      };
      slotMutations.updateSlot({
        id: slot.id,
        patch: {
          start_time: span.start.toISOString(),
          do_date: toDateISO(span.start),
          duration_minutes: mins,
          ...(slot.recurrence_id ? { recurrence_overridden: true } : {}),
        },
      });
      recordUndo({
        label: `${verb} — ${slotTitle(slot)}`,
        shortLabel: verb,
        tier: "silent",
        coalesceKey: "move",
        undo: () => slotMutations.updateSlot({ id: slot.id, patch: before }),
      });
      return span;
    }
    const ev = findEvent(b.refId);
    if (!ev) return null;
    if (!eventWritable(ev)) return "locked";
    const patch = spanFromCalendarDrop(span.start, span.end, b.allDay);
    if (!patch) return null;
    // A series asks which occurrences, from the keyboard exactly as from a drag.
    withRecurrenceScope(extPropsOf(b), () => {}, (scope) => {
      const before = { start_at: ev.start_at, end_at: ev.end_at };
      eventMutations.updateEvent({ id: ev.id, patch, scope });
      if (scope === "THIS") {
        recordUndo({
          label: `${verb} — ${ev.title || "event"}`,
          shortLabel: verb,
          tier: "silent",
          coalesceKey: "move",
          undo: () => eventMutations.updateEvent({ id: ev.id, patch: before, scope: "THIS" }),
        });
      }
    });
    return span;
  };
  const shiftBlocks = (targets: readonly GridBlock[], how: BlockShift) => {
    let moved: { id: string; start: Date; end: Date } | null = null;
    let locked = 0;
    for (const b of targets) {
      const r = shiftBlock(b, how);
      if (r === "locked") locked++;
      else if (r) moved = { id: b.id, ...r };
    }
    if (locked && !moved) announce("This calendar is read-only");
    // The cursor follows its block across a week edge (⌥→ on Sunday).
    if (moved && targets.length === 1) revealAt(moved.id, moved.start.getTime(), moved.end.getTime());
  };

  // Gates: only a FullCalendar view, nothing floating over the grid (a popover
  // covering it turns `hotkeysEnabled` off), and only while the grid is the pane
  // last pressed in — asked at keystroke time (`keyOwner`).
  const gridKeysOn =
    hotkeysEnabled &&
    isFcView(view) &&
    !draft &&
    !taskMenu &&
    !taskRowMenu &&
    !eventMenu &&
    !slotMenu &&
    !renaming &&
    !recurrencePrompt &&
    !gatherOffer &&
    !taskEventPick;
  /**
   * **⌘G — make one slot of what's lit** (`planMakeSlot`): the keyboard's twin
   * of dropping one block onto another, so the drag isn't the only way to the
   * act. Tasks become a new slot at the earliest of their times; tasks and one
   * slot go into it; two slots merge, by the same guards a drop uses.
   */
  const makeSlotFrom = (targets: readonly GridBlock[]) => {
    const slotsLit = targets
      .filter((b) => b.kind === "slot")
      .map((b) => findSlot(b.refId))
      .filter((x): x is Slot => Boolean(x));
    const plan = planMakeSlot({ tasks: tasksOf(targets), slots: slotsLit }, (id) => slotTasks[id] ?? []);
    if (plan.kind === "none") {
      announce(plan.reason);
      toast(plan.reason);
      return;
    }
    clearGridSelection();
    if (plan.kind === "create") {
      const first = plan.tasks.find((t) => t.start_time && new Date(t.start_time).getTime() === plan.start.getTime());
      combineIntoSlot(plan.tasks, blockRect(`task:${(first ?? plan.tasks[0]).id}`), plan.start);
    } else if (plan.kind === "gather") {
      slotMutations.gatherIntoSlot(plan.slot, plan.tasks, slotTasks[plan.slot.id] ?? []);
      markOverridden(plan.tasks);
    } else {
      slotMutations.mergeSlots(plan.into, slotTasks[plan.into.id] ?? [], plan.from, slotTasks[plan.from.id] ?? []);
    }
  };
  /**
   * **⇧-click — every block between the anchor and this one, in time order**
   * (D-248). "Other priorities came up" is an afternoon, not five ⌘-clicks:
   * click its first block, ⇧-click its last. Only blocks on screen count, so a
   * range never reaches into a week you've paged away from. Meetings and slots
   * in the span light too — the acts that can't move them say so.
   */
  const rangeToBlock = (id: string) => {
    const onScreen = gridRows
      .filter((b) => b.end > visibleSpan.start && b.start < visibleSpan.end)
      .map((b) => b.id);
    const range = rangeBetween(onScreen, gridAnchorRef.current ?? gridSelRef.current.cursor, id);
    if (!range) return toggleBlock(id);
    if (!gridAnchorRef.current) gridAnchorRef.current = id;
    paintGridSelection(id, range);
    setGridCursor(id);
    setGridSelected(range);
  };
  /** `u` / Unschedule over grid blocks: the tasks come off the calendar; what
   *  isn't a task stays, and the toast counts it (D-248). */
  const unscheduleBlocks = (targets: readonly GridBlock[]) => {
    unschedule(tasksOf(targets), leftAloneIn(targets), slotsOf(targets));
    clearGridSelection();
  };
  /** The lit selection, when a menu opened on one of its blocks should offer it. */
  const litForMenu = (blockId: string): GridBlock[] | null => {
    const { cursor, ids } = gridSelRef.current;
    const lit = new Set(ids);
    if (cursor) lit.add(cursor);
    if (lit.size < 2 || !lit.has(blockId)) return null;
    return gridRows.filter((b) => lit.has(b.id));
  };

  /** The right-clicked block's selection, when it holds several tasks. */
  const menuGroup = (() => {
    if (!taskMenu) return null;
    const lit = litForMenu(`task:${taskMenu.task.id}`);
    if (!lit) return null;
    const tasks = tasksOf(lit);
    return tasks.length > 1 ? { tasks, lit } : null;
  })();

  const onlyTasks = (targets: readonly GridBlock[], act: string): boolean => {
    if (targets.some((b) => b.kind === "task")) return false;
    announce(`${act} is for tasks — this block is ${targets[0]?.kind === "slot" ? "a slot" : "an event"}`);
    return true;
  };
  // → off a rail row hands the keys here: light that task's block when it's on
  // screen, else where j would start. A hand-off back to the rail lets the
  // grid's lift go, as a press in the rail does.
  const handoffRef = useRef({ gridRows, homeId, visibleSpan, slotTasks });
  handoffRef.current = { gridRows, homeId, visibleSpan, slotTasks };
  useEffect(
    () =>
      onKeysHanded(({ to, taskId }) => {
        if (to === "rail") return clearGridSelection();
        const { gridRows: rowsNow, homeId: home, visibleSpan: span, slotTasks: held } = handoffRef.current;
        // The task's own block — or the slot it sits in, which is where it's drawn.
        const own = taskId
          ? rowsNow.find(
              (b) =>
                b.end > span.start &&
                b.start < span.end &&
                (b.id === `task:${taskId}` ||
                  (b.kind === "slot" && (held[b.refId] ?? []).some((t) => t.id === taskId))),
            )
          : undefined;
        const b = own ?? rowsNow.find((x) => x.id === home);
        selectBlock(b?.id ?? null);
        // Through the latest rows, not `revealBlock` — this listener is bound once.
        if (b) revealAt(b.id, b.start, b.end);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  useTaskListKeys<GridBlock>({
    enabled: () => gridKeysOn && keyOwner() === "grid",
    rows: gridRows,
    handOff: false,
    cursor: {
      cursorId: gridCursor,
      homeId,
      setCursorId: (id) => {
        setGridCursor(id);
        if (id) revealBlock(id);
      },
      selectedIds: gridSelected,
      setSelectedIds: setGridSelected,
    },
    acts: {
      open: openBlock,
      complete: (targets) =>
        tasksOf(targets).forEach((t) => toggleCalendarTaskDone(t, blockEl(`task:${t.id}`))),
      trash: (targets) => targets.forEach(deleteNow),
      date: (targets) => {
        const tasks = tasksOf(targets);
        if (tasks.length) setTaskRowMenu({ kind: "date", targets: tasks, anchor: blockRect(`task:${tasks[0].id}`) });
      },
      move: (targets) => {
        const tasks = tasksOf(targets);
        if (tasks.length) setTaskRowMenu({ kind: "move", targets: tasks, anchor: blockRect(`task:${tasks[0].id}`) });
      },
      unschedule: unscheduleBlocks,
      rename: startRename,
      menu: (b) => openBlockMenu(b),
      duplicate: duplicateBlocks,
      extra: (e, targets) => {
        const how = shiftForKey(e);
        if (how) {
          if (!targets.length) return false;
          shiftBlocks(targets, how);
          return true;
        }
        // ← / → walk to the nearest block on the day beside — j/k's sideways
        // twin, so the cursor reaches Thursday without stepping through every
        // block between. Nothing lit yet: the first press lights home, as j does.
        // ← off the first day on screen crosses into the rail, the pane to the
        // grid's left (the previous week stays ⌘←); → off the last day pages on,
        // since nothing sits to the grid's right.
        const side = besideForKey(e);
        if (side) {
          const from = gridCursor;
          const to = from ? blockBeside(gridRows, from, side) : homeId;
          const toBlock = to ? blockById(to) : undefined;
          if (side < 0 && (from ? !toBlock || toBlock.end <= visibleSpan.start : !to)) {
            const leaving = from ? blockById(from) : undefined;
            clearGridSelection();
            handKeysTo("rail", leaving?.kind === "task" ? leaving.refId : null);
            return true;
          }
          if (to) {
            setGridCursor(to);
            revealBlock(to);
          }
          return true;
        }
        if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "g") {
          if (!targets.length) return false;
          makeSlotFrom(targets);
          return true;
        }
        if (e.metaKey || e.ctrlKey || e.altKey || !targets.length) return false;
        switch (e.key) {
          // Task acts on a selection with no task in it: say so, rather than
          // letting `e` step the cursor past an event it can't finish.
          case "e":
            return onlyTasks(targets, "Done");
          case "t":
            return onlyTasks(targets, "When…");
          case "v":
            return onlyTasks(targets, "Move to…");
          case "Backspace":
          case "Delete":
            return deleteKey(targets);
        }
        return false;
      },
    },
  });

  /**
   * **A project, dropped on the grid** — the sitting, and what goes in it.
   *
   * The crown could already place a project's pieces one at a time; the row
   * above them is the push itself, so it places as one act: a block *typed* as
   * this project's time, holding the work that had none.
   *
   * Three rules it holds to, all of them learned:
   *  - **The week gate (P2).** Loose work joins the sprint in the same gesture
   *    that gives it a time, or the placement writes a `do_date` with no week
   *    behind it and the Sunday number stops meaning anything (D-084).
   *  - **One sitting per project, topped up in place.** Dropped onto a sitting
   *    that already exists, it grows that one rather than standing a second
   *    block with the same name beside it (D-084 again — the same defect, once
   *    from a re-plan, now from a hand).
   *  - **Nothing that already has a time moves on its own.** What was blocked
   *    elsewhere is *offered*, and waits for a press (P3).
   */
  const receiveProject = (
    el: HTMLElement,
    projectId: string,
    start: Date,
    allDay: boolean,
  ) => {
    // A fresh placement replaces whatever the last one was still offering — an
    // offer pointing at the previous sitting is worse than no offer.
    setGatherOffer(null);
    const name = el.getAttribute("data-project-title")?.trim() || "this project";
    const domainId = el.getAttribute("data-project-domain") || null;
    const idsOf = (attr: string) =>
      (el.getAttribute(attr) ?? "").split(",").filter(Boolean);
    const loose = idsOf("data-project-tasks")
      .map(resolveDroppedTask)
      .filter((t): t is Task => Boolean(t));
    const placed = idsOf("data-project-placed")
      .map(resolveDroppedTask)
      .filter((t): t is Task => Boolean(t));

    if (loose.length) onWeekWorkPlaced?.(loose.map((t) => t.id));

    // The all-day row holds no clock, so it can hold no sitting. Dropping a
    // project there is the weaker, real act it can carry: its loose work is
    // planned for that day, time still to come.
    if (allDay) {
      const date = toDateISO(start);
      if (!loose.length) {
        toast(`Every piece of ${name} already has a time this week`);
        return;
      }
      loose.forEach((t) => mutations.planFor(t, date));
      return;
    }

    const point = { ...dropPointRef.current };
    const offer = (slot: Slot) => {
      if (!placed.length) return;
      setGatherOffer({ point, slot, name, tasks: placed });
    };

    // Prefer the sitting the pointer was over (highlighted zone) to time-range
    // math, which can't tell the middle of a slot from its edge. A project on a
    // task lands beside it as its own sitting — `gatherActFor` never combines
    // one, and the offer below already asks about the work that sits elsewhere.
    const resolved = resolveBlockDrop(start, takeBlockDropIntent(), slotsRef.current, findTask);

    const color = el.getAttribute("data-project-color");
    if (resolved?.kind === "join") {
      slotMutations.gatherIntoSlot(resolved.slot, loose, slotTasks[resolved.slot.id] ?? []);
      if (loose.length) reachFromSlot(resolved.slot.id, projectId, color);
      offer(resolved.slot);
      return;
    }

    void slotMutations
      .createSlotWith(loose, start, taskDomain, {
        projectId,
        domainId,
        label: `Sat ${name} on the week`,
      })
      .then((made) => {
        if (!made) return;
        if (loose.length) reachFromSlot(made.id, projectId, color);
        offer(made);
      })
      .catch((e) => {
        console.warn("[nuvo] project sitting failed:", e);
        toast.error("Couldn't hold that sitting — the project is unchanged");
      });
  };

  /** A repeating occurrence placed by hand keeps its new place (as a move
   *  does). Called AFTER the act that placed it — see `combineIntoSlot`. */
  const markOverridden = (tasks: readonly Task[]) =>
    tasks.forEach((t) => {
      if (t.recurrence_id && !t.recurrence_overridden) mutations.patchTask(t.id, { recurrence_overridden: true });
    });

  /**
   * **Work dropped on a task becomes one slot with it** — at the task's hour,
   * because the block you drop on doesn't move. Sized by the kernel to hold
   * every piece (cut at midnight), carrying whatever project or domain they
   * agree on, and one undo: it is `createSlotWith`, the same act D-098's
   * multi-drop is, so the two can't build different blocks.
   *
   * Named the moment it exists, from what's inside (P7). Its popover opens on
   * the name with Nuvo's draft already asked for — the draft waits under the
   * field for a Tab or a tap and never reaches the grid on its own (P3). A slot
   * its project already names opens nothing: asking would be asking twice.
   */
  const combineIntoSlot = (pieces: Task[], point: DOMRect, start?: Date) => {
    const at = start ?? new Date(pieces[0].start_time!);
    const made = slotMutations.createSlotWith(pieces, at, taskDomain);
    // A repeating occurrence placed by hand keeps its new place, as a move does.
    // AFTER the slot is made and filled, never before: the outbox folds a row's
    // later patch into its earliest queued one, at that one's place in line — so
    // a patch queued first carried `slot_id` to the server ahead of the slot's
    // own insert, and the foreign key refused the whole thing (seen on the
    // dummy account: a repeating task that never joined its slot).
    markOverridden(pieces);
    void made
      .then((made) => made && !made.project_id && onOpenSlot(made, point, null, { focusTitle: true }))
      .catch((e) => {
        console.warn("[nuvo] make-a-slot failed:", e);
        toast.error("Couldn't make that slot — the tasks are unchanged");
      });
  };

  // LAND (D-187) — the one motion a drop earns: the block settles where it was
  // let go, on the material's land easing. Transform only, one element, once —
  // the lift itself stays instant (design-language.md: "on the Schedule the
  // lift is instant"); this is the set-down, not the pick-up. The mark is
  // consumed by whichever draws the block first: this frame's element, or the
  // fresh one FullCalendar mounts when the optimistic write reconciles.
  const landPlaced = (eventId: string, key: string) => {
    markLanding(key);
    requestAnimationFrame(() => {
      const el = document.querySelector(`.fc [data-block-id="${CSS.escape(eventId)}"]`);
      if (el && consumeLanding(key)) landBlock(el);
    });
  };

  // THE REACH (D-202) — loose work you just placed sends one mark from the
  // block it landed in to its project's row in the week crown. Called from the
  // drop handlers only (your act), once per project per drop; a no-op when the
  // crown isn't showing that project. The block is the sitting the drop wrote —
  // drawn a frame or two after the optimistic write, so look for it briefly and
  // give up quietly rather than fly from nowhere.
  const reachFromSlot = (slotId: string, projectId: string | null, color?: string | null) => {
    if (!projectId) return;
    let tries = 0;
    const look = () => {
      const block = document.querySelector(`.fc .evt-slot[data-slot-id="${CSS.escape(slotId)}"]`);
      if (block) void reachToCrown(block, projectId, color);
      else if (++tries < 6) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  };

  const onReceive = useStableHandler((info: EventReceiveArg) => {
    const el = info.draggedEl;
    const start = info.event.start;
    const allDay = info.event.allDay;

    // Esc'd mid-drag: FullCalendar has already made its copy — take it away and
    // write nothing. The group was decided at pickup and dies with this drop.
    if (gestureRef.current?.take()) {
      dragGroupRef.current = null;
      info.event.remove();
      return;
    }

    // A project drags as itself — its own payload, its own drop. The phantom FC
    // made is always dropped: what renders is the sitting, out of the slots
    // cache, which the optimistic write has already put there.
    const projectId = el.getAttribute("data-project-drag");
    if (projectId) {
      info.event.remove();
      if (start) receiveProject(el, projectId, start, Boolean(allDay));
      return;
    }

    // A multi-selection drags as a group, captured at drag start (dragGroupRef);
    // a single row is just its own id. The DOM attribute is only a fallback —
    // by drop time the rail may already have re-rendered without it.
    const group = dragGroupRef.current ?? el.getAttribute("data-task-drag-group")?.split(",") ?? null;
    dragGroupRef.current = null;
    const ids = group ?? [el.getAttribute("data-task-drag") ?? ""];
    const tasks = ids.map(resolveDroppedTask).filter((t): t is Task => Boolean(t));
    // A partial placement must never look like a whole one — say what didn't
    // land rather than quietly dropping it.
    if (tasks.length < ids.filter(Boolean).length) {
      const missing = ids.filter(Boolean).length - tasks.length;
      toast.error(`${missing} of these couldn't be placed — reopen the Schedule and try again`);
    }
    if (!tasks.length || !start) {
      // Unknown item — revert as a safety fallback.
      info.revert();
      return;
    }
    // Single-task drop: the FC event already has id "task:<id>" (set in eventData),
    // which matches what fcEvents will generate. Don't revert — let FC keep the
    // event at the drop position so fcEvents reconciles it in-place without any
    // snap-back flash.
    // Multi-task drop: FC created a single phantom event we can't map to a task id.
    // Silently remove it (no snap-back animation) and let each task appear via
    // fcEvents once the optimistic cache patches land.
    if (group) info.event.remove();

    // The Week gate (P2): a `do_date` written on something with no `sprint_id`
    // walks work past the week you committed to, and the Sunday number stops
    // meaning anything. Rows dragged out of the week crown are project work
    // being deliberately placed — not reactive same-day capture — so they join
    // the week in the same gesture that gives them a time.
    if (el.getAttribute("data-task-week")) onWeekWorkPlaced?.(tasks.map((t) => t.id));

    // Dropped on the all-day row → planned for that day, time TBD (no block).
    if (allDay) {
      const date = toDateISO(start);
      tasks.forEach((t) => mutations.planFor(t, date));
      return;
    }
    // Dropped onto a block → into the slot, or one new slot with the task, or
    // beside either when the pointer was on an edge. Prefer the highlighted
    // target over time-range math, which can't see an edge.
    const resolved = resolveBlockDrop(start, takeBlockDropIntent(), slotsRef.current, findTask);

    if (resolved?.kind === "combine") {
      const carried = tasks.filter((t) => t.id !== resolved.task.id);
      if (carried.length) {
        // The phantom is FullCalendar's copy of what's in hand; the work rides
        // the new slot instead, so the ghost goes rather than snapping back.
        if (!group) info.event.remove();
        const { x, y } = dropPointRef.current;
        combineIntoSlot([resolved.task, ...carried], new DOMRect(x, y, 0, 0));
        return;
      }
    }

    if (resolved?.kind === "join") {
      const slot = resolved.slot;
      // If every dropped task is already in this slot, they're being dragged to
      // reschedule (from the Today rail), not re-slotted. Block them at the drop time.
      if (tasks.every((t) => t.slot_id === slot.id)) {
        let cursor = new Date(start);
        tasks.forEach((t) => {
          mutations.block(t, cursor);
          cursor = new Date(cursor.getTime() + (t.duration_minutes ?? defaultDurationMins) * 60_000);
        });
      } else {
        tasks.forEach((t) => mutations.assignToSlot(t, slot));
        // Single-task external drop: the phantom event id matches fcEvents, but
        // the task is joining a slot — drop the ghost so it doesn't snap back.
        if (!group && tasks.length === 1) info.event.remove();
      }
      return;
    }
    // Project work placed by hand becomes the project's SITTING, even when it's
    // one piece. The crown stamps `data-task-project` on the rows it offers, so
    // this is the deliberate act "give this project time" — not the everyday
    // "put this task at 9am", which still lands as its own block. Without it the
    // same project's work wore two different shapes on one grid depending on
    // which row you happened to drag.
    const fromProject = el.getAttribute("data-task-project") || null;

    // Several things dropped on open time are ONE block that holds them all —
    // a slot, sized to its contents and named from what's inside. Tiling them
    // back-to-back gave four anonymous blocks for one decision; the block is
    // the decision, and its contents are its detail. The popover opens on the
    // name so it can be yours in the same gesture — unless the project already
    // names it, in which case asking would be asking twice.
    if (tasks.length > 1 || fromProject) {
      const { x, y } = dropPointRef.current;
      const point = new DOMRect(x, y, 0, 0);
      // A single row's phantom carries the id fcEvents would generate for a
      // *task* block. It's becoming a slot child instead, so that id will never
      // be regenerated — drop the ghost rather than leave it standing.
      if (fromProject && !group) info.event.remove();
      void slotMutations
        .createSlotWith(
          tasks,
          start,
          taskDomain,
          fromProject ? { projectId: fromProject, label: "Sat it on the week" } : undefined,
        )
        .then((made) => {
          if (!made) return;
          // A crown piece placed by hand reaches its project's row.
          if (fromProject) reachFromSlot(made.id, fromProject);
          else onOpenSlot(made, point, null, { focusTitle: true });
        })
        .catch((e) => {
          console.warn("[nuvo] block-together failed:", e);
          toast.error("Couldn't hold that block — the tasks are unchanged");
        });
      return;
    }
    // A single task is its own block — and it LANDS where you let go of it.
    tasks.forEach((t) => mutations.block(t, start));
    if (tasks.length === 1) landPlaced(`task:${tasks[0].id}`, tasks[0].id);
  });

  const onDrop = useStableHandler((info: EventDropArg) => {
    const extProps = info.event.extendedProps as ExtendedProps;
    const { kind, refId } = extProps;

    // Esc'd mid-drag (#32): put it back, write nothing.
    if (gestureRef.current?.take()) {
      info.revert();
      return;
    }
    // A plan draft block, moved: the plan re-seats it (and holds it there).
    // Nothing is written until the plan commits.
    if (kind === "plan") {
      if (info.event.start && !info.event.allDay) planRef.current?.onMove(refId, info.event.start);
      else info.revert();
      return;
    }
    if (kind === "planghost") {
      info.revert();
      return;
    }
    // The draft's ghost, moved: the draft moves with it — nothing is written
    // until the composer creates (#33).
    if (info.event.id === DRAFT_PREVIEW_ID) {
      const { start, end } = info.event;
      if (start && end && !info.event.allDay) setDraft((d) => (d ? { ...d, start, end } : d));
      else info.revert();
      return;
    }

    // Timed events/slots cannot become all-day by landing on the anytime row.
    // Existing all-day events may move along it (or drop onto a time).
    if (!allowAnytimeLanding({ nextAllDay: info.event.allDay, wasAllDay: info.oldEvent.allDay, kind })) {
      info.revert();
      return;
    }

    if (kind === "task") {
      const task = findTask(refId);
      if (task && info.event.start) {
        if (info.event.allDay) {
          mutations.planFor(task, toDateISO(info.event.start));
        } else {
          const resolved = resolveBlockDrop(info.event.start, takeBlockDropIntent(), slotsRef.current, findTask);
          if (resolved?.kind === "combine" && resolved.task.id !== task.id) {
            // Its hour is given up for the target's — the block goes, the slot comes.
            info.event.remove();
            const { x, y } = dropPointRef.current;
            combineIntoSlot([resolved.task, task], new DOMRect(x, y, 0, 0));
            return;
          }
          if (resolved?.kind === "join") {
            mutations.assignToSlot(task, resolved.slot);
            // Remove the FC ghost silently — the task rides the slot now, not its
            // own block. Revert() animates snap-back before the cache patch lands.
            info.event.remove();
          } else {
            mutations.block(task, info.event.start);
            landPlaced(info.event.id, refId);
          }
        }
        if (task.recurrence_id && !task.recurrence_overridden)
          mutations.patchTask(task.id, { recurrence_overridden: true });
      }
      return;
    }

    if (kind === "slot") {
      const ns = info.event.start;
      const ne = info.event.end;
      // Onto a block's middle: the block it lands on stays put, and this slot's
      // work goes to it (merge) — or it goes to the task's hour and takes the
      // task in (absorb). Anywhere else it is a move, at the time it landed.
      const dropped = findSlot(refId);
      const target = ns ? resolveBlockDrop(ns, takeBlockDropIntent(), slotsRef.current, findTask) : null;
      if (dropped && target?.kind === "merge" && target.slot.id !== dropped.id) {
        info.event.remove();
        slotMutations.mergeSlots(target.slot, slotTasks[target.slot.id] ?? [], dropped, slotTasks[dropped.id] ?? []);
        return;
      }
      if (dropped && target?.kind === "absorb") {
        const held = slotTasks[dropped.id] ?? [];
        slotMutations.absorbIntoSlot(dropped, [target.task], held, new Date(target.task.start_time!));
        markOverridden([target.task]);
        return;
      }
      if (ns) {
        const slot = dropped;
        const before = slot
          ? {
              start_time: slot.start_time,
              do_date: slot.do_date,
              duration_minutes: slot.duration_minutes,
              recurrence_overridden: slot.recurrence_overridden,
            }
          : null;
        const patch = {
          start_time: ns.toISOString(),
          do_date: toDateISO(ns),
          ...(ne
            ? { duration_minutes: Math.max(15, Math.round((ne.getTime() - ns.getTime()) / 60_000)) }
            : {}),
          ...(slot?.recurrence_id ? { recurrence_overridden: true } : {}),
        };
        slotMutations.updateSlot({ id: refId, patch });
        if (before) {
          recordUndo({
            label: `Moved — ${slot?.title ?? "slot"}`,
            shortLabel: "Moved",
            tier: "silent",
            coalesceKey: "move",
            undo: () => slotMutations.updateSlot({ id: refId, patch: before }),
          });
        }
      }
      return;
    }

    if (kind === "google" || kind === "icloud") {
      // Snapshot ISO strings before revert() — FullCalendar may recycle the
      // Date objects on the event, and the confirm callback runs after the
      // dialog, long after the drag. All-day spans go through exclusive-end
      // midnight so a Thu–Fri chip does not write as a timed instant.
      const allDay = info.event.allDay;
      const span = spanFromCalendarDrop(info.event.start, info.event.end, allDay);
      if (!span) { info.revert(); return; }
      const flipped = info.oldEvent.allDay !== allDay;
      const patch = flipped ? { ...span, all_day: allDay } : span;

      withRecurrenceScope(extProps, () => info.revert(), (scope) => {
        const ev = eventsRef.current.find((e) => e.id === refId);
        const before = ev
          ? { start_at: ev.start_at, end_at: ev.end_at, ...(flipped ? { all_day: ev.all_day } : {}) }
          : null;
        eventMutations.updateEvent({
          id: refId,
          patch,
          scope,
        });
        if (before && scope === "THIS") {
          recordUndo({
            label: `Moved — ${ev?.title ?? "event"}`,
            shortLabel: "Moved",
            tier: "silent",
            coalesceKey: "move",
            undo: () => eventMutations.updateEvent({ id: refId, patch: before, scope: "THIS" }),
          });
        }
      });
      return;
    }

    info.revert(); // m365 / ICS are read-only
  });

  const onResize = useStableHandler((info: EventResizeDoneArg) => {
    const extProps = info.event.extendedProps as ExtendedProps;
    const { kind, refId } = extProps;

    if (gestureRef.current?.take()) {
      info.revert();
      return;
    }
    // a plan draft block's edge: its new length (the plan holds it there)
    if (kind === "plan" && planRef.current?.onResize && info.event.start && info.event.end) {
      const mins = Math.max(15, Math.round((info.event.end.getTime() - info.event.start.getTime()) / 60_000));
      planRef.current.onResize(refId, info.event.start, mins);
      return;
    }
    if (kind === "plan" || kind === "planghost") {
      info.revert();
      return;
    }
    if (info.event.id === DRAFT_PREVIEW_ID) {
      const { start, end } = info.event;
      if (start && end) setDraft((d) => (d ? { ...d, start, end } : d));
      else info.revert();
      return;
    }

    if (kind === "task") {
      const task = findTask(refId);
      if (task && info.event.start && info.event.end) {
        const ns = info.event.start;
        const mins = Math.round((info.event.end.getTime() - ns.getTime()) / 60_000);
        // A drag from the top edge moves `start` and leaves `end` fixed — only
        // patching duration would snap the block back to its old start and
        // grow it from the bottom instead. Carry the new start along whenever
        // it actually moved (bottom-edge drags leave it untouched).
        const startMoved = ns.toISOString() !== task.start_time;
        mutations.patchTask(
          task.id,
          {
            duration_minutes: Math.max(15, mins),
            ...(startMoved ? { start_time: ns.toISOString(), do_date: toDateISO(ns) } : {}),
            ...(task.recurrence_id && !task.recurrence_overridden ? { recurrence_overridden: true } : {}),
          },
          {
            undo: "silent",
            before: {
              duration_minutes: task.duration_minutes,
              ...(startMoved ? { start_time: task.start_time, do_date: task.do_date } : {}),
              recurrence_overridden: task.recurrence_overridden,
            },
            title: task.title,
            label: `Resized — ${task.title}`,
            coalesceKey: "move",
          },
        );
      }
      return;
    }

    if (kind === "slot") {
      const ns = info.event.start;
      const ne = info.event.end;
      if (ns && ne) {
        const slot = findSlot(refId);
        const before = slot
          ? {
              start_time: slot.start_time,
              do_date: slot.do_date,
              duration_minutes: slot.duration_minutes,
              recurrence_overridden: slot.recurrence_overridden,
            }
          : null;
        const patch = {
          start_time: ns.toISOString(),
          do_date: toDateISO(ns),
          duration_minutes: Math.max(15, Math.round((ne.getTime() - ns.getTime()) / 60_000)),
          ...(slot?.recurrence_id ? { recurrence_overridden: true } : {}),
        };
        slotMutations.updateSlot({ id: refId, patch });
        if (before) {
          recordUndo({
            label: `Resized — ${slot?.title ?? "slot"}`,
            shortLabel: "Resized",
            tier: "silent",
            coalesceKey: "move",
            undo: () => slotMutations.updateSlot({ id: refId, patch: before }),
          });
        }
      }
      return;
    }

    if (kind === "google" || kind === "icloud") {
      const allDay = info.event.allDay;
      const span = spanFromCalendarDrop(info.event.start, info.event.end, allDay);
      if (!span) { info.revert(); return; }

      withRecurrenceScope(extProps, () => info.revert(), (scope) => {
        const ev = eventsRef.current.find((e) => e.id === refId);
        const before = ev ? { start_at: ev.start_at, end_at: ev.end_at } : null;
        eventMutations.updateEvent({
          id: refId,
          patch: span,
          scope,
        });
        if (before && scope === "THIS") {
          recordUndo({
            label: `Resized — ${ev?.title ?? "event"}`,
            shortLabel: "Resized",
            tier: "silent",
            coalesceKey: "move",
            undo: () => eventMutations.updateEvent({ id: refId, patch: before, scope: "THIS" }),
          });
        }
      });
      return;
    }

    info.revert();
  });

  // Drag a block (or "anytime" chip) back onto the left rail → return it to the
  // Inbox. (To just drop the time but keep the day, drag it to the anytime row.)
  //
  // FullCalendar fires this only AFTER its revert animation — a drop outside the
  // grid is a "failed" drop to it — so with the default `dragRevertDuration`
  // (500ms) the block flew back to its old time for half a second before the
  // Inbox took it. The calendar sets that to 0, and the block is removed from
  // the grid here in the same tick as the write: the optimistic cache patch
  // agrees, and a failed write's rollback re-adds it through the grid sync.
  const onDragStop = useStableHandler((info: EventDragStopArg) => {
    // FullCalendar runs this BEFORE eventDrop, so it only peeks at the cancel —
    // `onDrop` consumes it (and a release off the grid fires no drop at all).
    if (gestureRef.current?.cancelled) {
      resumeGridSync();
      return;
    }
    const rail = railRef.current;
    if (rail) {
      const r = rail.getBoundingClientRect();
      const { clientX, clientY } = info.jsEvent;
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        const { kind, refId } = info.event.extendedProps as ExtendedProps;
        if (kind === "task") {
          const task = findTask(refId);
          if (task) {
            // Resume first (its stash still holds this block), then remove —
            // one batched render, so the block can't be re-added in between.
            const api = calRef.current?.getApi();
            const drop = () => {
              resumeGridSync();
              api?.getEventById(info.event.id)?.remove();
            };
            // On the implementation, not the exported type (see syncCalendarEvents).
            const batch = (api as unknown as { batchRendering?: (fn: () => void) => void } | undefined)?.batchRendering;
            if (api && batch) batch.call(api, drop);
            else drop();
            mutations.backToInbox(task, backHomeUndo(task));
            return;
          }
        }
      }
    }
    resumeGridSync();
  });

  // Every block drag or resize is a gesture Esc can call off — events and slots
  // too, which the pointer watch above doesn't arm for.
  const onFcDragStart = useCallback(() => {
    gestureRef.current?.begin();
    pauseGridSync();
  }, [pauseGridSync]);

  const onFcResizeStart = useCallback(() => {
    gestureRef.current?.begin();
    pauseGridSync();
  }, [pauseGridSync]);

  const onFcResizeStop = useCallback(() => {
    gestureRef.current?.end();
    resumeGridSync();
  }, [resumeGridSync]);

  const selectAllow = useCallback(
    (arg: { allDay: boolean; start: Date; end: Date }) =>
      !arg.allDay || canCreateEvents || toDateISO(addDays(arg.end, -1)) === toDateISO(arg.start),
    [canCreateEvents],
  );

  // Refuse a timed event/slot sliding onto the anytime row *during* the drag
  // (not only on drop) so the chip never pretends it can land there.
  const eventAllow = useCallback((dropInfo: { allDay: boolean }, dragged: EventApi | null) => {
    if (!dragged) return true;
    // A timed draft stays timed — the anytime row is a different draft.
    if (dragged.id === DRAFT_PREVIEW_ID) return !dropInfo.allDay;
    const kind = (dragged.extendedProps as ExtendedProps).kind;
    if (kind === "plan") return !dropInfo.allDay;
    return allowAnytimeLanding({ nextAllDay: dropInfo.allDay, wasAllDay: dragged.allDay, kind });
  }, []);

  // Any all-day range — the month grid, or the anytime row in week/day view:
  // plain click/drag → all-day event (⌥ task, ⌘/Ctrl slot); a multi-day drag
  // always resolves to an event since tasks/slots can't span days.
  // `selectAllow` below already keeps a drag to one day when there's no
  // writable calendar to put a multi-day event on.
  const allDayKindFromModifiers = (je: MouseEvent | null | undefined): CreateKind => {
    let kind: CreateKind = canCreateEvents ? "event" : "task";
    if (je?.altKey) kind = canCreateEvents ? "task" : "event";
    else if (je?.metaKey || je?.ctrlKey) kind = "slot";
    return kind;
  };

  // Click-drag on empty grid → open the quick-create card. Modifiers pick the
  // type up front (⌥ event, ⌘/Ctrl slot); otherwise the toolbar create mode.
  // A drag is create intent even if the pointerdown closed a popover — the
  // dismiss guard belongs on dateClick (a tap), not here. Skipping select
  // without unselect() left FullCalendar's select-mirror stuck on the grid
  // (`unselectAuto` is false so the composer can own the ghost).
  const onSelect = useStableHandler((arg: DateSelectArg) => {
    if (isMonth || arg.allDay) {
      const je = arg.jsEvent;
      const start = new Date(arg.start);
      start.setHours(0, 0, 0, 0);
      const end = new Date(arg.end);
      end.setHours(0, 0, 0, 0);
      const inclusiveEnd = addDays(end, -1);
      const multiDay = toDateISO(inclusiveEnd) !== toDateISO(start);
      let kind = allDayKindFromModifiers(je);
      if (multiDay) kind = "event";
      setDraft({ start, end: inclusiveEnd, kind, point: { x: je?.clientX ?? 0, y: je?.clientY ?? 0 }, allDay: true });
    } else {
      clearGridSelection();
      if (planRef.current?.onPickTime) {
        calRef.current?.getApi().unselect();
        planRef.current.onPickTime(arg.start);
        return;
      }
      // While planning, a drag across empty time asks to keep it clear — the
      // plan's act, not a new block (docs/plan-the-week-v2.md §4).
      if (planRef.current?.onPaint) {
        calRef.current?.getApi().unselect();
        planRef.current.onPaint(arg.start, arg.end);
        return;
      }
      const je = arg.jsEvent;
      let kind: CreateKind = createMode;
      if (je?.altKey) kind = "event";
      else if (je?.metaKey || je?.ctrlKey) kind = "slot";
      if (kind === "event" && !canCreateEvents) kind = "task";
      setDraft({
        start: arg.start,
        end: arg.end,
        kind,
        point: { x: je?.clientX ?? 0, y: je?.clientY ?? 0 },
      });
    }
    // React's draft preview is the ghost now. Drop FC's own mirror so it
    // can't outlive the composer if the leftover mouseup click dismisses it.
    queueMicrotask(() => calRef.current?.getApi().unselect());
  });

  const onDateClick = useStableHandler((arg: DateClickArg) => {
    // This same click may have just dismissed an open event/task/slot popover
    // (a separate system reacting to the same physical click) — that click
    // was a dismiss, not a request to also start a new draft.
    if (consumeCalendarClickHandled()) return;
    // Other times is asking for a time (D-216): this click is the answer, not
    // a new block.
    if (planRef.current?.onPickTime && !isMonth && !arg.allDay) {
      planRef.current.onPickTime(arg.date);
      return;
    }
    clearGridSelection(); // clicking empty space moves on from the selection
    if (draft) return;
    if (isMonth || arg.allDay) {
      const day = arg.date;
      day.setHours(0, 0, 0, 0);
      const je = arg.jsEvent;
      const kind = allDayKindFromModifiers(je);
      setDraft({ start: day, end: day, kind, point: { x: je.clientX, y: je.clientY }, allDay: true });
      return;
    }
    const start = arg.date;
    const end = new Date(start.getTime() + defaultDurationMins * 60_000);
    const je = arg.jsEvent;
    let kind: CreateKind = createMode;
    if (je?.altKey) kind = "event";
    else if (je?.metaKey || je?.ctrlKey) kind = "slot";
    if (kind === "event" && !canCreateEvents) kind = "task";
    setDraft({ start, end, kind, point: { x: je.clientX, y: je.clientY } });
  });

  const domainColor = (id: string | null) => (id ? domains.find((d) => d.id === id)?.color ?? null : null);

  const handleCreate = async ({
    kind,
    title,
    recurrence,
    attendees,
    calendar,
    domainId,
    notifyGuests,
    addMeet,
    allDay: eventAllDay,
  }: CreateDraft) => {
    if (!draft) return;
    const { start, end, point, allDay: draftAllDay } = draft;
    const duration = Math.max(15, Math.round((end.getTime() - start.getTime()) / 60_000));
    const doDate = toDateISO(start);
    const minutes = start.getHours() * 60 + start.getMinutes();
    setDraft(null);
    calRef.current?.getApi().unselect();

    // A repeat may exclude the very day you drew on (e.g. "every weekday" on a
    // Saturday → first occurrence Monday). Jump to the first real occurrence so
    // the series is visibly there instead of seeming to vanish.
    const revealFirstOccurrence = () => {
      if (!recurrence) return;
      const toISO = toDateISO(addDays(parseDateISO(doDate), HORIZON_DAYS));
      const first = expandRule(recurrence, doDate, doDate, toISO)[0];
      if (first && first !== doDate) calRef.current?.getApi().gotoDate(`${first}T12:00:00`);
    };

    try {
      if (kind === "task") {
        if (recurrence) {
          await recurrenceMutations.createSeries({
            kind: "task",
            rule: recurrence,
            anchorISO: doDate,
            template: { title, duration_minutes: duration, time_of_day_minutes: draftAllDay ? null : minutes },
          });
          revealFirstOccurrence();
        } else {
          await mutations.create(
            {
              title,
              do_date: doDate,
              ...(draftAllDay ? {} : { start_time: start.toISOString(), duration_minutes: duration }),
            },
            { undo: "silent" },
          );
        }
      } else if (kind === "event") {
        const range = eventAllDay
          ? allDayRangeFromStart(start, end)
          : { start_at: start.toISOString(), end_at: end.toISOString() };
        const target = pickCreateTarget(accounts, {
          ...createDefaults(settings),
          accountId: calendar?.accountId,
          calendarId: calendar?.calendarId,
        });
        if (!target) {
          throw new Error(
            "No visible calendar to create on. Unhide a calendar you own in Settings → Calendars.",
          );
        }
        await eventMutations.createEvent({
          title,
          ...range,
          all_day: eventAllDay,
          ...(recurrence ? { recurrence: eventRRule(recurrence, eventAllDay) } : {}),
          ...(attendees.length ? { attendees, notifyGuests } : {}),
          accountId: target.accountId,
          calendarId: target.calendarId,
          addMeet,
        });
      } else if (recurrence) {
        await recurrenceMutations.createSeries({
          kind: "slot",
          rule: recurrence,
          anchorISO: doDate,
          template: { title, duration_minutes: duration, time_of_day_minutes: minutes, domain_id: domainId, color: domainColor(domainId) },
        });
        revealFirstOccurrence();
      } else {
        const slot = await slotMutations.createSlot({
          title,
          do_date: doDate,
          start_time: start.toISOString(),
          duration_minutes: duration,
          domain_id: domainId,
          color: domainColor(domainId),
        });
        // Open the new slot so the user can immediately fill it with tasks.
        onOpenSlot(slot, new DOMRect(point.x, point.y, 0, 0));
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.warn("[nuvo] create from grid failed:", e);
      setCreateError(
        kind === "event"
          ? `Couldn't create the event: ${msg}`
          : `Couldn't create ${recurrence ? "the repeating " : "the "}${kind}: ${msg}`,
      );
    }
  };

  const onClick = useStableHandler((info: EventClickArg) => {
    // The draft's ghost is part of the composer, not a block.
    if (info.event.id === DRAFT_PREVIEW_ID) return;
    const { kind, refId } = info.event.extendedProps as ExtendedProps;
    if (kind === "plan") {
      planRef.current?.onSelect(refId);
      return;
    }
    if (kind === "planghost") {
      planRef.current?.onPickGhost(refId);
      return;
    }
    // Clicking the checkbox toggles done — handle it in FullCalendar's own click
    // (FC's native eventClick fires before React's onClick on the rendered
    // checkbox, and opening the detail re-renders it away), and never focus/open.
    if (kind === "task") {
      const target = info.jsEvent?.target as HTMLElement | null;
      // Primary: target is the button or a child of it (normal case).
      // Fallback: coordinate hit-test for when the browser retargets the click
      // to the event container (e.g. due to pointer capture).
      const onCheckbox = Boolean(target?.closest("[data-done-toggle]")) || (() => {
        const x = info.jsEvent?.clientX;
        const y = info.jsEvent?.clientY;
        if (x == null || y == null) return false;
        // The same 5px the button's hit area reaches past its drawn box.
        return Array.from(info.el.querySelectorAll("[data-done-toggle]")).some(btn => {
          const r = btn.getBoundingClientRect();
          return x >= r.left - 5 && x <= r.right + 5 && y >= r.top - 5 && y <= r.bottom + 5;
        });
      })();
      if (onCheckbox) {
        const task = findTask(refId);
        if (task) toggleCalendarTaskDone(task, info.el);
        return;
      }
    }
    // ⌘-click picks one more block, ⇧-click takes the whole span of time up to
    // it — a pick, not a request to read the block, so nothing opens (the
    // rail's modifier-click rule).
    const je = info.jsEvent;
    if (je && (je.metaKey || je.ctrlKey)) {
      toggleBlock(info.event.id);
      return;
    }
    if (je?.shiftKey) {
      rangeToBlock(info.event.id);
      return;
    }
    // A plain click selects the block — to the front of any overlap, full width,
    // lifted this frame — and opens its detail. Closing the detail (Esc) leaves
    // it selected for the keys; the next Esc lets it go.
    selectBlock(info.event.id);
    if (kind === "task") {
      const task = findTask(refId);
      if (task) onOpenTask(task, info.el.getBoundingClientRect(), info.el);
    } else if (kind === "slot") {
      const slot = findSlot(refId);
      if (slot) onOpenSlot(slot, info.el.getBoundingClientRect(), info.el);
    } else {
      const evt = findEvent(refId);
      if (evt) onOpenEvent(evt, info.el.getBoundingClientRect(), info.el);
    }
  });

  // Hovering a block warms its detail payload, so the popover opens complete
  // rather than filling in a beat later (see usePrefetchEventDetails). Only a
  // *resting* pointer counts: a sweep across a dense week would otherwise fire
  // one row read per block it crossed.
  const hoverWarmRef = useRef<number | null>(null);
  const onEventHover = useStableHandler((info: { event: { extendedProps: unknown } }) => {
    const { kind, refId } = info.event.extendedProps as ExtendedProps;
    if (kind === "task" || kind === "slot") return;
    if (hoverWarmRef.current) window.clearTimeout(hoverWarmRef.current);
    hoverWarmRef.current = window.setTimeout(() => prefetchEventDetails(findEvent(refId)), 120);
  });
  const onEventUnhover = useStableHandler(() => {
    if (hoverWarmRef.current) window.clearTimeout(hoverWarmRef.current);
    hoverWarmRef.current = null;
  });
  useEffect(() => () => { if (hoverWarmRef.current) window.clearTimeout(hoverWarmRef.current); }, []);

  // ── Every block is one SHELL (D-190, docs/design-language.md § The frame) ──
  // `.evt-shell` paints the block from `data-kind` + `--evt-hue` (index.css):
  //   event — the hue at ~14% on the panel, a 2px identity edge, hue-mixed ink
  //   task  — a raised white card, a hairline ring, its check ring in the hue
  //   slot  — open time: hatched, ringed in `--slot` (a project's sitting wears
  //           its domain hue, and the edge, because the time is claimed)
  //   feed  — a read-only feed (M365): a neutral hatch
  //   plan / ghost / draft — Plan the week's proposals and the block you're
  //           about to make: dashed, because none of them is yours yet
  // The `.fc-event` around it stays transparent and carries state only.
  // `[data-evt-bar]` is the edge on every kind (a task's is hidden until a
  // drop on its middle starts to gather — `block-combine-*` widens it).
  const renderEvent = useCallback((arg: EventContentArg) => {
    const ext = arg.event.extendedProps as ExtendedProps;
    const { kind, calColor, recurring, done: doneProp } = ext;
    const inMonth = arg.view.type === "dayGridMonth";
    const hue = ext.barColor ?? calColor;
    // A select mirror (click-drag on empty grid) arrives with no props at all;
    // it and the composer's preview are the same thing — the block you'll get.
    const isDraft = !kind || arg.event.id === DRAFT_PREVIEW_ID;
    const shellKind = isDraft
      ? "draft"
      : kind === "task"
        ? "task"
        : kind === "slot"
          ? "slot"
          : kind === "m365"
            ? "feed"
            : kind === "plan"
              ? "plan"
              : kind === "planghost"
                ? "ghost"
                : "event";
    const rsvp = ext.selfRsvp;
    const hollow = shellKind === "event" && (rsvp === "needsAction" || rsvp === "tentative" || rsvp === "declined");
    const isProject = (kind === "task" || kind === "slot") && ext.projectBacked === true;
    const Edge = <span data-evt-bar="" className="evt-edge" />;
    const Recur = recurring ? <RecurMark className="evt-recur" /> : null;
    const title = arg.event.title;

    // ── Plan the week's draft: title, span, a held mark — and its ghosts ──
    if (kind === "plan" || kind === "planghost") {
      const plan = ext as ExtendedProps & { held?: boolean; count?: number; items?: string[] };
      return (
        <div className="evt-shell" data-kind={shellKind} data-held={plan.held || undefined} style={kind === "plan" ? hueVar(hue) : undefined}>
          {kind === "plan" ? Edge : null}
          <div className="evt-body">
            <span className="evt-title evt-clamp">
              {title}
              {kind === "plan" && plan.count ? <span className="evt-count">{plan.count}</span> : null}
            </span>
            {kind === "plan" && arg.event.start && arg.event.end && (
              <span className="evt-meta">{span(arg.event.start, arg.event.end)}</span>
            )}
            {/* what the group holds — "Admin batch" alone said nothing about Tuesday */}
            {kind === "plan" && plan.items && plan.items.length > 1 && (
              <ul className="evt-items">
                {plan.items.map((t, i) => (
                  <li key={i} className="evt-item">
                    <span className="evt-item-dot" />
                    <span className="evt-clamp">{t}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {kind === "plan" && plan.held && <span aria-label="held" className="evt-held" />}
        </div>
      );
    }

    // ── Month · and an all-day event in the anytime row: one chip ─────────
    // A month chip is the grid's block at a smaller size: the same shell, the
    // same paint, one line. A task's ring is a mark here (the check-off lives
    // on the Day and the Week, where the block is big enough to aim at).
    if (inMonth || (arg.event.allDay && (kind !== "task" || isDraft))) {
      return (
        <div className="evt-shell" data-kind={shellKind} data-size="chip" data-hollow={hollow || undefined} style={hueVar(hue)}>
          {Edge}
          {shellKind === "task" && (
            <span className="evt-check" data-mark="" aria-hidden>
              <Icon name="check" size={8} className="evt-tick" />
            </span>
          )}
          <span data-evt-title="" className="evt-title evt-clamp">
            {rsvp === "tentative" ? "? " : ""}
            {title || (shellKind === "draft" ? null : <span className="evt-untitled">(No title)</span>)}
          </span>
          {!inMonth ? Recur : null}
        </div>
      );
    }

    // ── All-day task chip: "planned for the day, time TBD" ──────────────
    // Same check-off as a timed block: a decorative dot made the row look like
    // work you couldn't finish from here. `onClick` already routes
    // `[data-done-toggle]` for every task kind; done anytime tasks drop off the
    // row on the next rebuild (they're filtered out of plannedTaskEvents).
    if (arg.event.allDay && kind === "task") {
      return (
        <div className="evt-shell" data-kind="task" data-size="chip" style={hueVar(hue)}>
          {Edge}
          <button
            aria-label="toggle done"
            aria-pressed={doneProp ?? false}
            data-done-toggle
            className="evt-check"
            onMouseDown={(e) => {
              // Don't let a press on the checkbox begin an event drag.
              e.stopPropagation();
              e.nativeEvent.stopImmediatePropagation();
            }}
          >
            <Icon name="check" size={8} className="evt-tick" />
          </button>
          <span data-evt-title="" className="evt-title evt-clamp">
            {title}
          </span>
          {Recur}
        </div>
      );
    }

    // ── Time-grid view: one shell for every kind ──────────────────────────
    const { slotDone = 0, slotTotal = 0, slotChildren = [] } = ext;
    const startMs = arg.event.start?.getTime() ?? 0;
    const endMs = arg.event.end?.getTime() ?? startMs + 3_600_000;
    const durationMins = (endMs - startMs) / 60_000;
    // Pick chrome from the block's real rendered height, not just its minutes,
    // so density (zoom) and short blocks both stay legible.
    const heightPx = (durationMins / 60) * densityRef.current;
    const compact = heightPx < 34; // one line, no time
    const tiny = heightPx < 19; // ultra-short — kill the vertical padding
    const size = tiny ? "tiny" : compact ? "compact" : undefined;
    // One spelling for a time (D-122): `9–9:30am`, the same `span` the phone and
    // the gutter use — FullCalendar's own `9:00am - 9:30am` was a second format
    // on the same screen. A project's piece also says whose it is.
    const projectName = kind === "task" ? ext.projectName : null;
    // An all-day span has dates, not a clock — `12–12am` is a midnight artefact.
    const when = arg.event.allDay
      ? null
      : arg.event.start && arg.event.end
        ? span(arg.event.start, arg.event.end)
        : arg.timeText;
    // How many lines this block can really show. A 90-minute block used to
    // print one truncated title over ~50px of empty tint. The title takes the
    // lines; the time line — which the block's position already says — is the
    // first thing shed, and appears only once the title still gets two lines.
    // The repeat mark rides on that line, so it never costs the title room
    // (in a narrow week column it was eating what was left of it).
    const lines = Math.max(1, Math.floor((heightPx - 6) / 15)); // 12px title · 15px line
    // A block that's MOVING is the exception: its position is exactly what's in
    // question, so a drag or resize ghost always says the time it would land on.
    const moving = arg.isMirror;
    const showTime = !compact && (moving || lines >= 3);
    // A short ghost has one row: the time goes in front of the title.
    const InlineWhen = moving && compact && when ? <span className="evt-meta evt-when">{when}</span> : null;
    const titleLines = compact || moving ? 1 : showTime ? lines - 1 : lines;
    const titleStyle: React.CSSProperties | undefined =
      titleLines > 1 ? ({ ["--evt-lines" as string]: titleLines } as React.CSSProperties) : undefined;
    const titleCls = titleLines > 1 ? "evt-title evt-lines" : "evt-title evt-clamp";
    const TimeLine = showTime && (when || projectName || recurring) ? (
      <div className="evt-meta evt-timeline">
        <span className="evt-clamp">
          {when ? <span className="evt-when">{when}</span> : null}
          {projectName ? <span>{when ? " · " : ""}{projectName}</span> : null}
        </span>
        {Recur}
      </div>
    ) : null;

    // ── The block you're about to make (a drag on empty grid, the composer) ──
    if (shellKind === "draft") {
      return (
        <div className="evt-shell" data-kind="draft" data-size={size}>
          <div className="evt-body">
            {title ? <span className={titleCls} style={titleStyle}>{title}</span> : null}
            {when && !tiny ? <span className="evt-meta evt-when">{when}</span> : null}
          </div>
        </div>
      );
    }

    // ── Slot: container with a progress count + child task peek ───────────
    if (kind === "slot") {
      const showChildren = heightPx > 64;
      // What this block IS, in words — the same designation Plan the week prints
      // over every sitting it places (`blockDesignation`), so protected project
      // time reads identically in the ritual that proposes it and on the grid
      // that holds it. The count stays in its badge; the eyebrow says the kind,
      // and the project's name only when the title doesn't. A block sheds the
      // least recoverable thing last, so below the height that fits an eyebrow
      // the designation moves inline ahead of the title.
      const designation = isProject
        ? blockDesignation({ kind: "project", name: ext.projectName ?? null })
        : null;
      const showEyebrow = Boolean(designation) && !compact;
      return (
        <div className="evt-shell" data-kind="slot" data-project={isProject || undefined} data-size={size} style={hueVar(hue)}>
          {Edge}
          <div className="evt-body">
            {showEyebrow && <div className="evt-eyebrow evt-clamp">{designation}</div>}
            <div className="evt-line">
              <span className="evt-title evt-clamp">
                {designation && !showEyebrow && (
                  // No room for the project's name on a block this short — the
                  // kind is the part that can't be recovered from the title.
                  <span className="evt-eyebrow">{blockDesignation({ kind: "project" })} · </span>
                )}
                {title}
              </span>
              {Recur}
              {slotTotal > 0 && (
                <span className="evt-count">
                  {slotDone}/{slotTotal}
                </span>
              )}
            </div>
            {moving && when && !compact ? <div className="evt-meta evt-when evt-clamp">{when}</div> : null}
            {showChildren && slotChildren.length > 0 && (
              <ul className="evt-items">
                {slotChildren.slice(0, 4).map((c, i) => (
                  <li key={i} className="evt-item" data-done={c.done || undefined}>
                    <span className="evt-item-dot" />
                    <span className="evt-clamp">{c.title}</span>
                  </li>
                ))}
                {slotChildren.length > 4 && <li className="evt-item evt-more">+{slotChildren.length - 4} more</li>}
              </ul>
            )}
          </div>
        </div>
      );
    }

    // ── Google / iCloud / ICS / M365 event ─────────────────────────────────
    if (kind !== "task") {
      return (
        <div className="evt-shell" data-kind={shellKind} data-hollow={hollow || undefined} data-size={size} style={hueVar(hue)}>
          {Edge}
          <div className="evt-body">
            <div className="evt-line">
              {InlineWhen}
              <span data-evt-title="" className={titleCls} style={titleStyle}>
                {rsvp === "tentative" ? "? " : ""}
                {title || <span className="evt-untitled">(No title)</span>}
              </span>
            </div>
            {TimeLine}
          </div>
        </div>
      );
    }

    // ── Task: a card with its check ring ───────────────────────────────────
    // Done styling lives on `.fc-event.evt-done` (index.css), not on these
    // nodes — a click paints the harness class this frame, and this markup
    // must already be able to show the check without a React rerender.
    return (
      <div className="evt-shell" data-kind="task" data-project={isProject || undefined} data-size={size} style={hueVar(hue)}>
        {Edge}
        <button
          aria-label="toggle done"
          aria-pressed={doneProp ?? false}
          data-done-toggle
          // 12px drawn, 22px to hit: the act you do most can't be the smallest
          // target on the screen (the hit area is the ::before in index.css).
          className="evt-check"
          onMouseDown={(e) => {
            // Don't let a press on the checkbox begin an event drag.
            e.stopPropagation();
            e.nativeEvent.stopImmediatePropagation();
          }}
        >
          <Icon name="check" size={8} className="evt-tick" />
        </button>
        <div className="evt-body">
          <div className="evt-line">
            {InlineWhen}
            <span data-evt-title="" className={titleCls} style={titleStyle}>
              {title}
            </span>
          </div>
          {TimeLine}
        </div>
      </div>
    );
  }, []);

  const isMonth = view === "dayGridMonth";
  const isYear = view === "year";

  const timeGridOptions = useMemo(
    () => ({
      slotMinTime: `${String(viewStart).padStart(2, "0")}:00:00`,
      slotMaxTime: `${String(viewEnd).padStart(2, "0")}:00:00`,
      // The anytime row is capped (D-141 sends every rolled task there, and an
      // unbounded row pushed the whole day down on a bad morning) — "+N" past
      // three rows, as Month does past four.
      dayMaxEventRows: 3,
      slotDuration: "00:15:00",
      snapDuration: "00:15:00",
      // Cascaded overlap draws a later-starting event's card over the tail of
      // an earlier one — which also covers its resize handles, making them
      // ungrabbable. Side-by-side columns keep every overlapping event fully
      // visible *and* independently resizable.
      slotEventOverlap: false,
      slotLabelInterval: "01:00",
      slotLabelFormat: { hour: "numeric" as const, hour12: true, meridiem: "short" as const },
      eventTimeFormat: { hour: "numeric" as const, minute: "2-digit" as const, hour12: true, meridiem: "short" as const },
      scrollTime: `${String(Math.max(viewStart, Math.min(fcNowRef.current.getHours() - 1, viewEnd - 1))).padStart(2, "0")}:00:00`,
    }),
    // fcNowRef, not fcNow: `scrollTime` is only read when a view mounts, and a
    // new options object on the 30s tick re-rendered — and so re-measured — the
    // whole grid.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [viewStart, viewEnd],
  );

  // What differs between the time grid and the month, said once per view type
  // so the calendar element doesn't have to change when the view does.
  const viewOptions = useMemo(
    () => ({
      timeGrid: timeGridOptions,
      dayGridMonth: { allDaySlot: false, nowIndicator: false, expandRows: false, dayMaxEvents: 4 },
    }),
    [timeGridOptions],
  );

  // Stable identity, live value: FullCalendar's own NowTimer re-renders the
  // indicator every minute, so it still reads a fresh clock without this
  // callback — and therefore the whole calendar element — being re-created.
  // The gutter's half of the now-line: the minute, in the line's ember.
  const nowIndicatorContent = useCallback(
    (arg: { isAxis: boolean }) => (arg.isAxis ? <span className="cal-now-time">{at(fcNowRef.current)}</span> : null),
    [],
  );

  // The day header (D-190): 44px, the weekday quiet and the date loud on one
  // line; today's date sits on the ember. Month's headers are weekday names
  // only — its dates are in the cells.
  const dayHeaderContent = useCallback(
    (arg: { view: { type: string }; dow: number; isToday: boolean; date: Date }) => {
      if (arg.view.type === "dayGridMonth") {
        return <div className="cal-dayhead" data-month="">{DOW_LABELS[arg.dow]}</div>;
      }
      const dateStr = arg.date.toLocaleDateString("en-CA");
      const wx = showWeather ? weatherIndex.get(dateStr) : undefined;
      return (
        <div className="cal-dayhead" data-today={arg.isToday || undefined}>
          <span className="cal-dayhead-dow">{DOW_LABELS[arg.dow]}</span>
          <span className="cal-daynum">{arg.date.getDate()}</span>
          {wx && (
            <button
              type="button"
              className="cal-dayhead-wx"
              aria-label={`Weather, high ${wx.tempHigh}°`}
              onClick={(e) => {
                e.stopPropagation();
                const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                setWxPopover({ day: wx, anchor: { x: rect.left + rect.width / 2, y: rect.bottom } });
              }}
            >
              <WeatherIcon wmo={wx.wmo} size={14} />
              <span>{wx.tempHigh}°</span>
            </button>
          )}
        </div>
      );
    },
    [showWeather, weatherIndex],
  );

  // Month's day numeral: the header's mark at cell size.
  const dayCellContent = useCallback((arg: DayCellContentArg) => {
    if (arg.view.type !== "dayGridMonth") return true;
    return (
      <span className="cal-daynum" data-today={arg.isToday || undefined} data-other={arg.isOther || undefined}>
        {arg.dayNumberText}
      </span>
    );
  }, []);

  // "Take me to that day" — search landing on a calendar event. The grid owns
  // its date, so the intent arrives on the reveal bus rather than as a prop
  // (lib/calendarReveal.ts explains why). Also drains a reveal published just
  // before this pane mounted, which is the ⌘K-from-a-floor path.
  useEffect(() => {
    const go = (r: { dateISO: string; scrollToTime?: string }) => {
      const api = calRef.current?.getApi();
      if (!api) return;
      api.gotoDate(`${r.dateISO}T12:00:00`);
      // Landing on the day is only half of "show me that": in the week view the
      // day is usually already on screen, so without this the reveal is silent.
      // Deferred a frame — `gotoDate` may swap the rendered range, and scrolling
      // the range you just left does nothing.
      if (r.scrollToTime) requestAnimationFrame(() => api.scrollToTime(r.scrollToTime!));
    };
    const pending = pendingCalendarReveal();
    if (pending) {
      go(pending);
      clearCalendarReveal();
    }
    return onCalendarReveal((r) => {
      go(r);
      clearCalendarReveal();
    });
  }, []);

  // Drilling out of the Year. FullCalendar is unmounted while the Year is up
  // (it isn't an FC view), so it remounts on `initialDate` — parking the target
  // in `remountCache` before the view flips is what lands the grid on the day
  // you clicked rather than on today. Same door the reveal bus uses when FC is
  // already alive; this is the version for when it isn't.
  const openYearDate = (d: Date, next: CalView) => {
    remountCache.dateISO = startOfDay(d).toISOString();
    onViewChange?.(next);
  };
  // The Year's props, stable across the pane's renders: it marks only which
  // DAY is today, so it hears the clock once a day rather than every 30s.
  const pickYearDay = useStableHandler((d: Date) => openYearDate(d, "timeGridDay"));
  const pickYearMonth = useStableHandler((d: Date) => openYearDate(d, "dayGridMonth"));
  const todayKey = todayISO(now);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const yearNow = useMemo(() => now, [todayKey]);

  const handleDatesSet = useStableHandler((arg: DatesSetArg) => {
    // currentStart, not start: the month grid's `start` is the previous month's
    // tail, and reopening on it would show the wrong month.
    remountCache.dateISO = arg.view.currentStart.toISOString();
    onRangeChange(arg.start.toISOString(), arg.end.toISOString());
    setMonthTitle(rangeTitleFor(arg.view.type, arg.view.currentStart, arg.view.currentEnd, arg.view.title));
    setVisibleSpan({ start: arg.view.activeStart.getTime(), end: arg.view.activeEnd.getTime() });
  });

  // ── The most expensive thing on this screen ───────────────────────────────
  // `@fullcalendar/react` does NO prop diffing: its componentDidUpdate calls
  // `calendar.resetOptions(this.props)` unconditionally, which dispatches an
  // internal action and re-runs the whole sizing pass (SimpleScrollGrid
  // .handleSizing -> computeShrinkWidth, TimeColsSlats.updateSizing,
  // TableRow.querySegHeights). On a normal week that measured ~11,000
  // getBoundingClientRect() calls and ~500ms of long tasks — paid on EVERY
  // React re-render of this pane, including one caused by merely opening a
  // popover, and on every frame of a drag.
  //
  // So the element is memoized and the grid is driven imperatively instead:
  // events via `syncCalendarEvents`, the view via `changeView`, the date via
  // the API. These deps may only contain things that genuinely require
  // FullCalendar to be reconfigured; everything else is a ref or a stable
  // handler. Adding a live value here silently restores the whole regression —
  // `tests/calendar-element-stability.test.ts` guards it.
  const calendarElement = useMemo(
    () => (
          <FullCalendar
            ref={calRef}
            plugins={FC_PLUGINS}
            // Only read at mount. The pane can now mount while a non-FC view is
            // active (a reload straight into the Year), and "year" is not a
            // FullCalendar view name — it would throw. The changeView effect
            // above puts it right the moment an FC view is selected.
            initialView={isFcView(viewRef.current) ? viewRef.current : "timeGridWeek"}
            initialDate={remountCache.dateISO ?? undefined}
            headerToolbar={false}
            allDaySlot
            allDayText="anytime"
            dayMaxEventRows={5}
            firstDay={fcFirstDay}
            nowIndicator
            fixedMirrorParent={typeof document !== "undefined" ? document.body : undefined}
            // A block released off the grid used to glide back for 500ms before
            // anything happened — including a drop on the rail, which *is* a
            // decision (back to the Inbox) and waited behind the animation.
            dragRevertDuration={0}
            // An anytime chip pulled onto an hour: FullCalendar sizes its ghost
            // by this (default 1h), then the task lands at its own length — a
            // visible jump on drop. The default task length is the honest guess.
            defaultTimedEventDuration={minutesToDuration(defaultDurationMins)}
            nowIndicatorContent={nowIndicatorContent}
            // Per-view settings live in `views`, not in props keyed off the current
            // view: a prop that changes with Week ↔ Month re-created this element,
            // and FullCalendar answered with a full options reset and re-measure
            // on top of the changeView (5,492 forced layouts per switch).
            views={viewOptions}
            dayHeaderContent={dayHeaderContent}
            dayCellContent={dayCellContent}
            height="100%"
            expandRows
            dayMaxEvents={false}
            // Always keep the draft ghost out of the "+N more" overflow — a
            // packed month day would otherwise bury it behind real events.
            eventOrder={draftPreviewFirst}
            events={eventsOptionRef.current ?? []}
            editable
            eventResizableFromStart
            droppable
            selectable
            selectMirror
            unselectAuto={false}
            selectMinDistance={5}
            selectAllow={selectAllow}
            eventAllow={eventAllow}
            select={onSelect}
            dateClick={onDateClick}
            eventReceive={onReceive}
            eventDrop={onDrop}
            eventResize={onResize}
            eventDragStart={onFcDragStart}
            eventDragStop={onDragStop}
            eventResizeStart={onFcResizeStart}
            eventResizeStop={onFcResizeStop}
            eventClick={onClick}
            eventMouseEnter={onEventHover}
            eventMouseLeave={onEventUnhover}
            eventContent={renderEvent}
            eventClassNames={blockClassNames}
              eventDidMount={handleEventDidMount}
              datesSet={handleDatesSet}
            />
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      fcFirstDay,
      defaultDurationMins,
      viewOptions,
      nowIndicatorContent,
      dayHeaderContent,
      dayCellContent,
      renderEvent,
      blockClassNames,
      handleEventDidMount,
      selectAllow,
      eventAllow,
      onSelect,
      onDateClick,
      onReceive,
      onDrop,
      onResize,
      onFcDragStart,
      onDragStop,
      onFcResizeStart,
      onFcResizeStop,
      onClick,
      onEventHover,
      onEventUnhover,
      handleDatesSet,
    ],
  );

  // The bar lives in the Planner's slot when there is one (D-208).
  const inBar = (node: ReactNode) => (barSlot ? createPortal(node, barSlot) : node);

  return (
    // Transparent so the single .atmosphere canvas (laid down by AppShellInner)
    // reads continuously across the spine, the rail, and the calendar grid —
    // the grid IS the paper. A solid surface here is the frost seam that made
    // the calendar a boxed widget with a gap around it.
    // `data-calendar-pane`: a press in here hands the keyboard to the grid — the
    // rail drops its cursor (LeftRail) so ⌫ in a block's menu can't also trash
    // the row the rail was pointing at.
    // `data-plan-pick`: Other times is asking for a time (D-216, D-225), so a
    // click anywhere on the grid — on a block too — is that time, not an open.
    <div
      ref={paneRef}
      data-calendar-pane=""
      data-plan-dim={plan?.dimCalendar ? "" : undefined}
      data-plan-pick={plan?.onPickTime ? "" : undefined}
      data-fade-past={fadePast ? "" : undefined}
      className="relative flex h-full min-w-0 flex-1 flex-col">
      {/* A write that failed is wrong, not now: --danger, never the ember. */}
      {createError && (
        <div role="alert" className="sched-error">
          <Icon name="info" size={14} />
          <span className="min-w-0 flex-1 break-words">{createError}</span>
          <IconButton label="Dismiss" size="xs" icon={<Icon name="close" size={12} />} onClick={() => setCreateError(null)} />
        </div>
      )}

      {recurrencePrompt && (
        <RecurrenceDialog
          onConfirm={recurrencePrompt.onConfirm}
          onCancel={() => setRecurrencePrompt(null)}
        />
      )}

      {eventMenu && (() => {
        const ev = eventMenu.event;
        const hiddenNow = isHidden(ev);
        const series = Boolean(eventSeriesKey(ev));
        const account = accountById.get(ev.account_id);
        const writable = isWritableCalendar(account, ev.calendar_id) && !isPendingEventCreate(ev.id);
        const moveGroups = writable ? writableCalendarTargets(accounts, ev.calendar_id, settings?.hidden_calendar_ids) : [];
        const moveCount = moveGroups.reduce((n, g) => n + g.calendars.length, 0);
        const requestDelete = (scope: RecurrenceScope) => {
          if (eventMenuHasInvitees) setEventDeleteConfirm(scope);
          else deleteEventNow(ev, scope);
        };
        const { top, left } = eventMenuPos;
        const scopeOnly = eventMenu.intent === "delete" && series && !eventDeleteConfirm;
        eventDeleteKeysRef.current = eventDeleteConfirm
          ? { confirm: () => deleteEventNow(ev, eventDeleteConfirm) }
          : scopeOnly
            ? { confirm: () => requestDelete(DELETE_SCOPES[eventDeleteLit]), pick: true }
            : {};
        if (scopeOnly) {
          return (
            <div
              ref={eventMenuRef}
              data-nested-surface=""
              role="menu"
              aria-label={`Delete ${ev.title || "event"}`}
              className="k-pop"
              style={{ top, left, minWidth: 220, ["--pop-origin" as string]: "top left" }}
            >
              <div className="k-mlabel truncate">Delete {ev.title || "event"}</div>
              <EventMenuItem lit={eventDeleteLit === 0} onClick={() => requestDelete("THIS")}>
                This event
              </EventMenuItem>
              <EventMenuItem lit={eventDeleteLit === 1} onClick={() => requestDelete("FOLLOWING")}>
                This and following events
              </EventMenuItem>
              <EventMenuItem lit={eventDeleteLit === 2} onClick={() => requestDelete("ALL")}>
                All events in series
              </EventMenuItem>
            </div>
          );
        }
        return (
          <div
            ref={eventMenuRef}
            data-nested-surface=""
            role="menu"
            aria-label={ev.title || "Event"}
            className="k-pop"
            style={{ top, left, width: 240, ["--pop-origin" as string]: "top left" }}
          >
            <div className="k-mlabel truncate">{ev.title || "Event"}</div>
            {/* Open leads, as it does on a task's and a slot's menu. */}
            <EventMenuItem onClick={() => {
              const el = eventMenu.el;
              setEventMenu(null);
              onOpenEvent(ev, el.getBoundingClientRect(), el);
            }}>
              Open
            </EventMenuItem>
            <MenuSeparator />
            {hiddenNow ? (
              <EventMenuItem onClick={() => showEvent(ev)}>Show event</EventMenuItem>
            ) : series ? (
              <>
                <EventMenuItem onClick={() => hideEvent(ev, "THIS")}>Hide this event</EventMenuItem>
                <EventMenuItem onClick={() => hideEvent(ev, "ALL")}>Hide all events in series</EventMenuItem>
              </>
            ) : (
              <EventMenuItem onClick={() => hideEvent(ev, "THIS")}>Hide event</EventMenuItem>
            )}
            {/* Move to another calendar / account */}
            {writable && moveCount > 1 && (
              <>
                <MenuSeparator />
                {eventMoveConfirm ? (
                  <div className="sched-confirm">
                    <p>
                      Move a copy to <b>{eventMoveConfirm.name}</b>?
                    </p>
                    <p className="sched-confirm-sub">Repeats and guests won't carry over.</p>
                    <div className="sched-confirm-acts">
                      <Button
                        kind="primary"
                        size="xs"
                        full
                        onClick={() => {
                          eventMutations.moveEventToCalendar({
                            id: ev.id,
                            targetAccountId: eventMoveConfirm.accountId,
                            targetCalendarId: eventMoveConfirm.calendarId,
                          });
                          setEventMenu(null);
                        }}
                      >
                        Move
                      </Button>
                      <Button size="xs" full onClick={() => setEventMoveConfirm(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : eventMoveMode ? (
                  <div className="max-h-[220px] overflow-y-auto">
                    {moveGroups.map((g) => (
                      <div key={g.accountId}>
                        <div className="k-mlabel truncate">
                          {g.accountLabel} · {providerLabel(g.provider)}
                        </div>
                        {g.calendars.map((c) => {
                          const isCurrent = g.accountId === ev.account_id && c.id === ev.calendar_id;
                          return (
                            <EventMenuItem
                              key={c.id}
                              checked={isCurrent}
                              icon={<Dot color={c.color ?? "var(--muted)"} shape="round" />}
                              onClick={() => {
                                if (isCurrent) { setEventMenu(null); return; }
                                const lossy = g.accountId !== ev.account_id && (series || Boolean(ev.self_rsvp));
                                if (lossy) {
                                  setEventMoveConfirm({ accountId: g.accountId, calendarId: c.id, name: c.summary });
                                  return;
                                }
                                eventMutations.moveEventToCalendar({
                                  id: ev.id,
                                  targetAccountId: g.accountId,
                                  targetCalendarId: c.id,
                                });
                                setEventMenu(null);
                              }}
                            >
                              {c.summary}
                            </EventMenuItem>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                ) : (
                  <EventMenuItem submenu onClick={() => setEventMoveMode(true)}>Move to…</EventMenuItem>
                )}
              </>
            )}
            {/* Duplicate — tasks and slots have had it all along; an external
                event was the one thing on this grid you had to retype. Guests
                and recurrence deliberately do NOT carry: a copy that silently
                re-invited eight people would be the app mailing on the user's
                behalf, and a copied series is two series. */}
            {writable && (
              <EventMenuItem onClick={() => {
                setEventMenu(null);
                void duplicateEvent(ev)
                  .then((id) => id && selectBlock(id))
                  .catch(() => toast.error(`Couldn't copy ${ev.title || "the event"}`));
              }}>
                Duplicate
              </EventMenuItem>
            )}
            {account?.provider === "google" && ev.provider_event_id && ev.calendar_id && (
              <EventMenuItem onClick={() => {
                setEventMenu(null);
                window.open(googleEventUrl(ev.provider_event_id, ev.calendar_id), "_blank", "noopener,noreferrer");
              }}>
                Open in Google Calendar
              </EventMenuItem>
            )}
            {onConvertEventToTask && !ev.all_day && (
              <>
                <MenuSeparator />
                <EventMenuItem onClick={() => { setEventMenu(null); onConvertEventToTask(ev); }}>
                  → Task
                </EventMenuItem>
              </>
            )}
            {writable && (
              <>
                <MenuSeparator />
                {eventDeleteConfirm ? (
                  <div className="sched-confirm">
                    <p>
                      {eventMenuCancelNotifies
                        ? series
                          ? `Cancel ${
                            eventDeleteConfirm === "ALL"
                              ? "the whole series"
                              : eventDeleteConfirm === "FOLLOWING"
                                ? "this and following events"
                                : "just this event"
                          } — ${eventMenuOtherGuests.length} ${eventMenuOtherGuests.length === 1 ? "guest is" : "guests are"} told.`
                          : `Cancel for ${eventMenuOtherGuests.length} ${eventMenuOtherGuests.length === 1 ? "guest" : "guests"}?`
                        : `Delete ${
                          eventDeleteConfirm === "ALL"
                            ? "all events in this series"
                            : eventDeleteConfirm === "FOLLOWING"
                              ? "this and following events"
                              : "this event"
                        }?`}
                    </p>
                    {/* The copy has to track what's true. A single occurrence
                        now records an undo (useCalendar's `del`), so saying
                        otherwise would be a lie that costs the user a decision.
                        A whole series still can't be put back from one row, and
                        a guest who has already been mailed stays mailed. */}
                    <p className="sched-confirm-sub">
                      {eventDeleteConfirm !== "THIS"
                        ? "This can't be undone."
                        : eventMenuCancelNotifies
                          ? "Undoable — but the cancellation notice can't be recalled."
                          : "You can undo this."}
                    </p>
                    <div className="sched-confirm-acts" data-stack={eventMenuCancelNotifies && !series ? "" : undefined}>
                      {eventMenuCancelNotifies && !series ? (
                        <>
                          <Button kind="danger-solid" size="xs" full onClick={() => deleteEventNow(ev, eventDeleteConfirm)}>
                            Cancel & notify
                          </Button>
                          <Button size="xs" full onClick={() => deleteEventNow(ev, eventDeleteConfirm, false)}>
                            Cancel quietly
                          </Button>
                          <Button kind="ghost" size="xs" full onClick={() => setEventDeleteConfirm(null)}>
                            Back
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button kind="danger-solid" size="xs" full onClick={() => deleteEventNow(ev, eventDeleteConfirm)}>
                            {eventMenuCancelNotifies ? "Cancel & notify" : "Delete"}
                          </Button>
                          <Button size="xs" full onClick={() => setEventDeleteConfirm(null)}>
                            Back
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ) : series ? (
                  <>
                    <EventMenuItem danger onClick={() => requestDelete("THIS")}>
                      Delete this event
                    </EventMenuItem>
                    <EventMenuItem danger onClick={() => requestDelete("ALL")}>
                      Delete all events in series
                    </EventMenuItem>
                  </>
                ) : (
                  <EventMenuItem danger onClick={() => requestDelete("THIS")}>
                    Delete event
                  </EventMenuItem>
                )}
              </>
            )}
          </div>
        );
      })()}

      {taskMenu && (
        <TaskActionsMenu
          task={taskMenu.task}
          x={taskMenu.x}
          y={taskMenu.y}
          startInDelete={taskMenu.startInDelete}
          mutations={mutations}
          onClose={closeTaskMenu}
          onOpen={() => {
            const { el, task } = taskMenu;
            setTaskMenu(null);
            onOpenTask(task, el.getBoundingClientRect(), el);
          }}
          // The block's own check: painted this frame, and a future occurrence
          // of a series redirects to today's (resolveCompleteTarget).
          onToggleDone={() => toggleCalendarTaskDone(taskMenu.task, taskMenu.el)}
          // Inside a lit selection the menu speaks for all of it (D-248).
          group={menuGroup?.tasks}
          onUnscheduleGroup={menuGroup ? () => unscheduleBlocks(menuGroup.lit) : undefined}
          onDate={() => setTaskRowMenu({ kind: "date", targets: menuGroup?.tasks ?? [taskMenu.task], anchor: taskMenu.el.getBoundingClientRect() })}
          onMove={() => setTaskRowMenu({ kind: "move", targets: menuGroup?.tasks ?? [taskMenu.task], anchor: taskMenu.el.getBoundingClientRect() })}
          // ⌘D's act: the copy, selected.
          onDuplicate={() => selectBlock(duplicateTask(taskMenu.task))}
          // Focus is today's (D-242): the rail narrows to this block.
          onFocus={
            taskMenu.task.do_date === todayISO(now)
              ? { label: "Focus", action: () => focusStore.focus({ kind: "task", taskId: taskMenu.task.id }) }
              : undefined
          }
          onMakeSlot={(() => {
            const lit = litForMenu(`task:${taskMenu.task.id}`);
            return lit ? () => makeSlotFrom(lit) : undefined;
          })()}
          onToEvent={
            onConvertTaskToEvent && taskMenu.task.start_time
              ? {
                  label: createTargets.choosable ? "→ Event…" : "→ Event",
                  action: () => {
                    const { task, x, y } = taskMenu;
                    setTaskMenu(null);
                    if (createTargets.choosable) setTaskEventPick({ x, y, task });
                    else onConvertTaskToEvent(task);
                  },
                }
              : undefined
          }
        />
      )}
      {taskRowMenu?.kind === "date" && (
        <TaskDateMenu anchor={taskRowMenu.anchor} targets={taskRowMenu.targets} mutations={mutations} onClose={closeTaskRowMenu} />
      )}
      {taskRowMenu?.kind === "move" && (
        <TaskMoveMenu anchor={taskRowMenu.anchor} targets={taskRowMenu.targets} mutations={mutations} onClose={closeTaskRowMenu} />
      )}
      {taskEventPick && onConvertTaskToEvent && (
        <div
          ref={taskEventPickRef}
          data-nested-surface=""
          className="k-pop"
          style={{
            top: fixedCssPx(Math.min(taskEventPick.y, window.innerHeight - 300)),
            left: fixedCssPx(Math.min(taskEventPick.x, window.innerWidth - 210)),
            width: 240,
            ["--pop-origin" as string]: "top left",
          }}
        >
          <div className="k-mlabel">Event on</div>
          <CalendarTargetList
            variant="menu"
            label="Convert to an event on"
            groups={createTargets.groups}
            value={null}
            defaultTarget={createTargets.defaultTarget}
            onPick={(target) => {
              const { task } = taskEventPick;
              setTaskEventPick(null);
              onConvertTaskToEvent(task, target);
            }}
          />
        </div>
      )}

      {renaming && (
        <BlockRenameField
          key={renaming.block.id}
          rect={renaming.rect}
          locate={() => blockEl(renaming.block.id)?.getBoundingClientRect() ?? null}
          initial={renaming.title}
          onDone={(title) => commitRename(renaming.block, title)}
        />
      )}

      {slotMenu && (() => {
        const slot = slotMenu.slot;
        const childCount = slotTasks[slot.id]?.length ?? 0;
        const recurring = Boolean(slot.recurrence_id);
        const { top, left } = slotMenuPos;
        return (
          <div
            ref={slotMenuRef}
            data-nested-surface=""
            role="menu"
            aria-label={slotTitle(slot)}
            className="k-pop"
            style={{ top, left, width: 240, ["--pop-origin" as string]: "top left" }}
          >
            <div className="k-mlabel truncate">{slotTitle(slot)}</div>
            {!slotDeleteStep ? (
              <>
            <EventMenuItem onClick={() => {
              const el = slotMenu.el;
              const rect = el.getBoundingClientRect();
              setSlotMenu(null);
              onOpenSlot(slot, rect, el);
            }}>
              Open
            </EventMenuItem>
            {/* Focus is today's (D-242): the rail narrows to this slot's work. */}
            {slot.do_date === todayISO(now) && childCount > 0 && (
              <EventMenuItem onClick={() => {
                setSlotMenu(null);
                focusStore.focus({ kind: "slot", slotId: slot.id });
              }}>
                Focus
              </EventMenuItem>
            )}
            {(() => {
              const lit = litForMenu(`slot:${slot.id}`);
              return lit ? (
                <EventMenuItem shortcut={["⌘", "G"]} onClick={() => {
                  setSlotMenu(null);
                  makeSlotFrom(lit);
                }}>
                  Make one slot
                </EventMenuItem>
              ) : null;
            })()}
            <EventMenuItem onClick={() => {
              setSlotMenu(null);
              selectBlock(duplicateSlot(slot));
            }}>
              Duplicate
            </EventMenuItem>
            {/* Unschedule (D-248) — ONE item for every slot. Alone, project time
                opens the card (just this block · the project to next week · off
                the week), because deleting the block used to leave the project
                on the week and its work stranded. Inside a selection it is the
                plain act over all of it — the project-wide choices are one
                project's, never a group's. */}
            {(() => {
              const lit = litForMenu(`slot:${slot.id}`);
              const n = lit ? lit.filter((b) => b.kind !== "event").length : 1;
              const asks = !lit && Boolean(slot.project_id);
              return (
                <EventMenuItem shortcut={asks ? undefined : ["U"]} onClick={() => {
                  setSlotMenu(null);
                  if (asks) {
                    setDeferOffer({ x: slotMenu.x, y: slotMenu.y, slot });
                    return;
                  }
                  const own = blockById(`slot:${slot.id}`);
                  unscheduleBlocks(lit ?? (own ? [own] : []));
                }}>
                  {n > 1 ? `Unschedule ${n}` : asks ? "Unschedule…" : "Unschedule"}
                </EventMenuItem>
              );
            })()}
            <MenuSeparator />
            <EventMenuItem danger onClick={() => {
              // A plain, empty, non-recurring slot deletes outright (the toast
              // undoes it). Anything with tasks inside or a repeat asks, here.
              if (!recurring && childCount === 0) {
                setSlotMenu(null);
                slotMutations.removeSlot(slot);
                return;
              }
              setSlotDeleteStep({ alsoTasks: false });
            }}>
              {!recurring && childCount === 0 ? "Delete slot" : "Delete slot…"}
            </EventMenuItem>
              </>
            ) : (
              <>
            {(() => {
              const recurrence = recurring ? recurrenceRows.find((r) => r.id === slot.recurrence_id) ?? null : null;
              const repeats = Boolean(recurrence);
              const kids = slotTasks[slot.id] ?? [];
              const run = (scope: "simple" | "this" | "following" | "series") => {
                setSlotMenu(null);
                deleteSlotScoped(
                  { slotMutations, recurrenceMutations, taskMutations: mutations },
                  slot, recurrence, kids, scope, childCount > 0 && slotDeleteStep!.alsoTasks,
                );
              };
              const scopes: { scope: "simple" | "this" | "following" | "series"; label: string }[] = repeats
                ? [
                    { scope: "this", label: "This occurrence" },
                    { scope: "following", label: "This & following" },
                    { scope: "series", label: "Whole series" },
                  ]
                : [{ scope: "simple", label: "Delete slot" }];
              return (
                <>
                  {childCount > 0 && (
                    <>
                      <EventMenuItem checked={slotDeleteStep!.alsoTasks} onClick={() => setSlotDeleteStep({ alsoTasks: !slotDeleteStep!.alsoTasks })}>
                        Also delete {childCount} task{childCount === 1 ? "" : "s"} inside
                      </EventMenuItem>
                      <MenuSeparator />
                    </>
                  )}
                  <div className="k-mlabel truncate">
                    {childCount > 0 && !slotDeleteStep!.alsoTasks
                      ? `Tasks stay on ${format(new Date(slot.do_date + "T12:00:00"), "MMM d")}`
                      : "Delete"}
                  </div>
                  {scopes.map((sc) => (
                    <EventMenuItem key={sc.scope} danger onClick={() => run(sc.scope)}>
                      {sc.label}
                    </EventMenuItem>
                  ))}
                  <MenuSeparator />
                  <EventMenuItem onClick={() => setSlotDeleteStep(null)}>Back</EventMenuItem>
                </>
              );
            })()}
              </>
            )}
          </div>
        );
      })()}

      {deferOffer && (
        <DeferCard slot={deferOffer.slot} point={deferOffer} onClose={closeDeferOffer} />
      )}

      {/* ── the reconcile card ───────────────────────────────────────────────
          A project's sitting is placed, and some of its work already had a time
          elsewhere this week. It says WHERE that work is — a count alone would
          make "move them in" a decision you can't check — and moves nothing
          until you press. One press, one undo. */}
      {gatherOffer && (() => {
        const { point, slot, name, tasks: waiting } = gatherOffer;
        const left = fixedCssPx(Math.min(point.x + 12, window.innerWidth - 280));
        const top = fixedCssPx(Math.min(point.y + 12, window.innerHeight - 190));
        const when = (t: Task) => {
          const iso = t.start_time;
          if (!iso) return "in a sitting";
          const d = new Date(iso);
          const h = d.getHours();
          const m = d.getMinutes();
          const hh = ((h + 11) % 12) + 1;
          return `${format(d, "EEE")} ${m === 0 ? hh : `${hh}:${String(m).padStart(2, "0")}`}${h >= 12 ? "pm" : "am"}`;
        };
        return (
          <div
            ref={gatherOfferRef}
            data-nested-surface=""
            // Opaque, like every other menu on this pane: it sits ON the block it
            // just made, and a translucent card over a tinted sitting is two
            // things you have to read through each other.
            className="k-pop sched-offer"
            style={{ top, left, width: 280, ["--pop-origin" as string]: "top left" }}
          >
            <div className="sched-offer-name">{name}</div>
            <p className="sched-offer-say">
              {waiting.length} piece{waiting.length === 1 ? "" : "s"} already{" "}
              {waiting.length === 1 ? "has" : "have"} a time this week.
            </p>
            <div className="sched-offer-list">
              {waiting.slice(0, 3).map((t) => (
                <div key={t.id} className="sched-offer-row">
                  <span className="sched-offer-when">{when(t)}</span>
                  <span className="sched-offer-title" title={t.title}>
                    {t.title}
                  </span>
                </div>
              ))}
              {waiting.length > 3 && <div className="sched-offer-more">+{waiting.length - 3} more</div>}
            </div>
            <div className="sched-confirm-acts">
              <Button
                kind="primary"
                size="xs"
                onClick={() => {
                  slotMutations.gatherIntoSlot(slot, waiting, slotTasks[slot.id] ?? []);
                  setGatherOffer(null);
                }}
                title="Move them out of their own blocks and into this sitting"
              >
                Move them in
              </Button>
              <Button kind="ghost" size="xs" onClick={() => setGatherOffer(null)}>
                Leave them
              </Button>
            </div>
          </div>
        );
      })()}

      {draft && (
        <DraftComposer
          start={draft.start}
          end={draft.end}
          point={draft.point}
          initialKind={draft.kind}
          allDay={draft.allDay}
          googleAvailable={canCreateEvents}
          domains={domains}
          meetPreference={settings?.auto_add_meet}
          onCreate={handleCreate}
          onCancel={() => {
            setDraft(null);
            calRef.current?.getApi().unselect();
          }}
          onNudge={
            draft.allDay
              ? undefined
              : (edge, minutes) =>
                  setDraft((d) => {
                    if (!d) return d;
                    const how: BlockShift =
                      edge === "end" ? (minutes < 0 ? "shorter" : "longer") : minutes < 0 ? "earlier" : "later";
                    const next = shiftSpan({ start: d.start, end: d.end }, how);
                    return next ? { ...d, ...next } : d;
                  })
          }
        />
      )}

      {/* ── The one bar (D-190) — breadcrumb (the span on screen) · travel ·
            the view · tools. The span is the crumb's last word for every view,
            so the pane never repeats it (the Year's numeral too, D-129). */}
      {inBar(
      <PageBar
        icon={<Icon name="calendar" size={16} />}
        trail={["Schedule", view === "board" ? "Spread" : isYear ? String(yearCursor) : monthTitle]}
        tabs={onViewChange && <Tabs label="Calendar view" value={view as CalView} onChange={onViewChange} tabs={CAL_VIEWS} />}
        actions={
          <>
            {/* Only while you're away from home (the phone hides it too). */}
            <TimeZoneChip now={now} hideAtHome />
            {/* Where you stand when you wonder "when could we meet?" — the
                same capture door, opened on Event → Let them pick (D-261). */}
            {onShareTimes && (
              <Button icon={<Icon name="calendar" size={14} />} onClick={onShareTimes} title="Send someone a few times to pick from">
                Share times
              </Button>
            )}
            {memory && rhythmOn && view !== "board" && !isYear && (
              <Button
                ref={rhythmBtnRef}
                active={rhythmOn}
                aria-pressed={rhythmOn}
                onClick={() => {
                  const next = !rhythmOn;
                  setRhythmOn(next);
                  setRhythmOpen(next);
                  if (!next) setRhythmHot(null);
                }}
                title="Take your hours and the habits Nuvo noticed off this week"
              >
                Rhythm
              </Button>
            )}
            {view !== "board" && (
              <>
                <IconButton label="Previous" shortcut="⌘←" icon={<Icon name="chevron-left" size={14} />} onClick={() => pageBy(-1)} />
                <Button shed onClick={pageToday} title="Go to today (⌘T)">
                  Today
                </Button>
                <IconButton label="Next" shortcut="⌘→" icon={<Icon name="chevron-right" size={14} />} onClick={() => pageBy(1)} />
              </>
            )}
            <IconButton
              ref={utilsBtn}
              label="More calendar tools"
              icon={<Icon name="more" size={14} />}
              aria-haspopup="menu"
              aria-expanded={utilsOpen}
              onClick={() => setUtilsOpen((o) => !o)}
            />
            <Menu anchor={utilsBtn.current} open={utilsOpen} onClose={() => setUtilsOpen(false)} placement="bottom-end" label="Calendar tools">
              {onOpenUpkeep && (
                <MenuItem icon={<Icon name="repeat" size={14} />} onSelect={onOpenUpkeep}>
                  Recurring upkeep
                </MenuItem>
              )}
              {onRefreshCalendars && (
                <MenuItem
                  icon={<Icon name="refresh" size={14} className={refreshingCalendars ? "animate-spin" : undefined} />}
                  disabled={refreshingCalendars}
                  hint="⇧ full"
                  onSelect={(e) => {
                    if (e.shiftKey && onFullRefreshCalendars) onFullRefreshCalendars();
                    else onRefreshCalendars();
                  }}
                >
                  Refresh calendars
                </MenuItem>
              )}
              {hiddenKeys.size > 0 && (
                <MenuItem icon={<Icon name={showHidden ? "eye" : "eye-off"} size={14} />} onSelect={() => setShowHidden((v) => !v)}>
                  {showHidden ? `Hide ${hiddenKeys.size} again` : `Show ${hiddenKeys.size} hidden`}
                </MenuItem>
              )}
            </Menu>
          </>
        }
      />,
      )}

      {/* ── The Week Board — "which day" altitude, a toggle away from the grid ── */}
      {view === "board" && (
        <WeekBoard
          now={now}
          settings={settings}
          taskAccent={taskAccent}
          mutations={mutations}
          onOpenTask={onOpenTask}
          resolveDropTask={resolveDropTask}
        />
      )}

      {/* ── The grid stack ────────────────────────────────────────────────
            The Year and FullCalendar share one relative box and are BOTH
            absolutely positioned inside it, both always at the pane's real
            size. That is what makes switching between them free:

            · Neither is unmounted, so neither is rebuilt. FullCalendar cost
              **111ms of blocking main thread** to construct, and the Year costs
              ~150ms to mount 365 cells — paid once each, not per click.
            · Neither ever loses its box. `display:none` measures as zero, so a
              revealed FullCalendar had to re-measure its whole grid before it
              could be drawn; `invisible` over a stable `inset-0` keeps the
              geometry it already had, and the reveal is a paint.

            The Year mounts LAZILY and then stays (`yearEverOpened`) — always
            mounting it would move its cost onto app boot, which is the one
            place nobody is waiting for a year.

            The Spread (`board`) is a different animal: it replaces the pane
            rather than sharing it, so the whole stack stands down for it. */}
      <div className={`relative min-h-0 flex-1 ${view === "board" ? "hidden" : ""}`}>
        {yearEverOpened && (
          <div
            className={`absolute inset-0 flex flex-col ${view === "year" ? "" : "invisible pointer-events-none"}`}
            aria-hidden={view !== "year"}
          >
            <CalendarYear
              year={yearCursor}
              now={yearNow}
              weekStartsOn={firstDayOfWeek(settings)}
              onPickDay={pickYearDay}
              onPickMonth={pickYearMonth}
            />
          </div>
        )}

        {/* FullCalendar — the other half of the stack. See the box above. */}
        <div
          ref={wrapRef}
          className={`nuvo-cal-host absolute inset-0 ${isFcView(view) ? "" : "invisible pointer-events-none"}`}
          aria-hidden={!isFcView(view)}
        style={
          {
            "--nuvo-hour": `${pxPerHour}px`,
            // Counter document CSS zoom so FC's getBoundingClientRect ↔ pageX
            // math agrees (otherwise select/create/drag land on the wrong slot).
            // Nested zoom keeps the host filling the pane visually — see
            // docs in useUiScale / index.css `.fc-event-dragging`.
            zoom: uiScale === 1 ? undefined : 1 / uiScale,
          } as React.CSSProperties
        }
      >
        {calendarElement}
        </div>
      </div>

      {memory && <Popover
        anchor={rhythmBtnRef.current}
        open={rhythmOn && rhythmOpen}
        onClose={() => {
          setRhythmOpen(false);
          setRhythmHot(null);
        }}
        placement="bottom-end"
        label="Rhythm"
      >
        <RhythmList
          memory={memory}
          onHot={setRhythmHot}
          onOpenMemory={
            onOpenMemory
              ? () => {
                  setRhythmOpen(false);
                  onOpenMemory();
                }
              : undefined
          }
        />
      </Popover>}
      {wxPopover && (
        <WeatherPopover
          day={wxPopover.day}
          city={weatherData?.city}
          anchor={wxPopover.anchor}
          onClose={() => setWxPopover(null)}
        />
      )}
    </div>
  );
}

export default memo(CalendarPane, skipWhenAsleep);

/** A block let go over the rail leaves the calendar for its resting place.
 *  Say which, with an undo — the same courtesy a drop on a rail tab gets
 *  (D-063a). Project work rests in its project, never the Inbox. */
function backHomeUndo(task: Task) {
  const where = task.project_id ? "Back to its project" : "Back to Inbox";
  return { undo: "toast" as const, label: `${where} — ${task.title}` };
}

/** The toolbar's one line about the span on screen — the phone's hero in the
 *  same words: `Oct 12 – 18` (`Sep 28 – Oct 4` across months), `Thu, Oct 15`,
 *  `October 2026`. */
function rangeTitleFor(type: string, start: Date, endExclusive: Date, fcTitle: string): string {
  if (type === "timeGridDay") return format(start, "EEE, MMM d");
  if (type === "timeGridWeek") {
    const end = addDays(endExclusive, -1);
    return `${format(start, "MMM d")} – ${format(end, format(start, "MMM") === format(end, "MMM") ? "d" : "MMM d")}`;
  }
  return fcTitle;
}

function minutesToDuration(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** One row in a calendar menu — the kit's menu item (`.k-mi`, D-190), drawn
 *  here rather than as `<MenuItem>` because these menus keep their own keys
 *  (the delete step's ↑↓ ↵ walk) and their own on-screen clamp. `lit` = the
 *  keyboard's choice; `danger` is the kit's red, `--danger`, never `--signal`. */
function EventMenuItem({
  children,
  onClick,
  danger = false,
  lit = false,
  checked,
  icon,
  shortcut,
  submenu,
}: {
  children: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
  lit?: boolean;
  /** a choice that is the current one: the kit's trailing check */
  checked?: boolean;
  icon?: React.ReactNode;
  shortcut?: readonly string[];
  /** opens a step in place — the kit's › */
  submenu?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      data-danger={danger || undefined}
      className="k-mi"
      style={lit ? { background: "var(--hover)" } : undefined}
    >
      {icon}
      <span className="k-mi-label">{children}</span>
      {shortcut ? <Kbd keys={shortcut} /> : null}
      {checked ? <Icon name="check" size={14} className="k-mi-check" /> : null}
      {submenu ? <Icon name="chevron-right" size={12} style={{ color: "var(--faint)" }} /> : null}
    </button>
  );
}

/**
 * ⌘E on a block: its title, edited where it's drawn (D-158) — the rail's rename
 * in place, on the grid. ↵ or a click away keeps it, Esc puts it back. A plain
 * text input, so dictation works (low-data-entry).
 */
function BlockRenameField({
  rect: at,
  locate,
  initial,
  onDone,
}: {
  rect: DOMRect;
  /** Where the block is now — the field rides it when the grid scrolls. */
  locate: () => DOMRect | null;
  initial: string;
  onDone: (title: string | null) => void;
}) {
  const [value, setValue] = useState(initial);
  const [rect, setRect] = useState(at);
  const locateRef = useRef(locate);
  locateRef.current = locate;
  useEffect(() => {
    const follow = () => {
      const next = locateRef.current();
      if (next) setRect(next);
    };
    document.addEventListener("scroll", follow, { capture: true, passive: true });
    window.addEventListener("resize", follow);
    return () => {
      document.removeEventListener("scroll", follow, { capture: true });
      window.removeEventListener("resize", follow);
    };
  }, []);
  const done = useRef(false);
  const finish = (title: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(title);
  };
  const width = Math.max(rect.width, 200);
  const left = Math.min(rect.left, window.innerWidth - width - 8);
  // The kit's field (`.k-field`, focused), floating on the block it renames.
  return (
    <div
      data-nested-surface=""
      className="k-field"
      data-size="sm"
      style={{
        position: "fixed",
        zIndex: 70,
        top: fixedCssPx(Math.max(8, rect.top - 2)),
        left: fixedCssPx(Math.max(8, left)),
        width: fixedCssPx(width),
        boxShadow: "0 0 0 3px var(--accent-wash), var(--sh-pop)",
      }}
    >
      <input
        autoFocus
        aria-label="Rename"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            finish(value);
          } else if (e.key === "Escape") {
            // Only the field: the block stays selected under it.
            e.preventDefault();
            e.nativeEvent.stopImmediatePropagation();
            finish(null);
          }
        }}
        onBlur={() => finish(value)}
        style={{ fontWeight: 550 }}
      />
    </div>
  );
}
