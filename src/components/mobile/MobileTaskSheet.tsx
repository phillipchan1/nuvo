import { moveToDay, trashTaskScoped } from "../tasks/TaskActionsMenu";
import { useTaskToEvent } from "../../hooks/useTaskToEvent";
import { duplicateTaskInput } from "../../lib/taskActs";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { reachToCrown } from "../../lib/motion";
import type { Label, Task } from "../../lib/types";
import { DEFAULT_DURATION_MINUTES, DURATION_PRESETS, restingStatus, ruleOf } from "../../lib/types";
import { useScheduledTasks, type useTaskMutations } from "../../hooks/useTasks";
import { useSlotTasks, useSlots, type useSlotMutations } from "../../hooks/useSlots";
import type { useVertical } from "../../hooks/useVertical";
import { useRecurrenceMutations, useRecurrences } from "../../hooks/useRecurrence";
import { todayISO, tomorrowISO, nextWeekISO, fmtDuration, parseDateISO, clockInputValue } from "../../lib/dates";
import { blockDesignation, deriveSlotTitle, slotPickDay, slotPicksFor, type SlotPick } from "../../lib/slots";
import {
  domainById,
  initiativeById,
  isProjectComplete,
  projectById,
  taskDomainColor,
  taskDomainId,
  taskInitiativeId,
} from "../../lib/vertical";
import type { RecurrenceRule } from "../../lib/recurrence";
import { RepeatControl } from "../RecurrencePicker";
import ReminderSelect from "../ReminderSelect";
import TaskNotes from "../TaskNotes";
import TaskSteps from "../TaskSteps";
import { MobileHandoff } from "./MobileHandoff";
import Sheet, { flushFocus } from "./Sheet";
import { at, span } from "./dayPlan";
import { useSettings } from "../../hooks/useSettings";
import DomainSymbol from "../domain/DomainSymbol";
import { Icon } from "../Icon";
import { Dot, IconButton, TaskCheck } from "../kit";
import { TouchButton } from "./touch";
import { useQueueInto, useStandingSeries } from "../../hooks/useStandingQueue";
import {
  ActionRow,
  AutoText,
  Chip,
  ChipGrid,
  DestructiveRow,
  FactRow,
  MetaDot,
  PickSheet,
  type PickRow,
  RowList,
  SHEET_BODY,
  SHEET_SCROLL,
  SheetMast,
  SheetSection,
  SheetStrip,
  dayWord,
  useSheetTitle,
} from "./sheetKit";

type Mutations = ReturnType<typeof useTaskMutations>;
type SlotMutations = ReturnType<typeof useSlotMutations>;
type Vertical = ReturnType<typeof useVertical>["data"];

/** Three lines of notes, in `ph-field`'s box: the read face and the textarea
 *  that replaces it under your finger must be the same height. */
const NOTES_MIN_H = "calc(3 * 1.3em + 22px)";

const pickId = (p: SlotPick) => (p.kind === "slot" ? `slot:${p.slot.id}` : `task:${p.task.id}`);

/** Explicit triage on phone — toast is the only undo path (no ⌘Z). */
const TRIAGE_UNDO = { undo: "toast" as const };

// The ONE phone surface for a task — the mobile stand-in for the desktop's
// anchored task popover. A Today row, a project's work, a slot's child, a block
// on the Day canvas: every tap on a task opens THIS (D-111, "one grammar per
// noun"). A block on the calendar used to open a second, thinner "Task block"
// sheet with an "Edit task" door into this one; the only thing it had that this
// lacked — taking the task back off the calendar — is a row here now.
//
// Order is what a thumb does in the first five seconds: finish it, move it, read
// or add the words (steps, notes) — and only then the properties, as hairline
// rows. The words used to sit two screens down, under eight duration chips, a
// Remind box and a chip for every project in the account.
export default function MobileTaskSheet({
  task,
  labels,
  vertical,
  mutations,
  slotMutations,
  accent,
  onClose,
  onAskNuvo,
  onToggleWeek,
}: {
  task: Task;
  labels: Label[];
  vertical: Vertical;
  mutations: Mutations;
  /** Put in a slot — the desktop's drop-on-a-block acts, by tap (D-172). */
  slotMutations: SlotMutations;
  accent?: string | null;
  onClose: () => void;
  onAskNuvo?: (seed: string, say?: string) => void;
  /** Commit to / take off this week — the shell's `useWeekCommitAct` (it holds
   *  the vertical store this sheet only reads). Omitted, the row isn't offered. */
  onToggleWeek?: (task: Task) => void;
}) {
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes);
  const done = task.status === "done";
  const currentLabels = new Set((task.task_labels ?? []).map((tl) => tl.label_id));
  const [showDatePick, setShowDatePick] = useState(false);
  const [picker, setPicker] = useState<"project" | "domain" | "slot" | "trash" | null>(null);
  const taskToEvent = useTaskToEvent(mutations);
  const { settings } = useSettings();
  const defaultDurationMins = settings?.default_task_duration_minutes ?? DEFAULT_DURATION_MINUTES;
  const { data: recurrences = [] } = useRecurrences();
  const recurrenceMutations = useRecurrenceMutations();
  const recurrence = useMemo(
    () => (task.recurrence_id ? recurrences.find((r) => r.id === task.recurrence_id) ?? null : null),
    [recurrences, task.recurrence_id],
  );
  const anchorISO = task.do_date ?? todayISO();
  const repeatRule: RecurrenceRule | null = recurrence ? ruleOf(recurrence) : null;

  const onRepeatChange = async (rule: RecurrenceRule | null) => {
    const template = {
      title: latest().title,
      duration_minutes: task.duration_minutes ?? defaultDurationMins,
      time_of_day_minutes: task.start_time
        ? new Date(task.start_time).getHours() * 60 + new Date(task.start_time).getMinutes()
        : null,
      project_id: task.project_id,
      domain_id: task.domain_id,
      priority: task.priority,
    };
    if (!rule) {
      if (recurrence) await recurrenceMutations.stopSeries(recurrence, anchorISO);
      return;
    }
    if (recurrence) {
      await recurrenceMutations.updateSeries(recurrence, rule, template);
    } else {
      await recurrenceMutations.convertToSeries("task", task, rule, template);
    }
  };

  // What we last SENT, not what the prop says: the prop lags the write by a
  // render, so two commits in one tick (the field's blur, then the sheet
  // closing) would otherwise both see "changed" and write twice.
  const sent = useRef({ title: task.title, notes: task.notes });
  const commitRef = useRef<() => void>(() => {});

  const commitTitle = () => {
    const next = title.trim();
    // An emptied title isn't a rename — put the old one back rather than leave
    // a blank hero that was never saved.
    if (!next) {
      setTitle(sent.current.title);
      return;
    }
    if (next === sent.current.title) return;
    sent.current.title = next;
    mutations.patchTask(task.id, { title: next });
  };
  const commitNotes = () => {
    if (notes === sent.current.notes) return;
    sent.current.notes = notes;
    mutations.patchTask(task.id, { notes });
  };
  commitRef.current = () => {
    commitTitle();
    commitNotes();
  };

  // iOS fires no blur when the sheet closes, when the app is backgrounded or
  // when a tap lands on ✕ — a button never takes focus in Safari — so an edit
  // typed and then dismissed was lost. Every way out of the sheet flushes first.
  // Blurring the focused field first is what flushes the ones this sheet
  // doesn't hold — a step typed but not entered, a step mid-rename (`flushFocus`).
  const close = () => {
    flushFocus();
    commitRef.current();
    onClose();
  };

  /** The task as it stands NOW — the render's `task` is a frame behind an edit
   *  committed this tick, so an act that copies it (duplicate, make it an
   *  event) would copy the old title. Flushes first. */
  const latest = (): Task => {
    flushFocus();
    commitRef.current();
    return { ...task, title: sent.current.title, notes: sent.current.notes };
  };

  // Backgrounding the app mid-edit (home swipe, app switch) never fires blur on
  // iOS — commit on the way out so the edit isn't lost.
  useVisibilityFlush(() => commitRef.current());

  // A timed block keeps its clock when it moves day — the desktop's `moveToDay`,
  // imported rather than re-said. These chips used `planFor`, which clears the
  // start time: "Tomorrow" on a 9am block quietly made it an anytime task.
  const planChips: { label: string; run: () => void; active?: boolean }[] = [
    { label: "Today", run: () => moveToDay(mutations, task, todayISO()), active: task.do_date === todayISO() },
    { label: "Tomorrow", run: () => moveToDay(mutations, task, tomorrowISO()), active: task.do_date === tomorrowISO() },
    { label: "Next week", run: () => moveToDay(mutations, task, nextWeekISO()) },
  ];

  // the domain the task actually counts toward — its parent's, not its own stale
  // copy (see `resolveDomainId`), so the chips agree with the hours ledger
  const effectiveDomainId = taskDomainId(vertical, task);
  const domain = domainById(vertical, effectiveDomainId);
  const project = projectById(vertical, task.project_id);
  const initiative = initiativeById(vertical, taskInitiativeId(vertical, task));
  // Parented by a project OR straight by an initiative: the domain is inherited,
  // so it is a read in the mast, never a control (setting it would do nothing).
  const parented = Boolean(project || initiative);

  const setDomain = (domainId: string) => {
    mutations.patchTask(task.id, { domain_id: domainId || null });
  };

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

  const priorities: { value: Task["priority"]; label: string; color: string }[] = [
    { value: "high", label: "High", color: "var(--signal)" },
    { value: "medium", label: "Medium", color: "var(--accent)" },
    { value: "low", label: "Low", color: "var(--muted)" },
    { value: "none", label: "None", color: "var(--line-2)" },
  ];

  // The ONE muted line under the name: when it is, and how long it is.
  const start = task.start_time ? new Date(task.start_time) : null;
  const end = start && task.duration_minutes ? new Date(start.getTime() + task.duration_minutes * 60_000) : null;
  const when = start
    ? `${dayWord(start)} · ${end ? span(start, end) : at(start)}`
    : task.do_date
      ? dayWord(parseDateISO(task.do_date))
      : task.status === "inbox"
        ? "Inbox"
        : "No date";
  const length = start && end ? null : task.duration_minutes ? fmtDuration(task.duration_minutes) : null;

  const { title: sheetTitle, onContentScroll } = useSheetTitle("Task", title);

  const askNuvo = () => {
    if (!onAskNuvo) return;
    const { title: name } = latest();
    const seed = start
      ? `I have a task block: "${name}" at ${span(start, end ?? new Date(start.getTime() + 30 * 60_000))}. Help me think about it.`
      : `I have a task: "${name}". Help me think about it.`;
    onAskNuvo(seed, `Help me with “${name}”`);
    onClose();
  };

  const openProjects = vertical.projects.filter((p) => !isProjectComplete(p.status) || p.id === task.project_id);

  // ── Put in a slot ── The phone's calendar has no drag, so this is how a task
  // gets onto another block: the desktop's drop, by tap (D-172). WHAT gathers is
  // `slotPicksFor`'s call, made from `gatherActFor` — never decided here.
  const pickDay = slotPickDay(task, todayISO());
  const [dayStartISO, dayEndISO] = useMemo(() => {
    const s = parseDateISO(pickDay);
    const e = new Date(s);
    e.setDate(e.getDate() + 1);
    return [s.toISOString(), e.toISOString()];
  }, [pickDay]);
  const { data: daySlots = [] } = useSlots(dayStartISO, dayEndISO);
  const { data: dayTasks = [] } = useScheduledTasks(dayStartISO, dayEndISO);
  const daySlotIds = useMemo(() => daySlots.map((s) => s.id), [daySlots]);
  const { data: daySlotChildren = [] } = useSlotTasks(daySlotIds);
  const childrenOf = useMemo(() => {
    const by = new Map<string, Task[]>();
    for (const c of daySlotChildren) {
      if (!c.slot_id) continue;
      const list = by.get(c.slot_id);
      if (list) list.push(c);
      else by.set(c.slot_id, [c]);
    }
    return (slotId: string) => by.get(slotId) ?? [];
  }, [daySlotChildren]);
  const slotPicks = useMemo(
    () => slotPicksFor(task, pickDay, { slots: daySlots, tasks: dayTasks }),
    [task, pickDay, daySlots, dayTasks],
  );
  const inSlot = task.slot_id ? daySlots.find((s) => s.id === task.slot_id) ?? null : null;

  const slotRows: PickRow[] = slotPicks.map((p) => {
    if (p.kind === "slot") {
      const s = p.slot;
      const held = childrenOf(s.id).filter((c) => c.status !== "trashed");
      const from = new Date(s.start_time);
      return {
        id: pickId(p),
        name: deriveSlotTitle(s, held, vertical),
        sub: `${blockDesignation({ kind: s.project_id ? "project" : "slot", holds: held.length })} · ${span(from, new Date(from.getTime() + s.duration_minutes * 60_000))}`,
        color: s.color ?? taskDomainColor(vertical, { domain_id: s.domain_id, project_id: s.project_id, initiative_id: null }) ?? "var(--slot)",
      };
    }
    const t = p.task;
    const from = new Date(t.start_time!);
    return {
      id: pickId(p),
      name: t.title,
      sub: `${blockDesignation({ kind: "task" })} · ${span(from, new Date(from.getTime() + (t.duration_minutes ?? defaultDurationMins) * 60_000))}`,
      color: taskDomainColor(vertical, t),
    };
  });
  // A standing slot's queue is a slot too, from the hand's side (D-263): the
  // same list carries "wait for Leadership strategy" below today's blocks, so
  // an Inbox capture reaches a queue in two taps without opening the slot.
  const { data: standing = [] } = useStandingSeries();
  const queueInto = useQueueInto();
  const queueRows: PickRow[] =
    task.parent_task_id || done || task.status === "trashed"
      ? []
      : standing
          .filter((r) => r.active && !(task.standing_id === r.id && !task.do_date))
          .sort((a, b) => a.title.localeCompare(b.title))
          .map((r) => ({
            id: `queue:${r.id}`,
            name: r.title,
            sub: "Queue · waits for its next sitting",
            color: taskDomainColor(vertical, { domain_id: r.domain_id, project_id: r.project_id, initiative_id: null }) ?? "var(--slot)",
            lead: <Icon name="repeat" size={18} className="text-muted" />,
          }));
  const pickRows = [...slotRows, ...queueRows];
  const pickDayWord = dayWord(parseDateISO(pickDay));
  const slotNote = slotRows.length
    ? `Blocks ${pickDayWord === "Today" || pickDayWord === "Tomorrow" ? pickDayWord.toLowerCase() : `on ${pickDayWord}`}. Picking a task makes one slot of the two.`
    : undefined;

  /** A repeating occurrence placed by hand keeps its new place, as the
   *  Schedule's drop does — and only AFTER the act: the outbox folds a row's
   *  later patch into its earliest queued op, so a mark queued first would carry
   *  `slot_id` to the server ahead of the slot's own insert (D-170). */
  const keepPlaced = (placed: Task[]) =>
    placed.forEach((t) => {
      if (t.recurrence_id && !t.recurrence_overridden) mutations.patchTask(t.id, { recurrence_overridden: true });
    });

  const putInSlot = (id: string) => {
    if (id.startsWith("queue:")) {
      const seriesId = id.slice("queue:".length);
      const name = standing.find((r) => r.id === seriesId)?.title ?? "the queue";
      void queueInto(seriesId, [task]).then(([pick]) => {
        if (pick) mutations.patchTask(task.id, pick.patch, { label: `${task.title} → ${name} queue` });
      });
      setPicker(null);
      onClose();
      return;
    }
    const pick = slotPicks.find((p) => pickId(p) === id);
    if (!pick) return;
    // THE REACH (D-202): loose project work just got a time, so one mark rides
    // from the row you picked to the project's mark in the Calendar's crown —
    // its pip when shut, its track when open. Read off the picked row NOW,
    // before the sheets close; a no-op when no crown is mounted (any other tab).
    if (task.project_id && !task.start_time && !task.slot_id) {
      const from = document.querySelector(`[data-pick-id="${CSS.escape(id)}"]`);
      void reachToCrown(from, task.project_id, taskDomainColor(vertical, task));
    }
    if (pick.kind === "slot") {
      slotMutations.gatherIntoSlot(pick.slot, [task], childrenOf(pick.slot.id));
      keepPlaced([task]);
    } else {
      // The block you pick doesn't move: the new slot starts at its time.
      void slotMutations
        .createSlotWith([pick.task, task], new Date(pick.task.start_time!), (t) => taskDomainId(vertical, t))
        .catch((e) => {
          console.warn("[nuvo] make-a-slot failed:", e);
          toast.error("Couldn't make that slot — the tasks are unchanged");
        });
      keepPlaced([pick.task, task]);
    }
    close();
  };

  // ── The acts the desktop reaches by right-click (D-177) ──────────────────
  const inWeek = Boolean(task.sprint_id && task.sprint_id === vertical.sprint?.id);
  const duplicate = () => {
    const now = latest();
    void mutations.create(duplicateTaskInput(now, crypto.randomUUID()), {
      undo: "toast",
      label: `Duplicated — ${now.title}`,
    });
    onClose();
  };
  const toEvent = () => {
    const now = latest();
    onClose();
    void taskToEvent(now);
  };
  const trashScoped = (scope: string) => {
    trashTaskScoped(mutations, recurrenceMutations, recurrence, task, scope as "THIS" | "FOLLOWING" | "ALL");
    onClose();
  };

  return (
    <>
      <Sheet docked onClose={close} title={sheetTitle} onContentScroll={onContentScroll} contentClassName={SHEET_SCROLL}>
        <div className={SHEET_BODY}>
          <SheetMast
            color={accent ?? domain?.color}
            // Finishing it is the first thing a thumb does, so the check stands
            // beside the name — the same 20px TaskCheck every list draws. It
            // closes the sheet behind it, as the big "Mark done" button did.
            lead={
              <TaskCheck
                size="lg"
                checked={done}
                label={done ? "Reopen" : "Mark done"}
                onChange={() => {
                  done ? mutations.uncomplete(task) : mutations.complete(task);
                  close();
                }}
              />
            }
            crumb={
              parented ? (
                <>
                  <span className="flex shrink-0 items-center gap-1" style={{ color: domain?.color }}>
                    <DomainSymbol value={domain?.icon} size={13} />
                    {domain?.name ?? "Domain"}
                  </span>
                  {initiative && (
                    <>
                      <Icon name="chevron-right" size={12} className="shrink-0 text-[var(--faint)]" />
                      <span className="truncate">{initiative.name}</span>
                    </>
                  )}
                  {project && (
                    <>
                      <Icon name="chevron-right" size={12} className="shrink-0 text-[var(--faint)]" />
                      <span className="truncate">{project.name}</span>
                    </>
                  )}
                </>
              ) : undefined
            }
            meta={
              <>
                <span>{when}</span>
                {length && (
                  <>
                    <MetaDot />
                    <span>{length}</span>
                  </>
                )}
                {inSlot && (
                  <>
                    <MetaDot />
                    <span className="truncate">in {deriveSlotTitle(inSlot, childrenOf(inSlot.id), vertical)}</span>
                  </>
                )}
              </>
            }
          >
            <AutoText
              value={title}
              onChange={setTitle}
              onBlur={commitTitle}
              label="Task title"
              single
              className={`ph-mast-title ${done ? "!text-[var(--faint)] line-through" : ""}`}
            />
          </SheetMast>

          {/* The strip — moving it is the other thing you opened it for. Put in
              a slot only when there is something to put it with: a door that
              opens an empty list is a dead end. */}
          <SheetStrip>
            <TouchButton icon={<Icon name="calendar" size={16} />} active={showDatePick} onClick={() => setShowDatePick((v) => !v)}>
              Reschedule
            </TouchButton>
            {pickRows.length > 0 && (
              <TouchButton icon={<Icon name="clock" size={16} />} onClick={() => setPicker("slot")}>
                Put in a slot
              </TouchButton>
            )}
          </SheetStrip>
          {showDatePick && <DateTimePicker task={task} mutations={mutations} onDone={close} />}

          <SheetSection label="Plan">
            <ChipGrid cols={2}>
              {planChips.map((c) => (
                <Chip key={c.label} on={c.active} onClick={() => { c.run(); close(); }}>
                  {c.label}
                </Chip>
              ))}
              <Chip on={task.status === "inbox"} onClick={() => { mutations.backToInbox(task, TRIAGE_UNDO); close(); }}>
                Inbox
              </Chip>
            </ChipGrid>
          </SheetSection>

          <SheetSection label="Duration">
            <ChipGrid cols={4}>
              {DURATION_PRESETS.map((m) => (
                <Chip
                  key={m}
                  on={(task.duration_minutes ?? defaultDurationMins) === m}
                  onClick={() => mutations.patchTask(task.id, { duration_minutes: m })}
                >
                  {fmtDuration(m)}
                </Chip>
              ))}
            </ChipGrid>
          </SheetSection>

          <SheetSection label="Steps">
            <TaskSteps task={task} mutations={mutations} touch />
          </SheetSection>

          <SheetSection label="Notes">
            <TaskNotes
              value={notes}
              onBlur={commitNotes}
              // The read face wears the textarea's box exactly — `ph-field`, three
              // rows tall — so a number turning tappable never moves the sheet.
              readClassName="ph-field"
              readStyle={{ minHeight: NOTES_MIN_H }}
              renderEditor={({ inputRef, onFocus, onBlur }) => (
                <AutoText
                  value={notes}
                  onChange={setNotes}
                  onBlur={onBlur}
                  onFocus={onFocus}
                  inputRef={inputRef}
                  label="Notes"
                  placeholder="Add notes"
                  minRows={3}
                  className="ph-field"
                />
              )}
            />
          </SheetSection>

          <SheetSection>
            <RowList>
              <FactRow
                icon="package"
                label="Project"
                value={project?.name ?? "None"}
                valueColor={project ? "var(--ink)" : null}
                onClick={() => setPicker("project")}
              />
              {/* Loose only — see `parented`. */}
              {!parented && (
                <FactRow
                  lead={
                    <span style={{ color: domain?.color }}>
                      <DomainSymbol value={domain?.icon} size={18} />
                    </span>
                  }
                  label="Domain"
                  value={domain?.name ?? "None"}
                  valueColor={domain ? "var(--ink)" : null}
                  onClick={() => setPicker("domain")}
                />
              )}
              <RepeatControl anchorISO={anchorISO} value={repeatRule} onChange={(r) => void onRepeatChange(r)} variant="row" />
              {/* Deadline — the one date that isn't a plan. A native date input
                  is iOS's own wheel: no cursor popover, no form. */}
              <DeadlineRow
                value={task.deadline}
                onChange={(d) => mutations.patchTask(task.id, { deadline: d })}
              />
              {/* Remind — a block, a day, or a deadline. Untimed days have no default. */}
              {(task.start_time || task.do_date) && (
                <RemindRow caption={task.deadline ? "When it starts" : undefined}>
                  <ReminderSelect
                    block
                    chevron
                    target={{ targetKind: "task", targetId: task.id, anchor: "start", allDay: !task.start_time }}
                  />
                </RemindRow>
              )}
              {task.deadline && (
                <RemindRow caption="When it’s due">
                  <ReminderSelect block chevron target={{ targetKind: "task", targetId: task.id, anchor: "deadline" }} />
                </RemindRow>
              )}
            </RowList>
          </SheetSection>

          <SheetSection label="Priority">
            <ChipGrid cols={4} narrowCols={2}>
              {priorities.map((p) => (
                <Chip key={p.value} on={task.priority === p.value} onClick={() => mutations.patchTask(task.id, { priority: p.value })}>
                  <Dot color={p.color} shape="round" size="sm" />
                  {p.label}
                </Chip>
              ))}
            </ChipGrid>
          </SheetSection>

          {labels.length > 0 && (
            <SheetSection label="Labels">
              <div className="flex flex-wrap gap-1.5">
                {labels.map((l) => {
                  const on = currentLabels.has(l.id);
                  return (
                    <button
                      key={l.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        const next = new Set(currentLabels);
                        on ? next.delete(l.id) : next.add(l.id);
                        mutations.setLabels(task.id, [...next]);
                      }}
                      className="ph-chip"
                    >
                      <Dot color={l.color} shape="round" size="sm" />
                      {l.name}
                    </button>
                  );
                })}
              </div>
            </SheetSection>
          )}

          <MobileHandoff task={task} onDone={close} />

          <SheetSection>
            <RowList>
              {onAskNuvo && <ActionRow glyph="✦" label="Ask Nuvo" onClick={askNuvo} />}
              {onToggleWeek && !done && (
                <ActionRow
                  icon="agenda"
                  label={inWeek ? "Take off this week" : "Commit to this week"}
                  onClick={() => {
                    onToggleWeek(task);
                    close();
                  }}
                />
              )}
              <ActionRow icon="copy" label="Duplicate" onClick={duplicate} />
              {/* Who else needs to see it (D-149's line between Task and
                  Event): the block becomes a meeting on your default calendar. */}
              {task.start_time && !done && <ActionRow icon="users" label="Make it an event" onClick={toEvent} />}
              {task.start_time && (
                <ActionRow
                  quiet
                  icon="calendar"
                  label="Remove from calendar"
                  onClick={() => {
                    mutations.unblock(task);
                    close();
                  }}
                />
              )}
            </RowList>
          </SheetSection>

          <DestructiveRow
            label={recurrence ? "Trash…" : "Trash"}
            confirm={false}
            onConfirm={() => {
              // A repeating task asks which occurrences — the desktop's menu
              // question. Plain trash on an occurrence let the series stamp it
              // straight back, and there was no way to end the series here.
              if (recurrence) {
                setPicker("trash");
                return;
              }
              mutations.trash(task);
              onClose();
            }}
          />
        </div>
      </Sheet>

      {picker === "project" && (
        <PickSheet
          title="Project"
          rows={openProjects.map((p) => {
            const d = domainById(vertical, p.domainId);
            return { id: p.id, name: p.name, sub: d?.name, color: d?.color };
          })}
          value={task.project_id}
          noneLabel="No project"
          onPick={setProject}
          onClose={() => setPicker(null)}
        />
      )}
      {picker === "domain" && (
        <PickSheet
          title="Domain"
          rows={vertical.domains.map((d) => ({
            id: d.id,
            name: d.name,
            color: d.color,
            lead: <DomainSymbol value={d.icon} size={18} />,
          }))}
          value={domain?.id ?? null}
          noneLabel="No domain"
          onPick={setDomain}
          onClose={() => setPicker(null)}
        />
      )}
      {picker === "trash" && (
        <PickSheet
          title="Trash a repeating task"
          rows={[
            { id: "THIS", name: "This occurrence", lead: <Icon name="trash" size={18} className="text-muted" /> },
            { id: "FOLLOWING", name: "This and following", lead: <Icon name="repeat" size={18} className="text-muted" /> },
            { id: "ALL", name: "The whole series", lead: <Icon name="repeat" size={18} className="text-muted" /> },
          ]}
          value={null}
          onPick={trashScoped}
          onClose={() => setPicker(null)}
        />
      )}
      {picker === "slot" && (
        <PickSheet
          title="Put in a slot"
          note={slotNote}
          rows={pickRows}
          value={null}
          onPick={putInSlot}
          onClose={() => setPicker(null)}
        />
      )}
    </>
  );
}

/** Backgrounding the app never fires a blur on iOS; flush on the way out. */
function useVisibilityFlush(flush: () => void) {
  const ref = useRef(flush);
  ref.current = flush;
  useEffect(() => {
    const run = () => ref.current();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") run();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", run);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", run);
    };
  }, []);
}

/** A reminder row in the hairline list: the bell hangs in the same gutter as
 *  every other row's glyph, the wheel fills the rest. `caption` says WHICH
 *  reminder it is when there are two (a start and a deadline) — it was a tag
 *  stranded after the chevron, at the far edge, where nothing read it. */
function RemindRow({ children, caption }: { children: React.ReactNode; caption?: string }) {
  return (
    <div>
      {caption && <div className="pt-2.5 text-caption text-muted" style={{ paddingLeft: 32 }}>{caption}</div>}
      <div className="flex items-start gap-3">
        <span className="ph-row-lead h-12">
          <Icon name="bell" size={18} />
        </span>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}

function DateTimePicker({
  task,
  mutations,
  onDone,
}: {
  task: Task;
  mutations: Mutations;
  onDone: () => void;
}) {
  const [date, setDate] = useState(task.do_date ?? todayISO());
  const [time, setTime] = useState(clockInputValue(task.start_time));

  const apply = () => {
    if (time) {
      const [h, m] = time.split(":").map(Number);
      const [y, mo, d] = date.split("-").map(Number);
      mutations.block(task, new Date(y, mo - 1, d, h, m), undefined, TRIAGE_UNDO);
    } else {
      mutations.planFor(task, date, TRIAGE_UNDO);
    }
    onDone();
  };

  // Set sits ABOVE the pickers: the iOS wheel rises from the screen bottom and
  // covers the lower half of this bottom sheet, so a trailing button could
  // never be reached while a wheel was open.
  return (
    <div className="mt-3 grid grid-cols-2 gap-2">
      <TouchButton kind="primary" full className="col-span-2" onClick={apply}>
        Set date{time ? " & time" : ""}
      </TouchButton>
      <input
        type="date"
        value={date}
        aria-label="Date"
        onChange={(e) => setDate(e.target.value)}
        className="ph-field tabular-nums"
      />
      <input
        type="time"
        value={time}
        step={900}
        aria-label="Time"
        onChange={(e) => setTime(e.target.value)}
        className="ph-field tabular-nums"
      />
    </div>
  );
}

/** A deadline as a hairline row: the date is a native input laid over the value
 *  (iOS's own wheel), and a set one can be cleared in place. */
function DeadlineRow({ value, onChange }: { value: string | null; onChange: (d: string | null) => void }) {
  const shown = value ? dayWord(parseDateISO(value)) : "None";
  return (
    <div className="ph-row relative">
      <span className="ph-row-lead">
        <Icon name="clock" size={18} />
      </span>
      <span className="ph-row-label">Deadline</span>
      <label className="relative ml-auto flex min-w-0 items-center gap-1 self-stretch">
        <span className="ph-row-value" style={value ? { color: "var(--ink)" } : undefined}>
          {shown}
        </span>
        <Icon name="chevron-right" size={16} className="ph-row-chev" />
        <input
          type="date"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value || null)}
          aria-label="Deadline"
          className="absolute inset-0 h-full w-full opacity-0"
        />
      </label>
      {value && (
        <IconButton
          label="Clear deadline"
          size="md"
          icon={<Icon name="close" size={16} />}
          onClick={() => onChange(null)}
          className="-mr-2 shrink-0"
        />
      )}
    </div>
  );
}
