import { useEffect, useMemo, useRef, useState } from "react";
import { currentEventId } from "../../lib/eventWriteback";
import { toast } from "sonner";
import { SlotDeferPanel } from "../floors/DeferPanel";
import { useQueryClient } from "@tanstack/react-query";
import { Icon } from "../Icon";
import { Button, Dot } from "../kit";
import { useQueuedHead } from "../../hooks/useStandingQueue";
import { hasQueue } from "../../lib/standingSlots";
import { TouchButton } from "./touch";
import TaskRow from "../TaskRow";
import type { AttendeeStatus, ExternalEvent, Label, RecurrenceScope, Slot, Task } from "../../lib/types";
import type { useTaskMutations } from "../../hooks/useTasks";
import { useSlotMutations } from "../../hooks/useSlots";
import { useOptionalVertical } from "../../hooks/useVertical";
import { domainById, projectById } from "../../lib/vertical";
import { isExternalEventRecurring } from "../../lib/now";
import { useCalendarAccounts, useEventDetails, useEventSeriesRule, useExternalEventMutations, useHiddenEvents } from "../../hooks/useCalendar";
import { cancelNotifiesGuests, duplicateEventInput, taskFromEvent } from "../../lib/eventActs";
import { eventSeriesKey } from "../../lib/eventActuals";
import { conferenceName, joinUrl } from "../../../supabase/functions/_shared/conferencing.ts";
import {
  allDayInclusiveEnd,
  allDayInstant,
  allDayRangeFromStart,
  defaultTimedRange,
  eventStartDay,
  nextWeekISO,
  parseDateISO,
  toDateISO,
  todayISO,
  tomorrowISO,
  clockInputValue,
} from "../../lib/dates";
import { CALENDAR_OFFLINE_NOTE, isWritableCalendar, providerLabel, writableCalendarTargets } from "../../lib/calendarWrite";
import { useOnline } from "../../hooks/useOnline";
import { useSettings } from "../../hooks/useSettings";
import { plainTextFromHtml } from "../../lib/text";
import { DescriptionHtml } from "../../lib/descriptionHtml";
import { describeRule, eventRRule, readEventRRule, rulesEqual, type RecurrenceRule } from "../../lib/recurrence";
import { RepeatControl, RecurrenceScopeDialog, useRecurringScope } from "../RecurrencePicker";
import { useRecurrenceMutations, useRecurrences } from "../../hooks/useRecurrence";
import { applySlotRepeat, deleteSlotScoped, duplicateSlotInput, type SlotDeleteScopeAct } from "../../lib/taskActs";
import { ruleOf } from "../../lib/types";
import TaskComposer from "../tasks/TaskComposer";
import { fmtDuration } from "../../lib/dates";
import ReminderSelect from "../ReminderSelect";
import EventDomainControl from "../domain/EventDomainControl";
import { eventKey } from "../../lib/now";
// The sheet had its own copy of the clock format. The calendar it opens over
// spells a time one way (`span` / `at` in dayPlan), so the sheet says it that
// way too — a second definition is how the two drifted apart to begin with.
import { moveStartTo, setEndTo, span } from "./dayPlan";
import Sheet, { flushFocus } from "./Sheet";
import {
  ActionRow,
  AutoText,
  Chip,
  ChipGrid,
  DestructiveRow,
  MetaDot,
  PickSheet,
  ResponseSegmented,
  RowList,
  SHEET_BODY,
  SHEET_SCROLL,
  SheetMast,
  SheetSection,
  SheetStrip,
  TouchLink,
  dayWord,
  fmtDay,
  useSheetTitle,
  type ResponseOption,
} from "./sheetKit";

// The shape passed from MobileCalendar when the user taps an event row.
export type CalendarTap =
  | {
      kind: "event";
      id: string;
      providerEventId?: string;
      title: string;
      start: Date;
      end: Date;
      allDay?: boolean;
      location: string | null;
      self_rsvp: AttendeeStatus | null | undefined;
      accountId?: string;
      calendarId?: string;
    }
  // A task placed on the calendar. The shell opens the ONE Task sheet for it
  // (`MobileTaskSheet`) — this sheet never draws one; the variant stays so the
  // calendar can say what it tapped.
  | { kind: "block"; taskId: string; title: string; start: Date; end: Date; done: boolean }
  | { kind: "slot"; slot: Slot; title: string; start: Date; end: Date; childCount: number; doneCount: number };

type Mutations = ReturnType<typeof useTaskMutations>;

/** Same words and tokens as the desktop popover's "Going?" control. */
const RSVP_OPTIONS: ResponseOption<AttendeeStatus>[] = [
  { value: "accepted", label: "Yes", glyph: "✓", tone: "ok" },
  { value: "tentative", label: "Maybe", glyph: "?", tone: "warn" },
  { value: "declined", label: "No", glyph: "✕", tone: "signal" },
];

export default function MobileEventSheet({
  tap,
  slotChildren,
  labels = [],
  mutations,
  onClose,
  onAskNuvo,
  onEditTask,
  onOpenStanding,
}: {
  tap: CalendarTap;
  /** kind === "slot" only — its live child tasks, resolved by the caller. */
  slotChildren?: Task[];
  labels?: Label[];
  mutations: Mutations;
  onClose: () => void;
  onAskNuvo?: (seed: string, say?: string) => void;
  onEditTask?: (taskId: string) => void;
  /** D-263 — open a standing slot's page (its queue), by series id. */
  onOpenStanding?: (seriesId: string) => void;
}) {
  const qc = useQueryClient();
  const { rsvpEvent, updateEvent, deleteEvent, createEvent, moveEventToCalendar, addMeetToEvent } = useExternalEventMutations();
  const { isHidden, hiddenKeyFor, hide, unhide } = useHiddenEvents();
  const slotMutations = useSlotMutations();
  const { data: accounts = [] } = useCalendarAccounts();
  const hiddenCalendarIds = useSettings().settings?.hidden_calendar_ids;
  // Same write-back rule as desktop's EventPopover: a two-way Google/iCloud
  // account, and not a read-only mirror/holiday/subscription calendar.
  const account = tap.kind === "event" ? accounts.find((a) => a.id === tap.accountId) : undefined;
  // The phone is where a video meeting actually gets joined, so the sheet pulls
  // the raw event for its conference link the same way the desktop inspector
  // does. Null for a task block — hooks can't hide behind the branch below.
  // `detailsReady`: the description is in hand. Until then (or if the read
  // failed) there's no notes field to type in — an empty field typed into and
  // saved would overwrite the provider's real body (the agenda, the Zoom link).
  const { data: raw, isSuccess: detailsReady } = useEventDetails(tap.kind === "event" ? tap.id : null, account?.email);
  // Re-read when the calendar cache changes: turning a single event into a
  // series re-keys its row to an occurrence, and the sheet has to notice it is
  // now recurring (scope prompts, the series rule) without being reopened.
  const [cacheTick, setCacheTick] = useState(0);
  useEffect(
    () =>
      qc.getQueryCache().subscribe((e) => {
        if (e.type === "updated" && e.query.queryKey[0] === "external_events") setCacheTick((t) => t + 1);
      }),
    [qc],
  );
  const cachedEvent = useMemo(() => {
    if (tap.kind !== "event") return undefined;
    for (const [, data] of qc.getQueriesData<ExternalEvent[]>({ queryKey: ["external_events"] })) {
      const id = currentEventId(tap.id);
      const found = data?.find((e) => e.id === id);
      if (found) return found;
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qc, tap, cacheTick]);
  const attributionEvent =
    tap.kind === "event"
      ? (cachedEvent ?? {
          account_id: tap.accountId ?? "",
          provider_event_id: tap.providerEventId ?? "",
          calendar_id: tap.calendarId ?? "",
        })
      : null;
  const recurring =
    tap.kind === "event" &&
    isExternalEventRecurring(
      {
        recurring_event_id: cachedEvent?.recurring_event_id ?? null,
        provider_event_id: cachedEvent?.provider_event_id ?? "",
      },
      {
        raw: raw as { recurrence?: string[]; recurringEventId?: string } | null,
        provider: account?.provider ?? "google",
      },
    );
  const inlineRule = readEventRRule((raw as { recurrence?: string[] } | null)?.recurrence);
  const { data: seriesRule } = useEventSeriesRule(tap.kind === "event" ? tap.id : null, recurring, account?.provider ?? null);
  // What the user just picked, shown until the series' own rule comes back —
  // otherwise the picker snaps to "Does not repeat" for the round trip and
  // reads as though the change didn't take.
  const [pickedRule, setPickedRule] = useState<RecurrenceRule | null | undefined>(undefined);
  useEffect(() => setPickedRule(undefined), [tap.kind === "event" ? tap.id : ""]);
  const repeatRule = pickedRule !== undefined ? pickedRule : (inlineRule ?? seriesRule ?? null);
  const meetLink = joinUrl(raw, tap.kind === "event" ? tap.location : null);
  const [rsvping, setRsvping] = useState(false);
  const [showAllGuests, setShowAllGuests] = useState(false);
  // The two choices that open a second sheet over this one (PickSheet), and the
  // notes' read face — an invite body is mostly links, which a textarea can't open.
  const [pick, setPick] = useState<null | "hide" | "move">(null);
  const [editingNotes, setEditingNotes] = useState(false);
  const [addingMeet, setAddingMeet] = useState(false);

  // Editable-event state — only meaningful for tap.kind === "event", but
  // declared unconditionally since hooks can't hide behind the branch below.
  const [title, setTitle] = useState(tap.kind === "event" ? tap.title : "");
  const [location, setLocation] = useState(tap.kind === "event" ? (tap.location ?? "") : "");
  const [notes, setNotes] = useState("");
  // An all-day tap carries local midnights (`allDayTap`); the sheet holds the
  // span in the one stored all-day shape (`allDayInstant`) so its edits and its
  // reads agree with the row's.
  const [startAt, setStartAt] = useState(
    tap.kind !== "event" ? "" : tap.allDay ? allDayInstant(toDateISO(tap.start)) : tap.start.toISOString(),
  );
  const [endAt, setEndAt] = useState(
    tap.kind !== "event" ? "" : tap.allDay ? allDayInstant(toDateISO(tap.end)) : tap.end.toISOString(),
  );
  const [allDay, setAllDay] = useState(tap.kind === "event" ? Boolean(tap.allDay) : false);
  const {
    pending: editScope,
    commit: commitScoped,
    confirm: confirmScope,
    cancel: cancelScope,
    dismiss: dismissScope,
    isPending: scopePending,
  } = useRecurringScope(recurring);

  // What was last SENT, per field. The old checks compared against `tap` — a
  // snapshot taken when the sheet opened — so renaming "A" to "B" and then back
  // to "A" read as "unchanged" and the second write was silently dropped: the
  // field said A, Google still said B.
  const sent = useRef({
    title: tap.kind === "event" ? tap.title : "",
    location: tap.kind === "event" ? (tap.location ?? "") : "",
    notes: "",
  });

  useEffect(() => {
    dismissScope();
  }, [tap.kind === "event" ? tap.id : "", dismissScope]);

  // Seed notes once the raw payload (with the description) arrives — same
  // plain-text flattening the desktop inspector uses for a Google HTML body.
  // Never over a field you've typed into: a refetch (or this sheet's own
  // optimistic echo) would replace your words with the provider's.
  const notesTouched = useRef(false);
  useEffect(() => {
    if (notesTouched.current) return;
    const plain = plainTextFromHtml(raw?.description ?? "");
    sent.current.notes = plain;
    setNotes(plain);
  }, [raw?.description]);

  // Offline is a real reason an event can't be edited, so it belongs in the
  // same predicate as "read-only feed" rather than surfacing later as a failed
  // save. `external_events` is not in SYNC_TABLES and deliberately never will
  // be — Google and Apple own these rows, so a queued local edit is a promise
  // Nuvo can't keep (see the note in lib/calendarWrite.ts). Going inert and
  // saying why beats accepting the typing and losing it.
  const online = useOnline();
  const writableEvent = tap.kind === "event" && isWritableCalendar(account, tap.calendarId);
  const editable = writableEvent && online;
  const offlineOnly = writableEvent && !online;

  // Leaving the sheet commits what's typed. iOS never blurs a field when ✕ or
  // the scrim is tapped (a button doesn't take focus in Safari), so an edit that
  // hadn't been tabbed out of was lost. A repeating event can't be written
  // without its this-or-all question, so closing waits for that answer instead
  // of dropping the edit or asking after the sheet is gone.
  //
  // EVERY way out goes through `leave` — ✕, the scrim, a swipe, and each act
  // that closes the sheet (make it a task, duplicate, move, hide, RSVP, Ask
  // Nuvo…). Those used to call `onClose` straight past the flush, so an edit
  // typed and then followed by one of them was lost. `act` runs once the
  // writes are queued (after the answer, on a repeating event), so a move or
  // a copy never races ahead of the rename it should carry.
  const flushRef = useRef<() => boolean>(() => false);
  const afterScope = useRef<(() => void) | null>(null);
  const leave = (act?: () => void) => {
    flushFocus();
    const waiting = flushRef.current() || scopePending();
    const go = () => {
      act?.();
      onClose();
    };
    if (waiting) {
      afterScope.current = go;
      return;
    }
    go();
  };
  const close = () => leave();
  useEffect(() => {
    if (!editScope && afterScope.current) {
      const go = afterScope.current;
      afterScope.current = null;
      go();
    }
  }, [editScope]);

  const { title: sheetTitle, onContentScroll } = useSheetTitle(
    tap.kind === "slot" ? "Block" : "Event",
    tap.kind === "event" ? title : "",
  );

  /** The event as the fields say it NOW — `tap` is the snapshot the sheet
   *  opened on, so an act that copied it (Ask Nuvo, copy, make it a task)
   *  carried the old name, place and time after you'd changed them. */
  const current = () => {
    const shownAllDay = tap.kind === "event" ? allDay : false;
    return {
      name: title.trim() || sent.current.title,
      place: location.trim(),
      start: shownAllDay ? parseDateISO(eventStartDay(startAt, true)) : new Date(startAt),
      end: shownAllDay ? parseDateISO(eventStartDay(endAt, true)) : new Date(endAt),
      allDay: shownAllDay,
    };
  };

  /** `name`: a slot sheet hands up its own (just-committed) title. */
  const handleAskNuvo = (name?: string) => {
    if (!onAskNuvo) return;
    const now = tap.kind === "event" ? current() : null;
    const shownName = now?.name ?? name ?? tap.title;
    const seed = now
      ? `I have "${now.name}"${!now.allDay ? ` at ${span(now.start, now.end)}` : ""}${now.place ? ` at ${now.place}` : ""}. Help me prepare.`
      : tap.kind === "slot"
        ? `I have a block "${shownName}" at ${span(tap.start, tap.end)} holding ${tap.childCount} task${tap.childCount === 1 ? "" : "s"}. Help me think about it.`
        : `I have a task block: "${shownName}" at ${span(tap.start, tap.end)}. Help me think about it.`;
    // The seed carries the whole block (title, time, place) so Nuvo doesn't have
    // to go looking; the transcript shows what the user actually pressed.
    leave(() => onAskNuvo(seed, `Help me prepare for “${shownName}”`));
  };

  const copyDetails = () => {
    const now = current();
    const loc = now.place ? `\n${now.place}` : "";
    const time = now.allDay ? fmtDay(now.start) : `${fmtDay(now.start)} · ${span(now.start, now.end)}`;
    // Now, inside the tap: the clipboard refuses a write without a user gesture.
    void navigator.clipboard.writeText(`${now.name}\n${time}${loc}`);
    // It closed in silence before — nothing said the copy had happened.
    toast.success("Copied");
    leave();
  };

  if (tap.kind === "event") {
    const { self_rsvp } = tap;
    // Show RSVP only when the server has told us we're an attendee (non-null, non-undefined).
    const showRsvp = self_rsvp !== null && self_rsvp !== undefined;

    const handleRsvp = (status: AttendeeStatus) => {
      commitScoped(async (scope) => {
        setRsvping(true);
        try {
          await rsvpEvent({ id: tap.id, responseStatus: status, scope });
        } finally {
          setRsvping(false);
          leave();
        }
      }, undefined, "answer");
    };

    // An all-day span reads its stored date, a timed one its local day.
    const toDateInput = (iso: string) => eventStartDay(iso, allDay);
    const toTimeInput = (iso: string) => {
      const d = new Date(iso);
      return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    };

    const writeSchedule = (
      patch: { all_day?: boolean; start_at: string; end_at: string },
      scope: RecurrenceScope = "THIS",
    ) => {
      updateEvent({
        id: tap.id,
        patch: { all_day: patch.all_day ?? allDay, start_at: patch.start_at, end_at: patch.end_at },
        scope,
      });
    };
    const commitSchedule = (
      patch: { all_day?: boolean; start_at: string; end_at: string },
      revert: { startAt: string; endAt: string; allDay: boolean } = { startAt, endAt, allDay },
    ) => {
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
    // Move the event to a new day, preserving time-of-day and duration.
    const commitDate = (ymd: string) => {
      const [y, mo, d] = ymd.split("-").map(Number);
      if (!y || !mo || !d) return;
      if (allDay) {
        const startDay = parseDateISO(ymd);
        const inclusiveEnd = allDayInclusiveEnd(endAt);
        const range = allDayRangeFromStart(startDay, inclusiveEnd >= startDay ? inclusiveEnd : startDay);
        commitSchedule(range);
        return;
      }
      const ns = new Date(startAt);
      ns.setFullYear(y, mo - 1, d);
      const deltaMs = ns.getTime() - new Date(startAt).getTime();
      if (!deltaMs) return;
      commitSchedule({ start_at: ns.toISOString(), end_at: new Date(new Date(endAt).getTime() + deltaMs).toISOString() });
    };
    const toggleAllDay = (next: boolean) => {
      if (next === allDay) return;
      if (next) {
        commitSchedule({ all_day: true, ...allDayRangeFromStart(parseDateISO(toDateInput(startAt))) });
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
        updateEvent({ id: tap.id, patch: { recurrence } }, { onError: () => setPickedRule(undefined) });
        return;
      }
      // A series asks: from this occurrence on, or the whole thing?
      commitScoped(
        (scope) => {
          setPickedRule(rule);
          updateEvent({ id: tap.id, patch: { recurrence }, scope }, { onError: () => setPickedRule(undefined) });
        },
        () => {},
        "rule",
      );
    };

    // The text fields commit as ONE patch — every field that differs from what
    // was last sent — so a field's blur and the close's flush both build the
    // whole edit. On a repeating event that is one "this or all?" and one write
    // carrying every field: separate commits each queued their own question and
    // only the last survived, so closing with two edited fields saved one.
    // (The shared `"text"` key makes the flush's patch replace the blur's.)
    // Says whether it queued a write — `leave` needs to know, so a repeating
    // event can finish its question before the sheet goes.
    const commitText = (): boolean => {
      if (!editable) return false;
      const patch: { title?: string; location?: string | null; description?: string } = {};
      const nextTitle = title.trim();
      // An emptied title isn't a rename: put the old one back, don't blank an event.
      if (!nextTitle) setTitle(sent.current.title);
      else if (nextTitle !== sent.current.title) patch.title = nextTitle;
      const nextLocation = location.trim();
      if (nextLocation !== sent.current.location) patch.location = nextLocation || null;
      // Never before the description is in hand: there was nothing to edit yet.
      if (detailsReady && notes !== sent.current.notes) patch.description = notes;
      if (!Object.keys(patch).length) return false;
      const prev = { ...sent.current };
      commitScoped(
        (scope) => {
          if (patch.title !== undefined) sent.current.title = patch.title;
          if (patch.location !== undefined) sent.current.location = nextLocation;
          if (patch.description !== undefined) sent.current.notes = patch.description;
          updateEvent({ id: tap.id, patch, scope });
        },
        () => {
          if (patch.title !== undefined) setTitle(prev.title);
          if (patch.location !== undefined) setLocation(prev.location);
          if (patch.description !== undefined) setNotes(prev.notes);
        },
        "edit",
        "text",
      );
      return true;
    };
    flushRef.current = () => {
      const queued = commitText();
      return recurring && queued;
    };
    const handleDelete = () => {
      if (recurring) {
        commitScoped((scope) => {
          deleteEvent({ id: tap.id, scope });
          onClose();
        }, () => {}, "delete");
        return;
      }
      deleteEvent({ id: tap.id, scope: "THIS" });
      onClose();
    };
    const deleteQuietly = () => {
      deleteEvent({ id: tap.id, scope: "THIS", notifyGuests: false });
      onClose();
    };

    // ── The acts the desktop reaches by right-click (D-176) ──────────────────
    // A phone has no right-click, so every one of these needs a visible row —
    // a hidden gesture is never the only path to an act.
    const hidable = {
      account_id: cachedEvent?.account_id ?? tap.accountId ?? "",
      provider_event_id: cachedEvent?.provider_event_id ?? tap.providerEventId ?? "",
      recurring_event_id: cachedEvent?.recurring_event_id ?? null,
      title: tap.title,
    };
    const hiddenNow = Boolean(hidable.provider_event_id) && isHidden(hidable);
    const canHideSeries = Boolean(eventSeriesKey(hidable));
    // Every act below leaves through `leave`: it commits what's typed first,
    // and builds from the fields as they stand, not the snapshot it opened on.
    const hideAs = (scope: RecurrenceScope) => {
      hide(hidable, scope);
      toast.success(scope === "ALL" ? "Series hidden" : "Event hidden", {
        description: "Bring it back from Settings → Schedule.",
      });
      leave();
    };
    const onHide = () => {
      if (hiddenNow) {
        const k = hiddenKeyFor(hidable);
        if (k) unhide(k);
        leave();
        return;
      }
      if (canHideSeries) setPick("hide");
      else hideAs("THIS");
    };
    const toTask = () => {
      const now = current();
      leave(() => {
        mutations.create(taskFromEvent({ title: now.name, start_at: now.start.toISOString(), end_at: now.end.toISOString() }));
        hide(hidable, "THIS");
        toast.success("Task created", { description: "The event is hidden — it stays on your calendar." });
      });
    };
    const duplicate = () => {
      if (!cachedEvent) return;
      const now = current();
      // The copy is of the event as the sheet shows it — a rename typed a
      // moment ago included — not of the row cached when it opened.
      const input = duplicateEventInput({
        ...cachedEvent,
        title: now.name,
        location: now.place || null,
        start_at: startAt,
        end_at: endAt,
        all_day: allDay,
      });
      leave(() => {
        void createEvent(input)
          .then(() => toast.success("Duplicated"))
          .catch(() => toast.error(`Couldn't copy ${now.name || "the event"}`));
      });
    };
    const moveGroups = writableCalendarTargets(accounts, tap.calendarId, hiddenCalendarIds);
    const moveRows = moveGroups.flatMap((g) =>
      g.calendars.map((c) => ({
        id: `${g.accountId}|${c.id}`,
        name: c.summary,
        sub: `${g.accountLabel} · ${providerLabel(g.provider)}`,
        color: c.color ?? null,
      })),
    );
    const currentTarget = `${tap.accountId ?? ""}|${tap.calendarId ?? ""}`;
    const moveTo = (id: string) => {
      if (!id || id === currentTarget) return;
      const [targetAccountId, targetCalendarId] = id.split("|");
      // After the edit is queued: a move to another account copies the row, and
      // the copy should carry the rename.
      leave(() => {
        void Promise.resolve(moveEventToCalendar({ id: tap.id, targetAccountId, targetCalendarId })).catch(() =>
          toast.error("Couldn't move the event"),
        );
      });
    };
    // Only Google mints a Meet link, and only on an event that has no way in yet.
    const canAddMeet = editable && account?.provider === "google" && !meetLink && raw !== undefined;
    const addMeet = () => {
      commitScoped(
        async (scope) => {
          setAddingMeet(true);
          try {
            const res = await addMeetToEvent({ id: tap.id, scope });
            if (!res?.meetUrl) toast("Google is still creating the link — give it a moment.");
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Couldn't add a Meet link");
          } finally {
            setAddingMeet(false);
          }
        },
        undefined,
        "answer",
      );
    };
    const openUrl = raw?.htmlLink ?? null;
    const openLabel = account?.provider === "m365" ? "Open in Outlook" : "Open in Google Calendar";
    // What the notes' read face shows: Google's own body (its links and line
    // breaks intact) until you've edited it here, then what you wrote.
    const description = raw?.description ?? "";
    const notesHtml = editable && notes !== plainTextFromHtml(description) ? notes : description;
    // You host it and others are on it: deleting is cancelling, and they're told.
    const guestsTold = cancelNotifiesGuests(raw);

    // The ONE muted line under the name — what the read needs before any control
    // does: when it is, and whether it repeats (said even on a read-only event;
    // a fact the card knows must never go unsaid because you can't edit it).
    const startD = allDay ? parseDateISO(eventStartDay(startAt, true)) : new Date(startAt);
    const endD = new Date(endAt);
    const shownDay = editable ? startD : tap.start;
    const shownAllDay = editable ? allDay : Boolean(tap.allDay);
    const whenLine = shownAllDay ? dayWord(shownDay) : `${dayWord(shownDay)} · ${span(editable ? startD : tap.start, editable ? endD : tap.end)}`;
    const repeatLine = repeatRule ? describeRule(repeatRule, toDateISO(shownDay)) : recurring ? "Repeats" : null;

    const guests = raw?.attendees ?? [];
    const GUESTS_FOLD = 4;
    const shownGuests = showAllGuests ? guests : guests.slice(0, GUESTS_FOLD);
    const guestCount = (s: AttendeeStatus) => guests.filter((a) => a.responseStatus === s).length;
    const guestSummary = guests.length
      ? [
          `${guests.length}`,
          guestCount("accepted") ? `${guestCount("accepted")} yes` : null,
          guestCount("tentative") ? `${guestCount("tentative")} maybe` : null,
          guestCount("declined") ? `${guestCount("declined")} no` : null,
          guestCount("needsAction") ? `${guestCount("needsAction")} awaiting` : null,
        ]
          .filter(Boolean)
          .join(" · ")
      : null;

    const showDomain = attributionEvent && !tap.allDay && cachedEvent?.busy &&
      cachedEvent.self_rsvp !== "declined" &&
      cachedEvent.self_rsvp !== "needsAction";
    const hasRows = editable || showDomain || Boolean(cachedEvent);
    const mapsHref = (loc: string) => `https://maps.apple.com/?q=${encodeURIComponent(loc)}`;

    return (
      <>
      <Sheet docked onClose={close} title={sheetTitle} onContentScroll={onContentScroll} contentClassName={SHEET_SCROLL}>
        <div className={SHEET_BODY}>
          <SheetMast
            meta={
              <>
                <span>{whenLine}</span>
                {repeatLine && (
                  <>
                    <MetaDot />
                    <span className="inline-flex items-center gap-1">
                      <Icon name="repeat" size={12} />
                      {repeatLine}
                    </span>
                  </>
                )}
              </>
            }
          >
            {editable ? (
              <AutoText
                value={title}
                onChange={setTitle}
                onBlur={commitText}
                label="Event title"
                single
                className="ph-mast-title"
              />
            ) : (
              <div className="ph-mast-title">{tap.title}</div>
            )}
          </SheetMast>

          {/* The one constraint Nuvo can't engineer away, said out loud rather
              than discovered after typing. Only on an event that WOULD be
              editable — a read-only feed has its own reason and shouldn't be
              given two. */}
          {offlineOnly && (
            <p className="mt-3 flex items-start gap-2 text-caption text-muted">
              <Icon name="info" size={14} className="mt-px shrink-0" />
              {CALENDAR_OFFLINE_NOTE}
            </p>
          )}
          {/* …and the read-only feed gets its reason too: an event you can't
              touch should say why, not just look inert. Held back until the
              accounts have loaded so it never flashes on an editable event. */}
          {!writableEvent && accounts.length > 0 && (
            <p className="mt-3 flex items-start gap-2 text-caption text-muted">
              <Icon name="info" size={14} className="mt-px shrink-0" />
              Read-only calendar
            </p>
          )}

          {/* The strip — the reason you opened it, at most two acts. Join is the
              one thing you open a meeting for on a phone, so it leads; "Going?"
              is the answer to the question the invite asks. */}
          {(meetLink || canAddMeet) && (
            <SheetStrip>
              {meetLink && (
                <TouchLink href={meetLink} kind="primary" onClick={() => leave()} icon={<Icon name="video" size={16} />}>
                  Join {conferenceName(raw, tap.location)}
                </TouchLink>
              )}
              {canAddMeet && (
                <TouchButton icon={<Icon name="video" size={16} />} onClick={addMeet} disabled={addingMeet}>
                  {addingMeet ? "Adding…" : "Add Google Meet"}
                </TouchButton>
              )}
            </SheetStrip>
          )}
          {showRsvp && (
            <div className={`${meetLink || canAddMeet ? "mt-3" : "mt-4"} flex items-center gap-3`}>
              <span className="shrink-0 text-caption font-semibold text-muted">Going?</span>
              <div className="min-w-0 flex-1">
                <ResponseSegmented
                  options={RSVP_OPTIONS}
                  value={self_rsvp === "needsAction" ? null : self_rsvp}
                  onPick={(v) => void handleRsvp(v)}
                  disabled={rsvping}
                  ariaLabel="Your response"
                />
              </div>
            </div>
          )}

          {/* WHEN · WHERE — the facts you can change, on one field surface. */}
          {editable ? (
            <div className="mt-5 space-y-2">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                <input
                  type="date"
                  value={toDateInput(startAt)}
                  onChange={(e) => commitDate(e.target.value)}
                  aria-label="Date"
                  className="ph-field"
                />
                <Chip on={allDay} onClick={() => toggleAllDay(!allDay)}>
                  All day
                </Chip>
              </div>
              {!allDay && (
                <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5">
                  <input
                    type="time"
                    step={900}
                    value={toTimeInput(startAt)}
                    onChange={(e) => {
                      // The end moves with the start: the length is kept.
                      const next = moveStartTo(startAt, endAt, e.target.value);
                      if (next.start_at !== startAt) commitSchedule({ ...next, all_day: false });
                    }}
                    aria-label="Start time"
                    className="ph-field"
                    // Tight on purpose: the default 12px left no room for "PM" at 320.
                    style={{ paddingLeft: 10, paddingRight: 6 }}
                  />
                  <Icon name="arrow-right" size={14} className="text-[var(--faint)]" />
                  <input
                    type="time"
                    step={900}
                    value={toTimeInput(endAt)}
                    onChange={(e) => {
                      // An end at or before the start is refused, not saved.
                      const next = setEndTo(startAt, endAt, e.target.value);
                      if (next && next.end_at !== endAt) commitSchedule({ ...next, all_day: false });
                    }}
                    aria-label="End time"
                    className="ph-field"
                    // Tight on purpose: the default 12px left no room for "PM" at 320.
                    style={{ paddingLeft: 10, paddingRight: 6 }}
                  />
                </div>
              )}
              <div className="relative">
                {/* Pinned to the first line, not centred: a long place wraps. */}
                <Icon name="pin" size={18} className="pointer-events-none absolute left-3 top-[13px] text-muted" />
                {/* Wraps instead of clipping. A one-line input hid all but the
                    first ~25 characters of an address, at exactly the moment you
                    open an event to find out where you're going. */}
                <AutoText
                  value={location}
                  onChange={setLocation}
                  onBlur={commitText}
                  placeholder="Add location"
                  label="Location"
                  single
                  className="ph-field"
                  // Left pad clears the pin; right pad clears the Maps arrow.
                  style={{ paddingLeft: 40, paddingRight: location.trim() ? 44 : undefined, marginBlock: 0 }}
                />
                {location.trim() && (
                  // Its own 44px cell, positioned here rather than by `.tap-icon`:
                  // that class sets `position: relative` unlayered, which beats
                  // the `absolute` utility and dropped this link into the flow.
                  <a
                    href={mapsHref(location.trim())}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Open in Maps"
                    className="fast absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-r-[var(--r-card)] text-muted"
                  >
                    <Icon name="arrow-right" size={16} className="-rotate-45" />
                  </a>
                )}
              </div>
            </div>
          ) : (
            tap.location && (
              <div className="mt-5">
                <ActionRowLink href={mapsHref(tap.location)} label={tap.location} />
              </div>
            )
          )}

          {hasRows && (
            <SheetSection>
              <RowList>
                {editable && <RepeatControl anchorISO={toDateISO(startD)} value={repeatRule} onChange={applyRepeat} variant="row" emptyLabel={recurring ? "Repeats" : undefined} />}
                {showDomain && attributionEvent && <EventDomainControl event={attributionEvent} mobile />}
                {/* Remind. Shown whether or not the event is writable — a reminder is
                    Nuvo's own, so a read-only subscription calendar can still carry
                    one. The control is a native <select>, which is iOS's own wheel:
                    no cursor-anchored popover. */}
                {cachedEvent && (
                  <div className="flex items-start gap-3">
                    <span className="ph-row-lead h-12">
                      <Icon name="bell" size={18} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <ReminderSelect block chevron target={{ targetKind: "event", eventKey: eventKey(cachedEvent) }} />
                    </div>
                  </div>
                )}
              </RowList>
            </SheetSection>
          )}

          {guests.length > 0 || raw?.organizer ? (
            <SheetSection label="Guests" aside={guestSummary}>
              <RowList>
                {raw?.organizer && (
                  <GuestRow
                    name={raw.organizer.displayName ?? raw.organizer.email}
                    status={null}
                    note="organizer"
                  />
                )}
                {shownGuests
                  .filter((a) => !a.organizer)
                  .map((a) => (
                    <GuestRow
                      key={a.email}
                      name={a.displayName ?? a.email}
                      status={a.responseStatus}
                      note={a.optional ? "optional" : undefined}
                    />
                  ))}
              </RowList>
              {guests.length > GUESTS_FOLD && !showAllGuests && (
                <TouchButton kind="ghost" className="-ml-4 mt-1" onClick={() => setShowAllGuests(true)}>
                  Show {guests.length - GUESTS_FOLD} more
                </TouchButton>
              )}
            </SheetSection>
          ) : null}

          {/* Notes READ first. An invite's body is mostly a join link, a dial-in
              and a wall of boilerplate: as a textarea its links couldn't be
              opened and the whole thing pushed every act below it off the screen.
              It now reads with links live, folded past eight lines; Edit (or an
              empty note) turns it into the field — the desktop popover's rule. */}
          {editable && !detailsReady ? null : editable && (editingNotes || !notes.trim()) ? (
            <SheetSection label="Notes">
              <AutoText
                value={notes}
                onChange={(v) => {
                  notesTouched.current = true;
                  setNotes(v);
                }}
                // In the field means editing it: an EMPTY note's field swapped to
                // the read face on the first letter typed (`!notes.trim()` went
                // false) and was torn out from under the finger.
                onFocus={() => setEditingNotes(true)}
                onBlur={() => {
                  commitText();
                  setEditingNotes(false);
                }}
                label="Notes"
                placeholder="Add notes"
                minRows={3}
                className="ph-field"
              />
            </SheetSection>
          ) : (
            notesHtml && (
              <SheetSection
                label="Notes"
                aside={
                  editable ? (
                    <Button kind="ghost" size="xs" className="tap-icon -my-2" onClick={() => setEditingNotes(true)}>
                      Edit
                    </Button>
                  ) : undefined
                }
              >
                <DescriptionHtml
                  html={notesHtml}
                  clampLines={8}
                  className="whitespace-pre-wrap break-words text-body [overflow-wrap:anywhere]"
                />
              </SheetSection>
            )
          )}

          <SheetSection>
            <RowList>
              {onAskNuvo && <ActionRow glyph="✦" label="Ask Nuvo to help prepare" onClick={() => handleAskNuvo()} />}
              {/* Turning a meeting into your own work: the task takes the hour and
                  the event steps aside (hidden, never deleted). Timed only — an
                  all-day event has no hour to hand over. */}
              {!allDay && <ActionRow icon="check" label="Make it a task" onClick={toTask} />}
              {editable && cachedEvent && <ActionRow icon="copy" label="Duplicate" onClick={duplicate} />}
              {editable && moveRows.length > 1 && (
                <ActionRow icon="calendar" label="Move to another calendar…" onClick={() => setPick("move")} />
              )}
              {openUrl && <ActionRow icon="arrow-right" label={openLabel} href={openUrl} />}
              <ActionRow quiet icon="copy" label="Copy details" onClick={copyDetails} />
              {/* Hide works on every event — a read-only holiday feed is exactly
                  what you most want out of the way. It never touches the server. */}
              {hidable.provider_event_id && (
                <ActionRow
                  quiet
                  icon={hiddenNow ? "eye" : "eye-off"}
                  label={hiddenNow ? "Show on calendar" : "Hide from calendar"}
                  onClick={onHide}
                />
              )}
            </RowList>
          </SheetSection>

          {/* Destructive, and alone: text at rest, red only once it asks. */}
          {editable && (
              <DestructiveRow
                label={guestsTold ? "Cancel event" : "Delete event"}
                confirmLabel={guestsTold ? "Cancel & notify guests" : "Delete event"}
                confirm={!recurring}
                prompt={
                  guestsTold && !recurring
                    ? `You're hosting — this cancels it for ${guestsTold} ${guestsTold === 1 ? "guest" : "guests"}.`
                    : undefined
                }
                alt={guestsTold && !recurring ? { label: "Cancel without emailing", onConfirm: deleteQuietly } : undefined}
                onConfirm={handleDelete}
              />
          )}
        </div>
      </Sheet>
      {editScope && (
        <RecurrenceScopeDialog
          mode={editScope.mode}
          onConfirm={confirmScope}
          onCancel={cancelScope}
        />
      )}
      {pick === "hide" && (
        <PickSheet
          title="Hide from calendar"
          note="It stays in your calendar account."
          rows={[
            { id: "THIS", name: "This event", lead: <Icon name="eye-off" size={18} className="text-muted" /> },
            { id: "ALL", name: "All events in the series", lead: <Icon name="repeat" size={18} className="text-muted" /> },
          ]}
          value={null}
          onPick={(id) => hideAs(id as RecurrenceScope)}
          onClose={() => setPick(null)}
        />
      )}
      {pick === "move" && (
        <PickSheet
          title="Move to calendar"
          note={
            moveGroups.length > 1 && (recurring || showRsvp)
              ? "Moving to another account makes a copy there — repeats and guests won't carry over."
              : undefined
          }
          rows={moveRows}
          value={currentTarget}
          onPick={moveTo}
          onClose={() => setPick(null)}
        />
      )}
      </>
    );
  }

  // Standing slot — a timed container holding zero or more tasks (see
  // assignToSlot, useTasks.ts). The desktop equivalent is CalendarPane's
  // SlotPopover; this is the phone's read + the everyday actions (rename,
  // reschedule the whole block, complete/open a child, delete).
  if (tap.kind === "slot") {
    return (
      <MobileSlotSheet
        tap={tap}
        childTasks={slotChildren ?? []}
        labels={labels}
        mutations={mutations}
        slotMutations={slotMutations}
        onClose={onClose}
        onAskNuvo={onAskNuvo ? handleAskNuvo : undefined}
        onEditTask={onEditTask}
        onOpenStanding={onOpenStanding}
      />
    );
  }

  // A task block opens the Task sheet — see `openTap` in MobileShell (D-162).
  return null;
}

/** A tappable line that leaves the app: the place, in Maps. */
function ActionRowLink({ href, label }: { href: string; label: string }) {
  return (
    <RowList>
      <ActionRow icon="pin" label={label} href={href} />
    </RowList>
  );
}

/** A verdict mark, not a label — `--ok` / `--warn` / `--signal` carry the answer
 *  and the word beside it says it, so colour is never the only channel. */
function GuestRow({ name, status, note }: { name: string; status: AttendeeStatus | null; note?: string }) {
  const tone =
    status === "accepted" ? "var(--ok)" : status === "tentative" ? "var(--warn)" : status === "declined" ? "var(--signal)" : "var(--line-2)";
  const word = status === "accepted" ? "Yes" : status === "tentative" ? "Maybe" : status === "declined" ? "No" : status === "needsAction" ? "Awaiting" : null;
  return (
    <div className="ph-row">
      <span className="ph-row-lead">
        <Dot color={tone} shape="round" />
      </span>
      <span className="ph-row-label" data-grow="">
        {name}
        {note && <span className="ml-1.5 text-caption text-muted">{note}</span>}
      </span>
      {word && <span className="ph-row-meta">{word}</span>}
    </div>
  );
}

function SlotReschedulePicker({
  slot,
  slotMutations,
  onDone,
}: {
  slot: Slot;
  slotMutations: ReturnType<typeof useSlotMutations>;
  onDone: () => void;
}) {
  const [date, setDate] = useState(slot.do_date);
  const [time, setTime] = useState(clockInputValue(slot.start_time));

  const apply = () => {
    const [h, m] = time.split(":").map(Number);
    const [y, mo, d] = date.split("-").map(Number);
    const start = new Date(y, mo - 1, d, h, m);
    slotMutations.updateSlot({ id: slot.id, patch: { do_date: date, start_time: start.toISOString() } });
    onDone();
  };

  // Set above the pickers for the same reason as the task sheet's: the iOS wheel
  // covers the lower half of a bottom sheet.
  return (
    <div className="mt-3 grid grid-cols-2 gap-2">
      <TouchButton kind="primary" full className="col-span-2" onClick={apply}>
        Set time
      </TouchButton>
      <input
        type="date"
        value={date}
        aria-label="Date"
        onChange={(e) => setDate(e.target.value)}
        className="ph-field"
      />
      <input
        type="time"
        value={time}
        step={900}
        aria-label="Time"
        onChange={(e) => setTime(e.target.value)}
        className="ph-field"
      />
    </div>
  );
}

// A standing slot — a timed container holding zero or more tasks (see
// assignToSlot, useTasks.ts: a task placed in a slot loses its own
// start_time and rides the slot's). Desktop's equivalent is CalendarPane's
// SlotPopover; this is the phone's read + everyday actions — rename,
// reschedule the whole block, complete/open a child, delete the container.
function MobileSlotSheet({
  tap,
  childTasks,
  labels,
  mutations,
  slotMutations,
  onClose,
  onAskNuvo,
  onEditTask,
  onOpenStanding,
}: {
  tap: Extract<CalendarTap, { kind: "slot" }>;
  childTasks: Task[];
  labels: Label[];
  mutations: Mutations;
  slotMutations: ReturnType<typeof useSlotMutations>;
  onClose: () => void;
  /** Handed the block's name as it stands (the field's, just committed). */
  onAskNuvo?: (name: string) => void;
  onEditTask?: (taskId: string) => void;
  onOpenStanding?: (seriesId: string) => void;
}) {
  const { slot } = tap;
  const store = useOptionalVertical();
  // What the sheet SHOWS as the name: the block's own title, else the name the
  // calendar drew it under (its project's). The field used to hold only the
  // block's own title — empty for most — and painted the calendar's name as a
  // placeholder, so the hero looked like a disabled, ghosted input.
  const shownName = (slot.title ?? "").trim() || tap.title;
  const [titleInput, setTitleInput] = useState(shownName);
  const sentTitle = useRef(shownName);
  const [showReschedule, setShowReschedule] = useState(false);
  const [deferring, setDeferring] = useState(false);
  const [now] = useState(() => new Date());

  const project = store ? projectById(store.data, slot.project_id) : null;
  const domain = store && project ? domainById(store.data, project.domainId) : null;
  const { data: recurrences = [] } = useRecurrences();
  const recurrenceMutations = useRecurrenceMutations();
  const recurrence = slot.recurrence_id ? recurrences.find((r) => r.id === slot.recurrence_id) ?? null : null;
  const [deleting, setDeleting] = useState(false);
  // The slot's length, held here: `tap` is a snapshot, and a chip that didn't
  // light up after you tapped it reads as a tap that didn't land.
  const [duration, setDuration] = useState(slot.duration_minutes);

  const children = childTasks
    .filter((t) => t.status !== "trashed")
    // completed tasks sink to the bottom, same as the desktop popover.
    .sort((a, b) => Number(a.status === "done") - Number(b.status === "done"));
  const doneCount = children.filter((c) => c.status === "done").length;

  const commitTitle = () => {
    const next = titleInput.trim();
    // Blank isn't a rename; and showing the calendar's name and leaving it alone
    // must not write it back as if the user had typed it (it would pin a
    // project-derived name that should keep following the project).
    if (!next) {
      setTitleInput(sentTitle.current);
      return;
    }
    if (next === sentTitle.current) return;
    sentTitle.current = next;
    slotMutations.updateSlot({ id: slot.id, patch: { title: next } });
  };
  // Every way out — ✕, a move chip, duplicate, opening a task, Ask Nuvo, the
  // reschedule and defer panels — commits the title first: they used to call
  // `onClose` straight past it, and a rename typed before them was lost.
  const closeFlushing = () => {
    flushFocus();
    commitTitle();
    onClose();
  };

  // Keeps the time-of-day, moves the calendar day — do_date AND start_time
  // both carry the slot's day (useSlots.ts ranges on start_time; updateSlot's
  // do_date patch only drags the CHILDREN's day along for the ride).
  const moveTo = (dateISO: string) => {
    const [y, mo, d] = dateISO.split("-").map(Number);
    const next = new Date(slot.start_time);
    next.setFullYear(y, mo - 1, d);
    slotMutations.updateSlot({ id: slot.id, patch: { do_date: dateISO, start_time: next.toISOString() } });
    // `tap` is a snapshot, so the sheet would go on saying the OLD day beside a
    // block that has visibly moved. Like the task sheet's plan chips: act, close.
    closeFlushing();
  };

  // One meaning with the desktop popover's delete (`deleteSlotScoped`): a
  // repeating block asks which occurrences, and a block holding work asks
  // whether the work goes too. The phone deleted the one row and nothing else —
  // an occurrence came straight back, and a series couldn't be ended here.
  const recurring = Boolean(slot.recurrence_id && recurrence);
  const deleteAs = (id: string) => {
    const [scope, withTasks] = id.split("+") as [SlotDeleteScopeAct, string | undefined];
    deleteSlotScoped({ slotMutations, recurrenceMutations, taskMutations: mutations }, slot, recurrence, children, scope, withTasks === "tasks");
    onClose();
  };
  const handleDelete = () => {
    if (recurring || children.length > 0) {
      setDeleting(true);
      return;
    }
    deleteAs("simple");
  };
  const n = children.length;
  const deleteRows = recurring
    ? [
        { id: "this", name: "This block", sub: n ? "Its tasks stay on the day" : undefined },
        { id: "following", name: "This and following" },
        { id: "series", name: "The whole series" },
        ...(n ? [{ id: "this+tasks", name: `This block and its ${n} ${n === 1 ? "task" : "tasks"}`, sub: "They go to Trash" }] : []),
      ]
    : [
        { id: "simple", name: "Delete the block", sub: `Its ${n === 1 ? "task stays" : `${n} tasks stay`} on the day` },
        { id: "simple+tasks", name: `Delete it and its ${n === 1 ? "task" : `${n} tasks`}`, sub: "They go to Trash" },
      ];

  const duplicate = () => {
    flushFocus();
    commitTitle();
    // The copy carries the name as the field has it now. An unnamed block that
    // still shows its project's name stays unnamed — that name follows the project.
    const renamed = sentTitle.current !== shownName || Boolean((slot.title ?? "").trim());
    slotMutations.createSlot(duplicateSlotInput(renamed ? { ...slot, title: sentTitle.current } : slot));
    toast.success("Duplicated");
    onClose();
  };

  const { title: sheetTitle, onContentScroll } = useSheetTitle("Block", titleInput);

  return (
    <Sheet docked onClose={closeFlushing} title={sheetTitle} onContentScroll={onContentScroll} contentClassName={SHEET_SCROLL}>
      <div className={SHEET_BODY}>
        <SheetMast
          color={domain?.color}
          // The project is the block's place — said above the name only when the
          // name is something else (a block called after its project would just
          // print the same words twice, one above the other).
          crumb={
            project && project.name.trim().toLowerCase() !== titleInput.trim().toLowerCase() ? (
              <span className="truncate" style={{ color: domain?.color }}>
                {project.name}
              </span>
            ) : undefined
          }
          meta={
            <span>
              {dayWord(tap.start)} · {span(tap.start, tap.end)}
            </span>
          }
        >
          <AutoText
            value={titleInput}
            onChange={setTitleInput}
            onBlur={commitTitle}
            label="Block title"
            single
            className="ph-mast-title"
          />
        </SheetMast>

        <SheetSection label="Tasks" aside={children.length ? `${doneCount}/${children.length} done` : undefined}>
          {children.length === 0 ? (
            <p className="py-2 text-body text-[var(--faint)]">Nothing here yet</p>
          ) : (
            // The same TaskRow as every other list (D-111) — this used to draw a
            // reduced one (a ○ glyph and a title), so a slot's work couldn't show
            // its length, its project or its state the way it does anywhere else.
            <div>
              {children.map((c) => (
                <TaskRow
                  key={c.id}
                  task={c}
                  labels={labels}
                  now={now}
                  selected={false}
                  draggable={false}
                  whenShown
                  onSelect={() => {}}
                  onOpen={() => {
                    closeFlushing();
                    onEditTask?.(c.id);
                  }}
                  onToggleDone={() => (c.status === "done" ? mutations.uncomplete(c) : mutations.complete(c))}
                />
              ))}
            </div>
          )}
          {/* Add work straight into the block — the shared composer, told it's
              in this slot (D-146: never another add box). A typed date or
              @project still wins over where it is. */}
          <div className="mt-1">
            <TaskComposer
              context={{ slot: { id: slot.id, do_date: slot.do_date, project_id: slot.project_id, domain_id: slot.domain_id } }}
              placeholder="Add a task to this block"
              enterKeyHint="done"
            />
          </div>
        </SheetSection>

        {onOpenStanding && hasQueue(slot) && slot.recurrence_id && (
          <PhoneStandingDoor
            seriesId={slot.recurrence_id}
            name={slot.title.trim() || "this slot"}
            onOpen={() => {
              closeFlushing();
              onOpenStanding(slot.recurrence_id!);
            }}
          />
        )}

        <SheetSection label="Reschedule">
          <ChipGrid cols={3}>
            <Chip onClick={() => moveTo(todayISO())}>Today</Chip>
            <Chip onClick={() => moveTo(tomorrowISO())}>Tomorrow</Chip>
            <Chip onClick={() => moveTo(nextWeekISO())}>Next week</Chip>
            <Chip span={3} onClick={() => setShowReschedule((v) => !v)} on={showReschedule}>
              Pick time…
            </Chip>
          </ChipGrid>
          {showReschedule && <SlotReschedulePicker slot={slot} slotMutations={slotMutations} onDone={closeFlushing} />}
        </SheetSection>

        {/* Length — the desktop resizes by drag or ⌥⇧-arrows; the phone had no
            way to make a block longer at all. */}
        <SheetSection label="Length">
          <ChipGrid cols={4}>
            {[30, 45, 60, 90, 120, 180, 240, 360].map((m) => (
              <Chip
                key={m}
                on={duration === m}
                onClick={() => {
                  setDuration(m);
                  slotMutations.updateSlot({ id: slot.id, patch: { duration_minutes: m } });
                }}
              >
                {fmtDuration(m)}
              </Chip>
            ))}
          </ChipGrid>
        </SheetSection>

        <SheetSection>
          <RowList>
            <RepeatControl
              anchorISO={slot.do_date}
              value={recurrence ? ruleOf(recurrence) : null}
              onChange={(r) => applySlotRepeat(recurrenceMutations, slot, recurrence, r)}
              variant="row"
            />
            <div className="flex items-start gap-3">
              <span className="ph-row-lead h-12">
                <Icon name="bell" size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <ReminderSelect block chevron target={{ targetKind: "slot", targetId: slot.id }} />
              </div>
            </div>
          </RowList>
        </SheetSection>

        <SheetSection>
          <RowList>
            {onAskNuvo && (
              <ActionRow
                glyph="✦"
                label="Ask Nuvo"
                onClick={() => {
                  flushFocus();
                  commitTitle();
                  onAskNuvo(sentTitle.current);
                }}
              />
            )}
            <ActionRow icon="copy" label="Duplicate" onClick={duplicate} />
            {/* Project time's own way out — the same panel the Schedule's block
                and the Week's Plan row open. Delete only removes the block. */}
            {slot.project_id &&
              (deferring ? (
                <div className="py-2">
                  <SlotDeferPanel slot={slot} onDone={closeFlushing} />
                </div>
              ) : (
                <ActionRow icon="arrow-right" label="Unschedule…" onClick={() => setDeferring(true)} />
              ))}
          </RowList>
        </SheetSection>

        <DestructiveRow
          label={recurring || children.length > 0 ? "Delete block…" : "Delete block"}
          confirmLabel="Delete block"
          confirm={!(recurring || children.length > 0)}
          onConfirm={handleDelete}
        />
      </div>
      {deleting && (
        <PickSheet
          title={recurring ? "Delete a repeating block" : "Delete block"}
          rows={deleteRows.map((r) => ({
            ...r,
            lead: <Icon name={r.id.includes("tasks") ? "trash" : r.id === "this" || r.id === "simple" ? "calendar" : "repeat"} size={18} className="text-muted" />,
          }))}
          value={null}
          onPick={deleteAs}
          onClose={() => setDeleting(false)}
        />
      )}
    </Sheet>
  );
}

/** A standing slot's door on the phone (D-263): the queue's count on a
 *  full-width act. The same queue the page reads. */
function PhoneStandingDoor({ seriesId, name, onOpen }: { seriesId: string; name: string; onOpen: () => void }) {
  const { queue } = useQueuedHead(seriesId);
  return (
    <div className="px-4 pt-1 pb-2">
      <Button kind="primary" size="md" full onClick={onOpen} trailing={<span className="mono opacity-80">{queue.length} queued</span>}>
        Open {name}
      </Button>
    </div>
  );
}
