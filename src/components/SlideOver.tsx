import { agentName, useHandoffAgents, useTaskHandoffs } from "../hooks/useHandoff";
import { cancelNotifiesGuests } from "../lib/eventActs";
import { applySlotRepeat, deleteSlotScoped } from "../lib/taskActs";
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { GuestsInput } from "./GuestsInput";
import { Icon } from "./Icon";
import ReactMarkdown from "react-markdown";
import { createPortal } from "react-dom";
import { Draggable } from "@fullcalendar/interaction";
import { format } from "date-fns";
import type { AttendeeStatus, CalendarAccount, ExternalEvent, GoogleAttendee, Label, Recurrence, RecurrenceScope, Slot, Task } from "../lib/types";
import { DEFAULT_DURATION_MINUTES, DURATION_PRESETS, restingStatus, ruleOf } from "../lib/types";
import { CALENDAR_OFFLINE_NOTE, providerLabel, writableCalendarTargets, type CreateTarget, type MoveTargetGroup } from "../lib/calendarWrite";
import { CalendarTargetList, useCreateTargets } from "./calendar/EventCalendarPicker";
import { conferenceName, joinUrl } from "../../supabase/functions/_shared/conferencing.ts";
import type { useTaskMutations } from "../hooks/useTasks";
import type { useExternalEventMutations } from "../hooks/useCalendar";
import type { useSlotMutations } from "../hooks/useSlots";
import type { useRecurrenceMutations, SeriesTemplate } from "../hooks/useRecurrence";
import { useEventDetails, useEventSeriesRule, useHiddenEvents } from "../hooks/useCalendar";
import { eventKey, eventSeriesKey, isExternalEventRecurring } from "../lib/now";
import ReminderSelect from "./ReminderSelect";
import TaskNotes from "./TaskNotes";
import TaskSteps from "./TaskSteps";
import { plainTextFromHtml } from "../lib/text";
import { DescriptionHtml } from "../lib/descriptionHtml";
import { useQueryClient } from "@tanstack/react-query";
import { invalidateWhenSafe } from "../lib/sync";
import { useVertical } from "../hooks/useVertical";
import { useSettings } from "../hooks/useSettings";
import { domainById, initiativeById, isProjectComplete, projectById, taskDomainId, taskInitiativeId } from "../lib/vertical";
import { allDayInclusiveEnd, allDayRangeFromStart, defaultTimedRange, eventStartDay, fmtDuration, parseDateISO, sameClockOn, toDateISO, todayISO } from "../lib/dates";
import { at, moveStartTo, setEndTo, span } from "./mobile/dayPlan";
import { useWeekCommitAct } from "./tasks/TaskActionsMenu";
import { deriveSlotTitle } from "../lib/slots";
import { DomainPicker } from "./floors/parts";
import { rulesEqual, describeRule, eventRRule, readEventRRule, type RecurrenceRule } from "../lib/recurrence";
import {
  INSPECTOR_W,
  PopDate,
  POP_INPUT_CLS,
  PopBody,
  PopFootAct,
  PopFooter,
  PopGlyph,
  PopGrow,
  PopMast,
  PopMetaDot,
  PopPick,
  PopPrimary,
  PopRow,
  PopSection,
  PopSegmented,
  PopSkeleton,
  PopStrip,
  inNestedSurface,
} from "./PopoverParts";
import { Button, Checkbox, Chip, ChipButton, Dot, Kbd, Picker, Switch } from "./kit";
import { useQueuedHead } from "../hooks/useStandingQueue";
import { isStandingSlot } from "../lib/standingSlots";
import { AltitudeIcon } from "./icons";
import { ASSISTANT_NAME } from "../lib/assistant";
import { supabase } from "../lib/supabase";
import { toast } from "sonner";
import { markCalendarClickHandled } from "../lib/calendarDismissGuard";
import { anchoredTop } from "../lib/anchoredTop";
import { SlotDeferPanel } from "./floors/DeferPanel";
import { RecurrenceDeleteButton, RecurrenceScopeDialog, RepeatControl, SlotDeleteButton, useRecurringScope, type SlotDeleteScope } from "./RecurrencePicker";
import type { TaskComposerHandle } from "./tasks/TaskComposer";
import TaskListView from "./tasks/TaskListView";
import DomainSymbol from "./domain/DomainSymbol";
import EventDomainControl from "./domain/EventDomainControl";
import { flushFocus } from "./mobile/Sheet";

/** Minutes after local midnight for an ISO instant (for series templates). */
function localMinutes(iso: string): number {
  const d = new Date(iso);
  return d.getHours() * 60 + d.getMinutes();
}

/**
 * Positions an anchored popover beside its trigger, and keeps it glued there.
 * The trigger's `DOMRect` is only a snapshot from click time — if `anchorEl`
 * (the live trigger element) is given, its position is re-measured on scroll
 * and resize, so the popover follows a calendar block instead of freezing
 * mid-air when the grid scrolls underneath it. `onDismiss` fires if the
 * anchor element is later removed from the DOM (e.g. a view switch).
 */
function useAnchoredPosition({
  anchorEl,
  anchorRect,
  popRef,
  width,
  gap,
  disabled,
  onDismiss,
  align = "center",
  holdHeight,
}: {
  anchorEl: HTMLElement | null | undefined;
  anchorRect: DOMRect;
  popRef: React.RefObject<HTMLDivElement>;
  width: number;
  gap: number;
  disabled?: boolean;
  onDismiss?: () => void;
  /** "center" aligns the popover to the anchor's middle; "top" hugs its top. */
  align?: "center" | "top";
  /** Keep using the last measured height when deciding how far to lift the
   *  popover off the viewport bottom. Set while a panel that can outgrow the
   *  popover is open (the slot's task slide-out) so its extra height scrolls
   *  inside the card instead of sliding the whole card upward. */
  holdHeight?: boolean;
}) {
  const [state, setState] = useState(() => ({
    top: anchorRect.top,
    left: anchorRect.right + gap,
    side: "right" as "right" | "left",
    anchorTop: anchorRect.top,
    anchorHeight: anchorRect.height,
    /** Room left between `top` and the viewport bottom. */
    maxHeight: 0,
    viewportWidth: typeof window === "undefined" ? 0 : window.innerWidth,
  }));

  const frozenRef = useRef<{
    el: HTMLElement | null;
    rect: DOMRect;
    vw: number;
    width: number;
    left: number;
    side: "right" | "left";
    /** Where the card was put for this anchor, and where the anchor was then —
     *  the pair that lets a later placement FOLLOW the anchor without ever
     *  re-deriving the card's position from its own (changing) height. */
    top: number;
    anchorTop: number;
  } | null>(null);
  const heldHeightRef = useRef(0);

  const place = useCallback(() => {
    if (anchorEl && !anchorEl.isConnected) {
      onDismiss?.();
      return;
    }
    const rect = anchorEl ? anchorEl.getBoundingClientRect() : anchorRect;
    const pop = popRef.current;
    if (!pop) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const h = pop.offsetHeight;
    // Horizontal placement is decided ONCE per (anchor, viewport) and then held.
    // The anchor is a live calendar block whose *width* changes underneath us:
    // CalendarPane expands the clicked block to the full column (`.evt-focused`)
    // and drops that the moment you press anywhere that isn't a block — including
    // a task row inside this very popover. Re-deriving `left` from each fresh
    // measurement made the popover chase that ~280px reflow sideways every time
    // you opened a task. Vertical still tracks live, so the popover keeps
    // following its block when the grid scrolls.
    const frozen = frozenRef.current;
    const sameAnchor =
      frozen && frozen.el === (anchorEl ?? null) && (anchorEl ? true : frozen.rect === anchorRect);
    let left: number;
    let side: "right" | "left";
    if (sameAnchor && frozen.vw === vw && frozen.width === width) {
      ({ left, side } = frozen);
    } else {
      left = rect.right + gap;
      side = "right";
      if (left + width > vw - 8) {
        left = rect.left - gap - width;
        side = "left";
      }
      left = Math.max(8, left);
    }
    // Vertical DOES track the anchor live (the popover has to follow its block
    // when the time grid scrolls), but the height it budgets for itself is held
    // while `holdHeight` is set — otherwise the slide-out's taller content
    // re-runs the "lift it off the bottom edge" clamp and walks the whole card
    // up the screen as it opens.
    if (!holdHeight || !heldHeightRef.current) heldHeightRef.current = h;
    const budget = heldHeightRef.current;
    // Centre on the anchor ONCE, when this anchor is first placed. After that the
    // card follows the anchor's own movement (scrolling the grid) and is only
    // ever nudged to stay on screen. Re-centring on every placement meant every
    // height change re-derived the position — so a detail popover visibly jumped
    // the moment its async details landed and the card grew. A card that has
    // been put somewhere stays there; growth extends it downward.
    const top = anchoredTop({
      align,
      anchorTop: rect.top,
      anchorHeight: rect.height,
      height: budget,
      viewportHeight: vh,
      previous: sameAnchor && frozen ? { top: frozen.top, anchorTop: frozen.anchorTop } : undefined,
    });
    frozenRef.current = {
      el: anchorEl ?? null,
      rect: anchorRect,
      vw,
      width,
      left,
      side,
      top,
      anchorTop: rect.top,
    };
    setState((prev) =>
      prev.top === top &&
      prev.left === left &&
      prev.side === side &&
      prev.anchorTop === rect.top &&
      prev.anchorHeight === rect.height &&
      prev.maxHeight === vh - top - 8 &&
      prev.viewportWidth === vw
        ? prev
        : {
            top,
            left,
            side,
            anchorTop: rect.top,
            anchorHeight: rect.height,
            maxHeight: vh - top - 8,
            viewportWidth: vw,
          },
    );
  }, [anchorEl, anchorRect, popRef, width, gap, onDismiss, align, holdHeight]);

  useLayoutEffect(() => {
    if (!disabled) place();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled, place]);

  // The card's own height changes under it — details arrive, a guest list fills,
  // a confirm row opens. Re-place on that too, so a card that grew past the
  // bottom edge lifts by exactly the overflow instead of hanging off-screen
  // until the next scroll. With the "placed once, then followed" rule above,
  // a height change that still fits moves the card by nothing at all.
  useEffect(() => {
    if (disabled) return;
    const el = popRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => place());
    ro.observe(el);
    return () => ro.disconnect();
  }, [disabled, place, popRef]);

  useEffect(() => {
    if (disabled) return;
    window.addEventListener("resize", place);
    // Capture phase: scroll events on an inner scrollable ancestor (the
    // calendar's own time-grid scroller) don't bubble to window.
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [disabled, place]);

  return state;
}

export function TaskPopover({
  task,
  anchor,
  anchorEl,
  labels,
  mutations,
  recurrence,
  recurrenceMutations,
  onClose,
  onConvertToEvent,
  onBack,
  backLabel,
  variant = "anchored",
  raised,
}: {
  /** Opened over a record (z-[81]) — float above it. */
  raised?: boolean;
  task: Task;
  anchor: DOMRect;
  /** Live trigger element (e.g. the clicked calendar block) — when given, the
   *  popover follows it on scroll/resize instead of freezing at `anchor`. */
  anchorEl?: HTMLElement | null;
  labels: Label[];
  mutations: ReturnType<typeof useTaskMutations>;
  /** The series this task belongs to (if any) — drives the repeat chip. */
  recurrence: Recurrence | null;
  recurrenceMutations: ReturnType<typeof useRecurrenceMutations>;
  onClose: () => void;
  /** Task → Event, onto the calendar picked in the footer (omitted when there
   *  is only one calendar to offer). */
  onConvertToEvent?: (target?: CreateTarget) => void;
  /** When opened from a slot popover — back returns to the slot (history.back). */
  onBack?: () => void;
  backLabel?: string;
  /** "anchored" (default) floats beside a calendar block with an arrow; "centered"
   *  renders the same card as a scrim-backed modal, summonable from ⌘K on any rung.
   *  "slideout" fills a pane inside SlotPopover — no portal or positioning. */
  variant?: "anchored" | "centered" | "slideout";
}) {
  const centered = variant === "centered";
  const slideout = variant === "slideout";
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes);
  const [preparing, setPreparing] = useState(false);
  const [prepError, setPrepError] = useState<string | null>(null);
  const qc = useQueryClient();
  const { data: vertical } = useVertical();
  const commitToWeek = useWeekCommitAct(mutations);
  const { settings } = useSettings();
  const defaultDurationMins = settings?.default_task_duration_minutes ?? DEFAULT_DURATION_MINUTES;
  const popRef = useRef<HTMLDivElement>(null);

  const pos = useAnchoredPosition({
    anchorEl,
    anchorRect: anchor,
    popRef,
    width: INSPECTOR_W,
    gap: 10,
    disabled: centered || slideout,
    onDismiss: onClose,
  });

  // delegation: the assistant does the pre-work, execution stays yours
  const prepare = async () => {
    setPreparing(true);
    setPrepError(null);
    try {
      const { error } = await supabase.functions.invoke("agent", {
        body: { prepare: { taskId: task.id } },
      });
      if (error) throw error;
      invalidateWhenSafe(qc, "tasks", ["tasks"]);
    } catch (e) {
      setPrepError(e instanceof Error ? e.message : "prepare failed");
    } finally {
      setPreparing(false);
    }
  };
  useEffect(() => {
    setTitle(task.title);
    setNotes(task.notes);
  }, [task.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // the thread up the vertical
  const project = projectById(vertical, task.project_id);
  const initiative = initiativeById(vertical, taskInitiativeId(vertical, task));
  const domain = domainById(vertical, taskDomainId(vertical, task));
  const inWeek = Boolean(task.sprint_id && task.sprint_id === vertical.sprint?.id);

  const setProject = (projectId: string) => {
    const p = projectById(vertical, projectId || null);
    mutations.patchTask(task.id, {
      project_id: p?.id ?? null,
      initiative_id: p?.initiativeId ?? null,
      domain_id: p?.domainId ?? task.domain_id,
      // filing an inbox capture processes it; un-filing a dateless backlog
      // task sends it wherever it now rests — a domain tag alone is not a
      // home, so that's the inbox unless it's on the week (never limbo, D-260)
      ...(task.status === "inbox" && p ? { status: "backlog" as const } : {}),
      ...(!p && task.status === "backlog" && !task.do_date
        ? { status: restingStatus({ ...task, project_id: null, initiative_id: null }) }
        : {}),
    });
  };

  const setDomain = (domainId: string) => {
    mutations.patchTask(task.id, { domain_id: domainId || null });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // The fields save on blur, and closing never blurs them (React stops
        // dispatching while it unmounts; WebKit fires no blur on a removed
        // field) — so Escape in the title dropped what was typed. Commit first.
        if (popRef.current) flushFocus(popRef.current);
        if (onBack) onBack();
        else onClose();
      }
    };
    if (slideout) return;
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onBack, slideout]);

  useEffect(() => {
    if (slideout) return;
    const onDown = (e: MouseEvent) => {
      // Use composedPath() (frozen at dispatch time), not contains(e.target):
      // a row inside the popover can remove itself from the DOM synchronously
      // in its own mousedown handler (e.g. GuestsInput's "add guest" — see
      // GuestsInput.tsx), which would make e.target read as already-detached
      // and falsely look like an outside click by the time this listener runs.
      if (!popRef.current || e.composedPath().includes(popRef.current)) return;
      // A picker or menu the card opened floats in a layer of its own.
      if (inNestedSurface(e)) return;
      // This click dismisses the popover only — mark it so the calendar
      // grid's own click-to-create handling (a separate system reacting to
      // the same physical click) skips opening a second, unwanted draft.
      markCalendarClickHandled();
      // Force any pending blur-to-commit edit (title/notes…) through before the
      // calendar grid's own mousedown handling (which calls preventDefault to
      // support click-drag) can suppress the native blur and drop it silently.
      if (popRef.current.contains(document.activeElement)) {
        (document.activeElement as HTMLElement | null)?.blur();
      }
      onClose();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [onClose, slideout]);

  const commitTitle = () => title.trim() && title !== task.title && mutations.patchTask(task.id, { title: title.trim() });
  const commitNotes = () => notes !== task.notes && mutations.patchTask(task.id, { notes });

  const startHHMM = task.start_time
    ? format(new Date(task.start_time), "HH:mm")
    : "";

  // A new day for a timed task keeps its clock (D-154) — moving the 2pm block
  // to Friday used to turn it into an untimed chip in Friday's anytime row.
  // No day sends it back to where it rests (its home's week, or the Inbox).
  const setDoDate = (value: string) => {
    const moved = value ? sameClockOn(task, value) : null;
    return moved
      ? mutations.block(task, moved, task.duration_minutes ?? undefined)
      : value
      ? mutations.planFor(task, value)
      : task.project_id || task.initiative_id || task.sprint_id
        ? mutations.backToWeek(task)
        : mutations.backToInbox(task);
  };

  const setStart = (hhmm: string) => {
    if (!hhmm) {
      mutations.unblock(task);
      return;
    }
    const dateISO = task.do_date ?? format(new Date(), "yyyy-MM-dd");
    const [y, m, d] = dateISO.split("-").map(Number);
    const [h, min] = hhmm.split(":").map(Number);
    mutations.block(task, new Date(y, m - 1, d, h, min));
  };

  // Set / change / stop the repeat. A dated task converts to a series anchored
  // at its day; an existing series re-rules in place; clearing it stops here on.
  const applyRepeat = (rule: RecurrenceRule | null) => {
    if (!task.do_date) return;
    if (rulesEqual(recurrence ? ruleOf(recurrence) : null, rule)) return;
    const template: SeriesTemplate = {
      title: task.title,
      duration_minutes: task.duration_minutes ?? defaultDurationMins,
      time_of_day_minutes: task.start_time ? localMinutes(task.start_time) : null,
      project_id: task.project_id,
      domain_id: task.domain_id,
      priority: task.priority,
    };
    if (rule && !recurrence) void recurrenceMutations.convertToSeries("task", task, rule, template);
    else if (rule && recurrence) void recurrenceMutations.updateSeries(recurrence, rule, template);
    else if (!rule && recurrence) void recurrenceMutations.stopSeries(recurrence, task.do_date);
  };

  const labelIds = new Set((task.task_labels ?? []).map((tl) => tl.label_id));

  const doDateLabel = (() => {
    if (!task.do_date) return null;
    const t = format(new Date(), "yyyy-MM-dd");
    const tm = format(new Date(Date.now() + 86400000), "yyyy-MM-dd");
    if (task.do_date === t) return "Today";
    if (task.do_date === tm) return "Tomorrow";
    return format(new Date(task.do_date + "T12:00:00"), "EEE MMM d");
  })();

  // Keyword-match domain suggestion when task has no parent
  const suggestedDomain = (() => {
    if (task.domain_id || task.project_id) return null;
    const lower = task.title.toLowerCase();
    const stop = new Set(["the", "and", "for", "to", "a", "an", "of", "in", "on", "at"]);
    const words = lower.split(/\W+/).filter((w) => w.length > 2 && !stop.has(w));
    for (const d of vertical.domains) {
      const n = d.name.toLowerCase();
      if (lower.includes(n) || n.split(/\W+/).filter((w) => w.length > 2).some((w) => words.includes(w)))
        return d;
    }
    for (const p of vertical.projects.filter((p) => !isProjectComplete(p.status))) {
      const n = p.name.toLowerCase();
      if (lower.includes(n) || n.split(/\W+/).filter((w) => w.length > 2).some((w) => words.includes(w)))
        return domainById(vertical, p.domainId) ?? null;
    }
    return null;
  })();

  const dismiss = onBack ?? onClose;

  // Task → Event asks which calendar when there's more than one (D-152).
  const createTargets = useCreateTargets();
  const [convertOpen, setConvertOpen] = useState(false);

  // The masthead's one line — the same read the values below let you change.
  // One clock spelling (`at`, D-122).
  const whenSummary = task.do_date
    ? `${doDateLabel}${task.start_time ? ` · ${at(new Date(task.start_time))}` : ""} · ${fmtDuration(task.duration_minutes ?? defaultDurationMins)}`
    : task.status === "inbox"
      ? "In the inbox"
      : "No date";
  const repeatLabel = recurrence
    ? describeRule(ruleOf(recurrence), task.do_date ?? todayISO())
    : null;

  // The notes read the same in every layout. The words are plain text; a phone
  // number, email or link in them is tappable until you start typing (TaskNotes).
  // The read face wears the textarea's box so the swap doesn't jump.
  const notesBox = "insp-text min-h-[4.5rem] max-h-[min(40vh,22rem)] overflow-y-auto";
  const notesField = (
    <TaskNotes
      value={notes}
      onBlur={commitNotes}
      readClassName={notesBox}
      renderEditor={({ inputRef, onFocus, onBlur }) => (
        <textarea
          ref={inputRef}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onFocus={onFocus}
          onBlur={onBlur}
          rows={Math.max(3, Math.min(14, (notes || "").split("\n").length + 1))}
          aria-label="Notes"
          className={`${notesBox} resize-y`}
          placeholder="Add notes"
        />
      )}
    />
  );

  // Delegation reads the same in every layout — it moves, it never disappears.
  const prework = (
    <>
      {task.prework && task.prework_at ? (
        <div className="grid gap-2">
          <div className="max-h-[200px] overflow-y-auto text-caption leading-relaxed text-ink [&_h1]:mb-1 [&_h1]:text-body [&_h1]:font-semibold [&_h2]:mb-1 [&_h2]:mt-2 [&_h2]:text-caption [&_h2]:font-semibold [&_h3]:mb-0.5 [&_h3]:mt-1.5 [&_h3]:text-caption [&_h3]:font-semibold [&_li]:ml-3 [&_ol]:my-1 [&_ol]:list-decimal [&_p]:mb-1 [&_strong]:font-semibold [&_ul]:my-1 [&_ul]:list-disc">
            <ReactMarkdown>{task.prework ?? ""}</ReactMarkdown>
          </div>
          <div className="flex items-center gap-1">
            <Button size="xs" icon={<Icon name="refresh" size={12} />} onClick={() => void prepare()} disabled={preparing}>
              {preparing ? "Thinking…" : "Redo"}
            </Button>
            <Button size="xs" kind="ghost" onClick={() => mutations.patchTask(task.id, { prework: "", prework_at: null })}>
              Clear
            </Button>
          </div>
        </div>
      ) : (
        <Button
          size="xs"
          kind="ghost"
          className="-ml-2 self-start"
          icon={<Icon name="sparkles" size={13} />}
          onClick={() => void prepare()}
          disabled={preparing}
        >
          {preparing ? "Preparing…" : `Hand the pre-work to ${ASSISTANT_NAME}`}
        </Button>
      )}
      {prepError && <div className="text-caption text-danger">{prepError}</div>}
    </>
  );

  const durationNow = task.duration_minutes ?? defaultDurationMins;
  const projectOptions = [
    { value: "", label: "No project" },
    ...vertical.projects
      .filter((p) => !isProjectComplete(p.status) || p.id === task.project_id)
      .map((p) => {
        const d = domainById(vertical, p.domainId);
        return { value: p.id, label: p.name, icon: <Dot color={d?.color ?? "var(--faint)"} />, hint: d?.name };
      }),
  ];
  const projectDomain = project ? domainById(vertical, project.domainId) : null;

  const card = (
      <div
        ref={slideout ? undefined : popRef}
        data-block-popover=""
        className={`${slideout ? "insp-pane h-full" : `insp ${centered ? "relative" : "fixed"}`} ${slideout ? "" : raised ? "z-[90]" : onBack ? "z-[55]" : "z-50"}`}
        style={{
          ...(centered || slideout
            ? {}
            : { top: pos.top, left: pos.left, ["--pop-origin" as string]: pos.side === "right" ? "top left" : "top right" }),
          ...(slideout ? {} : { width: INSPECTOR_W, maxHeight: "min(620px, calc(100vh - 24px))" }),
        }}
      >
        {/* Head — where it lives, its name, then ONE line of when. The rows
            below change it; this line is the read. */}
        <PopMast
          dot={domain?.color ?? undefined}
          onClose={centered ? onClose : undefined}
          eyebrow={
            <>
              {onBack && backLabel && (
                <button type="button" onClick={onBack} className="insp-v" title={`Back to ${backLabel}`}>
                  <PopGlyph name="back" size={13} />
                  <span>{backLabel}</span>
                </button>
              )}
              {project || initiative ? (
                // Parented — the domain is inherited from the project, so it's
                // a read, not a control (setting it here would silently do
                // nothing; see resolveDomainId).
                <span className="mono flex min-w-0 items-center gap-1 truncate text-muted">
                  <span className="flex shrink-0 items-center gap-1">
                    <span className="inline-flex" style={{ color: domain?.color }}>
                      <DomainSymbol value={domain?.icon} size={13} />
                    </span>
                    {domain?.name ?? "Domain"}
                  </span>
                  {initiative && <><span className="insp-sep">›</span><span className="truncate">{initiative.name}</span></>}
                  {project && <><span className="insp-sep">›</span><span className="truncate">{project.name}</span></>}
                </span>
              ) : (
                // Loose — the same live DomainPicker Project/Initiative use,
                // in the same top-left corner of the record.
                <DomainPicker domains={vertical.domains} value={domain?.id ?? ""} onChange={setDomain} size="sm" allowClear />
              )}
              {suggestedDomain && (
                <ChipButton
                  data-tone="accent"
                  icon={<Icon name="sparkles" size={12} />}
                  onClick={() => setDomain(suggestedDomain.id)}
                  title={`${ASSISTANT_NAME}'s guess — file it under ${suggestedDomain.name}`}
                >
                  {suggestedDomain.name}
                </ChipButton>
              )}
            </>
          }
          meta={
            <>
              <span>{whenSummary}</span>
              {repeatLabel && (
                <>
                  <PopMetaDot />
                  <span title="Repeats">{repeatLabel}</span>
                </>
              )}
              {task.deadline && (
                <>
                  <PopMetaDot />
                  <span>Due {format(new Date(task.deadline + "T12:00:00"), "MMM d")}</span>
                </>
              )}
              {task.roll_count > 0 && (
                <>
                  <PopMetaDot />
                  <span>Carried {task.roll_count}d</span>
                </>
              )}
            </>
          }
        >
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={commitTitle}
            // Not while an IME is composing: that Enter picks a candidate.
            onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && e.keyCode !== 229 && commitTitle()}
            className="insp-title-input"
            placeholder="Task title"
            aria-label="Task title"
          />
        </PopMast>

        {/* Strip — the acts you opened it for: finish it, or claim it for this
            week. Everything else is a row. */}
        <PopStrip>
          {task.status === "done" ? (
            <Button onClick={() => mutations.uncomplete(task)}>Reopen</Button>
          ) : (
            <PopPrimary onClick={() => { mutations.complete(task); dismiss(); }} icon={<Icon name="check" size={14} />}>
              Done
            </PopPrimary>
          )}
          {task.start_time && (
            // One name for one act (P11): the task's menu says "Anytime that
            // day", and the row it lands in is the anytime row.
            <Button onClick={() => mutations.unblock(task)} title="Take it off the clock — it stays planned for the day">
              Anytime
            </Button>
          )}
          <span className="k-grow" />
          <Button
            kind="ghost"
            onClick={() => commitToWeek(task)}
            aria-pressed={inWeek}
            title={inWeek ? "In this week — press to release" : "Commit to this week"}
            icon={<PopGlyph name="week" size={14} style={{ fill: inWeek ? "currentColor" : "none" }} />}
          >
            This week
          </Button>
        </PopStrip>

        <PopBody>
          <PopRow icon="calendar" label="When">
            <PopDate
              label="Do date"
              value={task.do_date}
              onChange={setDoDate}
              onClear={() => setDoDate("")}
              empty={!task.do_date}
            >
              {doDateLabel ?? "No date"}
            </PopDate>
            <TimePicker value={startHHMM} onSelect={setStart} ariaLabel="Start time" placeholder="No time" />
            <PopPick
              label="Duration"
              value={String(durationNow)}
              options={durationOptions(durationNow)}
              onChange={(v) => mutations.patchTask(task.id, { duration_minutes: Number(v) })}
            >
              {fmtDuration(durationNow)}
            </PopPick>
          </PopRow>

          <PopRow icon="repeat" label="Repeat">
            <RepeatControl
              variant="value"
              anchorISO={task.do_date ?? todayISO()}
              value={recurrence ? ruleOf(recurrence) : null}
              onChange={applyRepeat}
              disabled={!task.do_date}
            />
          </PopRow>

          <PopRow icon="deadline" label="Deadline">
            <PopDate
              label="Deadline"
              value={task.deadline}
              onChange={(iso) => mutations.patchTask(task.id, { deadline: iso })}
              onClear={() => mutations.patchTask(task.id, { deadline: null })}
              clearLabel="No deadline"
              empty={!task.deadline}
            >
              {task.deadline ? format(new Date(task.deadline + "T12:00:00"), "EEE MMM d") : "No deadline"}
            </PopDate>
          </PopRow>

          <PopRow icon="folder" label="Project">
            <PopPick
              label="Project"
              value={task.project_id ?? ""}
              options={projectOptions}
              onChange={setProject}
              empty={!project}
              lead={project ? <Dot color={projectDomain?.color ?? "var(--faint)"} /> : undefined}
            >
              {project?.name ?? "No project"}
            </PopPick>
            {task.status === "inbox" && (task.project_id || task.initiative_id) && (
              <Button size="xs" kind="ghost" className="ml-auto" onClick={() => mutations.fileToProject(task)}>
                File it
              </Button>
            )}
          </PopRow>

          {/* Remind — offered once the task has a day or a clock to hang
              on. Untimed `do_date` is opt-in (no default); a block and a
              deadline stay independently silenceable. */}
          {(task.start_time || task.do_date || task.deadline) && (
            <PopRow icon="bell" label="Remind" top>
              <div className="flex min-w-0 flex-1 flex-col">
                {(task.start_time || task.do_date) && (
                  <ReminderSelect
                    block
                    target={{
                      targetKind: "task",
                      targetId: task.id,
                      anchor: "start",
                      allDay: !task.start_time,
                    }}
                  />
                )}
                {task.deadline && (
                  <div className="flex items-center gap-2">
                    <ReminderSelect block className="min-w-0 flex-1" target={{ targetKind: "task", targetId: task.id, anchor: "deadline" }} />
                    <span className="insp-hint shrink-0">deadline</span>
                  </div>
                )}
              </div>
            </PopRow>
          )}

          <PopRow icon="priority" label="Priority">
            <PopSegmented
              ariaLabel="Priority"
              value={task.priority}
              segments={PRIORITIES}
              onPick={(p) => mutations.patchTask(task.id, { priority: p })}
            />
          </PopRow>

          {labels.length > 0 && (
            <PopRow icon="tag" label="Labels">
              <LabelsValue
                labels={labels}
                selected={labelIds}
                onToggle={(id) => {
                  const next = new Set(labelIds);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  void mutations.setLabels(task.id, [...next]);
                }}
              />
            </PopRow>
          )}

          {/* Steps above Notes: the checklist IS the work, notes are
              commentary on it. A step is not a task — see TaskSteps. */}
          <PopSection label="Steps">
            <TaskSteps task={task} mutations={mutations} keyboardEntry />
          </PopSection>

          <PopSection label="Notes">{notesField}</PopSection>

          <HandoffReplies task={task} />

          <PopSection label={ASSISTANT_NAME} icon="sparkles">
            {prework}
          </PopSection>

          <div className="insp-stamps">
            Created {format(new Date(task.created_at), "MMM d yyyy")}
            {task.completed_at && <> · Done {format(new Date(task.completed_at), "MMM d yyyy")}</>}
          </div>
        </PopBody>

        {/* Task → Event, asking which calendar: the list opens above the
            footer that asked, the way Trash opens its occurrence choice in
            place rather than in a second popover. */}
        {convertOpen && onConvertToEvent && (
          <div className="insp-ask">
            <p className="insp-ask-sub">Convert to an event on</p>
            <CalendarTargetList
              label="Convert to an event on"
              groups={createTargets.groups}
              value={null}
              defaultTarget={createTargets.defaultTarget}
              onPick={(target) => { onConvertToEvent(target); dismiss(); }}
            />
          </div>
        )}

        {/* Footer — the rare transforms as ghost acts; Trash is quiet until it
            asks which occurrences you meant. */}
        <PopFooter>
          {task.status !== "inbox" && task.status !== "done" && (
            // Project work rests in its project, never the Inbox (backToInbox
            // already does that) — the label has to say where it actually goes.
            <PopFootAct
              icon={task.project_id ? "folder" : "inbox"}
              title={task.project_id ? "Take it off the calendar, back to its project" : "Move back to the Inbox"}
              onClick={() => {
                mutations.backToInbox(task, {
                  undo: "toast",
                  label: `${task.project_id ? "Back to its project" : "Back to Inbox"} — ${task.title}`,
                });
                dismiss();
              }}
            >
              {task.project_id ? "To project" : "To Inbox"}
            </PopFootAct>
          )}
          {onConvertToEvent && task.start_time && (
            <PopFootAct
              icon="calendar"
              title="Convert to a calendar event and remove the task"
              expanded={convertOpen}
              onClick={() => {
                if (createTargets.choosable) { setConvertOpen((o) => !o); return; }
                onConvertToEvent();
                dismiss();
              }}
            >
              {convertOpen ? "Cancel" : createTargets.choosable ? "To event…" : "To event"}
            </PopFootAct>
          )}
          <PopGrow />
          <RecurrenceDeleteButton
            quiet
            recurring={Boolean(task.recurrence_id && recurrence)}
            label="Trash"
            onSimple={() => { mutations.trash(task); dismiss(); }}
            onThis={() => {
              if (recurrence && task.recurrence_date) recurrenceMutations.skipOccurrence(recurrence, task.recurrence_date);
              mutations.trash(task);
              dismiss();
            }}
            onFollowing={() => {
              if (recurrence && task.do_date) recurrenceMutations.deleteFollowing(recurrence, task.do_date);
              dismiss();
            }}
            onSeries={() => { if (recurrence) recurrenceMutations.deleteSeries(recurrence); dismiss(); }}
          />
        </PopFooter>
      </div>
  );

  if (slideout) return card;

  return createPortal(
    <div
      className={centered ? "fixed inset-0 z-40 flex items-center justify-center p-4" : "contents"}
      style={centered ? { background: "var(--scrim)" } : undefined}
    >
      {card}
    </div>,
    document.body,
  );
}

/** Priority, said once: the word. */
const PRIORITIES = [
  { value: "high" as const, label: "High" },
  { value: "medium" as const, label: "Medium" },
  { value: "low" as const, label: "Low" },
  { value: "none" as const, label: "None" },
];

/** The lengths a block is offered, keeping an odd stored value choosable. */
function durationOptions(current: number, presets: readonly number[] = DURATION_PRESETS) {
  const set = presets.includes(current) ? [...presets] : [...presets, current].sort((a, b) => a - b);
  return set.map((m) => ({ value: String(m), label: fmtDuration(m) }));
}

/** A task's labels: the chosen ones as chips, and a picker that toggles any. */
function LabelsValue({
  labels,
  selected,
  onToggle,
}: {
  labels: Label[];
  selected: Set<string>;
  onToggle: (id: string) => void;
}) {
  const [btn, setBtn] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const on = labels.filter((l) => selected.has(l.id));
  return (
    <>
      <button
        ref={setBtn}
        type="button"
        className="insp-v"
        data-empty={on.length ? undefined : ""}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Labels"
        title="Labels"
        onClick={() => setOpen((o) => !o)}
      >
        {on.length === 0 ? (
          <span>No labels</span>
        ) : (
          <span className="flex flex-wrap gap-1">
            {on.map((l) => (
              <Chip key={l.id} dot={l.color}>
                {l.name}
              </Chip>
            ))}
          </span>
        )}
      </button>
      <Picker
        anchor={btn}
        open={open}
        onClose={() => setOpen(false)}
        multiple
        label="Labels"
        options={labels.map((l) => ({ value: l.id, label: l.name, icon: <Dot color={l.color} shape="round" /> }))}
        value={[...selected]}
        onChange={onToggle}
      />
    </>
  );
}

// ── Attendee status helpers ───────────────────────────────────────────────
/** The verdict tokens — an answer is a mark, never a coloured word. */
function statusToken(s: AttendeeStatus): string {
  if (s === "accepted") return "var(--ok)";
  if (s === "declined") return "var(--danger)";
  if (s === "tentative") return "var(--warn)";
  return "var(--line-2)";
}

/**
 * A guest reads name-first with its response as a leading dot — a column of
 * raw email addresses was the least scannable thing in the card.
 */
function AttendeeRow({ a }: { a: GoogleAttendee }) {
  const name = a.displayName ?? a.email.split("@")[0];
  return (
    <div className="insp-person" title={a.email}>
      <Dot color={statusToken(a.responseStatus)} shape="round" size="sm" />
      <span className="insp-person-name">{name}</span>
      {a.organizer && <span className="insp-person-role">Organizer</span>}
      {a.optional && <span className="insp-person-role">Optional</span>}
    </div>
  );
}

/** Guests past this fold behind a "+N more" — a 20-person invite shouldn't
 *  own the card before you've read the notes. */
const GUESTS_FOLD = 6;

// ── TimePicker — searchable dropdown of quarter-hours, keyboard-steppable ──
// A native <input type="time"> buries "type the hour, tab to the minute"
// behind a browser-drawn control that renders inconsistently and gives no
// list to scan. A button showing the current time opens a filterable list you
// can click, type into (digits narrow it — "930a" lands on 9:30am), or step
// through with the keyboard. Arrow keys move a quarter-hour at a time;
// Shift+Arrow/PageUp/PageDown move a full hour.
const TIME_PICKER_OPTIONS = Array.from({ length: 96 }, (_, i) => {
  const h = Math.floor(i / 4);
  const m = (i % 4) * 15;
  const period = h < 12 ? "AM" : "PM";
  const hh = ((h + 11) % 12) + 1;
  return {
    hhmm: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`,
    label: `${hh}:${String(m).padStart(2, "0")} ${period}`,
    // The app's one clock spelling (`at`, D-122) — what the list shows.
    show: `${hh}${m ? `:${String(m).padStart(2, "0")}` : ""}${period.toLowerCase()}`,
  };
});

function normalizeTimeQuery(s: string): string {
  return s.toLowerCase().replace(/[\s:.]/g, "");
}

function TimePicker({
  value,
  onSelect,
  ariaLabel,
  placeholder,
}: {
  /** 24h "HH:mm", matching `toTimeInput`/`applyTime` below; "" for none. */
  value: string;
  onSelect: (hhmm: string) => void;
  ariaLabel: string;
  /** What the value says when there is no clock yet. */
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const current = TIME_PICKER_OPTIONS.find((o) => o.hhmm === value);

  const filtered = useMemo(() => {
    const q = normalizeTimeQuery(query);
    if (!q) return TIME_PICKER_OPTIONS;
    return TIME_PICKER_OPTIONS.filter(
      (o) => normalizeTimeQuery(o.label).startsWith(q) || normalizeTimeQuery(o.show).startsWith(q),
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    const idx = TIME_PICKER_OPTIONS.findIndex((o) => o.hhmm === value);
    // No clock yet: start the list at 9am, where a day's work begins.
    setHighlight(idx >= 0 ? idx : 36);
    const raf = requestAnimationFrame(() => inputRef.current?.focus());
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("mousedown", onDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (open) setHighlight(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const row = listRef.current?.children[highlight] as HTMLElement | undefined;
    row?.scrollIntoView({ block: "nearest" });
  }, [highlight, open]);

  const commit = (hhmm: string) => {
    onSelect(hhmm);
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      // The picker owns Escape first (D-051): it closes the list, not the card.
      e.stopPropagation();
      setOpen(false);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const pick = filtered[highlight];
      if (pick) commit(pick.hhmm);
      return;
    }
    const step = e.shiftKey ? 4 : 1;
    if (e.key === "ArrowDown" || e.key === "PageDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(h + (e.key === "PageDown" ? 4 : step), filtered.length - 1));
      return;
    }
    if (e.key === "ArrowUp" || e.key === "PageUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(h - (e.key === "PageUp" ? 4 : step), 0));
      return;
    }
  };

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={ariaLabel}
        aria-expanded={open}
        className="insp-v"
        data-empty={value ? undefined : ""}
        // A shrink-to-fit wrapper: a percentage cap here clips the clock by a
        // sub-pixel into an ellipsis.
        style={{ maxWidth: "none" }}
      >
        <span>{current?.show ?? (value || placeholder)}</span>
      </button>
      {open && (
        <div className="insp-drop w-32">
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Type a time"
            aria-label={`${ariaLabel} search`}
          />
          <div ref={listRef}>
            {filtered.length === 0 && <div className="k-mlabel">No match</div>}
            {filtered.map((o, i) => (
              <button
                key={o.hhmm}
                type="button"
                onMouseEnter={() => setHighlight(i)}
                onClick={() => commit(o.hhmm)}
                className="k-mi tabular-nums"
                data-lit={i === highlight || undefined}
              >
                <span className="k-mi-label">{o.show}</span>
                {o.hhmm === value && <Icon name="check" size={14} className="k-mi-check" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── CalendarPicker — the calendar/account field + grouped move menu ──────
// A value that opens a menu grouped by account, each with its writable
// calendars. Same-account picks move natively; cross-account picks
// copy-then-delete, so when that's lossy (repeats / guests) we confirm.
function CalendarPicker({
  groups,
  currentAccountId,
  currentCalendarId,
  currentLabel,
  currentColor,
  accountEmail,
  lossyWarn,
  onPick,
}: {
  groups: MoveTargetGroup[];
  currentAccountId: string;
  currentCalendarId?: string;
  currentLabel?: string;
  currentColor?: string | null;
  accountEmail?: string;
  lossyWarn: boolean;
  onPick: (accountId: string, calendarId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<{ accountId: string; calendarId: string; name: string } | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setPending(null);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const choose = (accountId: string, calendarId: string, name: string) => {
    if (accountId === currentAccountId && calendarId === currentCalendarId) {
      setOpen(false);
      return;
    }
    if (accountId !== currentAccountId && lossyWarn) {
      setPending({ accountId, calendarId, name });
      return;
    }
    onPick(accountId, calendarId);
    setOpen(false);
  };

  return (
    <div ref={ref} className="relative flex min-w-0 flex-1 items-center gap-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="Move to another calendar or account"
        aria-expanded={open}
        className="insp-v"
      >
        <Dot color={currentColor ?? "var(--faint)"} />
        <span>{currentLabel ?? "Calendar"}</span>
        <Icon name="chevron-down" size={12} />
      </button>
      {accountEmail && <span className="insp-hint min-w-0 truncate">{accountEmail}</span>}
      {open && (
        <div className="insp-drop w-[260px]" role="menu" aria-label="Move to calendar">
          {pending ? (
            <div className="k-mconfirm">
              <p>
                Move a copy to <b className="font-semibold">{pending.name}</b>?
              </p>
              <p className="k-mconfirm-sub">Repeats and guests won't carry over.</p>
              <div className="k-mconfirm-acts">
                <Button onClick={() => setPending(null)}>Cancel</Button>
                <Button
                  kind="primary"
                  onClick={() => {
                    onPick(pending.accountId, pending.calendarId);
                    setPending(null);
                    setOpen(false);
                  }}
                >
                  Move
                </Button>
              </div>
            </div>
          ) : (
            groups.map((g) => (
              <div key={g.accountId}>
                <div className="k-pick-group">
                  {g.accountLabel} · {providerLabel(g.provider)}
                </div>
                {g.calendars.map((c) => {
                  const active = g.accountId === currentAccountId && c.id === currentCalendarId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={active}
                      onClick={() => choose(g.accountId, c.id, c.summary)}
                      className="k-mi"
                    >
                      <Dot color={c.color ?? "var(--faint)"} />
                      <span className="k-mi-label">{c.summary}</span>
                      {active && <Icon name="check" size={14} className="k-mi-check" />}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

// ── EventPopover — anchored to the clicked event element ─────────────────
const POP_GAP = 10;

export function EventPopover({
  event,
  anchor,
  anchorEl,
  editable,
  offlineOnly = false,
  calendarId,
  calendarName,
  calendarColor,
  accounts,
  accountEmail,
  eventMutations,
  onClose,
  onConvertToTask,
}: {
  event: ExternalEvent;
  anchor: DOMRect;
  /** Live trigger element (e.g. the clicked calendar block) — when given, the
   *  popover follows it on scroll/resize instead of freezing at `anchor`. */
  anchorEl?: HTMLElement | null;
  editable: boolean;
  /** Writable in principle, but the device is offline. Calendar rows belong to
   *  Google/Apple and are deliberately absent from SYNC_TABLES, so this is the
   *  one edit Nuvo genuinely cannot hold for later — see lib/calendarWrite.ts.
   *  Saying so beats letting the user type and then failing the save. */
  offlineOnly?: boolean;
  calendarId?: string;
  calendarName?: string;
  calendarColor?: string | null;
  /** All connected accounts — grouped into the calendar/account move picker. */
  accounts?: CalendarAccount[];
  accountEmail?: string;
  eventMutations: ReturnType<typeof useExternalEventMutations>;
  onClose: () => void;
  onConvertToTask?: () => void;
}) {
  const [title, setTitle] = useState(event.title);
  const [startAt, setStartAt] = useState(event.start_at);
  const [endAt, setEndAt] = useState(event.end_at);
  const [allDay, setAllDay] = useState(event.all_day);
  const [location, setLocation] = useState(event.location ?? "");
  const [notes, setNotes] = useState("");
  // An event's description is READ far more than it's edited — and an invite's
  // body is mostly a join link that a textarea can't click. It opens as text
  // (links live, folded past ~8 lines); Edit turns it into the field.
  const [editingNotes, setEditingNotes] = useState(false);
  const [notify, setNotify] = useState(true);
  const [pendingRsvp, setPendingRsvp] = useState<AttendeeStatus | null>(null);
  const [rsvpError, setRsvpError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [hideMode, setHideMode] = useState(false);
  const [addingMeet, setAddingMeet] = useState(false);
  const [meetError, setMeetError] = useState<string | null>(null);
  const [addingGuests, setAddingGuests] = useState(false);
  const [newGuests, setNewGuests] = useState<string[]>([]);
  const [inviting, setInviting] = useState(false);
  const [allGuests, setAllGuests] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);

  // Writable move targets grouped by account (the event's current calendar is
  // always kept so the picker shows the right value even on a read-only feed).
  const { settings: moveSettings } = useSettings();
  const hiddenCalendarIds = moveSettings?.hidden_calendar_ids;
  const moveGroups = useMemo(
    () => writableCalendarTargets(accounts ?? [], calendarId, hiddenCalendarIds),
    [accounts, calendarId, hiddenCalendarIds],
  );
  const moveTargetCount = useMemo(
    () => moveGroups.reduce((n, g) => n + g.calendars.length, 0),
    [moveGroups],
  );

  const ownerAccount = (accounts ?? []).find((a) => a.id === event.account_id);
  const { data: raw, isLoading: detailsLoading, isSuccess: detailsReady } = useEventDetails(event.id, ownerAccount?.email);
  const recurring =
    isExternalEventRecurring(event, {
      raw: raw as { recurrence?: string[]; recurringEventId?: string } | null,
      provider: ownerAccount?.provider ?? "google",
    });
  const {
    pending: editScope,
    commit: commitScoped,
    confirm: confirmScope,
    cancel: cancelScope,
    dismiss: dismissScope,
    isPending: scopePending,
  } = useRecurringScope(recurring);
  const inlineRule = useMemo(
    () => readEventRRule((raw as { recurrence?: string[] } | null)?.recurrence),
    [raw],
  );
  const { data: seriesRule } = useEventSeriesRule(event.id, recurring, ownerAccount?.provider ?? null);
  // What the user just picked, shown until the series' own rule comes back —
  // otherwise the picker snaps to "Does not repeat" for the round trip.
  const [pickedRule, setPickedRule] = useState<RecurrenceRule | null | undefined>(undefined);
  useEffect(() => setPickedRule(undefined), [event.id]);
  const repeatRule = pickedRule !== undefined ? pickedRule : (inlineRule ?? seriesRule ?? null);

  // One width, always (D-190): the card never changes size when the guests
  // and the description arrive a round trip after it opens.
  const popW = INSPECTOR_W;

  // Which text fields are being typed in. A background change to ONE field
  // (a sync, the provider echoing another edit) used to reset EVERY field's
  // local state — wiping the title you were mid-way through typing because the
  // location changed. A new event resets everything; otherwise each field
  // follows its own prop, and only while you're not in it.
  const typing = useRef<{ title?: boolean; location?: boolean; notes?: boolean }>({});
  useEffect(() => {
    typing.current = {};
    setTitle(event.title);
    setStartAt(event.start_at);
    setEndAt(event.end_at);
    setAllDay(event.all_day);
    setLocation(event.location ?? "");
    setPendingRsvp(null);
    setConfirmDelete(false);
    setHideMode(false);
    setMeetError(null);
    setAllGuests(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event.id]);
  useEffect(() => {
    if (!typing.current.title) setTitle(event.title);
  }, [event.title]);
  useEffect(() => {
    if (!typing.current.location) setLocation(event.location ?? "");
  }, [event.location]);
  // The schedule commits on change (no typing state); it follows the row
  // unless a this-or-all question is still holding an edit of it.
  useEffect(() => {
    if (scopePending()) return;
    setStartAt(event.start_at);
    setEndAt(event.end_at);
    setAllDay(event.all_day);
  }, [event.start_at, event.end_at, event.all_day, scopePending]);

  useEffect(() => {
    dismissScope();
  }, [event.id, dismissScope]);

  // Seed the notes field once the raw payload (with the description) arrives.
  // Notes edit as plain text — matching Apple Calendar / Fantastical — so a
  // Google HTML description is flattened to text for editing.
  useEffect(() => {
    if (typing.current.notes) return;
    setNotes(plainTextFromHtml(raw?.description ?? ""));
  }, [event.id, raw?.description]);
  useEffect(() => setEditingNotes(false), [event.id]);
  // Size the notes field to what it holds (wrapped lines included), up to a
  // cap — rows counted newlines only, so one long wrapped paragraph scrolled.
  const notesRef = useRef<HTMLTextAreaElement | null>(null);
  useLayoutEffect(() => {
    const el = notesRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, 360)}px`;
  }, [notes, editingNotes]);

  const { isHidden, hiddenKeyFor, hide, unhide } = useHiddenEvents();
  const hiddenNow = isHidden(event);
  const canHideSeries = Boolean(eventSeriesKey(event));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || editScope) return;
      // Commit the field being typed in first — title, place and notes save on
      // blur, and a closing card never blurs them, so Escape dropped the edit.
      if (popRef.current) flushFocus(popRef.current);
      // A repeating event's edit just asked "this or all?" — stay for the answer.
      if (scopePending()) return;
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, editScope, scopePending]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      // Use composedPath() (frozen at dispatch time), not contains(e.target):
      // a row inside the popover can remove itself from the DOM synchronously
      // in its own mousedown handler (e.g. GuestsInput's "add guest" — see
      // GuestsInput.tsx), which would make e.target read as already-detached
      // and falsely look like an outside click by the time this listener runs.
      // A click that lands in the this-vs-series dialog (portaled) must not
      // dismiss the inspector — that's the confirmation the dialog exists for.
      if (editScope) return;
      if (!popRef.current || e.composedPath().includes(popRef.current)) return;
      // A picker or menu the card opened floats in a layer of its own.
      if (inNestedSurface(e)) return;
      // This click dismisses the popover only — mark it so the calendar
      // grid's own click-to-create handling (a separate system reacting to
      // the same physical click) skips opening a second, unwanted draft.
      markCalendarClickHandled();
      // The calendar grid's own click/drag-select handling calls
      // preventDefault() on mousedown (it supports click-drag), which
      // suppresses the browser's native focus-loss blur. Without this, an
      // edit that commits on blur (title, notes, location…) is silently
      // dropped whenever the popover is dismissed by clicking the grid —
      // force it through before closing.
      flushFocus(popRef.current);
      // A repeating event's edit just asked "this or all?" — stay for the answer.
      if (scopePending()) return;
      onClose();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [onClose, editScope, scopePending]);

  // Compute fixed position: prefer right of event, fall back to left
  const pos = useAnchoredPosition({
    anchorEl,
    anchorRect: anchor,
    popRef,
    width: popW,
    gap: POP_GAP,
    onDismiss: onClose,
  });

  const myAttendee = raw?.attendees?.find((a) => a.self);
  const myResponse: AttendeeStatus = pendingRsvp ?? (myAttendee?.responseStatus ?? "needsAction");

  const handleRsvp = (status: AttendeeStatus) => {
    const prev = pendingRsvp;
    setPendingRsvp(status);
    setRsvpError(null);
    commitScoped(
      async (scope) => {
        try {
          await eventMutations.rsvpEvent({
            id: event.id,
            responseStatus: status,
            sendNotifications: notify,
            scope,
          });
        } catch (e) {
          setRsvpError(e instanceof Error ? e.message : "RSVP failed");
          setPendingRsvp(prev);
        }
      },
      () => setPendingRsvp(prev),
      "answer",
    );
  };

  // Where to join, read through the shared reader so `hangoutLink`-only events
  // (older ones, and ones other clients made) show a Join button too.
  const joinLink = joinUrl(raw, event.location);
  // Only Google can mint a Meet link; iCloud write-back can't, and offering the
  // button on an event we'd fail to add one to is worse than not offering it.
  const isGoogleEvent = ownerAccount?.provider === "google";
  const canAddMeet = editable && isGoogleEvent && !joinLink && !detailsLoading;

  // "Going" answers the question the strip asks without a label of its own.
  const rsvpOptions = [
    { value: "accepted" as AttendeeStatus, label: "Going" },
    { value: "tentative" as AttendeeStatus, label: "Maybe" },
    { value: "declined" as AttendeeStatus, label: "No" },
  ];

  const hasAttendees = (raw?.attendees?.length ?? 0) > 0;
  // Guests other than you. Deleting an event you organize cancels it for these
  // people whatever we do, so the delete confirmation has to say so rather than
  // reading like it only affects your own calendar.
  const otherGuests = (raw?.attendees ?? []).filter((a) => !a.self);
  const iOrganize = raw?.organizer?.self === true;
  const cancelNotifies = cancelNotifiesGuests(raw) > 0;

  // The day it starts on: an all-day row's stored date (an ICS / M365 row at
  // UTC midnight read as an instant was the previous day west of Greenwich).
  const startDay = parseDateISO(eventStartDay(startAt, allDay));
  // The masthead's one line. Reads off the live edit state, so it stays true
  // while you're changing the time rather than lagging a round-trip behind.
  const whenSummary = allDay
    ? `${format(startDay, "EEE MMM d")}${
        toDateISO(startDay) !== toDateISO(allDayInclusiveEnd(endAt))
          ? ` – ${format(allDayInclusiveEnd(endAt), "EEE MMM d")}`
          : ""
      } · All day`
    : `${format(startDay, "EEE MMM d")} · ${span(new Date(startAt), new Date(endAt))}`;
  // "Repeats weekly" is a fact about the event, so it reads in the masthead
  // whether or not you can edit it. Recurring with no rule in hand yet (the
  // series master is still being fetched) still says so, plainly.
  const repeatLabel = repeatRule
    ? describeRule(repeatRule, toDateISO(startDay))
    : recurring
      ? "Repeats"
      : null;

  const guests = raw?.attendees ?? [];
  const shownGuests = allGuests ? guests : guests.slice(0, GUESTS_FOLD);
  const hiddenGuestCount = guests.length - shownGuests.length;
  // The counts live on the section label — the old free-standing tally row
  // repeated what the dots beside each name already say.
  const guestSummary = (() => {
    if (!guests.length) return null;
    const n = (s: AttendeeStatus) => guests.filter((a) => a.responseStatus === s).length;
    const parts = [
      n("accepted") > 0 ? `${n("accepted")} yes` : null,
      n("tentative") > 0 ? `${n("tentative")} maybe` : null,
      n("declined") > 0 ? `${n("declined")} no` : null,
      n("needsAction") > 0 ? `${n("needsAction")} awaiting` : null,
    ].filter(Boolean);
    return `${guests.length} · ${parts.join(" · ")}`;
  })();

  const toTimeInput = (iso: string) => {
    const d = new Date(iso);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  // An all-day span reads its stored date, a timed one its local day.
  const toDateInput = (iso: string) => eventStartDay(iso, allDay);
  const writeSchedule = (
    patch: { all_day?: boolean; start_at: string; end_at: string },
    scope: RecurrenceScope = "THIS",
  ) => {
    eventMutations.updateEvent({
      id: event.id,
      patch: {
        all_day: patch.all_day ?? allDay,
        start_at: patch.start_at,
        end_at: patch.end_at,
      },
      scope,
    });
  };
  const commitSchedule = (patch: { all_day?: boolean; start_at: string; end_at: string }) => {
    const revert = { startAt, endAt, allDay };
    setStartAt(patch.start_at);
    setEndAt(patch.end_at);
    if (patch.all_day !== undefined) setAllDay(patch.all_day);
    commitScoped(
      (scope) => writeSchedule(patch, scope),
      () => {
        setStartAt(revert.startAt);
        setEndAt(revert.endAt);
        setAllDay(revert.allDay);
      },
    );
  };
  // Move the event to a new day, preserving time-of-day and duration (shift both
  // ends by the same delta). Commits on change — a date input has no natural blur.
  const commitDate = (ymd: string) => {
    const [y, mo, d] = ymd.split("-").map(Number);
    if (!y || !mo || !d) return;
    if (allDay) {
      const startDay = parseDateISO(ymd);
      const inclusiveEnd = allDayInclusiveEnd(endAt);
      const range = allDayRangeFromStart(startDay, inclusiveEnd >= startDay ? inclusiveEnd : startDay);
      commitSchedule({ start_at: range.start_at, end_at: range.end_at });
      return;
    }
    const ns = new Date(startAt);
    ns.setFullYear(y, mo - 1, d);
    const deltaMs = ns.getTime() - new Date(startAt).getTime();
    if (!deltaMs) return;
    commitSchedule({ start_at: ns.toISOString(), end_at: new Date(new Date(endAt).getTime() + deltaMs).toISOString() });
  };
  const commitAllDayEnd = (ymd: string) => {
    const startDay = parseDateISO(toDateInput(startAt));
    const endDay = parseDateISO(ymd);
    const range = allDayRangeFromStart(startDay, endDay >= startDay ? endDay : startDay);
    commitSchedule({ start_at: range.start_at, end_at: range.end_at });
  };
  const toggleAllDay = (next: boolean) => {
    if (next === allDay) return;
    if (next) {
      const range = allDayRangeFromStart(parseDateISO(toDateInput(startAt)));
      commitSchedule({ all_day: true, ...range });
      return;
    }
    commitSchedule({ all_day: false, ...defaultTimedRange(parseDateISO(toDateInput(startAt))) });
  };

  const applyRepeat = (rule: RecurrenceRule | null) => {
    if (rulesEqual(repeatRule, rule)) return;
    if (!rule && !recurring) return;
    const recurrence = rule ? eventRRule(rule, allDay) : null;
    if (!recurring) {
      setPickedRule(rule);
      eventMutations.updateEvent(
        { id: event.id, patch: { recurrence } },
        { onError: () => setPickedRule(undefined) },
      );
      return;
    }
    // A series asks: from this occurrence on, or the whole thing?
    commitScoped(
      (scope) => {
        setPickedRule(rule);
        eventMutations.updateEvent(
          { id: event.id, patch: { recurrence }, scope },
          { onError: () => setPickedRule(undefined) },
        );
      },
      () => {},
      "rule",
    );
  };

  const sendInvite = (notifyGuests: boolean) => {
    if (!newGuests.length) return;
    const guests = [...newGuests];
    commitScoped(async (scope) => {
      setInviting(true);
      try {
        await eventMutations.inviteToEvent({
          id: event.id,
          attendees: guests,
          notifyGuests,
          scope,
        });
        setNewGuests([]);
        setAddingGuests(false);
      } finally {
        setInviting(false);
      }
    }, undefined, "answer");
  };

  const countsToward =
    !event.all_day && event.busy && event.self_rsvp !== "declined" && event.self_rsvp !== "needsAction";
  const deleteQuestion = recurring
    ? cancelNotifies
      ? `Cancel for ${otherGuests.length} ${otherGuests.length === 1 ? "guest" : "guests"} — which events?`
      : "Delete which events?"
    : // When you host the meeting, deleting it removes it from everyone's
      // calendar — say that instead of "delete this event?", which reads like
      // it is only yours.
      cancelNotifies
      ? `Cancel for ${otherGuests.length} ${otherGuests.length === 1 ? "guest" : "guests"}?`
      : "Delete this event?";

  return createPortal(
    <>
      <div
        ref={popRef}
        data-block-popover=""
        className="insp fixed z-50"
        style={{
          top: pos.top,
          left: pos.left,
          width: popW,
          maxHeight: "min(560px, calc(100vh - 24px))",
          ["--pop-origin" as string]: pos.side === "right" ? "top left" : "top right",
        }}
      >
        {/* Head — the name, then ONE muted line: when, and whether it repeats.
            The repeat reads here even on a read-only feed. */}
        <PopMast
          dot={calendarColor ?? "var(--event-default)"}
          meta={
            <>
              <span>{whenSummary}</span>
              {repeatLabel && (
                <>
                  <PopMetaDot />
                  <span title="Repeats">{repeatLabel}</span>
                </>
              )}
              {hiddenNow && (
                <>
                  <PopMetaDot />
                  <span>Hidden from the board</span>
                </>
              )}
            </>
          }
        >
          {editable ? (
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onFocus={() => (typing.current.title = true)}
              onBlur={() => {
                typing.current.title = false;
                const next = title.trim();
                if (!next || next === event.title) return;
                commitScoped(
                  (scope) => eventMutations.updateEvent({ id: event.id, patch: { title: next }, scope }),
                  () => setTitle(event.title),
                );
              }}
              aria-label="Event title"
              className="insp-title-input"
            />
          ) : (
            <div className="insp-title-text" data-selectable="">
              {event.title}
            </div>
          )}
        </PopMast>

        {/* Strip — the two things you open a meeting for. Drawn while the
            details are still in flight too (as a placeholder), so Join lands
            *in* the strip instead of pushing one into existence. */}
        {detailsLoading ? (
          <PopStrip>
            <span className="pop-skeleton block h-[28px] w-[132px]" aria-hidden />
            <span className="sr-only">Loading event details…</span>
          </PopStrip>
        ) : (joinLink || canAddMeet || (editable && hasAttendees)) && (
          <PopStrip>
            {joinLink && (
              <PopPrimary href={joinLink} icon={<Icon name="video" size={14} />}>
                Join {conferenceName(raw, event.location)}
              </PopPrimary>
            )}
            {canAddMeet && (
              <Button
                icon={<Icon name="video" size={14} />}
                onClick={() => {
                  setMeetError(null);
                  commitScoped(async (scope) => {
                    setAddingMeet(true);
                    try {
                      const res = await eventMutations.addMeetToEvent({ id: event.id, scope });
                      if (!res?.meetUrl) setMeetError("Google is still creating the link — give it a moment.");
                    } catch (e) {
                      setMeetError(e instanceof Error ? e.message : "Couldn't add a Meet link");
                    } finally {
                      setAddingMeet(false);
                    }
                  }, undefined, "answer");
                }}
                disabled={addingMeet}
              >
                {addingMeet ? "Adding…" : "Add Google Meet"}
              </Button>
            )}
            {editable && hasAttendees && (
              <PopSegmented
                segments={rsvpOptions}
                value={myResponse === "needsAction" ? null : myResponse}
                onPick={handleRsvp}
                ariaLabel="Going?"
              />
            )}
            {editable && hasAttendees && otherGuests.length > 0 && (
              <label className="insp-strip-note flex items-center gap-2">
                <Checkbox checked={notify} onChange={setNotify} label="Tell the organizer" />
                Tell the organizer
              </label>
            )}
            {canAddMeet && otherGuests.length > 0 && !addingMeet && (
              <span className="insp-strip-note">Guests get the link by email.</span>
            )}
            {(meetError || rsvpError) && (
              <span className="insp-strip-note" data-tone="danger">
                {meetError ?? rsvpError}
              </span>
            )}
          </PopStrip>
        )}

        {/* The one edit Nuvo can't hold for later, said before it's attempted.
            Shown only where the event WOULD be editable. */}
        {offlineOnly && <div className="insp-notice">{CALENDAR_OFFLINE_NOTE}</div>}

        <PopBody>
          {editable && (
            <PopRow icon="clock" label="When">
              <PopDate label="Date" value={toDateInput(startAt)} onChange={commitDate}>
                {format(startDay, "EEE MMM d")}
              </PopDate>
              {allDay ? (
                <>
                  <span className="insp-sep">–</span>
                  <PopDate
                    label="End date"
                    value={toDateISO(allDayInclusiveEnd(endAt))}
                    min={toDateInput(startAt)}
                    onChange={commitAllDayEnd}
                  >
                    {format(allDayInclusiveEnd(endAt), "EEE MMM d")}
                  </PopDate>
                </>
              ) : (
                <>
                  <TimePicker
                    value={toTimeInput(startAt)}
                    ariaLabel="Start time"
                    onSelect={(hhmm) => {
                      // The end moves with the start: the length is kept.
                      const next = moveStartTo(startAt, endAt, hhmm);
                      if (next.start_at !== event.start_at || allDay !== event.all_day) {
                        commitSchedule({ ...next, all_day: false });
                      }
                    }}
                  />
                  <span className="insp-sep">–</span>
                  <TimePicker
                    value={toTimeInput(endAt)}
                    ariaLabel="End time"
                    onSelect={(hhmm) => {
                      // An end at or before the start is refused, not saved.
                      const next = setEndTo(startAt, endAt, hhmm);
                      if (next && (next.end_at !== event.end_at || allDay !== event.all_day)) {
                        commitSchedule({ ...next, all_day: false });
                      }
                    }}
                  />
                </>
              )}
              <span className="k-grow" />
              {/* All-day is a switch you touch twice a year — it rides the
                  time row instead of owning a block of its own. */}
              <label className="flex items-center gap-1.5 text-caption text-muted">
                <Switch checked={allDay} onChange={toggleAllDay} label="All day" />
                All day
              </label>
            </PopRow>
          )}

          {editable && (
            <PopRow icon="repeat" label="Repeat">
              <RepeatControl variant="value" anchorISO={toDateISO(startDay)} value={repeatRule} onChange={applyRepeat} />
            </PopRow>
          )}

          {/* Calendar / account — one row. The picker moves the event to any
              writable calendar in any account (native within an account, a
              confirmed copy across). A read for read-only / single-target. */}
          {(calendarName || moveTargetCount > 0) && (
            <PopRow icon="calendar" label="Calendar">
              {editable && moveTargetCount > 1 ? (
                <CalendarPicker
                  groups={moveGroups}
                  currentAccountId={event.account_id}
                  currentCalendarId={calendarId}
                  currentLabel={calendarName}
                  currentColor={calendarColor}
                  accountEmail={accountEmail}
                  lossyWarn={recurring || hasAttendees}
                  onPick={(accountId, cid) =>
                    eventMutations.moveEventToCalendar({
                      id: event.id,
                      targetAccountId: accountId,
                      targetCalendarId: cid,
                    })
                  }
                />
              ) : (
                <>
                  <span className="truncate">{calendarName ?? "Calendar"}</span>
                  {accountEmail && <span className="insp-hint min-w-0 truncate">{accountEmail}</span>}
                </>
              )}
            </PopRow>
          )}

          {/* Where this meeting's time counts — the same control on the phone. */}
          {countsToward && (
            <PopRow icon={<AltitudeIcon kind="domain" size={14} />} label="Counts toward">
              <EventDomainControl event={event} />
            </PopRow>
          )}

          {/* Remind — the only thing on this card that makes the app speak
              first. A property of the meeting, not the act you opened it for. */}
          <PopRow icon="bell" label="Remind" top>
            <ReminderSelect
              block
              className="min-w-0 flex-1"
              target={{ targetKind: "event", eventKey: eventKey(event), allDay: event.all_day }}
            />
          </PopRow>

          {(editable || event.location) && (
            <PopRow icon="pin" label="Where">
              {editable ? (
                <input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  onFocus={() => (typing.current.location = true)}
                  onBlur={() => {
                    typing.current.location = false;
                    const next = location.trim();
                    if (next !== (event.location ?? "")) {
                      commitScoped(
                        (scope) =>
                          eventMutations.updateEvent({
                            id: event.id,
                            patch: { location: next || null },
                            scope,
                          }),
                        () => setLocation(event.location ?? ""),
                      );
                    }
                  }}
                  placeholder="Add a place"
                  aria-label="Location"
                  className={POP_INPUT_CLS}
                />
              ) : (
                <span className="min-w-0 [overflow-wrap:anywhere]" data-selectable="">
                  {event.location}
                </span>
              )}
            </PopRow>
          )}

          {/* Organizer is a fact about the event, not a guest — it never
              repeats inside the guest list. */}
          {raw?.organizer && !iOrganize && (
            <PopRow icon="user" label="Organizer">
              <span className="truncate">{raw.organizer.displayName ?? raw.organizer.email}</span>
            </PopRow>
          )}

          {(hasAttendees || editable || detailsLoading) && (
            <PopSection label="Guests" icon="users" aside={guestSummary}>
              {detailsLoading && <PopSkeleton lines={3} />}
              {shownGuests.map((a) => (
                <AttendeeRow key={a.email} a={a} />
              ))}
              {hiddenGuestCount > 0 && (
                <Button size="xs" kind="ghost" className="-ml-2 justify-self-start" onClick={() => setAllGuests(true)}>
                  +{hiddenGuestCount} more
                </Button>
              )}
              {/* Inviting is Google-only (google-events refuses any other
                  account with 400) — same gate as Meet. */}
              {editable && isGoogleEvent &&
                (!addingGuests ? (
                  <Button
                    size="xs"
                    kind="ghost"
                    className="-ml-2 justify-self-start"
                    icon={<Icon name="user-plus" size={13} />}
                    onClick={() => setAddingGuests(true)}
                  >
                    Add guest
                  </Button>
                ) : (
                  <div className="grid gap-2 pt-1">
                    <GuestsInput value={newGuests} onChange={setNewGuests} placeholder="Name or email" />
                    {/* Both outcomes are spelled out rather than hiding the quiet
                        one behind a checkbox: adding a guest to an existing
                        meeting is a mail-out either way, and which one you
                        meant should take one press. */}
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <Button kind="ghost" onClick={() => { setAddingGuests(false); setNewGuests([]); }}>
                        Cancel
                      </Button>
                      <Button
                        disabled={newGuests.length === 0 || inviting}
                        onClick={() => sendInvite(false)}
                        title="Add them to the event without sending an email"
                      >
                        Add quietly
                      </Button>
                      <Button kind="primary" disabled={newGuests.length === 0 || inviting} onClick={() => sendInvite(true)}>
                        {inviting ? "Sending…" : newGuests.length > 1 ? `Email ${newGuests.length} invites` : "Email invite"}
                      </Button>
                    </div>
                  </div>
                ))}
            </PopSection>
          )}

          {((editable && detailsReady) || raw?.description || detailsLoading) && (
            <PopSection label={editable ? "Notes" : "Description"} icon="notes">
              {editable && !detailsReady ? (
                <PopSkeleton lines={4} />
              ) : editable && raw?.description && !editingNotes ? (
                <div className="grid gap-1">
                  <DescriptionHtml html={raw.description} className="text-body" clampLines={8} />
                  <Button
                    size="xs"
                    kind="ghost"
                    className="-ml-2 justify-self-start"
                    icon={<Icon name="pen" size={12} />}
                    onClick={() => setEditingNotes(true)}
                  >
                    Edit notes
                  </Button>
                </div>
              ) : editable ? (
                <textarea
                  ref={notesRef}
                  // Opened by "Edit notes" — the press that asked for it.
                  autoFocus={editingNotes}
                  value={notes}
                  onChange={(e) => {
                    // Typed into: a late or refetched description no longer reseeds it.
                    typing.current.notes = true;
                    setNotes(e.target.value);
                  }}
                  onBlur={() => {
                    setEditingNotes(false);
                    const original = plainTextFromHtml(raw?.description ?? "");
                    if (notes !== original) {
                      commitScoped(
                        (scope) =>
                          eventMutations.updateEvent({
                            id: event.id,
                            patch: { description: notes },
                            scope,
                          }),
                        () => setNotes(original),
                      );
                    }
                  }}
                  placeholder="Add notes"
                  aria-label="Notes"
                  // Grows with what it holds (to 16 lines) instead of a box
                  // scrolling a page of text inside a scrolling card.
                  rows={notes ? Math.min(16, notes.split("\n").length + 1) : 3}
                  className="insp-text"
                />
              ) : raw?.description ? (
                <DescriptionHtml html={raw.description} className="text-body" clampLines={8} />
              ) : (
                <PopSkeleton lines={4} />
              )}
            </PopSection>
          )}
        </PopBody>

        {/* Footer — the way out to the calendar's own app left, the quiet acts
            right. Delete is a glyph until it asks; then the question takes the
            footer's place. */}
        {editable && confirmDelete ? (
          <div className="insp-ask">
            <p>{deleteQuestion}</p>
            <div className="insp-ask-acts">
              <Button size="xs" kind="ghost" onClick={() => setConfirmDelete(false)}>
                Cancel
              </Button>
              {recurring ? (
                <>
                  <Button
                    size="xs"
                    onClick={() => {
                      eventMutations.deleteEvent({ id: event.id, scope: "THIS" });
                      onClose();
                    }}
                  >
                    This event
                  </Button>
                  <Button
                    size="xs"
                    kind="danger-solid"
                    onClick={() => {
                      eventMutations.deleteEvent({ id: event.id, scope: "ALL" });
                      onClose();
                    }}
                  >
                    All events
                  </Button>
                </>
              ) : (
                <>
                  {cancelNotifies && (
                    <Button
                      size="xs"
                      onClick={() => {
                        eventMutations.deleteEvent({ id: event.id, scope: "THIS", notifyGuests: false });
                        onClose();
                      }}
                      title="Remove the meeting without emailing the guests"
                    >
                      Cancel quietly
                    </Button>
                  )}
                  <Button
                    size="xs"
                    kind="danger-solid"
                    onClick={() => {
                      eventMutations.deleteEvent({ id: event.id, scope: "THIS" });
                      onClose();
                    }}
                  >
                    {cancelNotifies ? "Cancel & notify" : "Delete"}
                  </Button>
                </>
              )}
            </div>
          </div>
        ) : hideMode && !hiddenNow ? (
          <div className="insp-ask">
            <p>Hide this event, or the whole series?</p>
            <div className="insp-ask-acts">
              <Button size="xs" kind="ghost" onClick={() => setHideMode(false)}>
                Cancel
              </Button>
              <Button size="xs" onClick={() => { hide(event, "THIS"); onClose(); }}>
                This event
              </Button>
              <Button size="xs" onClick={() => { hide(event, "ALL"); onClose(); }}>
                All events
              </Button>
            </div>
          </div>
        ) : (
          <PopFooter>
            {raw?.htmlLink && (
              <PopFootAct
                href={raw.htmlLink}
                icon="external"
                title={ownerAccount?.provider === "m365" ? "Open in Outlook" : "Open in Google Calendar"}
              >
                {ownerAccount?.provider === "m365" ? "Outlook" : "Google Calendar"}
              </PopFootAct>
            )}
            <PopGrow />
            {/* Hide / show — for every event (keeps read-only calendars out of
                your way too); hiding never touches the server. */}
            {hiddenNow ? (
              <PopFootAct
                icon="eye"
                title="Show it on the board again"
                onClick={() => { const k = hiddenKeyFor(event); if (k) unhide(k); onClose(); }}
              />
            ) : (
              <PopFootAct
                icon="eye-off"
                title="Hide from the board — it stays on the calendar"
                onClick={() => { if (canHideSeries) setHideMode(true); else { hide(event, "THIS"); onClose(); } }}
              />
            )}
            {onConvertToTask && (
              <PopFootAct
                icon={<AltitudeIcon kind="task" size={15} />}
                title="Make it a task — the event is hidden"
                onClick={() => { onConvertToTask(); onClose(); }}
              />
            )}
            {editable && (
              <PopFootAct
                icon="trash"
                danger
                title="Delete this event"
                onClick={() => {
                  if (recurring || cancelNotifies) setConfirmDelete(true);
                  else {
                    eventMutations.deleteEvent({ id: event.id, scope: "THIS" });
                    onClose();
                  }
                }}
              />
            )}
          </PopFooter>
        )}
      </div>
      {editScope && (
        <RecurrenceScopeDialog
          mode={editScope.mode}
          onConfirm={confirmScope}
          onCancel={cancelScope}
        />
      )}
    </>,
    document.body,
  );
}

// ── SlotPopover — a time slot and the tasks it holds ─────────────────────
/** The same card as the task and event inspectors — the block's facts, then
 *  the work inside it (which is why the block exists). */
export const SLOT_POP_W = INSPECTOR_W;
const TASK_SLIDE_W = INSPECTOR_W;
/** Floor for the slide-out on a narrow window — below this it stops giving way
 *  and simply overhangs, rather than shrinking into an unreadable strip. */
const TASK_SLIDE_MIN_W = 300;
/** Two columns when there's room beside the block: the work inside it wide on
 *  the left (why a slot exists — "time that will hold several things"), its
 *  facts as a property column on the right, the way a project's record lays
 *  out its tasks and its properties. Without the room it stays one column. */
export const SLOT_WIDE_W = 640;

export function SlotPopover({
  slot,
  anchor,
  anchorEl,
  childTasks,
  taskMutations,
  slotMutations,
  recurrence,
  recurrenceMutations,
  labels,
  openTask = null,
  taskRecurrence = null,
  onOpenTask,
  onCloseTask,
  onConvertTaskToEvent,
  focusTitle = false,
  onOpenStanding,
  onClose,
}: {
  slot: Slot;
  anchor: DOMRect;
  anchorEl?: HTMLElement | null;
  focusTitle?: boolean;
  childTasks: Task[];
  taskMutations: ReturnType<typeof useTaskMutations>;
  slotMutations: ReturnType<typeof useSlotMutations>;
  recurrence: Recurrence | null;
  recurrenceMutations: ReturnType<typeof useRecurrenceMutations>;
  labels: Label[];
  /** Task detail slide-out — stays inside this shell so position never jumps. */
  openTask?: Task | null;
  taskRecurrence?: Recurrence | null;
  onOpenTask: (t: Task) => void;
  onCloseTask: () => void;
  onConvertTaskToEvent?: (t: Task, target?: CreateTarget) => void;
  /** D-263 — open the standing slot's page (its queue). Only for a repeating
   *  slot with an affinity; omitted, the popover is as it was. */
  onOpenStanding?: (seriesId: string) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(slot.title);
  const [naming, setNaming] = useState(false);
  // Nuvo's name for the block, waiting under the field — never in it, and never
  // on the grid, until a Tab or a tap takes it (P3).
  const [draft, setDraft] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const addRef = useRef<TaskComposerHandle>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const slotColRef = useRef<HTMLDivElement>(null);
  const { data: vertical } = useVertical();
  const { settings } = useSettings();
  const defaultDurationMins = settings?.default_task_duration_minutes ?? DEFAULT_DURATION_MINUTES;

  // Slot children are draggable OUT onto the calendar (or rail → inbox), reusing
  // FullCalendar's drop geometry. The reorder handle sits outside [data-task-drag]
  // so grabbing it never starts an FC drag — only the row body drags out.
  useEffect(() => {
    if (!slotColRef.current) return;
    const d = new Draggable(slotColRef.current, {
      itemSelector: "[data-task-drag]",
      minDistance: 6,
      eventData: (el) => ({
        title: el.getAttribute("data-task-title") ?? "task",
        duration: { minutes: Number(el.getAttribute("data-task-duration")) || 30 },
        create: true,
      }),
    });
    return () => d.destroy();
  }, []);

  // What the slot shows when unnamed — derived from its contents.
  const derivedTitle = deriveSlotTitle(slot, childTasks, vertical);

  const applyRepeat = (rule: RecurrenceRule | null) => applySlotRepeat(recurrenceMutations, slot, recurrence, rule);

  useEffect(() => setTitle(slot.title), [slot.id, slot.title]);

  // A block that was just made opens on its name. Selected, not just focused —
  // the derived name is a placeholder, so typing should replace it outright.
  useEffect(() => {
    if (!focusTitle) return;
    const el = titleRef.current;
    if (!el) return;
    el.focus();
    el.select();
  }, [focusTitle, slot.id]);

  /**
   * Ask Nuvo for the through-line of what's inside.
   *
   * The answer is a DRAFT: it waits under the field, and only a Tab or a tap
   * puts it on the block — nothing AI-written reaches the calendar until you
   * take it (P3). It never lands in the field itself, where blurring away would
   * have quietly saved it. The block already has a name before this is ever
   * asked, so a failure costs nothing; and a name you started typing first
   * wins — the draft is dropped, never written over you.
   */
  const askedFor = useRef<string | null>(null);
  const suggestName = async (quiet = false) => {
    if (naming || childTasks.length === 0) return;
    askedFor.current = slot.id;
    setNaming(true);
    try {
      const { data, error } = await supabase.functions.invoke("agent", {
        body: { nameSlot: { taskIds: childTasks.map((t) => t.id) } },
      });
      if (error) throw error;
      const name = String(data?.name ?? "").trim();
      if (!name) throw new Error("Nothing came back");
      if (titleRef.current?.value.trim()) return;
      setDraft(name);
    } catch (e) {
      if (!quiet) toast.error(e instanceof Error ? e.message : "Couldn't think of a name");
    } finally {
      setNaming(false);
    }
  };
  /** Take Nuvo's draft — the one promote step (P3). */
  const takeDraft = () => {
    if (!draft) return;
    setTitle(draft);
    slotMutations.updateSlot({ id: slot.id, patch: { title: draft } });
    setDraft(null);
  };
  // A block a drop just MADE is asked about at once: the draft is usually back
  // by the time you've read the derived name. A block its project names isn't
  // asked about, and offline nothing is — the derived name stands (P7).
  const hasChildren = childTasks.length > 0;
  useEffect(() => {
    if (!focusTitle || askedFor.current === slot.id) return;
    if (slot.title.trim() || slot.project_id || !hasChildren || !navigator.onLine) return;
    void suggestName(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTitle, slot.id, hasChildren]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // Commit the field being typed in (slot title, or the task slide-out's
        // title / notes) before it unmounts — they save on blur alone.
        if (shellRef.current) flushFocus(shellRef.current);
        if (openTask) onCloseTask();
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onCloseTask, openTask]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!shellRef.current || e.composedPath().includes(shellRef.current)) return;
      if (inNestedSurface(e)) return;
      // This click dismisses the popover only — mark it so the calendar
      // grid's own click-to-create handling (a separate system reacting to
      // the same physical click) skips opening a second, unwanted draft.
      markCalendarClickHandled();
      // Force any pending blur-to-commit edit (title/notes…) through before the
      // calendar grid's own mousedown handling (which calls preventDefault to
      // support click-drag) can suppress the native blur and drop it silently.
      if (shellRef.current.contains(document.activeElement)) {
        (document.activeElement as HTMLElement | null)?.blur();
      }
      if (openTask) onCloseTask();
      else onClose();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [onClose, onCloseTask, openTask]);

  // Two columns only where they fit beside the block — decided once per opening
  // (from the block's place), so the layout never flips while you work in it.
  const wide = useMemo(() => {
    const vw = window.innerWidth;
    return Math.max(vw - anchor.right, anchor.left) - 24 >= SLOT_WIDE_W;
  }, [anchor]);
  const colW = wide ? SLOT_WIDE_W : SLOT_POP_W;

  // Placement is computed for the slot column *alone* — the task slide-out is
  // never part of the flip math. So opening a task can't change where the slot
  // sits, and closing it can't change it back.
  const pos = useAnchoredPosition({
    anchorEl,
    anchorRect: anchor,
    popRef: shellRef,
    width: colW,
    gap: 10,
    align: "top",
    holdHeight: Boolean(openTask),
    onDismiss: onClose,
  });

  // The slide-out unfolds on whichever side of the column has more room, and
  // the shell is pinned by the column's *own* edge (`left` when it grows right,
  // `right` when it grows left). Width then changes without moving the column
  // one pixel — the earlier version pinned `left` always, so on a left-flipped
  // popover the whole panel lurched sideways as the pane opened.
  const colLeft = pos.left;
  const colRight = pos.left + colW;
  const roomRight = pos.viewportWidth - 8 - colRight;
  const roomLeft = colLeft - 8;
  const paneSide: "right" | "left" = roomRight >= roomLeft ? "right" : "left";
  const paneW = openTask
    ? Math.round(
        Math.min(TASK_SLIDE_W, Math.max(TASK_SLIDE_MIN_W, paneSide === "right" ? roomRight : roomLeft)),
      )
    : 0;

  const commitTitle = () =>
    title.trim() !== slot.title &&
    slotMutations.updateSlot({ id: slot.id, patch: { title: title.trim() } });

  // sorted for display: open first, completed at the bottom, then by sort_order.
  // Sorting by sort_order (not just array position) means an optimistic reorder
  // re-sorts instantly — no glitch waiting for the refetch to return new order.
  const ordered = [...childTasks].sort(
    (a, b) =>
      Number(a.status === "done") - Number(b.status === "done") || a.sort_order - b.sort_order,
  );
  const doneCount = ordered.filter((t) => t.status === "done").length;
  const totalMins = ordered.reduce((sum, t) => sum + (t.duration_minutes ?? defaultDurationMins), 0);

  const startDate = new Date(slot.start_time);
  const startHHMM = format(startDate, "HH:mm");
  const setTime = (hhmm: string) => {
    if (!hhmm) return;
    const [y, m, d] = slot.do_date.split("-").map(Number);
    const [h, min] = hhmm.split(":").map(Number);
    const nd = new Date(y, m - 1, d, h, min);
    slotMutations.updateSlot({
      id: slot.id,
      patch: { start_time: nd.toISOString(), do_date: slot.do_date },
    });
  };
  const setDate = (dateISO: string) => {
    if (!dateISO) return;
    const [y, m, d] = dateISO.split("-").map(Number);
    const nd = new Date(y, m - 1, d, startDate.getHours(), startDate.getMinutes());
    slotMutations.updateSlot({
      id: slot.id,
      patch: { start_time: nd.toISOString(), do_date: dateISO },
    });
  };

  const project = projectById(vertical, slot.project_id);
  const domain = domainById(vertical, slot.domain_id ?? project?.domainId ?? null);
  const [deferring, setDeferring] = useState(false);

  const setProject = (projectId: string) => {
    const p = projectById(vertical, projectId || null);
    const d = domainById(vertical, p?.domainId ?? null);
    slotMutations.updateSlot({
      id: slot.id,
      patch: {
        project_id: p?.id ?? null,
        domain_id: p?.domainId ?? null,
        color: d?.color ?? slot.color,
      },
    });
  };

  // A standing "domain slot": tag the block to a domain directly (no project
  // needed). With Repeat set, the weekly plan routes this domain's work here —
  // see docs/standing-slots.md. Clears any project so the affinity reads clean.
  const setDomain = (domainId: string) => {
    const d = domainById(vertical, domainId || null);
    slotMutations.updateSlot({
      id: slot.id,
      patch: {
        domain_id: d?.id ?? null,
        project_id: null,
        color: d?.color ?? slot.color,
      },
    });
  };

  // The masthead's one line — same read the values below let you change.
  const whenSummary = `${format(new Date(slot.do_date + "T12:00:00"), "EEE MMM d")} · ${span(
    startDate,
    new Date(startDate.getTime() + slot.duration_minutes * 60_000),
  )}`;
  const repeatLabel = recurrence ? describeRule(ruleOf(recurrence), slot.do_date) : null;

  const projectOptions = [
    { value: "", label: "No project" },
    ...vertical.projects
      .filter((p) => !isProjectComplete(p.status) || p.id === slot.project_id)
      .map((p) => {
        const d = domainById(vertical, p.domainId);
        return { value: p.id, label: p.name, icon: <Dot color={d?.color ?? "var(--faint)"} />, hint: d?.name };
      }),
  ];
  const domainOptions = [
    { value: "", label: "No domain" },
    ...vertical.domains.map((d) => ({ value: d.id, label: d.name, icon: <Dot color={d.color} /> })),
  ];

  // The block's facts and the work inside it — one column stacked, or two
  // side by side (`wide`): the same parts either way.
  const facts = (
    <>
          <PopRow icon="calendar" label="When">
            <PopDate label="Date" value={slot.do_date} onChange={setDate}>
              {format(new Date(slot.do_date + "T12:00:00"), "EEE MMM d")}
            </PopDate>
            <TimePicker value={startHHMM} onSelect={setTime} ariaLabel="Start time" />
            <PopPick
              label="Duration"
              value={String(slot.duration_minutes)}
              options={durationOptions(slot.duration_minutes, SLOT_DURATIONS)}
              onChange={(v) =>
                slotMutations.updateSlot({
                  id: slot.id,
                  patch: { duration_minutes: Number(v) },
                })
              }
            >
              {fmtDuration(slot.duration_minutes)}
            </PopPick>
          </PopRow>

          <PopRow icon="repeat" label="Repeat">
            <RepeatControl
              variant="value"
              anchorISO={slot.do_date}
              value={recurrence ? ruleOf(recurrence) : null}
              onChange={applyRepeat}
            />
          </PopRow>

          {/* Project drives the colour and the inheritance; a bare domain
              makes this a standing slot the weekly plan routes work into
              (docs/standing-slots.md). Only ever one affinity, never two. */}
          <PopRow icon="folder" label="For">
            <PopPick
              label="Project"
              value={slot.project_id ?? ""}
              options={projectOptions}
              onChange={setProject}
              empty={!project}
              lead={project ? <Dot color={domain?.color ?? "var(--faint)"} /> : undefined}
            >
              {project?.name ?? "No project"}
            </PopPick>
            {!slot.project_id && (
              <PopPick
                label="Domain"
                value={slot.domain_id ?? ""}
                options={domainOptions}
                onChange={setDomain}
                empty={!slot.domain_id}
                lead={slot.domain_id ? <Dot color={domain?.color ?? "var(--faint)"} /> : undefined}
              >
                {slot.domain_id ? (domain?.name ?? "Domain") : "No domain"}
              </PopPick>
            )}
            {slot.domain_id && !slot.project_id && recurrence && (
              <span className="insp-hint" title="A standing slot — the weekly plan routes this domain's work here.">
                Standing
              </span>
            )}
          </PopRow>

          <PopRow icon="bell" label="Remind" top>
            <ReminderSelect block className="min-w-0 flex-1" target={{ targetKind: "slot", targetId: slot.id }} />
          </PopRow>

    </>
  );
  const inside = (
    <>
          {/* The work inside it — the reason the block exists. */}
          <PopSection label="Inside" aside={totalMins > 0 ? `${fmtDuration(totalMins)} of tasks` : undefined}>
            {/* The app's one task list: TaskRow, the shared keys, the shared
                add box. Rows drag to reorder, onto the calendar (FullCalendar's
                Draggable on this column reads data-task-drag), or onto the rail
                to go back to the inbox. */}
            <div className="-mx-1.5 min-h-0 px-1.5">
              <TaskListView
                tasks={ordered}
                context={{ slot: { id: slot.id, do_date: slot.do_date, project_id: slot.project_id, domain_id: slot.domain_id } }}
                contextLabel={{ name: slot.title.trim() || derivedTitle, color: "var(--slot)" }}
                keyboard={!openTask}
                onOpen={(t) => onOpenTask(t)}
                flush
                whenShown
                composerRef={addRef}
                composerPlaceholder="Add a task"
                emptyHint="Nothing inside"
                dragData={() => ({})}
                dropZones={{
                  at: (x, y) => {
                    const under = document.elementFromPoint(x, y) as HTMLElement | null;
                    const onRail = Boolean(under?.closest("[data-rail-drop]"));
                    document.querySelector<HTMLElement>("[data-rail-drop]")?.classList.toggle("rail-drop-active", onRail);
                    return onRail ? "inbox" : null;
                  },
                  drop: (_zone, t) => {
                    document.querySelector<HTMLElement>("[data-rail-drop]")?.classList.remove("rail-drop-active");
                    taskMutations.backToInbox(t, { undo: "toast" });
                  },
                  label: () => "↩ Back to inbox",
                }}
                rowAction={(t) => (
                  <button
                    type="button"
                    aria-label={`Take “${t.title}” out of the slot`}
                    title="Out of this slot — it keeps its day"
                    onClick={(e) => {
                      e.stopPropagation();
                      taskMutations.removeFromSlot(t, { undo: "toast" });
                    }}
                    className="k-btn shrink-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"
                    data-kind="ghost"
                    data-size="xs"
                    data-icon=""
                  >
                    <Icon name="close" size={12} />
                  </button>
                )}
              />
            </div>
          </PopSection>
          {onOpenStanding && isStandingSlot(slot) && slot.recurrence_id && (
            <StandingDoor
              seriesId={slot.recurrence_id}
              name={slot.title.trim() || derivedTitle}
              onOpen={() => onOpenStanding(slot.recurrence_id!)}
            />
          )}
    </>
  );

  return createPortal(
    <div
      ref={shellRef}
      data-block-popover=""
      className="insp fixed z-50"
      style={{
        top: pos.top,
        // Pin the edge the column sits on, so `width` grows away from it.
        ...(paneSide === "right"
          ? { left: colLeft }
          : { right: Math.max(0, pos.viewportWidth - colRight) }),
        width: colW + paneW,
        maxHeight: Math.min(560, pos.maxHeight),
        flexDirection: paneSide === "left" ? "row-reverse" : "row",
        ["--pop-origin" as string]: pos.side === "right" ? "top left" : "top right",
      }}
    >
      {/* Slot column — fixed width; position is owned by the shell, not this pane */}
      <div ref={slotColRef} className="flex min-h-0 shrink-0 flex-col" data-wide={wide || undefined} style={{ width: colW }}>
        {/* Head — the block's name, then ONE line of when and how full. */}
        <PopMast
          dot={domain?.color ?? slot.color ?? "var(--slot)"}
          eyebrow={<span>Slot</span>}
          meta={
            <>
              <span>{whenSummary}</span>
              {repeatLabel && (
                <>
                  <PopMetaDot />
                  <span title="Repeats">{repeatLabel}</span>
                </>
              )}
              {ordered.length > 0 && (
                <>
                  <PopMetaDot />
                  <span>
                    {doneCount} of {ordered.length} done
                  </span>
                </>
              )}
            </>
          }
          under={
            !slot.title.trim() && draft && !title.trim() ? (
              <button
                type="button"
                onClick={takeDraft}
                className="insp-v"
                data-on=""
                title="Use Nuvo's name for this block"
                aria-label={`Use Nuvo's name: ${draft}`}
              >
                <Icon name="sparkles" size={12} />
                <span>{draft}</span>
                <Kbd keys="⇥" />
              </button>
            ) : !slot.title.trim() && childTasks.length > 0 ? (
              <Button
                size="xs"
                kind="ghost"
                className="-ml-2"
                icon={<Icon name="sparkles" size={12} />}
                onClick={() => void suggestName()}
                disabled={naming}
                title="Ask Nuvo for the through-line of what's inside"
              >
                {naming ? "Thinking…" : "Suggest a name"}
              </Button>
            ) : undefined
          }
        >
          <input
            ref={titleRef}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitTitle();
              else if (e.key === "Tab" && !e.shiftKey && draft && !title.trim()) {
                e.preventDefault();
                takeDraft();
              }
            }}
            className="insp-title-input"
            placeholder={derivedTitle}
            aria-label="Slot name"
          />
        </PopMast>

        {wide ? (
          <div className="slot-pop-cols">
            <div className="insp-body slot-pop-main">{inside}</div>
            <div className="insp-body slot-pop-side" aria-label="Slot details">{facts}</div>
          </div>
        ) : (
          <PopBody>
            {facts}
            {inside}
          </PopBody>
        )}

        {deferring && (
          <div className="insp-ask">
            <SlotDeferPanel slot={slot} onDone={onClose} />
          </div>
        )}

        <PopFooter>
          <PopGrow />
          {/* Unschedule (D-248): project time's way off — Delete only removes the block. */}
          {slot.project_id && (
            <PopFootAct expanded={deferring} onClick={() => setDeferring((v) => !v)}>
              Unschedule…
            </PopFootAct>
          )}
          <SlotDeleteButton
            quiet
            recurring={Boolean(slot.recurrence_id && recurrence)}
            taskCount={ordered.length}
            dayLabel={format(new Date(slot.do_date + "T12:00:00"), "MMM d")}
            onDelete={(scope: SlotDeleteScope, deleteTasks: boolean) => {
              // Keep (default): children fall back onto the day, un-slotted (the
              // FK sets slot_id null). Delete: trash them with the slot.
              deleteSlotScoped({ slotMutations, recurrenceMutations, taskMutations }, slot, recurrence, ordered, scope, deleteTasks);
              onClose();
            }}
          />
        </PopFooter>
      </div>

      {/* Task slide-out — same shell, unfolds beside the slot column. No
          transition: a click-to-open inspector lands instantly. */}
      <div
        className="flex min-h-0 shrink-0 flex-col overflow-hidden"
        style={{
          width: paneW,
          ...(openTask
            ? paneSide === "right"
              ? { borderLeft: "1px solid var(--line-1)" }
              : { borderRight: "1px solid var(--line-1)" }
            : {}),
        }}
      >
        {openTask && (
          <TaskPopover
            variant="slideout"
            task={openTask}
            anchor={anchor}
            labels={labels}
            mutations={taskMutations}
            recurrence={taskRecurrence}
            recurrenceMutations={recurrenceMutations}
            onClose={onCloseTask}
            onBack={onCloseTask}
            backLabel={slot.title.trim() || derivedTitle}
            onConvertToEvent={
              onConvertTaskToEvent ? (target) => onConvertTaskToEvent(openTask, target) : undefined
            }
          />
        )}
      </div>
    </div>,
    document.body,
  );
}

/** The lengths a slot is offered — a block that holds several things. */
const SLOT_DURATIONS = [30, 45, 60, 90, 120, 180, 240, 360, 480] as const;

/** What an agent said back about this task (D-250) — done or handed back,
 *  with its note. Absent unless the task was ever handed off. */
function HandoffReplies({ task }: { task: Task }) {
  const { data: agents = [] } = useHandoffAgents();
  // After "back" the task has no handed_to — that's when the agent's note matters most.
  const { data: history = [] } = useTaskHandoffs(task.id, Boolean(task.handed_to) || agents.length > 0);
  const replies = history.filter((h) => h.outcome !== "open" && h.agent_note).slice(0, 2);
  if (!replies.length) return null;
  const word: Record<string, string> = { done: "Done", back: "Handed back", recalled: "Taken back" };
  return (
    <PopSection label="Hand-off">
      {replies.map((h) => (
        <p key={h.id} className="text-body" data-selectable="">
          <span className="text-muted">
            {word[h.outcome] ?? h.outcome} · {agentName(agents, h.connection_id)}:{" "}
          </span>
          {h.agent_note}
        </p>
      ))}
    </PopSection>
  );
}

/** The door from a standing slot's block to its page (D-263): the next two in
 *  line, then the full-width act. Reads the same queue the page does. */
function StandingDoor({ seriesId, name, onOpen }: { seriesId: string; name: string; onOpen: () => void }) {
  const { queue } = useQueuedHead(seriesId);
  return (
    <>
      {queue.length > 0 && (
        <PopSection label="Next in line">
          <ul className="flex flex-col gap-1 py-1">
            {queue.slice(0, 2).map((t) => (
              <li key={t.id} className="text-body truncate" style={{ color: "var(--muted)" }}>
                {t.title}
              </li>
            ))}
          </ul>
        </PopSection>
      )}
      <div className="px-1 pb-1 pt-2">
        <Button kind="primary" size="md" full onClick={onOpen} trailing={<span className="mono opacity-80">{queue.length} queued</span>}>
          Open {name}
        </Button>
      </div>
    </>
  );
}
