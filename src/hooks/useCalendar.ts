import { useCallback, useEffect, useMemo, useRef } from "react";
import { CALENDAR_RANGE_STALE_MS } from "../lib/scheduleRange";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "../lib/supabase";
import { formatAppError } from "../lib/appError";
import { invalidateWhenSafe, makeOp, queueWrite } from "../lib/sync";
import {
  normalizeRawEvent,
  type AttendeeStatus,
  type CalendarAccount,
  type CalendarProvider,
  type ExternalEvent,
  type Task,
  type GoogleRawEvent,
  type HiddenEvent,
  type Label,
  type ProviderRawEvent,
  type RecurrenceScope,
  type UserSettings,
} from "../lib/types";
import { applySeriesPatch, eventKey, eventSeriesKey, isEventHidden, seriesScopeIds } from "../lib/eventActuals";
import { assertCalendarWritable, createDefaults, eventsFunctionFor, pickCreateTarget } from "../lib/calendarWrite";
import {
  beginEventCreate,
  currentEventId,
  endEventCreate,
  eventInRange,
  holdEvent,
  isPendingEventCreate,
  noteEventRow,
  queueEventWrite,
  resolveCreatedEventId,
  swapCreatedEvent,
  type EventRowAt,
} from "../lib/eventWriteback";
import { readEventRRule, type RecurrenceRule } from "../lib/recurrence";
import { useOptionalUndoStack } from "./useUndoStack";
import { useSettings } from "./useSettings";
import { useOnline } from "./useOnline";
import { detectDeviceTz } from "../lib/timezone";
import { useStableActions } from "./useStableActions";
import {
  fetchPlannedAnytimeRange,
  fetchScheduledTasksRange,
  plannedAnytimeKey,
  scheduledTasksKey,
} from "./useTasks";
import { fetchSlotsRange, fetchSlotTasks, slotsKey, slotTasksKey } from "./useSlots";
import { feedStaleTime } from "../lib/sync/feed";
import { fetchWithDelta } from "../lib/sync/rangeDelta";

/**
 * How long a fetched calendar window counts as fresh.
 *
 * Realtime invalidation is what keeps this honest: a write pushes an
 * `invalidateQueries`, which refetches regardless of this number, so the window
 * is about *redundant* fetches, not about tolerating stale data. Without it,
 * swiping to September and back to August re-fetched August immediately —
 * paying twice for something already correct in the cache.
 */

/** A beat before warming neighbours, so the travel's own commit lands first and
 *  the several range changes one gesture can make coalesce into one warm-up.
 *  Short on purpose, and a THROTTLE, not a debounce (see
 *  `useCalendarRangePrefetch`): a warmed range has no observers, so its fetch
 *  re-renders nothing, and the only thing a longer wait bought was misses. */
export const PREFETCH_IDLE_MS = 120;

/**
 * What each event's mirror row held before the plain edits now out for it —
 * what a refused provider write puts back. A THIS-scope edit writes the row
 * first (so every device moves now) and PATCHes the provider after; when the
 * PATCH failed, the row kept times the provider never took, the toast never
 * came, and the grid showed an edit that did not exist. `inflight` counts the
 * edits out; the first edit after the lane goes quiet starts a fresh record.
 */
const rowBeforeEdits = new Map<string, { inflight: number; row: Record<string, unknown> }>();

/** Said when a provider refuses an edit the row already showed. */
export const EVENT_WRITEBACK_REFUSED =
  "Your calendar didn't accept that change, so it's back where it was. Try again in a moment.";

async function throwIfInvokeFailed(data: unknown, error: Error | null) {
  if (error) throw new Error((await formatAppError(error)).message);
  if (data && typeof data === "object" && "error" in data && (data as { error?: unknown }).error) {
    throw new Error(String((data as { error: unknown }).error));
  }
}

export function useCalendarRefresh() {
  const qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: async ({ fullSync = false }: { fullSync?: boolean } = {}) => {
      const { error } = await supabase.functions.invoke("calendar-refresh", { body: { fullSync } });
      if (error) throw error;
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["external_events"] });
      qc.invalidateQueries({ queryKey: ["calendar_accounts"] });
    },
  });
  const { mutate } = mutation;
  const refresh = useCallback(() => mutate({}), [mutate]);
  const fullRefresh = useCallback(() => mutate({ fullSync: true }), [mutate]);
  const { mutateAsync } = mutation;
  /** `refresh` for a caller that needs to read the result (Settings' Retry, D-244). */
  const refreshAsync = useCallback(() => mutateAsync({}), [mutateAsync]);
  return {
    refresh,
    refreshAsync,
    fullRefresh,
    refreshing: mutation.isPending,
    error: mutation.error,
  };
}

export function useCalendarAccounts() {
  return useQuery({
    queryKey: ["calendar_accounts"],
    queryFn: async (): Promise<CalendarAccount[]> => {
      const { data, error } = await supabase
        .from("calendar_accounts")
        .select(
          "id, provider, email, sync_direction, calendars, mirror_calendar_id, needs_reconnect",
        );
      if (error) throw error;
      return data as CalendarAccount[];
    },
  });
}

/** Every event overlapping the range — PAGED.
 *
 *  PostgREST caps an unbounded select at 1000 rows and returns them in physical
 *  (insert) order, so a wide window silently comes back as the OLDEST 1000: the
 *  13-week window the domain ledger asks for lost this week entirely, and every
 *  meeting read as zero hours. Page with a stable order so the set is complete. */
export const externalEventsKey = (rangeStartISO: string, rangeEndISO: string) =>
  ["external_events", rangeStartISO, rangeEndISO] as const;

/** The paged read itself, outside the hook so a surface can warm a range it is
 *  about to need — see `useCalendarRangePrefetch`. */
const EXTERNAL_EVENT_COLS =
  "id, account_id, provider_event_id, calendar_id, title, start_at, end_at, all_day, location, busy, self_rsvp, recurring_event_id, last_synced_at";

export async function fetchExternalEventsRange(
  rangeStartISO: string,
  rangeEndISO: string,
  prev?: ExternalEvent[],
): Promise<ExternalEvent[]> {
  const PAGE = 1000;
  const search = new URLSearchParams();
  search.set("select", EXTERNAL_EVENT_COLS);
  search.append("start_at", `lt.${rangeEndISO}`);
  search.append("end_at", `gt.${rangeStartISO}`);
  search.set("order", "start_at.asc,id.asc");
  return fetchWithDelta<ExternalEvent>({
    table: "external_events",
    search,
    cursorKey: `external_events:${rangeStartISO}:${rangeEndISO}`,
    identity: (row) => row.id,
    prev,
    full: async () => {
      const all: ExternalEvent[] = [];
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await supabase
          .from("external_events")
          .select(EXTERNAL_EVENT_COLS)
          .lt("start_at", rangeEndISO)
          .gt("end_at", rangeStartISO)
          .order("start_at")
          .order("id")
          .range(from, from + PAGE - 1);
        if (error) throw error;
        const rows = (data ?? []) as ExternalEvent[];
        all.push(...rows);
        if (rows.length < PAGE) break;
      }
      return all;
    },
  });
}

export function useExternalEvents(rangeStartISO: string, rangeEndISO: string) {
  return useQuery<ExternalEvent[]>({
    queryKey: externalEventsKey(rangeStartISO, rangeEndISO),
    // See useSlots: an empty bound means "not yet", not "everything". Sending
    // it produced `start_at=lt.` with no value, which PostgREST 400s.
    enabled: Boolean(rangeStartISO && rangeEndISO),
    staleTime: feedStaleTime(CALENDAR_RANGE_STALE_MS),
    // Keep the previous range on screen while a new one fetches. `useSlots` has
    // done this since it was written; events never did, so paging the phone's
    // calendar dropped every block to [] for a whole round trip while the
    // slots stayed put — the "lag" when swiping was this, not rendering. The
    // window is deliberately wider than the visible span, so the previous
    // result usually already CONTAINS the day you swiped to: keeping it makes
    // the swipe correct immediately, not merely non-empty.
    placeholderData: (prev) => prev,
    queryFn: ({ client, queryKey }) =>
      fetchExternalEventsRange(rangeStartISO, rangeEndISO, client.getQueryData<ExternalEvent[]>(queryKey)),
  });
}

/**
 * Warm ranges the user is one gesture away from needing.
 *
 * Prefetch rather than one huge window: a nine-month fetch to make three months
 * feel instant pays on every open for a swipe that may not come, and risks the
 * 1000-row page cap that `fetchExternalEventsRange` exists to survive. These
 * are the same query keys the live hooks use, so a prefetched range is simply a
 * hit — and `staleTime` is what stops the hit from immediately re-fetching.
 *
 * THROTTLED, never debounced. This used to restart a 350ms timer on every
 * range change, so paging faster than ~350ms + a round trip never warmed
 * anything: each press cancelled the warm-up the last one had scheduled, and
 * every week or month after the first two landed blank and waited on the
 * network — exactly when you were moving fastest. Now a change while a
 * warm-up is pending just retargets it (it reads the LATEST ranges when it
 * fires), so a warm-up goes out at least every `PREFETCH_IDLE_MS` however fast
 * you travel. Re-warming a range that is already fresh is free: `prefetchQuery`
 * skips it under `staleTime`, and dedupes one already in flight.
 */
export function useCalendarRangePrefetch(ranges: { start: string; end: string }[]) {
  const qc = useQueryClient();
  // Serialised, so a new array of the same ranges doesn't re-run the effect.
  const key = ranges.map((r) => `${r.start}|${r.end}`).join(",");
  const latest = useRef(ranges);
  latest.current = ranges;
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (pending.current !== null) return; // already on its way — it reads `latest`
    pending.current = setTimeout(() => {
      pending.current = null;
      for (const r of latest.current) {
        if (r.start && r.end) void prefetchCalendarRange(qc, r.start, r.end);
      }
    }, PREFETCH_IDLE_MS);
  }, [key, qc]);
  useEffect(
    () => () => {
      if (pending.current !== null) clearTimeout(pending.current);
      pending.current = null;
    },
    [],
  );
}

/**
 * Which way the calendar last travelled: 1 forward, -1 back, 0 at rest — and 0
 * again when the span's LENGTH changes (a lens change is a zoom, not travel).
 * Lets a surface warm further ahead in the direction you're paging than behind
 * you, where you have just been and the cache already holds it.
 */
export function useTravelDirection(range: { start: string; end: string }): -1 | 0 | 1 {
  const span = (r: { start: string; end: string }) => Date.parse(r.end) - Date.parse(r.start);
  const ref = useRef<{ start: string; span: number; dir: -1 | 0 | 1 }>({
    start: range.start,
    span: span(range),
    dir: 0,
  });
  const s = span(range);
  if (ref.current.start !== range.start || ref.current.span !== s) {
    // Idempotent for a given range, so a re-render (or StrictMode's second
    // render) can never flip it.
    const dir = s !== ref.current.span ? 0 : Date.parse(range.start) > Date.parse(ref.current.start) ? 1 : -1;
    ref.current = { start: range.start, span: s, dir };
  }
  return ref.current.dir;
}

/**
 * Everything a calendar draws for one range — ALL of it, or the travel is only
 * half instant. This warmed events and timed tasks and nothing else, so on a
 * warm week the events landed at once and the slots, the anytime row and every
 * slot's contents still waited a round trip (the children a second one, since
 * their key is the slots' ids). A block popping in after its neighbours reads
 * as lag just as surely as a blank grid.
 */
export async function prefetchCalendarRange(qc: QueryClient, start: string, end: string) {
  // Never stale while the change feed keeps the warmed range current (D-238).
  const staleTime = feedStaleTime(CALENDAR_RANGE_STALE_MS);
  void qc.prefetchQuery({
    queryKey: externalEventsKey(start, end),
    staleTime,
    queryFn: ({ client, queryKey }) =>
      fetchExternalEventsRange(start, end, client.getQueryData<ExternalEvent[]>(queryKey)),
  });
  void qc.prefetchQuery({
    queryKey: scheduledTasksKey(start, end),
    staleTime,
    queryFn: ({ client, queryKey }) =>
      fetchScheduledTasksRange(start, end, client.getQueryData<Task[]>(queryKey)),
  });
  void qc.prefetchQuery({
    queryKey: plannedAnytimeKey(start, end),
    staleTime,
    queryFn: ({ client, queryKey }) =>
      fetchPlannedAnytimeRange(start, end, client.getQueryData<Task[]>(queryKey)),
  });
  await qc.prefetchQuery({
    queryKey: slotsKey(start, end),
    staleTime,
    queryFn: () => fetchSlotsRange(start, end),
  });
  const ids = qc.getQueryData<{ id: string }[]>(slotsKey(start, end))?.map((s) => s.id) ?? [];
  if (ids.length === 0) return;
  await qc.prefetchQuery({
    queryKey: slotTasksKey(ids),
    staleTime,
    queryFn: () => fetchSlotTasks(ids),
  });
}

/** The event most callers can hide. A single occurrence carries an instance key;
 *  a recurring one can be hidden as just-this or the whole series. */
type HidableEvent = Pick<ExternalEvent, "account_id" | "provider_event_id" | "title" | "recurring_event_id">;

/** Hide events Fantastical-style — keep them on the server, just out of the way
 *  (and out of the busy math). Backed by user_settings.hidden_events, so the hidden
 *  set follows the single user across desktop + the PWA. */
export function useHiddenEvents() {
  const { settings, update } = useSettings();
  const hidden = useMemo<HiddenEvent[]>(() => settings?.hidden_events ?? [], [settings]);
  const keys = useMemo(() => new Set(hidden.map((h) => h.key)), [hidden]);

  const isHidden = (e: { account_id: string; provider_event_id: string; recurring_event_id?: string | null }) =>
    isEventHidden(e, keys);

  /** The hidden key responsible for an event being hidden (series wins), for unhide. */
  const hiddenKeyFor = (e: HidableEvent): string | null => {
    const instance = eventKey(e);
    if (keys.has(instance)) return instance;
    const series = eventSeriesKey(e);
    return series && keys.has(series) ? series : null;
  };

  const hide = (e: HidableEvent, scope: RecurrenceScope = "THIS") => {
    // "All events" needs the synced master id; without it, fall back to just this one.
    const seriesKey = eventSeriesKey(e);
    const key = scope === "ALL" && seriesKey ? seriesKey : eventKey(e);
    if (keys.has(key)) return;
    update({ hidden_events: [...hidden, { key, title: e.title }] });
  };

  const unhide = (key: string) => {
    update({ hidden_events: hidden.filter((h) => h.key !== key) });
  };

  return { hidden, keys, isHidden, hiddenKeyFor, hide, unhide };
}

/** Move/resize/retitle a Google event: optimistic local write + API write-back.
 *  scope="ALL" patches the master recurring event in Google instead of just this instance. */
export function useExternalEventMutations() {
  // Checked at the top of every mutation below, before any optimistic paint.
  // `external_events` is not in SYNC_TABLES and never will be — see the note in
  // lib/calendarWrite.ts. Refusing early with a sentence beats a raw network
  // error after the user has already typed the edit.
  const online = useOnline();
  const guardOffline = () => assertCalendarWritable(online);
  const qc = useQueryClient();
  // Calendar writes recorded nothing at all until now: the audit found undo
  // covering drag and resize (which CalendarPane records itself) but not
  // create, delete, RSVP, move-to-calendar or a field edit — and delete said in
  // words that it could not be undone. Every act below now names its inverse.
  const { recordUndo } = useOptionalUndoStack();

  // Route write-back to the provider that owns the event. Google → google-events,
  // iCloud → icloud-events (CalDAV). Resolved from the query cache so callers keep
  // passing just the event/account id.
  const providerForAccount = (accountId?: string | null): CalendarProvider | null => {
    if (!accountId) return null;
    const accounts = qc.getQueryData<CalendarAccount[]>(["calendar_accounts"]);
    return accounts?.find((a) => a.id === accountId)?.provider ?? null;
  };
  const providerForEvent = (id: string): CalendarProvider => {
    for (const [, data] of qc.getQueriesData<ExternalEvent[]>({ queryKey: ["external_events"] })) {
      const ev = data?.find((e) => e.id === id);
      if (ev) return providerForAccount(ev.account_id) ?? "google";
    }
    return "google";
  };

  const resolveProviderForEvent = async (id: string): Promise<CalendarProvider> => {
    let accountId: string | undefined;
    for (const [, data] of qc.getQueriesData<ExternalEvent[]>({ queryKey: ["external_events"] })) {
      const ev = data?.find((e) => e.id === id);
      if (ev) {
        accountId = ev.account_id;
        break;
      }
    }
    if (!accountId) {
      const { data: ev } = await supabase.from("external_events").select("account_id").eq("id", id).maybeSingle();
      accountId = ev?.account_id;
    }
    if (!accountId) throw new Error("This event is no longer on your calendar — it may have been changed or deleted elsewhere.");

    const cached = providerForAccount(accountId);
    if (cached) return cached;

    const { data: acct, error } = await supabase
      .from("calendar_accounts")
      .select("provider")
      .eq("id", accountId)
      .single();
    if (error || !acct?.provider) throw new Error("Calendar account not found");
    return acct.provider as CalendarProvider;
  };

  // Recurrence edits, series scopes and all-day flips wait for the provider
  // before the row moves; a plain THIS edit writes the row first.
  const awaitsProvider = (patch: { recurrence?: unknown; all_day?: unknown }, scope: RecurrenceScope) =>
    patch.recurrence !== undefined || scope !== "THIS" || patch.all_day !== undefined;

  /** Put back what the row held before the edits a refused PATCH carried. */
  const restoreRowBeforeEdits = async (id: string, keys: string[]) => {
    const held = rowBeforeEdits.get(id);
    if (!held) return;
    const back: Record<string, unknown> = {};
    for (const k of keys) if (k in held.row) back[k] = held.row[k];
    if (!Object.keys(back).length) return;
    try {
      const { data } = await supabase
        .from("external_events")
        .update(back)
        .eq("id", id)
        .select("start_at, end_at")
        .maybeSingle();
      if (data) noteEventRow(id, data as EventRowAt);
    } catch {
      // The refetch after the toast is the fallback.
    }
    // Repaint only when no later edit is waiting — its paint is the newer one.
    if (held.inflight <= 1) {
      qc.setQueriesData<ExternalEvent[]>({ queryKey: ["external_events"] }, (old) =>
        old?.map((e) => (e.id === id ? { ...e, ...back } : e)),
      );
    }
  };

  const update = useMutation({
    mutationFn: async ({
      id,
      patch,
      scope = "THIS",
    }: {
      id: string;
      // `description` isn't a column on external_events (it lives in `raw`), so
      // it rides along to the edge fn / provider but is stripped before the row
      // write. Everything else maps to a real column.
      patch: Partial<Pick<ExternalEvent, "title" | "start_at" | "end_at" | "location" | "all_day">> & {
        description?: string;
        /** Google / iCalendar RRULE lines; null or [] removes recurrence. */
        recurrence?: string[] | null;
      };
      scope?: RecurrenceScope;
    }) => {
      guardOffline();
      const awaitProvider = awaitsProvider(patch, scope);
      // The cached guess names the lane for logs; the send resolves the real
      // provider. `providerForEvent` defaults to Google when the accounts cache
      // is cold (it is never persisted), and google-events answers an iCloud
      // event with 400 "event is read-only" — the drag silently reverted.
      const fn = eventsFunctionFor(providerForEvent(id));
      // Every edit to one event goes through its lane (lib/eventWriteback):
      // one row write + provider PATCH at a time, in order, with edits that
      // pile up behind a slow PATCH folded into one. Fired side by side, a
      // second drag inside a second could be undone by the first drag's late
      // row rewrite, and Google kept whichever PATCH arrived last.
      const queued = queueEventWrite(
        id,
        patch,
        { coalesce: scope === "THIS" && !awaitProvider },
        async (merged, written) => {
          // For THIS-only edits, write the instance row first so every device
          // moves now. For ALL, the edge function shifts every mirrored instance
          // and kicks a sync — a local single-row write here would be the
          // dragged occurrence only, and a refetch would snap the rest back.
          // All-day flips await the provider: Google merges PATCHes, and a
          // local write that then fire-and-forgets left the chip flipped while
          // the grid stayed timed (or snapped back on the next sync).
          let rowAt: EventRowAt | null = null;
          let rowColumns: Record<string, unknown> | null = null;
          if (scope === "THIS" && !awaitProvider) {
            const { description: _description, recurrence: _recurrence, ...columns } = merged;
            if (Object.keys(columns).length) {
              const { data, error } = await supabase
                .from("external_events")
                .update(columns)
                .eq("id", id)
                .select("start_at, end_at")
                .maybeSingle();
              if (error) throw error;
              rowColumns = columns;
              rowAt = (data as EventRowAt | null) ?? null;
              if (rowAt) noteEventRow(id, rowAt);
            }
          }
          written();
          // `rowAt` is the server's guard: it rewrites the row from Google's
          // answer only while the row still holds the times this write left.
          // The zone the edit was made in: a series is anchored to it, so
          // "weekly" means this weekday here, not in UTC (icalTz.ts).
          const body = { eventId: id, patch: merged, scope, timeZone: detectDeviceTz(), ...(rowAt ? { rowAt } : {}) };
          try {
            const sendTo = eventsFunctionFor(await resolveProviderForEvent(id));
            const { data, error } = await supabase.functions.invoke(sendTo, { body });
            await throwIfInvokeFailed(data, error);
          } catch (err) {
            // The row moved and the provider didn't: put the row back, so the
            // grid (and every other device) shows what the calendar holds.
            if (rowColumns) await restoreRowBeforeEdits(id, Object.keys(rowColumns));
            throw err;
          }
          // The provider holds these now; a later refusal goes back to them.
          const before = rowBeforeEdits.get(id);
          if (before && rowColumns) Object.assign(before.row, rowColumns);
        },
      );
      // Recurrence-rule edits and ALL-scope moves expand into a whole series
      // upstream. Await the write (and the sync kick) so the next refetch
      // actually sees the new times — invokeQuiet used to fire-and-forget,
      // leaving the dialog's revert as the last thing on screen.
      if (awaitProvider) {
        await queued.done;
        return;
      }
      // A plain edit settles on the row write; the PATCH is the lane's to
      // deliver. Its failure is SAID — the row was already put back by the
      // lane — and reported, with the real reason, to the app's error log.
      const before = rowBeforeEdits.get(id);
      if (before) before.inflight += 1;
      const settled = () => {
        if (before) before.inflight -= 1;
      };
      queued.done.then(settled, settled);
      await queued.written;
      queued.done.catch((err: unknown) => {
        // Edits folded into one write share its answer: one toast, not three.
        toast.error(EVENT_WRITEBACK_REFUSED, { id: `event-writeback:${id}` });
        // Nothing else is out for it: re-read the truth.
        if (!before || before.inflight <= 0) qc.invalidateQueries({ queryKey: ["external_events"] });
        void import("../lib/appError").then(({ reportAppError }) => {
          void reportAppError(err, { source: fn });
        });
        console.warn(`[nuvo] edge fn ${fn} failed:`, err instanceof Error ? err.message : err);
      });
    },
    onMutate: async ({ id, patch, scope = "THIS" }) => {
      // From the paint until the mutation settles, a Realtime echo for this
      // event is older than the cache (the lane holds it after that).
      const release = holdEvent(id);
      // Cancel synchronously without letting TanStack restore the query's
      // pre-fetch snapshot, then paint before yielding. Awaiting cancellation
      // left one React turn with the old geometry; cancelling with the default
      // `revert: true` after painting could restore that same stale geometry.
      const snapshot = qc.getQueriesData<ExternalEvent[]>({ queryKey: ["external_events"] });
      void qc.cancelQueries(
        { queryKey: ["external_events"] },
        { revert: false },
      );
      const { description, recurrence: _recurrence, ...columns } = patch;
      if (scope !== "THIS") {
        // FOLLOWING moves this occurrence and every later one; earlier ones stay.
        qc.setQueriesData<ExternalEvent[]>({ queryKey: ["external_events"] }, (old) =>
          old ? applySeriesPatch(old, id, columns, { following: scope === "FOLLOWING" }) : old,
        );
      } else if (Object.keys(columns).length) {
        qc.setQueriesData<ExternalEvent[]>({ queryKey: ["external_events"] }, (old) =>
          old?.map((e) => (e.id === id ? { ...e, ...columns } : e)),
        );
      }
      // Reflect a notes edit in the open inspector immediately (raw cache).
      const hadDescription = description !== undefined;
      const detailSnapshot = hadDescription
        ? qc.getQueryData<GoogleRawEvent | null>(["event_details", id])
        : undefined;
      if (hadDescription) {
        qc.setQueryData<GoogleRawEvent | null>(["event_details", id], (old) =>
          old ? { ...old, description } : old,
        );
      }
      // The pre-edit values of exactly the fields being changed — the inverse
      // patch, captured before the optimistic write overwrites them.
      const current = snapshot.flatMap(([, data]) => data ?? []).find((e) => e.id === id);
      const before: Record<string, unknown> = {};
      if (current) {
        for (const k of Object.keys(columns) as (keyof ExternalEvent)[]) {
          before[k as string] = current[k];
        }
      }
      // Remember what the row held before this edit, for a refused write-back
      // to restore (a plain THIS edit writes the row before the provider).
      if (current && !awaitsProvider(patch, scope)) {
        let held = rowBeforeEdits.get(id);
        if (!held || held.inflight <= 0) {
          held = { inflight: 0, row: {} };
          rowBeforeEdits.set(id, held);
        }
        for (const k of Object.keys(columns)) if (!(k in held.row)) held.row[k] = before[k];
      }
      if (hadDescription) before.description = detailSnapshot?.description ?? "";
      return { snapshot, detailSnapshot, hadDescription, id, before, release };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.snapshot) {
        for (const [key, data] of ctx.snapshot) qc.setQueryData(key, data);
      }
      if (ctx?.hadDescription) {
        qc.setQueryData(["event_details", ctx.id], ctx.detailSnapshot);
      }
      toast.error(err instanceof Error ? err.message : "Couldn't update event");
    },
    onSuccess: (_d, vars, ctx) => {
      // Geometry (start/end) is deliberately excluded: a drag or a resize records
      // its own undo in CalendarPane, where the gesture is, and recording a
      // second one here would make ⌘Z take two presses to move a block back.
      // What was missing — and what this records — is the FIELD edit: a retitle,
      // a location, an all-day flip, a note.
      const before = ctx?.before ?? {};
      const fields = Object.keys(before).filter((k) => k !== "start_at" && k !== "end_at");
      if (!fields.length || (vars.scope ?? "THIS") !== "THIS") return;
      const inverse: Record<string, unknown> = {};
      const forward: Record<string, unknown> = {};
      for (const k of fields) {
        inverse[k] = before[k];
        forward[k] = (vars.patch as Record<string, unknown>)[k];
      }
      if (JSON.stringify(inverse) === JSON.stringify(forward)) return;
      recordUndo({
        label: "Edited event",
        shortLabel: "Event edit",
        // Silent: a text field that pops a toast on every blur is noise. ⌘Z is
        // the path, and it now exists.
        tier: "silent",
        undo: () => update.mutate({ id: vars.id, patch: inverse }),
        redo: () => update.mutate({ id: vars.id, patch: forward }),
      });
    },
    onSettled: (_d, _e, vars, ctx) => {
      ctx?.release();
      if (vars?.patch.recurrence !== undefined) {
        qc.invalidateQueries({ queryKey: ["event_series_rule", vars.id] });
      }
      // A THIS-scope edit already wrote the row and painted every mounted
      // range. Refetching all ranges here both rebuilds a lived-in grid and can
      // race the provider write-back. Series edits still need a refetch because
      // they change instances that were not part of the gesture.
      if (vars?.patch.recurrence !== undefined || (vars?.scope ?? "THIS") !== "THIS" || vars?.patch.all_day !== undefined) {
        qc.invalidateQueries({ queryKey: ["external_events"] });
      }
    },
  });

  // Move an event to a different calendar within the same account. Google uses
  // its native move endpoint; iCloud re-homes the CalDAV resource (PUT to the
  // new collection + DELETE the old). Optimistically retag the mirror row's
  // calendar_id so the event recolors to the destination immediately.
  const move = useMutation({
    mutationFn: async ({ id, calendarId }: { id: string; calendarId: string }) => {
      guardOffline();
      const { error } = await supabase.functions.invoke(eventsFunctionFor(await resolveProviderForEvent(id)), {
        body: { action: "move", eventId: id, calendarId },
      });
      if (error) throw error;
    },
    onMutate: async ({ id, calendarId }) => {
      await qc.cancelQueries({ queryKey: ["external_events"] });
      const snapshot = qc.getQueriesData<ExternalEvent[]>({ queryKey: ["external_events"] });
      // Where it came from, captured before the optimistic retag overwrites it.
      let fromCalendarId: string | undefined;
      for (const [, data] of snapshot) {
        const found = data?.find((e) => e.id === id);
        if (found) {
          fromCalendarId = found.calendar_id;
          break;
        }
      }
      qc.setQueriesData<ExternalEvent[]>({ queryKey: ["external_events"] }, (old) =>
        old?.map((e) => (e.id === id ? { ...e, calendar_id: calendarId } : e)),
      );
      return { snapshot, fromCalendarId };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.snapshot) {
        for (const [key, data] of ctx.snapshot) qc.setQueryData(key, data);
      }
    },
    onSuccess: (_d, vars, ctx) => {
      // Moving between your own calendars is quiet and reversible — the inverse
      // is the same act, pointed back at where it came from.
      const from = ctx?.fromCalendarId;
      if (!from || from === vars.calendarId) return;
      recordUndo({
        label: "Moved to another calendar",
        shortLabel: "Moved calendar",
        tier: "silent",
        undo: () => move.mutate({ id: vars.id, calendarId: from }),
        redo: () => move.mutate({ id: vars.id, calendarId: vars.calendarId }),
      });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["external_events"] }),
  });

  const rsvp = useMutation({
    mutationFn: async ({
      id,
      responseStatus,
      sendNotifications = true,
      scope = "THIS",
    }: {
      id: string;
      responseStatus: AttendeeStatus;
      sendNotifications?: boolean;
      scope?: RecurrenceScope;
    }) => {
      guardOffline();
      // Was hardcoded to google-events, which made RSVP Google-only even though
      // iCloud is a writable provider — the audit's rank 9. Routed like every
      // other write now.
      const { data, error } = await supabase.functions.invoke(eventsFunctionFor(await resolveProviderForEvent(id)), {
        body: { action: "rsvp", eventId: id, responseStatus, sendNotifications, scope },
      });
      await throwIfInvokeFailed(data, error);
    },
    // Optimistically flip self_rsvp in the grid cache so the event de-dims
    // immediately without waiting for the edge function round-trip.
    onMutate: async ({ id, responseStatus, scope = "THIS" }) => {
      await qc.cancelQueries({ queryKey: ["external_events"] });
      const previous = qc.getQueriesData<ExternalEvent[]>({ queryKey: ["external_events"] });
      let priorStatus: AttendeeStatus | null | undefined;
      for (const [, data] of previous) {
        const found = data?.find((e) => e.id === id);
        if (found) {
          priorStatus = found.self_rsvp ?? null;
          break;
        }
      }
      qc.setQueriesData<ExternalEvent[]>({ queryKey: ["external_events"] }, (old) => {
        if (!old) return old;
        const edited = old.find((e) => e.id === id);
        const seriesId = scope === "ALL" ? edited?.recurring_event_id : null;
        return old.map((e) =>
          e.id === id || (seriesId != null && e.recurring_event_id === seriesId)
            ? { ...e, self_rsvp: responseStatus }
            : e,
        );
      });
      return { previous, priorStatus };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.previous) {
        ctx.previous.forEach(([key, data]) => qc.setQueryData(key, data));
      }
    },
    onSuccess: (_d, vars, ctx) => {
      // Confirm the optimistic value directly — don't invalidate external_events,
      // which would trigger a re-fetch that could race with the DB write and
      // flash the event back to its old opacity.
      qc.setQueriesData<ExternalEvent[]>({ queryKey: ["external_events"] }, (old) => {
        if (!old) return old;
        const seriesId = vars.scope === "ALL" ? old.find((e) => e.id === vars.id)?.recurring_event_id : null;
        return old.map((e) =>
          e.id === vars.id || (seriesId != null && e.recurring_event_id === seriesId)
            ? { ...e, self_rsvp: vars.responseStatus }
            : e,
        );
      });
      // An answer to an invite is a message to another human, so it gets the
      // toast channel rather than a silent stack entry: the user should SEE
      // that it can be taken back, and undoing re-notifies the organiser.
      const prior = ctx?.priorStatus;
      if (prior === undefined || prior === vars.responseStatus) return;
      recordUndo({
        label: `Replied ${vars.responseStatus}`,
        shortLabel: "RSVP",
        tier: "toast",
        undo: () =>
          void rsvp.mutateAsync({
            id: vars.id,
            responseStatus: prior ?? "needsAction",
            scope: vars.scope,
          }),
        redo: () =>
          void rsvp.mutateAsync({
            id: vars.id,
            responseStatus: vars.responseStatus,
            scope: vars.scope,
          }),
      });
    },
    onSettled: (_d, _e, vars) => {
      qc.invalidateQueries({ queryKey: ["event_details", vars.id] });
    },
  });

  // Delete a Google event. Optimistically drop it locally; the edge function
  // removes it from Google and the mirror row(s). scope="ALL" deletes the
  // whole recurring series.
  const del = useMutation({
    // Await the function: it needs the mirror row to find the Google event, and
    // it deletes the row itself. If we returned early (fire-and-forget) the
    // onSettled refetch would race the deletion and the event would pop back.
    mutationFn: async ({
      id,
      scope = "THIS",
      notifyGuests,
    }: {
      id: string;
      scope?: RecurrenceScope;
      /** Send cancellation notices. Omit to let the edge function decide from
       *  the event: a meeting you organize with guests notifies, a solo event
       *  stays quiet. Pass false to cancel without telling anyone. */
      notifyGuests?: boolean;
    }) => {
      guardOffline();
      const provider = await resolveProviderForEvent(id);
      const { data, error } = await supabase.functions.invoke(eventsFunctionFor(provider), {
        body: { action: "delete", eventId: id, scope, notifyGuests },
      });
      await throwIfInvokeFailed(data, error);
    },
    onMutate: async ({ id, scope = "THIS" }) => {
      await qc.cancelQueries({ queryKey: ["external_events"] });
      const snapshot = qc.getQueriesData<ExternalEvent[]>({ queryKey: ["external_events"] });
      // The row as it was, so the delete can be put back rather than merely
      // regretted. Captured here because after the write there is nothing left
      // to read it from.
      const deleted = snapshot.flatMap(([, data]) => data ?? []).find((e) => e.id === id);
      const description = qc.getQueryData<GoogleRawEvent | null>(["event_details", id])?.description;
      qc.setQueriesData<ExternalEvent[]>({ queryKey: ["external_events"] }, (old) => {
        if (!old) return old;
        const gone = seriesScopeIds(old, id, scope);
        return old.filter((e) => !gone.has(e.id));
      });
      return { snapshot, deleted, description };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.snapshot) {
        for (const [key, data] of ctx.snapshot) qc.setQueryData(key, data);
      }
      // The server answers a refused write with a bare code ("bad_request",
      // "request_failed") so it never leaks detail — which is no sentence to
      // show a person. Say what happened: it's back, and trying again is fair.
      const said = err instanceof Error ? err.message : "";
      toast.error(
        !said || /^(bad_request|request_failed|not found)$/i.test(said)
          ? "Couldn't delete that — the calendar didn't accept it, so it's back. Try again in a moment."
          : said,
      );
    },
    onSuccess: (_d, vars, ctx) => {
      const gone = ctx?.deleted;
      // A whole-series delete is not restorable from one instance's row, and a
      // half-restored series is worse than an honest "no". Single occurrences
      // — which is nearly every delete — are.
      if (!gone || (vars.scope ?? "THIS") !== "THIS") return;
      recordUndo({
        label: `Deleted "${gone.title || "event"}"`,
        shortLabel: "Deleted event",
        // Toast: a delete is the one act where the offer to take it back has to
        // be visible, not remembered.
        tier: "toast",
        undo: () =>
          void create.mutateAsync({
            title: gone.title,
            start_at: gone.start_at,
            end_at: gone.end_at,
            all_day: gone.all_day,
            location: gone.location ?? undefined,
            description: ctx?.description,
            accountId: gone.account_id || undefined,
            calendarId: gone.calendar_id || undefined,
            // Recreating must not mail anyone: the guests were already told it
            // was cancelled, and a second notice would be the app talking on
            // the user's behalf about a mistake they just corrected.
            notifyGuests: false,
          }),
      });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["external_events"] }),
  });

  // Create a real Google event on the primary calendar. Optimistically show the
  // event immediately; the edge function POSTs to Google and writes the DB row,
  // and the real row takes the temporary one's place — from the function's
  // answer or from its Realtime INSERT, whichever lands first.
  const create = useMutation({
    mutationFn: async ({
      title,
      start_at,
      end_at,
      recurrence,
      attendees,
      accountId,
      calendarId,
      location,
      description,
      notifyGuests,
      addMeet,
      all_day,
    }: {
      title: string;
      start_at: string;
      end_at: string;
      /** Google RRULE lines, e.g. ["RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR"]. */
      recurrence?: string[];
      /** Email addresses to invite. */
      attendees?: string[];
      /** calendar_accounts.id to create on; omit for the first connected account. */
      accountId?: string;
      /** Target calendar within the account; omit for the account's default. */
      calendarId?: string;
      location?: string;
      description?: string;
      /** Email the guests. Defaults to true (an invite nobody is told about is
       *  not an invite) — the composer confirms who gets mailed and can pass
       *  false to add guests without sending. */
      notifyGuests?: boolean;
      /** Attach a Google Meet link. Omit to let the account's `auto_add_meet`
       *  preference decide (shared rule in _shared/conferencing.ts) — Google
       *  never applies its own auto-conferencing setting to API-created events,
       *  so nobody asking means no link at all. Google only. */
      addMeet?: boolean;
      all_day?: boolean;
    }) => {
      guardOffline();
      const provider = providerForAccount(accountId) ?? "google";
      const { data, error } = await supabase.functions.invoke(eventsFunctionFor(provider), {
        body: { action: "create", title, start_at, end_at, all_day, recurrence, attendees, accountId, calendarId, location, description, notifyGuests, timeZone: detectDeviceTz(), ...(provider === "google" ? { addMeet } : {}) },
      });
      await throwIfInvokeFailed(data, error);
      return data;
    },
    onMutate: async ({ title, start_at, end_at, all_day, accountId, calendarId, location }) => {
      await qc.cancelQueries({ queryKey: ["external_events"] });
      const tempId = crypto.randomUUID();
      // The calendar it is going to, as the grid draws it. Blank used to read
      // as "no account we know", which the grid draws as a hatched read-only
      // M365 block — then the Realtime INSERT arrived beside it. Every caller
      // names a target; the Settings default stands in for one that doesn't.
      const target =
        accountId && calendarId
          ? { accountId, calendarId }
          : pickCreateTarget(qc.getQueryData<CalendarAccount[]>(["calendar_accounts"]) ?? [], {
              ...createDefaults(qc.getQueryData<UserSettings | null>(["settings"])),
              accountId,
              calendarId,
            });
      const optimistic: ExternalEvent = {
        id: tempId,
        account_id: target?.accountId ?? accountId ?? "",
        provider_event_id: tempId,
        calendar_id: target?.calendarId ?? calendarId ?? "",
        title,
        start_at,
        end_at,
        all_day: Boolean(all_day),
        location: location ?? null,
        busy: true,
        self_rsvp: null,
      };
      beginEventCreate(optimistic);
      // Only the ranges it falls in. An unfetched range is left unfetched —
      // seeding it with `[temp]` marked a loading query as loaded.
      for (const [key, data] of qc.getQueriesData<ExternalEvent[]>({ queryKey: ["external_events"] })) {
        if (Array.isArray(data) && eventInRange(optimistic, key)) qc.setQueryData(key, [...data, optimistic]);
      }
      return { tempId };
    },
    onError: (_, __, ctx) => {
      if (!ctx) return;
      endEventCreate(ctx.tempId);
      qc.setQueriesData<ExternalEvent[]>({ queryKey: ["external_events"] }, (old) =>
        old?.filter((e) => e.id !== ctx.tempId),
      );
    },
    onSuccess: (data, vars, ctx) => {
      const real = (data as { event?: ExternalEvent | null } | null)?.event;
      if (ctx) {
        // Swap first: ending the create releases anything waiting on the temp
        // id, and it is released TO the alias the swap records.
        if (real?.id) swapCreatedEvent(qc, ctx.tempId, real);
        endEventCreate(ctx.tempId);
      }
      // The edge function returns the row it wrote; without an id there is
      // nothing honest to undo TO, so we record nothing rather than guess.
      const created = real?.id ?? (data as { id?: string } | null)?.id;
      if (!created) return;
      // A created event with guests has already mailed them. Undoing cancels
      // for everyone, which is a bigger act than it looks — so it takes the
      // toast channel, where the offer is visible and short-lived.
      recordUndo({
        label: `Added "${vars.title}"`,
        shortLabel: "Added event",
        tier: "toast",
        undo: () => del.mutate({ id: created, scope: "THIS", notifyGuests: false }),
      });
    },
    onSettled: (data, error, _vars, ctx) => {
      // The swap already put the real row on every mounted range; refetching
      // them all only rebuilt the grid. Without a row to swap in (a provider
      // that answers without one, a failed create) the refetch is the repair.
      const real = (data as { event?: ExternalEvent | null } | undefined)?.event;
      if (error || !real?.id) {
        if (ctx) endEventCreate(ctx.tempId);
        void qc.invalidateQueries({ queryKey: ["external_events"] });
      }
    },
  });

  const invite = useMutation({
    mutationFn: async ({
      id,
      attendees,
      notifyGuests,
      scope = "THIS",
    }: {
      id: string;
      attendees: string[];
      /** Email the new guests. Defaults to true. */
      notifyGuests?: boolean;
      scope?: RecurrenceScope;
    }) => {
      guardOffline();
      const { error } = await supabase.functions.invoke("google-events", {
        body: { action: "invite", eventId: id, attendees, notifyGuests, scope },
      });
      if (error) throw error;
    },
    onSettled: (_d, _e, vars) => {
      qc.invalidateQueries({ queryKey: ["event_details", vars.id] });
    },
  });

  // Add a Google Meet link to an event that doesn't have one — the meeting
  // booked before the preference existed, or one that grew guests later.
  const addMeet = useMutation({
    mutationFn: async ({ id, scope = "THIS" }: { id: string; scope?: RecurrenceScope }) => {
      guardOffline();
      const { data, error } = await supabase.functions.invoke("google-events", {
        body: { action: "add_meet", eventId: id, scope },
      });
      if (error) throw error;
      return data as { meetUrl: string | null; pending?: boolean };
    },
    onSettled: (_d, _e, vars) => {
      qc.invalidateQueries({ queryKey: ["event_details", vars.id] });
    },
  });

  const findEvent = (id: string): ExternalEvent | undefined => {
    for (const [, data] of qc.getQueriesData<ExternalEvent[]>({ queryKey: ["external_events"] })) {
      const found = data?.find((e) => e.id === id);
      if (found) return found;
    }
    return undefined;
  };

  // Move an event to any writable calendar in any account. Within the same
  // account it's a clean native move; across accounts (or providers) there is
  // no native move — copy this event onto the target, then remove it from the
  // source. Recurrence and guests don't carry: it's a single-instance copy, so
  // for a series we detach just this occurrence (delete THIS) and leave the rest.
  const moveEventToCalendar = async ({
    id,
    targetAccountId,
    targetCalendarId,
  }: {
    id: string;
    targetAccountId: string;
    targetCalendarId: string;
  }) => {
    const ev = findEvent(id);
    if (!ev) return;
    if (targetAccountId === ev.account_id) {
      move.mutate({ id, calendarId: targetCalendarId });
      return;
    }
    // Notes live in `raw` — pull them so they carry across the copy.
    let description = qc.getQueryData<GoogleRawEvent | null>(["event_details", id])?.description;
    if (description === undefined) {
      const { data } = await supabase.from("external_events").select("raw").eq("id", id).maybeSingle();
      description = (data?.raw as GoogleRawEvent | null)?.description ?? undefined;
    }
    await create.mutateAsync({
      accountId: targetAccountId,
      calendarId: targetCalendarId,
      title: ev.title,
      start_at: ev.start_at,
      end_at: ev.end_at,
      location: ev.location ?? undefined,
      description,
    });
    // Only remove the source after the copy lands (mutateAsync throws on failure).
    del.mutate({ id, scope: "THIS" });
  };

  // Every act on an existing event is addressed by the id it is known by NOW.
  // A popover or sheet opened on a just-created block holds that create's temp
  // id; written straight through, the edit reached the provider as an id no
  // row ever had ("not found"). Resolved here once, so no surface has to know.
  // A create still on the wire is waited for, then the act goes to its row.
  type Act<V extends { id: string }, O, R> = (vars: V, opts?: O) => R;
  const onRealId = <V extends { id: string }, O, R>(act: Act<V, O, R>) =>
    (vars: V, opts?: O): R | Promise<R> => {
      const id = currentEventId(vars.id);
      if (!isPendingEventCreate(id)) return act({ ...vars, id }, opts);
      return resolveCreatedEventId(id).then(
        (real) => act({ ...vars, id: real }, opts),
        (err: unknown) => {
          toast.error(err instanceof Error ? err.message : "Couldn't update event");
          (opts as { onError?: (e: unknown) => void } | undefined)?.onError?.(err);
          throw err;
        },
      );
    };
  // `mutate`-style: fire and forget, the mutation reports its own failure.
  const fire = <V extends { id: string }, O>(act: Act<V, O, unknown>) => {
    const run = onRealId(act);
    return (vars: V, opts?: O): void => {
      const out = run(vars, opts);
      if (out instanceof Promise) out.catch(() => {});
    };
  };
  // `mutateAsync`-style: the caller awaits it and handles the failure.
  const settle = <V extends { id: string }, R>(act: (vars: V) => Promise<R>) => {
    const run = onRealId<V, never, Promise<R>>((v) => act(v));
    return (vars: V): Promise<R> => Promise.resolve(run(vars)) as Promise<R>;
  };

  return useStableActions({
    updateEvent: fire(update.mutate),
    moveEvent: fire(move.mutate),
    moveEventToCalendar: settle(moveEventToCalendar),
    rsvpEvent: settle(rsvp.mutateAsync),
    createEvent: create.mutateAsync,
    deleteEvent: fire(del.mutate),
    inviteToEvent: settle(invite.mutateAsync),
    addMeetToEvent: settle(addMeet.mutateAsync),
  });
}

/** Fetch the raw event payload for a single event — attendees, organizer,
 *  conference link, etc. Only called when a slide-over is open.
 *  `accountEmail` (the connected account's own address) is required to
 *  normalize a Microsoft Graph payload into Google's shape — pass the
 *  email of the account that owns this event (`accounts.find(a => a.id ===
 *  event.account_id)?.email`); omit it for a Google/ICS/iCloud event. */
/** The detail payload (guests, description, conferencing) for one event. It is
 *  a separate read on purpose: `raw` is the biggest column in the table and the
 *  grid query deliberately never selects it. */
async function fetchEventDetails(id: string, accountEmail?: string | null): Promise<GoogleRawEvent | null> {
  // maybeSingle: a row can go between opening and reading — deleted on the
  // phone, swept by a sync. That is "no details", not an error for the log.
  const { data, error } = await supabase
    .from("external_events")
    .select("raw")
    .eq("id", currentEventId(id))
    .maybeSingle();
  if (error) throw error;
  return normalizeRawEvent(data?.raw as ProviderRawEvent | null, accountEmail);
}

const EVENT_DETAILS_STALE_MS = 30_000;

export function useEventDetails(rawId: string | null, accountEmail?: string | null) {
  // A create's temp id has no row to read yet; once it lands, read the real one.
  const id = rawId ? currentEventId(rawId) : null;
  return useQuery({
    queryKey: ["event_details", id],
    enabled: Boolean(id) && !isPendingEventCreate(id ?? ""),
    staleTime: EVENT_DETAILS_STALE_MS,
    queryFn: async (): Promise<GoogleRawEvent | null> =>
      id ? fetchEventDetails(id, accountEmail) : null,
  });
}

/**
 * Warm an event's details while the pointer rests on its block, so the popover
 * opens with its guests and notes already in hand.
 *
 * Without it the card renders once empty and once full — and the second render
 * is what made it visibly grow a beat after opening. The account email has to
 * match what the popover passes, or the cached payload would carry the wrong
 * `self` flags (whose RSVP is yours) — so it is resolved from the same accounts
 * cache the popover reads.
 */
export function usePrefetchEventDetails() {
  const qc = useQueryClient();
  return useCallback(
    (event: ExternalEvent | null | undefined) => {
      if (!event || isPendingEventCreate(event.id)) return;
      const accounts = qc.getQueryData<CalendarAccount[]>(["calendar_accounts"]);
      const email = accounts?.find((a) => a.id === event.account_id)?.email ?? null;
      void qc.prefetchQuery({
        queryKey: ["event_details", event.id],
        staleTime: EVENT_DETAILS_STALE_MS,
        queryFn: () => fetchEventDetails(event.id, email),
      });
    },
    [qc],
  );
}

/** Read the recurrence rule for a calendar event. Instances don't carry the
 *  RRULE locally — this fetches it from the series master on Google/iCloud. */
export function useEventSeriesRule(
  rawEventId: string | null,
  isRecurring: boolean,
  // Required, not optional: both sheets used to omit it, which left the query
  // disabled forever — every series showed "Does not repeat", so picking
  // "Does not repeat" was a no-op and any rule change started from blank.
  provider: CalendarProvider | null,
) {
  const writable = provider === "google" || provider === "icloud";
  const eventId = rawEventId ? currentEventId(rawEventId) : null;
  return useQuery({
    queryKey: ["event_series_rule", eventId, provider],
    // Don't guess google. A cache miss used to POST series_rule at
    // google-events for iCloud/ICS/M365 series, which 400'd ("event is
    // read-only") and showed up in the console as a failed functions request
    // with nothing in the Network tab (Chrome logs it after the fact).
    enabled: Boolean(eventId && isRecurring && writable && !isPendingEventCreate(eventId)),
    staleTime: 30_000,
    retry: false,
    queryFn: async (): Promise<RecurrenceRule | null> => {
      if (!eventId || !provider) return null;
      const { data, error } = await supabase.functions.invoke(eventsFunctionFor(provider), {
        body: { action: "series_rule", eventId },
      });
      await throwIfInvokeFailed(data, error);
      const recurrence = (data as { recurrence?: string[] | null })?.recurrence;
      return readEventRRule(recurrence ?? null);
    },
  });
}

/** Mirrors the `labels.color` schema default — client-minted rows must name it
 *  so the optimistic label matches the persisted one. */
const DEFAULT_LABEL_COLOR = "#2563EB";

export function useLabels() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["labels"],
    queryFn: async (): Promise<Label[]> => {
      const { data, error } = await supabase.from("labels").select("id, name, color").order("name");
      if (error) throw error;
      return data as Label[];
    },
  });

  /** Labels are user data, so they queue like everything else. The colour
   *  default is named here rather than left to the column default — the row is
   *  built on the client now, and an omitted colour would render one shade
   *  optimistically and another once the insert lands. */
  const createLabel = async ({ name, color }: { name: string; color?: string }): Promise<Label> => {
    const id = crypto.randomUUID();
    const row = { name, color: color ?? DEFAULT_LABEL_COLOR };
    qc.setQueryData<Label[]>(["labels"], (old) => [...(old ?? []), { id, ...row }]);
    await queueWrite(makeOp("labels", "insert", id, row));
    invalidateWhenSafe(qc, "labels", ["labels"]);
    return { id, ...row };
  };

  const updateLabel = ({ id, ...patch }: { id: string; name?: string; color?: string }) => {
    qc.setQueryData<Label[]>(["labels"], (old) =>
      old?.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    );
    void queueWrite(makeOp("labels", "update", id, patch));
    invalidateWhenSafe(qc, "labels", ["labels"]);
  };

  const deleteLabel = (id: string) => {
    qc.setQueryData<Label[]>(["labels"], (old) => old?.filter((l) => l.id !== id));
    void queueWrite(makeOp("labels", "delete", id));
    invalidateWhenSafe(qc, "labels", ["labels"]);
  };

  return { labels: query.data ?? [], createLabel, updateLabel, deleteLabel };
}
