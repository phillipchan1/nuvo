# A standing slot's queue — work that waits for its time, and nothing that falls out

**Status:** **shipped 2026-12-20** (D-263) — on master as `ee8c816f`; the §3 schema is applied
to production Neon (backup branch `pre-slot-queue-20261220`) and the API Worker is deployed. Built: the kernel (§4, §5), the columns + the
I4 trigger, rollover (I5), the series guards (I3, I4), `useStandingQueue`, the slot's page (C) on
both shells, the popover and phone-sheet door (B), the Domain's **Standing time**, and layer 0
reading the queue first. **Not yet:** the agent's twins (§10.1), the I1 check (waits on a prod
audit), the block's `N queued` eyebrow on the grid (a per-event read on the Schedule — needs a
batched count first, see `docs/performance.md`), and drag-to-reorder (the queue moves by ↑ / ↓).
Prototypes: the design canvas *Slot backlog prototypes*.
**Builds on:** [`standing-slots.md`](./standing-slots.md) (recurring × affinity, layer 0 routing) ·
[`planning-kernel.md`](./planning-kernel.md) (`restingTaskStatus`, one rule for two runtimes) ·
[`offline-sync.md`](./offline-sync.md) (the outbox) · D-260 (a domain tag is not a home) ·
D-145 / D-147 (rollover) · D-170 (what a drop onto a block does).

A standing slot is time you keep for one thing — *Leadership strategy, Tuesdays 2–4*. Today it
only knows its own two hours. It doesn't know what's waiting for them, so when Tuesday comes you
decide again what to do in the block. **This spec makes a standing slot a home for work, the way a
project is: its tasks wait in the backlog for a time, and they count only once they are in a
week.** Each slot gets a queue, one ordered list. This week's sitting is the only part of it that's
committed. Later sittings are a forecast drawn from the order. Unfinished work goes back to the
front of the queue. No path leaves a task with nowhere to be listed.

---

## 1 · Anchor

| Check | Answer |
|---|---|
| **Ledger row** | **D2** — *What's already decided so I don't have to re-decide it?* Answered for this week's blocks; not for a standing slot's next sitting, which is a guess until Sunday. Secondary: **W7** (carry-over as a pattern — the ↻ count survives the trip back to the queue). |
| **Altitude** | Week (the commit) and Day (the sitting). The queue itself sits at the domain's level: it's work this area of your life keeps showing up for. |
| **Story step** | Commit. The queue is *pre-commit ordering*. Sunday (or a tap) commits the top. |
| **Failure prevented** | Sitting down to protected time and spending the first twenty minutes deciding what it's for. |
| **Principle strained** | **P10.** It is not a fifth pool: queued work is in the **backlog** (§3), the pool that already means "processed, deliberately undated." What's new is that a standing slot can be the *home* that keeps a task in the backlog — that is paid for in D-263. **P2 is held:** only this week's sitting writes a date. **P3 is held:** Sunday proposes the top of the queue, you commit it. |
| **Four no's** | **Pool** — no (backlog). **Name** — no new noun for the thing: it is a *standing slot* (glossary). One new word for its list, *queue* (§8). **Clean data** — works with an empty queue (the slot is just protected time, as today) and with messy data (anything can be dragged in, nothing must be). **Builder's account** — any user with one recurring block hits the question. |
| **Already decided?** | standing-slots.md decision 2 (*arrange, don't sweep the inbox*) is kept. Nothing on the N-list. D-260 asked for exactly this: *"a domain-only parking place would need a list that shows it first."* The slot's page is that list. |

---

## 2 · The rule (D-263)

> **A standing slot is a home. Work that has a home and no time waits in the backlog. It counts
> only when it is in a week.**

The same rule projects already follow. Membership is **explicit**: a task joins a slot's queue
because you put it there (drag, tap, or the chat on your say-so). It never joins because its
domain happens to match. That keeps D-260 true: a `#leadership` capture still lands in the Inbox,
and putting it in the slot **is** sorting it.

**Every repeating slot has a queue** (amended 2026-12-20, Phil: "I don't think it needs a domain
to get a queue"). A slot with no domain or project — *Morning Focus* — is still a time you return
to with a list in hand. The domain or project only narrows what Sunday pulls in by affinity;
with neither, nothing is pulled in. `hasQueue` (`lib/standingSlots`) is the test for a
queue, `isStandingSlot` the test for affinity. A one-off slot has no queue: it has no next
sitting to wait for.

---

## 3 · Data — one column pair, hung on the series

```sql
-- worker/schema/neon.sql (idempotent; run npm run check:schema-drift first — D-240)
ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS standing_id uuid
    REFERENCES public.recurrences(id) ON DELETE SET NULL,  -- the queue's owner: the SERIES
  ADD COLUMN IF NOT EXISTS standing_order double precision;  -- position in that queue
CREATE INDEX IF NOT EXISTS tasks_standing_idx ON public.tasks (standing_id, standing_order)
  WHERE standing_id IS NOT NULL;
```

**Why the series and not a slot row.** An occurrence is temporary. `updateSeries` deletes every
future occurrence and stamps new ones (`clearFuture` in `useRecurrence.ts`). `slots` rows are
deleted outright, and the `tasks.slot_id` FK is `ON DELETE SET NULL`. A queue that lived on
future occurrences (`slot_id` on a Jan 12 row) would be wiped by changing "Tuesdays 2–4" to
"Tuesdays 3–5". The series (`recurrences` row, `kind='slot'`) survives edits. That's why **later
sittings are computed, never stored** (§5).

| State | `status` | `standing_id` | `slot_id` | `sprint_id` · `do_date` | Listed on |
|---|---|---|---|---|---|
| Captured, unsorted | `inbox` | — | — | — | Inbox |
| **Queued** | `backlog` | series | — | — | the slot's page (+ its project, if it has one) |
| **Committed** to this week's sitting | `planned` | series (kept) | this week's occurrence | set | the calendar block, the day list, the slot's page |
| Done | `done` | series (kept, for the record) | as was | as was | the Review |

`standing_id` **stays set while the task is committed.** Commit only adds the placement
(`slot_id`, date, sprint), so taking it back out never has to remember where it came from.

### The resting rule gains one clause

`restingTaskStatus` (`_shared/planningRules.ts`), used by every un-date, release, restore and
create in **both runtimes**:

```ts
if (t.do_date) return "planned";
if (t.project_id || t.initiative_id || t.sprint_id || t.standing_id) return "backlog";
return "inbox";
```

`releasedTaskPatch(hasProject)` becomes `releasedTaskPatch(hasHome)`, and every caller passes
`hasHome(t)` (the same predicate, exported from the kernel) instead of `!!t.project_id`.
`npm test` already fails on a second definition.

---

## 4 · Every write, named

All are kernel functions that return a **patch** (the `bringIntoWeekPatch` pattern). The browser
applies it through the outbox, the agent through the service role. Each one is registered in the
acts registry with its UI twin.

| Act | Patch | From the UI |
|---|---|---|
| `queueTask(t, series, beforeId?)` | `standing_id`, `standing_order` (a manual-order key, `lib/taskOrder`), `status: restingTaskStatus` | drag/tap from Inbox or a project into a *Queued* column (C), phone "Add to Leadership strategy" |
| `reorderQueue` | `standing_order` on the moved row only | drag within C; phone ↑ |
| `commitToSitting(t, occurrence, week)` | `slot_id`, `do_date` = occurrence day, `start_time: null`, `sprint_id`, `status: planned` | *Commit to this week* (C), Sunday layer 0, the slot's gather (D-170) |
| `uncommitFromSitting(t)` | `slot_id/do_date/start_time/sprint_id: null`, `standing_order` = front, `status: backlog` | drag back out of this week's column; *Take out of this sitting* |
| `dequeueTask(t)` | `standing_id/standing_order: null`, then `status: restingTaskStatus` → Inbox or its project | *Take out of Leadership strategy* |
| `releaseQueue(series)` | `dequeueTask` for every queued row | series stopped or deleted (§6) |

**Outbox order (the D-172 trap):** a commit points at an occurrence row. If that occurrence was
just materialized in the same act, queue the commit after its insert. Never patch a task "to
prepare it" before the slot exists.

---

## 5 · The forecast — computed, never written

`forecastSittings(queue, occurrences, capMinutes)` is pure and lives in the kernel. It walks the
queue in `standing_order` and fills each later occurrence up to its length (*cap, don't cram*,
standing-slots decision 1). An item that won't fit starts the next sitting. Whatever is left after
the last materialized occurrence shows as "+N more after Jan 12". Tasks with no estimate count as
30 minutes, the fallback `routeToStanding` and `batch.ts` already use (`duration_minutes ?? 30`). It
should become one named constant in the kernel, and the column should say an estimate is a guess rather than pretend.

Dragging into a later column (C's *Wait for this one*) is **only a reorder**: it puts the task
after that column's last item. Nothing about Jan 12 is stored. Change the repeat to 3–5pm and the
forecast redraws from the same order.

**Sunday's layer 0** (`routeToStanding`) takes the queue **in order first**, then falls back to
today's domain match for in-play work. It proposes the top into this week's occurrence(s). The
commit stays the user's act (P3).

---

## 6 · Nothing gets lost — the invariants

**The load-bearing claim: every open task is always listed somewhere a person looks.** Each risk
below names the path that would strand a task, and what holds it.

| # | Risk | What holds it | Proof |
|---|---|---|---|
| **I1** | A task sits in `backlog` with no home → no list shows it (the D-260 bug) | `hasHome()` in the kernel; **a DB check** `status <> 'backlog' OR project_id/initiative_id/sprint_id/standing_id IS NOT NULL`, added `NOT VALID`, validated after a prod count of violators is 0 | `tests/resting-status.test.ts` + prod count in `check:schema-drift` |
| **I2** | Editing the repeat (time, day, cadence) wipes the queue | Queue hangs on the series (§3); the forecast is computed | test: `updateSeries` leaves every `standing_id` row untouched |
| **I3** | A **committed** task's occurrence is deleted by `clearFuture` / `deleteFollowing` → `slot_id` nulled by FK, task stranded on a dead date | `clearFuture` calls `uncommitFromSitting` on a doomed occurrence's children **before** the slot delete is queued → front of the queue | test in `useRecurrence` with a committed child |
| **I4** | The series is stopped or deleted → `standing_id` nulled → `backlog` with no home | `stopSeries` / `deleteFollowing` (when it drops the rule) call `releaseQueue` first. **And a DB trigger** `BEFORE DELETE ON recurrences` re-rests queued rows (project → `backlog`, else `inbox`), for any path the app forgets. Never trashed. | Worker check against the prod dump (`prodShape.check.ts`), `BEGIN … ROLLBACK` |
| **I5** | Rollover drops `slot_id` and drops work on tomorrow's anytime row with no slot for it | Rollover (`worker/src/rollover.ts`): a task whose passed slot has a `standing_id` goes **to the next occurrence in the same week** if one exists (stays committed), **else to the front of the queue** (`uncommitFromSitting`). `roll_count` still grows (D-147); ↻ shows on the block. | `worker/src/rollover.check.ts` (PGlite), both branches |
| **I6** | The slot's domain is changed → work silently re-homed or dropped | Membership is explicit; affinity changes nothing about the queue. The page says the new domain; the queue is untouched. | test |
| **I7** | A queued task is filed to a project, or its project is deleted | Two homes are fine; it shows in both. Losing one leaves the other. Losing both → I1's rule re-rests it to the Inbox. | test |
| **I8** | A miss vanishes from the record because the task went back to the queue | Uncommit clears `sprint_id`, so the **Review reads the miss from the week's history**, the same way a rolled task does today. The week counted it as planned and it wasn't done. Calibration (A4) must see it. | Review evidence test with a sent-back task |
| **I9** | Offline: queue writes collide with materialisation | Queue writes are plain `tasks` patches, safe offline. Materialisation stays online-only (N-15). A commit to an occurrence the device hasn't seen waits for it. | `offline-sync` e2e |
| **I10** | The chat and the app disagree about what's queued | Agent tools `queue_task` / `commit_to_sitting` call the same kernel patches. Context ships each standing slot's queue head and forecast. Scenarios in `tests/agent/scenarios.ts`. | `npm test` (map ↔ suite), `npm run eval:gate` |

**Trash is the only way out that isn't a home**, and trash is already listed (the rail's Trash face, `LeftRail`).

---

## 7 · Surfaces

All prototyped on the canvas. Both shells read the queue through **one read model**,
`useStandingQueue(series)`: queue, this week's sitting, forecast, totals. Never re-derive it in a
surface (the `useWeekCrown` lesson, D-110).

- **The block (Schedule, B).** Eyebrow `SLOT · 2 TASKS ↻`. The committed tasks are listed inside
  the block, and the open time is shown in `--slot`. Clicking opens the Inspector: mast (the name
  links to the slot's page), this sitting's rows (`TaskRow`, completable), the next sitting's
  first two, and **Open Leadership strategy · 6 waiting** as the full-width primary act.
- **The slot's page (C).** The **Planner** layout (D-190): **the slot's own queue on the left**,
  sittings right. The general Inbox is *not* on the page (amended 2026-12-20, Phil: "just the
  inbox for this slot") — work reaches the queue through the doors below, or the page's add line.
  This week is solid and marked **Committed**; later sittings are dashed and marked **Queued**
  (§8). **Everything drags** (the shared `useListReorder`, pointer events): reorder the queue
  (writes only the moved row's `standing_order`); drop a queued task on this week's sitting to
  commit it; move it between sittings; drop it on the queue to send it back to the front; drop it
  on a later sitting to put it at the head of what that sitting is forecast to take. **Each of
  this week's sittings has its own add line** (Phil: "I should be able to add right in the
  designated slot too"): typed there, a task is committed to that sitting *and* homed in the
  series, so unfinished it returns to the queue, never the Inbox. The rows are `TaskRow` through
  `TaskListView`, and every add line is `TaskComposer`. No new row, list or add box (D-146).
- **The phone.** The same page in one column: the queue first, the sittings below. A long-press
  reorders the queue; each row's **⋯** carries the moves (commit, earlier, later, take out). The block's sheet uses `sheetKit` with
  the same primary act.

- **Sending work to a queue from anywhere** (built 2026-12-20). A standing slot is a home, so
  it rides the doors that already re-home a task, not a new one. On the desktop, **Move to…**
  (right-click, or `v`) lists each active standing slot with the hint `queue`, above the projects.
  It works on a multi-selection too, as one undo. On the phone, the task sheet's **Put in a slot**
  lists the queues below the day's blocks, and shows even on a day with no blocks. Both go through
  `useQueueInto`, which reads the queue from the server first, so an item lands at the **back**
  and never at order 0 in front of waiting work. Drag from the rail onto a sitting on the grid
  **commits** it to that sitting (D-170's gather) and, since every placement into a slot goes
  through `assignToSlot`, joins the series too (`joinSittingPatch`): unfinished, it comes back to
  this queue, not the Inbox. There is no drag target for "the
  queue" itself, because no surface outside the slot's page shows the queue.

### Where all the slots live

**On the Domain, not a new destination.** A standing slot is a domain's *kept time*, the answer to
the Domain's own question, *"Where have I committed to keep showing up?"* So:

- **The open domain** (desktop `DomainFloor`, phone `MobileDomainScreen`) gets a **Standing time**
  section: each standing slot with its cadence, the next sitting's fill, and the queue's count and
  hours. Tap opens the slot's page. Both shells, through `DomainParts` (D-086).
- **The Domains wall** says each domain's kept hours a week in its existing card, one fact.
- **Search** finds every repeating slot by name, in its own **Slots** group, and opens its page
  (added 2026-12-20, Phil: "even searching it doesn't come up"). It is the one door that reaches a
  slot with no domain, which the Domain can't hold. Both shells, through `useSearch` (D-210).
- **Management** (edit the repeat, stop it) stays in the slot's ⋯ and the Settings → Schedule
  recurring list (D-123).

*Rejected:* a **Slots** page in the sidebar or a sixth phone tab (P10 — a sixth destination). A
**Slots** tab on the Schedule's page bar, because the Schedule's tabs are views of time, not lists
of things. Revisit only if a project-affinity slot needs a home outside its domain, which it
doesn't (a project has a domain).

---

## 8 · Names

| Name | Means | Note |
|---|---|---|
| **Standing slot** | Unchanged: a repeating slot with an affinity. **Now also a home.** | The thing has a name. Users mostly see its own title ("Leadership strategy"). |
| **Queue** (a standing slot's) | The ordered work waiting for its sittings. Column tag: **Queued**. | Not *inbox* (the Inbox means unsorted, and this is sorted). Not *waiting* (that word belongs to D5, *who is waiting on me*). Not *backlog* (that's the pool these tasks live in, not one slot's list). |
| **Committed** | In this week's sitting: dated, in the week, counted. | Same word the week already uses. |
| **Sitting** | Unchanged: one occurrence read as an act. | The columns are sittings. |

The prototype says *Waiting*. The build says **Queued**.

---

## 9 · Open questions

1. **Order: the slot's or the project's?** A task under *Org design* has a `sort_order` in its
   project. **Proposed:** the queue has its own order (`standing_order`), because two lists can
   want different firsts. Cost: a project's step 3 can sit ahead of its step 2 in the queue. Mark
   it in the row, don't forbid it.
2. **Two standing slots, one domain.** Membership is explicit, so a task is in one queue at a time
   (`standing_id` is a single column). Moving it between queues is a re-queue.
3. **Estimates.** The forecast is only as true as the minutes. With most tasks un-estimated,
   should the columns show counts instead of hours? Decide after seeing a real account (P16).
4. **Sweeping the Inbox.** Still no (standing-slots decision 2). Inbox work is queued by hand, through
   Move to… or Put in a slot. Nothing queues it automatically.

## 10 · Build order

1. Kernel: `hasHome`, the `restingTaskStatus` clause, the §4 patches, `forecastSittings`, plus
   tests. Agent tools + scenarios behind `eval:gate`.
2. Schema (§3) + the I1 check (`NOT VALID`) + the I4 trigger, through `check:schema-drift`, with
   a backup branch first.
3. Rollover (I5) and `clearFuture` / `stopSeries` (I3, I4).
4. `useStandingQueue` + the slot's page (C) + the block and its popover (B).
5. Phone screen + the Domain's **Standing time** section on both shells.
6. Layer 0 reads the queue first. QA scenarios for each new label (`qa/scenarios/`).
