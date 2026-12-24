# Nuvo — working conventions

Personal daily planner — **single-player** (one person's funnel, no shared objects),
**multi-tenant** (many independent paid accounts; see `docs/product/overview.md` §2.1).
Subscription: per-account, 14-day trial → $29/mo or $19/mo annual; gating in
`src/components/billing/`, setup in `docs/billing-setup.md`.
**One React SPA, two shells:** a Tauri macOS desktop app
*and* an installable iOS PWA, served from the same `dist/`. Read `readme.md` for the
product model and backend; this file is how we build so the app stays consistent and
**mobile-ready by default.**

## Product truth — read before deciding *what* to build

This file governs **how** we build. **`docs/product/`** governs **what** and **why**, and
[`docs/CLAUDE.md`](docs/CLAUDE.md) is the contract for working with it. Start at
[`docs/README.md`](docs/README.md) for the map. The load-bearing ones:

- **[`docs/product/overview.md`](docs/product/overview.md)** — the canon: what Nuvo is,
  **what it is not**, the core model, how we know it's working. *Wins over any spec.*
- **[`docs/product/principles.md`](docs/product/principles.md)** — 16 rules, each with a
  *violated when*. The audit standard.
- **[`docs/product/personas.md`](docs/product/personas.md)** — who this serves, and the
  **Question Ledger**: the questions in their heads, scored by how honestly we answer them.
  *Ideate from an unanswered row, not from a feature idea.*
- **[`docs/product/decisions.md`](docs/product/decisions.md)** — including what we decided
  **not** to do, so it stops coming back.

### The rules that apply while building — not just while planning

These are here rather than only in `docs/CLAUDE.md` because that file loads when you're
editing docs, and this one loads always. The contract has to be in context during the
build, which is where it actually gets broken.

**Before proposing or building a product change, in one or two sentences each:**

1. **Which Question Ledger row does it close?** Cite the ID (`W3`, `D5`, `O2`…) from
   [`personas.md`](docs/product/personas.md) §5. No row → argue that a human actually asks
   it, or don't build it.
2. **Which principle does it strain?** Cite the number. Most good ideas strain one; naming
   it is the point. Silently straining one is the failure.
3. **Was it already decided?** [`decisions.md`](docs/product/decisions.md) §2 (the N-list)
   and §3 (open questions). If it's there, lead with that.
4. **The four no's** — does it *add a pool* (P10), *add an overlapping name* (P11), *only
   work with clean data* (P7), or *only hold true in the builder's own account* (P16)?
   Any yes → lead with the objection, don't bury it.

**Before calling a product change done:** update the spec's status header the same day ·
add any new user-facing name to [`glossary.md`](docs/product/glossary.md) · log a real
decision or a rejected idea in [`decisions.md`](docs/product/decisions.md) · re-score the
ledger row if it moved.

**Never** invent product facts, fabricate a spec's status, or turn one operator's life into
a default. `/anchor` runs check 1–4 properly; `/product-audit` holds the running app
against all of it.

## Design language — "Instrument" (D-189)

Exact chrome, heroes that mean it. Full grammar: **`docs/design-language.md`** — read it before
building any new surface. Tokens in `index.css` (Light and Dark, nothing else); chrome and motion
in `styles/instrument.css`. Reference screens: the **Schedule** and the **Domain** wall.

- **The frame** (D-190): sidebar on a `--ground`, all work in one inset `.app-panel`, one
  `PageBar` per page (breadcrumb · tabs · actions). No page draws its own toolbar. `?rail=frame`.
- **Six layouts, six popovers** (D-190): every page is Planner · List · Board · Document ·
  Dialog · Flow and every floating thing is Menu · Picker · Date · Inspector · Tooltip/Toast ·
  Command — see `docs/design-language.md`. A new page picks a layout; it doesn't invent one.
- **Statement pages** (D-192): sign-in, first run, welcome and paywall use `StatementPage` (ink
  stage + statement ending on the ember `Stop`, a door in the panel). A new page of that kind uses it.
- **The mark** (D-191) is `NuvoMark` (`kit/Mark.tsx`); icons come from `src-tauri/app-icon*.svg`
  via `npm run tauri:icon`. Never draw the mark by hand.
- **Every planner page opens its rail with ONE crown** (D-207, `kit/Crown`): eyebrow · one
  number · the page's track · **the line** — the Get ready stack's first card in words, and the
  only door to Get ready. The Schedule's line and stack come from one compose (`useReady`); a
  deck's from `lib/deckReady`. Never add a second door, a second gap line, or a line that ranks
  on its own. "Missed" is the kernel's `isMissed` — Repair and Overdue both read it. Verify at
  `?kit`, `?weekcrown`, `?decks`. Spec: [`docs/rail-line.md`](docs/rail-line.md).
- **Build from the kit** (`src/components/kit/`, D-190). A button, field, choice, chip, row,
  menu, picker, popover or dialog is a kit part — never hand-rolled, never re-styled at the call
  site. Need something it lacks? Add it to the kit (and to `?kit`) first. Verify at `?kit`.
- **Two themes, one material.** Never add a theme, material, scheme or second typeface (N-21).
- **Inter for everything; no serif, no italic.** The hero of a surface is `text-display
  masthead` (700, tight) — exactly one per surface, never `font-semibold` and never a bespoke size.
- **Say it once.** No eyebrow restating a heading, no helper sentence explaining the UI, no
  keyboard-hint rows (a shortcut rides its control as a keycap), empty states in a few words.
- **Flat ground, solid floats.** Full-bleed structure stays transparent on `--bg` with a
  hairline; only things that float get `--surface` + a shadow. Nothing blurs (a global rule
  enforces it).
- **Color is semantic, always a token.** `--accent` intent · `--signal` now · domain hue
  identity · `--slot` open. Never a raw hex.
- **Planner surfaces share one grammar.** Schedule, project deck and initiative deck are the
  same act at three clock speeds (pool left → grid of time right). Pool = `PlannerRail`; grid
  fills the pane. Altitude reads through card weight and voice, never a different frame.
- **Selection fills, focus rings, drag lifts.** `.glass-lift` / `.glass-lift-row` are the
  selection fill; `.glass-grab` is the picked-up ghost; keyboard focus is a 2px accent ring.
- **Motion answers the hand.** 110/180/260/380ms; menus and popovers use `.pop-in` with a
  `--pop-origin`; modals `.moment`; what you did lands on `--ease-land`. Transform and opacity
  only, only on the user's own act.

## Native feel — the browser stays out of the way ([`docs/native-feel/`](docs/native-feel/00-summary.md))

`src/styles/native.css` + `lib/nativeFeel.ts` switch off the browser's defaults by **input
capability** (`(hover)` / `(pointer)`), never by UA or width: arrow cursor on controls (the hand is
for links only), no tap flash / callout / text selection on chrome, no browser context menu on
app objects, `:active` press feedback under a finger, styled delayed tooltips for every `title`.
Keys for tabs: a page's views take **1–N** (`kit/pageTabKeys`, D-221) and the tabs *inside* a part of the page take **[ ]** (`kit/listTabKeys`, D-223) — never a digit — and every such tab says its key on hover ("Week (1)", "Today ([ ])"). So: **never add `cursor-pointer`** to a control; a hand-written `:hover` goes inside
`@media (hover: hover)` (a test fails otherwise); content that must stay selectable inside chrome
says `data-selectable`; a new menu uses `useMenuFocus` + `data-nested-surface`; a new pointer
drag arms `armDragCancel`; touch physics come from `lib/gesture`, haptics from `lib/haptics`.
`npm run e2e` (Playwright, fixture harnesses) covers selection, menus, swipe and sheets.

## Golden rule: every UI change ships mobile-ready

The same components serve desktop and a 375–430px phone. A UI change is not done until:

1. It **reflows to a single column at ≤767px with no horizontal scroll** (that's where
   `useIsMobile()` swaps in the mobile shell — breakpoint `MOBILE_BREAKPOINT = 768` in
   `src/hooks/useIsMobile.ts`).
2. Tap targets are ≥44px (`.tap`), safe areas are respected (`pt-safe` / `pb-safe`), and
   content clears the bottom bar + the floating capture (＋) button.
3. Mobile overlays use the bottom **`Sheet`** (`src/components/mobile/Sheet.tsx`) — never
   cursor-anchored popovers (`SlideOver`) on a phone. Shared modals use the responsive
   `Modal` in `ui.tsx` (mobile-first base, desktop restored at `sm:`).
4. No hover-only affordances — every action has a tap path.
5. Verified at **375px** (preview/resize) **and** in the desktop layout.

When unsure whether something needs a mobile variant: if a user can reach it on a phone,
it needs to work on a phone.

## Architecture

- `AppShell` → `ResponsiveShell` renders `MobileShell` (<768px) or `AppShellInner`
  (desktop) via `useIsMobile()` — by viewport on **every** surface, the native iOS app
  included: an iPad wide enough wears the desktop shell, an iPhone never does (D-218). So the
  desktop shell must work under a finger: a long-press reaches each right-click menu
  (`lib/touchContextMenu`), and a hover-revealed control also shows at `pointer-coarse:`.
- **A phone held open is the phone shell on two pages** (D-265) — `useSpread()` beside
  `useIsMobile()`. The place is the left page; what you opened from it, or your day
  (`mobile/SpreadDay.tsx`), is the right; they meet at the middle of the screen, where the phone
  folds. It is **layout only** (`styles/phone.css`, "The spread"): never mount or unmount a sheet on
  `useSpread`, or folding loses what was typed. A record's Sheet says `docked` (live beside its
  list); any other stays modal. Never write `(max-width: 767px)` or `(min-width: 768px)` in CSS by
  hand — copy the full condition from a neighbour (`tests/phone-spread.test.tsx` fails otherwise);
  in Tailwind `md:` already means "the desktop layout". **Turned upright the pages stack** (D-266), the
  place over your day. **Open, a held task is carried between the pages** (`mobile/useCarry.ts`, the one
  drag on the phone): it reads the day off `data-day` / `data-day-canvas`, takes a block's meaning from
  `gatherActFor`, and `MobileShell.putDown` writes. A row is carriable when it says `data-row-task`.
  Verify at 951×669 and 669×951 **with touch**, then 466×678.
- **Mobile UI lives in `src/components/mobile/`.** Bottom bar = five equal navigation
  destinations **Calendar · Tasks · Projects · Initiatives · Domains**, opening on Calendar. Capture
  and Nuvo are *actions*, not places, so neither is a tab: they float above the bar
  (bottom-right) as the **＋ FAB** and the **✦ launcher**, both hidden only while Nuvo's
  sheet is open. Capture and Nuvo are *permanent first-class actions*. There is no in-app
  chat (D-201): the ✦ opens Memory and Connect an assistant (`mobile/NuvoSheet`); Nuvo's
  offers ride the rows they change, inside the rail's balance budget (`lib/railOffers`, D-205),
  and conversation happens in the user's own assistant over MCP. Today/Week/Inbox
  are a segmented control inside the Tasks screen; the week's readiness, the **Plan the
  week** card (`MobilePlanWeek` — the phone's weekly ritual: Slate → Pull → Shape) and the
  week's plan card ride the top of the **Week** segment.
- **Every door into the phone shares one launch vocabulary** — `src/lib/shortcuts.ts`.
  The PWA's icon shortcuts (`?shortcut=capture|chat|today`), the iOS lock-screen widgets
  (`nuvo://capture`, `nuvo://chat` — the word stays for installed widgets and now opens
  Nuvo's offers, D-201 — Swift in `src-tauri/ios/NuvoWidgets/`, injected into
  the Xcode project by `scripts/ios-widgets.rb`) and whatever App Intents land next all
  parse through it, and `useShortcutDoor` is the only thing that listens for it — each
  shell hands it its own applier (an iPad can wear either shell, D-218).
  **Never add a second parser or a second listener** — a widget's ＋ and a long-pressed
  icon's ＋ opening different things is the failure. Widgets carry **no data** (P7): a
  glance ships with its "as of" stamp or not at all. See `docs/ios-releases.md`.
- **Shared "floors"** render in both shells. Keep them responsive with Tailwind
  `md:`/`xl:` collapse; add *optional* mobile-routing props (e.g. `onAskNuvo`) rather than
  forking the component. Desktop behavior must stay unchanged when the prop is omitted.
- **The weekly ritual runs on both shells, through one composer.** `useWeekDraft`
  (`src/hooks/useWeekDraft.ts`) owns everything that decides *what* the week is — the pull,
  standing-slot routing, project-slot clustering, `composeWeek`, the commit. `SundayRitual`
  (desktop grid, drag) and `MobilePlanWeek` (phone steps, tap) are layouts over it. Never
  compute a week in a surface.
- **The Domain reads the same on both shells.** The desktop floor
  (`floors/DomainFloor.tsx`) and the phone (`mobile/MobileDomains.tsx` + the open domain,
  `mobile/detail/MobileDomainScreen.tsx`) are two layouts over one voice
  (`lib/domainRead.ts` — state, clarity, Nuvo's read, the week's shape) and one set of
  marks (`components/domain/DomainParts.tsx` — the presence pulse, the clarity mark,
  the week-shape strip, the sigil-form and colour choosers, the grooming workbench).
  **Never re-derive "is this domain quiet" in a surface** — import it. Verify both at once
  at `?domains` (`mobile/DomainHarness.tsx`), which renders the wall, the open domain and
  the desktop floor over the same fixtures — see D-086.
- **The week's slate is a read model, not a component** — `useWeekCrown`
  (`src/hooks/useWeekCrown.ts`) is what the week IS: the projects committed to it, each
  one's verdict, its progress, and its work cut by *placed vs loose*. The Schedule's rail
  crown (`WeekPanel`) and the phone's Calendar crown (`mobile/MobileWeekCrown`) are two
  layouts over it. **Never re-derive the slate in a surface** — that composition
  (`weekPushes` → `pushAsRock` → `priorityWork` → `splitFor`) lived inside `WeekPanel`, and
  that is exactly why the phone couldn't say what the week was carrying at all (D-110).
  On the phone the **shut** crown is the Calendar's ANCHOR: one line of pips, sticky under
  the chrome at every horizon, so the answer to "what am I carrying" survives a change of
  rung — losing it on the way out to the month was half of why standing back felt like
  losing your place (D-122). It still only *opens* on the week-scoped lenses (Agenda · Day
  · Week), the context you read a Tuesday against (D-110); Month and Year answer a
  different question (where is this span heavy / what's on the day you tapped), so there
  the strip anchors and a tap takes you to the Week rung (D-119). Putting it only on Month
  was the original failure; taking the *slate* off Month is not that.
  The phone deliberately differs in three ways and no more: it collapses — and shut
  it is ONE line drawn rather than written (a pip per project in its domain's hue, filled
  when it landed; one amber light when something has no time; a chevron), because a phone
  screen already saying a great deal cannot afford a header that must be *read*; there is
  no ship circle (shipping is the record sheet's act — one vocabulary), and loose work
  **taps** to its sheet instead of dragging. Verify both at once at `?weekcrown`
  (`mobile/WeekCrownHarness.tsx`), which also renders the in-situ Calendar tab at two
  horizons — the frame where "the strip survives the stand-back" is visible.
- **The Build rungs wear the same three faces on both shells** — **On Deck · Table ·
  Shipped**, in that order, at the project *and* initiative altitudes (D-099; Groom folded
  into the Table, D-220). Desktop: `FloorPane`'s tabs. Phone: the segmented header in
  `MobileProjects` / `MobileInitiatives`. **The Table is ONE component on both shells** —
  `floors/OutlineFloor.tsx` over one read model, `lib/outline.ts` (`readOutline`: the
  views Upcoming · Completed · Everything, grouping, filters, search). Never decide which
  rows a Table shows in a surface. Its tasks are `TaskListView` (D-146) with the `outline`
  prop — the list hands the keys back at its edges, so ↑↓→← walk one outline. Its
  headings speak `useTaskListKeys` too (⌫ asks to delete, from the record menu); no
  second keymap. The phone's Shipped (`mobile/MobileShipped.tsx`) is a layout over
  `readShipped`. Verify at `?build=table` / `?build=itable` (`mobile/BuildFacesHarness.tsx`).
- **Both planner decks read By domain through one set of parts** (D-179) —
  `ondeck/DomainLanes.tsx`: `domainLanes` (which domains get a lane, in the domains' order;
  hiding never hides work), `LaneLabel`, `LaneCell` (create control + the empty-cell socket),
  `LANE_GUTTER`. The project deck packs bars into rows, the initiative deck stacks cards in a
  cell — that geometry is all a deck owns. Dragging between lanes never re-homes a record.
- **Readiness reads through ONE set of marks, from the day to the season** (D-209,
  [`docs/readiness-ladder.md`](docs/readiness-ladder.md)). Every altitude draws three marks
  (shaped · given time · the run) as the kit's `MarkSet` of **dials** (D-219: one colour, fill
  means yes, and under each the words for what's left — the button that opens it; never a
  second colour to decode), the day with `DayCrown`, the ember
  `Stop` on a title that's ready — over `lib/marks.ts`, whose rules (`dayReadiness`,
  `movingInitiativeIds`, `fitsCapacity`) live in the planning kernel so the agent reads the same
  answers. **Never compute "is today done", "which bets are moving" or "does the week fit" in a
  surface.** Celebrations go through `lib/celebrate.ts` and grow with what the act means (Shaped
  clicks · Fits/Scheduled close · the day stops · Shipped seals); they fire on a transition the part
  watched, never on mount. Juice yes, economy no: no streak, level, tally or combined score (N-04).
- **A task wears ONE row wherever it appears** — `TaskRow`, on both shells. Both week crowns
  render a project's work through the *same component* the day lists use, handed down as
  `renderTask` (`RenderCrownTask`, declared in `useWeekCrown.ts` so neither shell owns it):
  `LeftRail` supplies it on the desktop, `MobileShell` on the phone. The mounting surface
  keeps selection, the context menu, open and complete/undo in one place. A surface that
  needs a different trailing mark passes `action`; one that already states the row's *when*
  passes `whenShown`. **Never build a reduced task row** — both crowns had one, and it
  drifted until a project's work could be neither ticked nor touched on *either* shell
  (D-111). Corollary: an act may live on many surfaces, a **move** lives on one — you
  complete anywhere, you re-time a block on the calendar, and other surfaces link to it
  (`revealOnCalendar`) instead of growing a second handle.
- **A task list is ONE module** (D-146) — `src/components/tasks/`. Every list that shows or
  takes tasks (the rail, a record, a slot, the groom wall, the phone's detail screens) is
  `TaskRow` + `useTaskListKeys` + `TaskComposer`, most of them through `TaskListView`. A typed
  line means one thing everywhere (`lib/captureDraft` — typed tokens > the host's context >
  defaults) and is created one way (`useTaskCapture`, also behind ⌘K and the phone's capture
  sheet). **Never build another add box, another row, or another list keymap**; a surface
  says where it is (`context`) and how a task opens (`onOpen`), nothing more. Reorder writes
  only the moved rows (`lib/taskOrder`); hand-ordered lists sort with `byManualOrder`.
- **Capture is ONE door, on every shell, and it makes three kinds** —
  `capture/CaptureDoor.tsx` (D-125, D-149), framed by the phone's Sheet (`MobileCapture`),
  ⌘K (`capture/QuickAdd`) and the ⌥Space panel (`SpotlightWindow`). One free-text line
  through `parseCapture`, plus a **Task · Event · Slot** switch (⌘1–3); the sentence survives
  the switch and seeds each face's time. ↵ adds the face showing, and "added" is said only
  after the write is queued. **⌘K is capture only** — no search, commands or chat in the
  door (N-19). Slots map through `slotFromCapture` / `useSlotCapture`, beside the task pair.
  The Calendar's header ＋ is gone: two ＋s forty pixels apart, each making a different
  *kind* of object, made you classify a thought before typing it. The switch is not "where
  does this go" (a scheduled task IS a time block, P1) — Event is **who else needs to see
  it** (only it has guests, Meet and a calendar picker, `EventComposer`) and Slot is **time
  that will hold several things**. **Never add a second ＋**, and never
  let a kind of object be creatable only through a form (P5).
- **A record's lifecycle acts live in one vocabulary** — `src/lib/recordActions.ts`
  (Open · Ship/Reopen · Park/Resume · Delete). The desktop reaches it by right-click
  (`RecordContextMenu`), the phone by long-press *and* the record sheet's visible ⋯
  (`mobile/MobileRecordActions`). **Never build a second menu** — that copy is how Delete
  ended up desktop-only. A hidden gesture is never the only path to an act.
- **The phone's detail sheets are one kit, and a task has ONE sheet** (D-162) —
  `mobile/sheetKit.tsx`. The event, the task and the standing block are D-101's popover grammar in
  a single column: **mast** (the name IS the hero, plus one muted line) → **strip** (Join ·
  Going?, at most two acts) → sections → hairline **rows** (a chevron on anything that opens) → a
  footer where the destructive act stands alone as text and goes `--signal` only when it asks.
  Build the next one out of it, not a fourth stack. A tap on a task on the calendar opens
  `MobileTaskSheet` (`MobileShell.openTap`) — **never a second, thinner sheet**. Choosing one of
  many is `PickSheet` (never a chip per item, never a `FloatingMenu`), and Repeat is a bottom
  sheet on a phone (`RecurrencePicker` branches on `useIsMobile`). The scroller is the Sheet's own
  body — `contentClassName={SHEET_SCROLL}` — never a `max-h-[78vh]` guess that ignores the keyboard
  and the home bar. **Three CSS traps that each cost a real bug here:** the unlayered `.tap`
  (`min-height: 44px`) beats a `min-h-[48px]` utility; `.tap-icon` sets `position: relative` and
  beats `absolute`; `.field`'s padding beats `pr-*` / `pl-*` — size those inline. Sheets flush their
  fields on every way out (iOS never blurs a field when ✕ is tapped) and compare writes against
  *what was last sent*, not the open-time snapshot. Verify at `?sheets=<state>`
  (`mobile/SheetsHarness.tsx`, fifteen fixtures), then resize to 320.
- **What a drop onto a block does is decided once** (D-170) — `gatherActFor` /
  `resolveBlockDrop` in `lib/slots`. A block's edges place beside; its middle gathers (join ·
  combine · absorb · merge), a task's only after `COMBINE_DWELL_MS`. The Schedule's drag
  tracker shows that answer and the drop handlers write it — **never re-decide it in a
  handler**. Verify every pair at `?gather` (`GatherHarness`). The folded phone has no drag, so it
  reaches the same acts by tap: the task sheet's **Put in a slot** lists `slotPicksFor`,
  which is built on `gatherActFor` (D-172). One sync trap it hit: the
  outbox folds a row's later patch into its EARLIEST queued op, at that op's place in line —
  so queue anything that points at a new row (a `slot_id`) only after that row's insert, and
  never patch a row first "to prepare it".
- **Desktop-only (NOT mounted on mobile):** the other rituals (Summit/Blueprint), the Record
  *modal* (the phone has its own detail Sheet), Collection board/table/timeline,
  Focus (the rail narrowed to one block, D-242 — the phone doesn't get it, by decision), and
  the FullCalendar `CalendarPane`. Mobile uses the **mobile Calendar** instead.
- **Each altitude has ONE tap meaning** (D-121). Year: a month opens the Month. Month: a day
 tap **selects** it (the plan under the grid is that day) — a second tap on the selected day,
 or the plan's own header, opens **Day**, because they pointed at a day and not a week; an
 upward flick expands into the last drill-in lens and does *not* overwrite that memory; a
 grey cell selects and follows the date into its month. Week: a day header opens that Day.
 The rule lives in `mobile/monthTap.ts` (`monthDayIntent`, `clampDayToMonth`) — **never
 re-decide select-vs-open in a surface.** Paging a month carries the selection with it,
 clamped, or the month's second question stops having an answer.
- **The mobile Calendar is one chrome, five bodies, two axes** (D-122). `MobileCalendar` is
  only the data wrapper (the live queries, and the span the active lens needs);
  `CalendarSurface` owns the window and the composition; `CalendarChrome` is the
  **horizon ladder** (☰ · D W M Y), travel, and the seven columns — mounted ONCE, so
  nothing in it unmounts when the horizon changes. **The hero is handed UP, not drawn**
  (`onHero` → `MobileShell`'s top bar, D-125): it had a row of its own, and on the Week
  lens that row said "This week" directly above a crown strip already saying it. The top
  bar's date slot exists on every tab, so the span costs no vertical space there — and the
  wordmark yields on that one tab, because a calendar's title bar says the date. The five bodies (`MobileAgendaView`,
  `MobileDayView`, `MobileWeekView`, `MobileMonthView`, `MobileYearView`) render only their
  body, all over one `buildDayPlan` (`dayPlan.ts`) — D-044. Two motions that never overlap:
  `TimePager` **travels** (same horizon, next date), `LensZoom` **zooms** (same date, next
  horizon, cross-dissolving through the column of the selected day). **Never give a lens its
  own header, and never invent a second seven-column geometry** — every band and grid wears
 `ColumnBand`, because a Friday at a different x on the month than on the week is
 exactly the jump the zoom exists to remove. **The columns are a component, not a pair of
 classnames** (D-125): `pr-2` on the band and `mx-2` on the canvas look like the same 8px
 and are not — the band's seven columns and the canvas's seven columns were divided across
 different widths and *diverged* across the row. One `CAL_EDGE`, one `CAL_GUTTER`, one
 `ColumnBand`; everything with columns starts at `CAL_EDGE + CAL_GUTTER`. Every list inside
 the Calendar sits on `CAL_EDGE` too, so the surface has one left edge, not four. Verify all
 five at `?horizon` (`mobile/CalendarHarness.tsx`). The Year's marks (day
 numerals + today's signal ring — no density; desktop fills the pane) are two
 layouts over `calendar/YearParts.tsx` — verify both shells at `?year`
 (`calendar/YearHarness.tsx`). D-127, D-128, D-129.
- **A time is spelled ONE way, and a surface that draws a fact doesn't also write it**
 (D-122). `at` / `span` in `dayPlan.ts` are the clock vocabulary — `9am`, `9:30am`,
 `9–9:30am`, `11am–1pm` — and `hourLabel` *is* `at`, so the gutter and everything beside it
 agree by construction. Never add a second time format (the Day canvas printed `9:00 AM`
 next to a gutter reading `9am`, and the record sheet kept a private copy). Then each line
 carries only what its neighbour can't: the Day block says the **place** (position and
 height already say when and how long), the agenda row says the **length** (the rail already
 said when). Exact minutes live in the record sheet. **The chrome obeys this too** (D-123):
 the hero IS the identification (`Today`, or `September 14` when no relative word pins the
 day) and the fact beside it is purely the read — the date was being said by the top bar,
 the hero, the fact AND the lit cell of the week row. The global top bar therefore drops
 its date **on the Calendar tab only**; elsewhere nothing else says it.
- **Nothing in the chrome may appear, vanish or resize as you use it** (D-123). `Today` is
 permanently mounted and quiets rather than unmounts — it used to render only off-today, so
 crossing today's edge mid-swipe shoved the travel arrows sideways under a moving thumb.
 Both states carry a border (one transparent) so the box is pixel-identical, and it is never
 dead: on the current span it re-centres on now (`recenter` → the canvases re-park). A phone
 chrome that rearranges itself is worse than one that is occasionally quiet.
- **Don't rent the Calendar's header to a management act** (D-123). Recurring upkeep sat
 there permanently while its *desktop* home is the calendar's `⋯` overflow — a phone surface
 carrying something purely because it was easy to put there. It lives in **Settings →
 Schedule**. Check the desktop rank before promoting anything into that row.
- **Travel must never wait for data already in hand** (D-123). Range queries
 (`useExternalEvents`, `useScheduledTasks`, `useSlots`) all set `placeholderData: (prev) =>
 prev` — a range change used to return nothing for a whole round trip, so every block
 blanked mid-swipe. The window is wider than the visible span on purpose, so the kept result
 usually already contains the day you swiped to. `useCalendarRangePrefetch` warms both
 neighbours through **`stepCalendarWindow`** — the same function the surface moves by, so
 travel is defined once. **Never compute "the next window" a second time**: a prefetch keyed
 a day off pays, misses, and pays again, and looks exactly like a cold swipe.
- **The zoom is tested, not eyeballed.** 220ms is too short to review, and two versions of
 `LensZoom` have looked correct and animated nothing. It runs on `Element.animate` partly
 *because* WAAPI is observable: `tests/lens-zoom.test.tsx` asserts the keyframes and
 `tests/calendar-zoom-wiring.test.tsx` asserts the ladder produces them. Change the motion,
 update those.

## One rule, two runtimes — the app and the agent must never disagree

Nuvo answers "what is my week" in the SPA (`src/lib/*`) **and** in the agent (Deno,
`supabase/functions/*`). A planning rule written in both places has drifted every time we've
tried it — the agent once reported "no priorities set" over a full deck, and the two
disagreed about which week Saturday plans. So:

- **Planning rules live in the kernel** — `supabase/functions/_shared/planningRules.ts` —
  imported by both runtimes. Zero imports, pure, UTC date math. Full map + the acts registry
  in [`docs/planning-kernel.md`](docs/planning-kernel.md).
- **Never re-implement one.** Need a week rule somewhere new? Import it. Doesn't exist? Add
  it to the kernel, then call it from both ends. `npm test` fails on a second definition.
- **Writes share the *act*, not the client.** The kernel returns a **patch**
  (`bringIntoWeekPatch` / `takeOffWeekPatch`); the browser applies it via `useVertical`, the
  agent via the service role. So a tap and an agent call (MCP, Shortcuts) place a project identically.
- **A new agent tool that writes planning state needs its UI twin in the registry** — or a
  logged decision saying why it doesn't have one.
- `npm test` (vitest) runs the conformance suite; CI (`.github/workflows/checks.yml`) runs
  typecheck + tests + an edge-function parse on every push.

## The model is held to an eval — cheap, fast, every change

There is no in-app chat (D-201). What the model still decides in the app is **which domain
something belongs to** — a capture in the Inbox, a calendar event's "counts toward" — through
OpenAI's decision model (`gpt-6-luna` on `/v1/decisions`, `_shared/domainRouting.ts` +
`_shared/eventRouting.ts`): a choice with a probability, filed only at ≥ 0.8, offered at ≥ 0.5,
silent below. A refusal is an answer ("no clear home"), never an outage to fall back from.

- **`npm run eval`** runs the routing eval live (`tests/eval/routing.ts`): a stranger's account
  (a nurse, six domains, P16) and 40 labelled captures and events, including ones with no clear
  home. ~1–2s, a fraction of a cent. **The bar:** auto-tier precision ≥ 90% and **no
  no-clear-home item auto-filed**. Run it on any change to the routing kernel, the domain
  descriptions or the model. Results append to `tests/eval/history.jsonl`.
- **`npm run eval:agent`** is the old chat battery (`tests/agent/`), kept for the `agent`
  endpoint that Shortcuts, the watch and the drafts still call. Same rules as before — 100%,
  partial = flaky, refuses above `--max-cost` ($2) unless `--yes` — but it is no longer the
  default, and a full ×5 costs dollars on the larger models. The pure half (`agent/prompt.ts`,
  `toolDefs.ts`, `contextShape.ts`, `turn.ts`, `loop.ts`) is still checked by `npm test`.
- **Models that reason by default** (gpt-5 and later) must be sent `reasoning_effort: "none"`
  with tools on `/v1/chat/completions` — `reasonsUnlessTold` in `agent/loop.ts`.

## Reuse the logic layer — don't duplicate

- Day shape & availability: `readDay`, `toBusyBlocks`, `fmtMins`, `Gap`, `BusyBlock` in
  `src/lib/now.ts`. The "what counts as busy" rule lives once in `toBusyBlocks` — use it.
- Calendar data: `useExternalEvents(start,end)`, `useScheduledTasks(start,end)`
  (`src/hooks/useCalendar.ts`, `useTasks.ts`). Settings via `useSettings`
  (`work_start_minutes` / `work_end_minutes` default 480/990, `hidden_calendar_ids`).
- **A scheduled task IS a time block** — one `tasks` row (`do_date` + `start_time`). No
  separate event entity for tasks.
- **Which domain a task counts toward: `resolveDomainId` / `taskDomainId` (`lib/vertical.ts`).**
  `tasks.domain_id` is a *denormalized copy* of the parent's domain and goes stale the moment
  a project is re-homed — so **a parented task belongs to its parent's domain**, and its own
  id is authoritative only for a loose task. Never write `t.domain_id ?? project?.domainId`:
  that chain only runs when the copy is *missing*, never when it's *wrong*, which is how four
  projects' hours ended up credited to the wrong domains (D-088).
- **Every Google auth start goes through `src/lib/googleAuth.ts`** — one options object for
  sign-in *and* identity-linking, carrying `redirectTo` and **`prompt=select_account`**.
  Never call `signInWithOAuth({ provider: "google" })` at a call site: without that prompt
  Google silently re-uses the last account in the webview's cookie jar, which on iOS
  outlives a Nuvo sign-out — a signed-out phone landed straight back in the previous user
  and no second Google was reachable at all (D-126).
- **What in free text can be tapped: `recognize` (`src/lib/recognize.ts`)** — URL, email, phone
  (D-165). `renderRecognized` (`lib/descriptionHtml.tsx`) draws it for event descriptions *and*,
  through `TaskNotes` (`components/TaskNotes.tsx`), a task's notes on both shells. `notes` stays a
  plain string — recognition happens at read time, nothing is stored. **Never a second linkifier,
  and never a phone pattern that guesses:** a missed link costs nothing, a wrong one dials a
  stranger (no bare digit runs, no `+`-less national numbers). Links are `<a target="_blank">`
  *including* `tel:` / `mailto:` — the native shells open links only through the opener plugin's
  `_blank` handler (`tests/external-links.test.ts`).
- Capture via free text: `parseCapture` in `src/lib/nlp.ts` turns
  "call David tomorrow 9am 30m #work !high" into structure.

## Low-data-entry principle

Capture is organic free text (or voice) parsed into structure; **forms are the fallback,
not the front door.** Use plain text `<input>`s so iOS dictation works out of the box.

## Theming & type

- Use **CSS variable tokens** — never hardcode hex. `--accent`, `--accent-soft`, `--line`,
  `--line-strong`, `--surface`, `--surface-2`, `--muted`, `--ink`, `--signal`, etc.
- Semantic type scale: `text-display`, `text-lead`, `text-head`, `text-body`,
  `text-caption`, `text-meta`, `text-micro`, `section-label`; `.mono` lever for numerics.
- Inter for all UI (no serif, no italic); Jakarta for the wordmark only. Respect light/dark
  (`data-theme` on `<html>`).

## Tauri specifics

- **HTML5 drag-and-drop is swallowed by the Tauri webview — use pointer events for all
  drag** (Timeline/board pattern).
- macOS overlay titlebar: reserve traffic-light insets via `html.tauri-macos`
  (`--titlebar-inset-left/-top`). The mobile header uses `.mobile-topbar` for this.
- **Service worker must never run in Tauri.** Registration in `main.tsx` is guarded on
  `'__TAURI_INTERNALS__' in window` + `window.isSecureContext`, and the PWA plugin is
  disabled at build time for Tauri (`TAURI_BUILD=1`).

## Build, verify, deploy

- `npm run dev` — Vite dev server (5717).
- `npm run build` — **desktop bundle** (`tsc -b && vite build`). **Keep this green** —
  typecheck must pass.
- `npm run build:web` — **web/PWA bundle** (`vite build`, skips `tsc`). This is what
  **Cloudflare** runs (`.github/workflows/cloudflare-hosting.yml`; Vercel is rollback only —
  see `docs/cloudflare-hosting.md`).
- `npm run typecheck` — must be clean before shipping.
- `npm run tauri:dev` / `npm run app:install` — desktop. The Tauri build sets
  `TAURI_BUILD=1`, so **no `sw.js` / manifest ships inside the desktop app**.
- **Public releases + auto-update:** every push to `master` (or a version tag
  `git tag v0.2.0 && git push origin v0.2.0`, or Actions → **Run workflow**) runs
  `.github/workflows/release.yml`, which builds a **notarized universal** DMG and
  publishes it + `latest.json` to the public `phillipchan1/nuvo-releases` repo
  (single stable channel). Installed apps background-update via `src/lib/appUpdate.ts`;
  Settings → **Desktop app** surfaces version + manual check + "What's new". Full
  setup (secrets, signing keys, the two-signing-systems note) is in
  `docs/desktop-releases.md`. **Never commit the updater private key** (`~/.tauri`).
- **PWA install (iOS) requires HTTPS** → `dist/` is served by the Cloudflare Worker `nuvo-app` (static assets only). Frontend is static; the
  Supabase anon key (`VITE_SUPABASE_*`) is baked at build time and is safe to embed.
  `start_url` / `scope` = "/". Icons live in `public/`.

### Test against live code — always (don't ship UI you couldn't see)

**The app is auth-gated, but `npm run dev` is not — there is a dev-only auto-login.**
Set `VITE_DEV_EMAIL` / `VITE_DEV_PASSWORD` in `.env.local` (gitignored) and the dev server
signs in automatically (see `useAuth.ts`; guarded by `import.meta.env.DEV`, so it is
**tree-shaken out of every production build** and can never weaken the deployed login).

So: **verify every change against the running dev app with real data, not against a mockup
or a typecheck alone.** Start the dev server, drive the real screen, confirm the behavior,
then report. This is the default loop — reach for it before guessing.
- Start it / reuse it via the preview tooling (`preview_start npm run dev`), then
  `preview_screenshot` / `preview_eval` / `preview_snapshot` to inspect and exercise the
  real component. Auto-login means you land straight in the app, not the login wall.
- Prefer this over visual mockups when proving a UI change — the mockup is for *proposing*
  a design; the dev app is for *verifying* it.
- Don't mutate the user's real data gratuitously (e.g. firing synthetic drag-drops that
  move their tasks). Verify wiring + non-destructive gestures; leave the final
  data-changing action for the user, or ask first.

### Verification checklist (run before calling a UI task done)
1. `npm run typecheck` clean.
2. **Driven in the running dev app** (auto-login) — the actual behavior observed, not assumed.
3. Renders at 375px — no horizontal overflow, tap targets ok, safe areas respected,
   content clears the bottom bar.
4. Renders correctly in the desktop layout.
5. Calendar/availability work reuses `readDay` / `toBusyBlocks`.
6. `npm run build` green.
7. If it touched a **shared surface** (the calendar, the rail, the floors, `index.css`, or a data
   hook the Schedule reads): `npm run perf` within budget — see below.

## Performance is a budget, not a vibe — [`docs/performance.md`](docs/performance.md)

Three perf regressions shipped to `master` in 2026 and **every one passed typecheck, passed the full
test suite, and looked like a purely visual change**: a `backdrop-filter` per calendar event (87
compositing layers on a lived-in week), two nested full-window blurs that rendered *nothing*
(`c557404` "Aurora"), and a reconcile that mutated the grid one event at a time (paging a week =
24,184 forced layouts and a **1,467ms frame**). Source review cannot see any of that, so it is
enforced instead:

- **`npm test` holds the line automatically.** `tests/perf-budget.test.ts` bans `backdrop-filter` on
  full-bleed containers and on `.fc-event`, caps how many blurred surfaces exist, asserts the CSS
  matches the design law it claims to follow, and requires the reconcile to stay batched. Each guard
  was verified by replaying the actual regression.
- **`npm run perf`** drives a real visible Chrome over CDP through every interaction and checks
  `scripts/perf/budgets.json`. Add new surfaces to `scripts/perf/interactions.mjs` — *an interaction
  nobody measures is one nobody notices getting slower.*

**The four rules that would have prevented all of it:**

1. **Glass costs a layer and a blur of everything beneath it, re-run whenever that backdrop
   changes.** Over a flat or linear backdrop a blur is a **no-op at full price** — check what is
   actually behind it, and prove the difference with a before/after screenshot.
2. **Anything that repeats per row / event / card is the multiplier.** One blur is free; 87 is the app.
3. **Mutating a third-party view in a loop? Find its batching API.** 80 `addEvent` calls = 1,475ms;
   the same 80 inside `batchRendering` = 73ms.
4. **Never measure in a hidden browser tab.** It clamps timers to 1000ms and never runs `rAF`, so
   jank reads as perfect. And synthetic events are not trusted events — INP reads 0 and
   FullCalendar's dragger never arms. `npm run perf` launches its own visible browser for both reasons.

**Measure `forcedLayout`** (every `getBoundingClientRect` / `offset*` / `getComputedStyle`), not
wall-clock: it is deterministic, it *is* layout thrash, and it is what found every real regression.
And remember Nuvo.app is **WKWebView** — a Chromium number is a lower bound on what the desktop pays.

## Stack quick-reference

React 18 + Vite 6 + TypeScript + Tailwind v4 · Supabase (Postgres/RLS/Auth/Edge/Realtime)
· TanStack Query + Realtime invalidation · Tauri v2 (desktop) + vite-plugin-pwa (iOS PWA).
SPA, **no router** (auth-gated single `index.html`). Errors surface via the global `sonner`
toast.
