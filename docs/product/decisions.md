# Decision log

**Status:** living · append-only in spirit (supersede, don't delete)
**Why this exists:** so we stop relitigating. The most valuable half of this file is §2 —
the things we **decided not to do** and why. An idea that comes back with no new
information gets pointed at its entry and closed.

**Format:** `D-nnn · date · decision — why → consequence.` Status is `standing`,
`superseded by D-nnn`, or `revisit (trigger)`.

> Entries D-001…D-018 were reconstructed from the repo on 2026-07-25 (readme, `CLAUDE.md`,
> and `docs/` specs). Dates are approximate where the original decision wasn't dated.
> **New entries should be written at the time of the decision.**

---

## 1 · Standing decisions

### Model

**D-001 · A scheduled task IS a time block.** One `tasks` row; no separate event entity.
→ Rollover, mirror sync, capacity math, and the Review's evidence are all cheap. Reversing
this would double every sync path. *Status: standing — foundational.*

**D-002 · Four pools, one gate.** `inbox → backlog → Week → Day`, with backlog
**deliberately undated**. → Project work can't leak onto Today; the Sunday commitment number
means something. *Status: standing.*

**D-003 · Single-*player*, not single-*tenant*.** No assignees, permissions, or shared
state **inside a funnel**. → Every altitude stays sharp and the arithmetic stays honest
(pace and calibration both break if a task's progress depends on someone else). Costs us
the team market on purpose. **Clarified 2026-07-25:** this was written as "single-user
only," which conflated a product refusal with a deployment shape and was being used to
argue against things it doesn't actually forbid. Serving many independent accounts is
explicitly *in* scope — see D-024 and [`overview.md`](./overview.md) §2.1.
*Status: standing (restated).*

**D-004 · Priorities bind to projects along a crystallization line** rather than being
either "just a sentence" or "always a project." A priority is always a real node that *can*
own tasks, and may stay a pure intention forever. → No nagging to "grow up." Spec:
[`priorities-and-projects.md`](../priorities-and-projects.md). *Status: standing.*

**D-005 · The assistant proposes into quiet pools; only the human promotes toward the
calendar.** → No auto-scheduling, ever. This is the story's Hero test, not just a taste
call. *Status: standing — Principle 3.*

**D-006 · No farming or pastoral metaphors.** "Harvest" rejected for the weekly ritual;
"tend" rejected for grooming. Named **the Review** (agile *sprint review* lineage — the
demo half, not the retro half). → Voice stays agile-plain.
*Status: standing. Code debt: `TendingFlow`, `src/lib/tending.ts`.*

**D-007 · Accepted naming drift, documented.** Priorities = `big_rocks`; Week = `sprints`.
→ Renaming the columns isn't worth the migration; [`glossary.md`](./glossary.md) is the
contract instead. *Status: standing — revisit only during an unrelated migration.*

**D-008 · Recurrence is materialized, not computed.** A `recurrences` row holds rule +
template; occurrences are stamped as ordinary `tasks`/`slots` rows to a 35-day
`HORIZON_DAYS`, topped up on app open and after rollover. → Drag, resize, and slot children
need zero special-casing. *Status: standing.*

**D-009 · A recurring occurrence never rolls over.** A missed one is just missed — tomorrow
already has its own. → No infinite pile-up of yesterday's habit. *Status: **superseded by D-145** — true of a daily series only;
a missed weekly one had nothing standing in for it.*

**D-010 · Recurring series are not mirrored to the Google "Nuvo" calendar.** ~25 concurrent
mirror writes raced on OAuth token refresh and 500'd. → Series live in Nuvo only.
*Status: **revisit** — trigger: a batched/queued mirror writer.*

### Platform

**D-011 · FullCalendar over Schedule-X** — external drag-in from the task rail is natively
supported. *Status: standing.*

**D-012 · One SPA, two shells, no router.** Auth-gated single `index.html`; `ResponsiveShell`
picks `MobileShell` (<768px) or the desktop shell. → One `dist/` serves the Tauri app and
the iOS PWA. *Status: standing — Principle 15. Extended by D-099 (native iOS shell).*

**D-013 · Pointer events for all drag.** The Tauri webview swallows HTML5 drag-and-drop.
*Status: standing — non-negotiable.*

**D-014 · The service worker never runs in Tauri.** Guarded on `'__TAURI_INTERNALS__'` +
`isSecureContext`, and the PWA plugin is disabled at build time (`TAURI_BUILD=1`).
*Status: standing.*

**D-015 · Calendar providers by capability, not parity.** Google two-way + mirror · M365
read-only (striped, dashed, not draggable) · iCloud two-way over CalDAV with an
app-specific password in Vault · ICS read. → We ship what each API honestly supports and
*show* the difference rather than faking parity. *Status: standing — M365 since removed (D-184).*

**D-016 · All model/API keys live in Supabase secrets, never the frontend.** The agent edge
function is the only path to the model. *Status: standing — security-load-bearing.*

**D-017 · Dev auto-login, tree-shaken from production.** `VITE_DEV_EMAIL`/`VITE_DEV_PASSWORD`
in gitignored `.env.local`, guarded by `import.meta.env.DEV`. → Every UI change can be
verified against the *running app* with real data. *Status: standing.*

**D-018 · Marketing is a separate Vite app in the same repo** (`marketing/`, own Vercel
project), sharing tokens but not the SPA shell. → Design truth stays close; the product
bundle stays clean. *Status: standing.*

### Design

**D-019 · Warm Paper: the canvas is continuous.** Full-bleed structural containers stay
transparent and separate with hairlines; opaque backgrounds over `.atmosphere` are the
"frost seam." *Status: standing.*

**D-020 · Focus lifts, it doesn't outline.** No flat focus rings on focal elements — glass
+ `--shadow-lift` + a small rise. *Status: standing.*

**D-021 · At most one Find per Review, hidden when nothing is notable.** Confidence +
unexpectedness gates. → No manufactured profundity. *Status: standing — Principle 6.*

**D-022 · Marquee's vocabulary is data, not code.** Targets live in a client-side registry
sent to the agent per request; the edge function only relays "point at `<key>`". → It never
changes as targets grow. *Status: standing — the pattern to copy for any future agent
vocabulary.*

**D-023 · On Deck is the start of grooming, not the deck.** Portfolio-level timeline first
(coarse calls), then the per-project card run. → Sorting by *when it's needed* rather than
*how unready it is.* *Status: standing.*

**D-048 · 2026-07-28 · The deck card: one object, two altitudes — *marked* vs *enclosed*.**
The project and initiative On Deck cards are now one component
(`src/components/ondeck/DeckCard.tsx`): identity · **name** · one meta line
(`area · weight`, then a status word and readiness pips, right-aligned). What changed and
why:

- **The name is the hero.** It's the only thing you read while scanning a wall, so nothing
  sits to its left any more — the completion check and the second domain dot are gone.
- **Readiness is subordinate, not co-equal.** The old three full-width bars were the
  loudest thing on the card, read like *progress* when they're a grooming checklist
  (Principle 6), and answered the **Groom deck's** question on a surface whose question is
  "when does this land, and what collides" (Principle 8, D-023). They're now 4px pips at
  the right margin.
- **The card carries its weight in hours.** Remaining effort is the currency the pinch math
  actually runs on, so a column of weights explains an over-committed sprint the way `5/2`
  never could (W1/Q2). Null when nothing is sized — never a guess.
- **One status word, by precedence, and only when there's something to say** (Principle 9).
  Deliberately *not* said: the pace read. `behind`/`stalled` fire on nearly every honest
  dated project, so a wall of "behind" says nothing, and "no motion" dresses *absence of
  history* up as bad news — Principle 6's corollary. Drift stays where it can be explained.
- **The altitude tell is the spine, and nothing else.** A project and a bet are the *same
  object* — a thing you pick up and drop on a column of time — differing only in scope, so
  they may differ only in **weight**. A project is **marked**: a 3px rounded spine inset
  from the card's ends, the bar it occupies on the grid. A bet is **bounded**: the same
  colour at 5px, square, full-height, so the mark becomes the card's left edge. Everything
  else is identical. *Scope reads as mass.*

  Two tells were tried and rejected on the way, both wrong in the same direction — they
  made altitude a difference in **kind**, so a bet read as a different species rather than
  a bigger sibling: a **serif** name (altitude as a font choice, an arbitrary signal a
  reader can't decode) and an **enclosed** card (domain-tinted border + wash — a different
  silhouette). Recorded so neither comes back.

**Shipping stays reachable** from right-click ("Ship it…") and the record, and still derives
on its own once every task is done — so removing the check cost an act nothing, and bought
the card's left edge. *Status: standing.*

**D-049 · 2026-07-28 · A planner grid fills its pane.** The deck's sprint/quarter columns
were short stubs in a tall pane. That, not the coverage strip, was what made On Deck feel
out of balance: with no structure running down beside it, the coverage strip's label gutter
read as a *hole* in the middle of the page rather than the grid's own margin. Columns now
`flex-1` to the floor (the design language's "grid views go single-plane, full-height" rule),
the gutter is as narrow as the domain names allow with its labels right-aligned against the
grid, and column widths were cut so the **whole horizon fits without scrolling** — a deck
that exists to show you a collision three weeks out shouldn't hide week four. Coverage kept
all of its information and lost weight instead: micro labels, tighter rows, and unlit cells
at ~half their old contrast, because empty cells are always the majority and at full
contrast a block of *nothing* out-shouts the cards. *Status: standing.*

**D-050 · 2026-07-29 · The record is a document with one spine, and the rail is
annotation.** Both records (`src/components/record/RecordModal.tsx`) are now one skeleton —
identity → the work → the Log, with a rail of standing beside it — because a project and a
bet are the same object at two clock speeds (D-048) and may differ in what fills the slots,
never in their frame. The sheet's own left edge carries the altitude tell: a project wears
DeckCard's 3px inset spine, a bet the same colour at 5px full-height. What changed and why:

- **One spine.** Every control hangs in a 26px gutter, so the section label, every row and
  every composer share one left edge. Previously the label, the composer's box padding and
  the checkbox each started at a different x — three ragged left edges, which was most of
  what read as *disjointed*.
- **One input idiom.** Tasks, key results, projects and the Log compose through the same
  hairline row with a glyph in the gutter. There were three (a raised card, a bordered row,
  a filled box) stacked in one column.
- **The rule under each heading IS the meter**, and it retires the 54px ring. The ring was a
  second hero beside the masthead, and it meant two different things — ticked tasks for a
  project, KR attainment for a bet, silently falling back to child progress with no KRs. An
  undisclosed basis switch is Principle 6.
- **Placement, not dates.** `start ▸ … → target ▸ …` in a muted strip was the only thing
  deciding which sprint column a project occupies on On Deck, set smaller than a task's
  duration. **D-030's sprint-centric record editing finally exists on desktop**: both shells
  now wear `record/PlacementBand.tsx`, hoisted out of the phone's detail sheet, writing
  through `sprintSpanFor` (D-032).
- **Weight follows importance.** Every enclosure and every saturated colour had ended up in
  the rail — four bordered sprint chips with an accent fill, a dashed ghost button, a
  bordered stepper, a coloured badge — while the work was hairlines and muted 13px. The eye
  went right, to the auxiliary half. The rail is now borderless, fill-less and chroma-less
  and rests at 78% opacity; the only saturated thing on the sheet is the section meter and a
  ticked checkbox. The sprint scale became a **hairline track with the span filled**, which
  is also the truer drawing — on On Deck it *is* a bar across columns of time.
- **The composer moved below the rows** it feeds, and stays on top (autofocused) only while
  the list is empty. Composer-first was built for scaffolding a new project and still wins
  there, but on a populated record it meant the column opened on an empty box with the work
  buried third. `t` reaches it in one keystroke instead of a slot in the hierarchy.
- **The footer is gone.** `esc`, the scrim and ✕ all close, so a mulberry *Done* was the
  loudest element on a sheet where `--accent` means *your intent*. Delete and status moved
  into the ··· overflow, where a destructive act belongs.
- **Prose became visuals**: readiness reads as ticks against two named axes instead of a
  sentence (the finish line isn't among them — the placement band right above says whether
  one is set, and a thing is named once, D-041); "Belongs here" is a count, a title and a
  ＋; the runway lost its caption.

→ Consequence: `TaskList` gains a `spine` layout and optional `keyboardNav`; `DeckCard` is
reused for the projects feeding a bet, so the record shows the same object as the deck
behind it. **Rejected: `⌥↑/⌥↓` reorder** — `tasks` has no sort column, so there is nothing to
write; adding one is a migration, not a keybinding. *Status: standing — driven in the dev
app against real records at 1500px and 375px.*

*Correction · 2026-09-17 (D-146): the premise was wrong — `tasks.sort_order` has existed since
the core migration. ⌥↑/⌥↓ reorder now works on every task list, the record included.*

**D-051 · 2026-07-29 · A surface that owns the screen suppresses the hotkeys behind it.**
Two global bindings steered the floor *behind* an open record: `⌘↑/⌘↓` travelled a rung you
couldn't see (`AppShell.tsx`), and `↵` opened the *selected task* from the left rail and
navigated straight over the record you were reading (`Planner.tsx` — `anyModalOpen` listed
every other modal but not the two record overlays). Both are now gated on an open overlay;
`⌘[` stays live because it is a legitimate way *out* of one. Relatedly, **a field owns
Escape first**: the record's handler listened in capture phase without checking the target,
so Escape in the task composer cleared your draft *and* closed the whole record. Leaving a
field and leaving the record are now two presses, as everywhere else. *Status: standing —
both reproduced and re-verified in the dev app.*

**D-052 · 2026-07-29 · The spine collapses to iconography, and the altitude glyphs live
in exactly one file.** The spine now has two widths — 188px named, 64px railed (⌘\, the
footer control, persisted) — with focus mode (⌘.) still the third state that shuts it
entirely. Railed, readiness survives the narrowing rather than being dropped: the cue
becomes a dot on the glyph's shoulder, the meter a hairline underscore, and the label
comes back as a glass flyout on hover. What made this worth a decision is what the audit
found on the way: **the same four things were being drawn four different ways** — `▦ ▤ ◆ ❖`
in the phone's bottom bar, `✓ ◆ ▲ ❖` in the command palette, `◆ ▸ ·` in the domain's
mis-filed list, ordinals in the spine. `src/components/icons.tsx` is now the only place
they're drawn, and every surface imports from it. Rejected along the way: a **calendar
glyph carrying today's date** for the Schedule rung — the date is already on that screen
twice, it would be the one glyph carrying text and changing daily (so the eye lands there
first), and 8px numerals inside a 19px frame are mush at 1×. Also rejected: a *summit* for
Domains (collides with the Summit ritual) and *pillars* (reads as a bar chart).
*Status: standing — typechecked, built, 74 tests green, driven in the dev app on both
widths, in paper/flat/terminal skins, light and dark, and at a 375px layout with no
horizontal overflow.*

**D-053 · 2026-07-29 · "Chapel" is retired vocabulary.** The entered single-domain view
was called *the chapel* in comments, in `DomainFloor`'s component name, in the marketing
visual, and in six docs — including `CLAUDE.md` and `design-language.md`, which is exactly
why it kept coming back into conversation. It never reached a user's screen, but house
vocabulary becomes product vocabulary, so it's gone: the two halves of the Domain floor
are **the wall** and **the open domain** (`DomainDetail`, `DomainFloorVisual`). The
ceremonial *register* — Fraunces, vows as inscriptions — is unchanged; it just isn't named
after a building any more. *Status: standing — zero occurrences left in `src/`, `docs/`,
`supabase/`, `marketing/`, or `CLAUDE.md`.*

**D-054 · 2026-07-29 · Late tells once, as a number — and the week's door wears one
shape.** Held against a real Wednesday, the Schedule rail answered *what's late* louder
than **D1** (*"what's the one thing today that actually matters?"*), which is the question
it exists for. A single row could spend `--signal` five times (title tint, the word
"overdue", the `↻Nd` bordered chip, the `⚑` deadline flag, the date label), and
`dateLabel === "today"` was tinted **unconditionally** — so a perfectly healthy task
planned for today wore the same alarm as one three hours late. That is Principle 4's named
violation verbatim, *"red-alert styling appears for a non-urgent state,"* and it had gone
unnoticed for the reason the principles file warns about: nobody wrote the rule down at the
grain where it broke. So, written down:

- **At most one `--signal` item per row, and it is a number, not a word.** An overdue row
  spends it on the time it was for (`6:15 AM`). The title keeps its ink — a late title is
  still just a title. The word "overdue" comes off the row entirely: the group label says
  it once (D-041's "the week is named once", applied to a state instead of a date).
- **The group earns the label; the label states a fact.** *"Needs you"* → **Overdue**, the
  glossary's own term. One word, and it addresses the work rather than the reader.
- **A label must say how far it reaches.** First pass shipped `Overdue` above an
  *unlabeled* sibling list, and it read as a claim about the whole panel — every row below
  looked overdue. A label over an unlabeled sibling always over-claims. The fix costs no
  extra words: the **count** sits beside the label (`OVERDUE 3`) and a single
  `--line-strong` hairline **closes** the zone (the last row inside gives up its own
  `border-b` to `last:border-b-0`, so it's one line, not two). That's the rail's second
  and last zone divider — intent · decide · execute — and the reason it earns `--line-strong`
  rather than another hairline is that it marks a change in *what the rows want from you*.
- **`pinned` is overdue-only.** It also caught `roll_count > 0 && !start_time`, which put
  work that was merely *old* under a label about being *late* — the label lied (Principle
  6). A rolled task dated today is today's plan; its `↻N` rides the gutter.
- **Roll count is history, not urgency.** `RollBadge` loses its square `--signal` border
  and becomes a bare muted `↻N`. It was the loudest thing in the rail, on work whose only
  crime was being old. So does `PriorityRow`'s `wk N` carry marker.
- **Calm comes from UNIFORMITY, not from showing less — this is the whole finding.** Three
  shapes were tried in one day: a two-line row with a right gutter of free text, then a
  two-line row with chips on line 2, and finally **one line, one height, one order** —
  `title … state · weight · ⟨area⟩`, every row 44px, no exceptions. Only the third one
  reads calm, and the reason is measurable rather than aesthetic: the two-line versions put
  6 tasks at **11 eye stops across 3 different indents** (some rows one line, some two, the
  area chip landing at x=223 on one row and x=496 on the next). One line is 6 tasks at 6
  stops in 1 column. **The reference list we kept losing to shows *more* metadata than we
  did and still reads quieter, because every row of it is identical in shape.** The lesson
  generalises: before cutting information from a dense surface, check whether the surface is
  *ragged*. Ragged reads as noise no matter how little is on it, and tidy reads as calm even
  when it's full.
- **The title truncates, and that's the right price.** Two-line rows were chosen earlier
  specifically to protect title width at a 360px rail — and that protection was what blocked
  the calm. A title you can open beats a column you can't scan; the reference list truncates
  hard and is liked anyway. `title` attributes and the record carry the full text.
- **A row states three facts: where it belongs, how long it takes, and — only when
  abnormal — what state it's in.** Enclosure goes to the one *categorical* fact (the area
  chip); the numerics stay plain right-aligned text, because a number doesn't need a
  boundary — it aligns. Chipping the numerics too is how you get the wall of chips this
  avoids. Cut in the process: user labels off the row (they fall back into the area slot
  when a task has no project or domain, so nothing uncategorised goes mute), the recurrence
  glyph, and the second line itself.
- **A chip spends its hue once.** First chip pass used the domain colour for *both* the
  ground and the label, at medium weight — two colour signals stacked on the quietest line
  of the row, which is how a chip meant to whisper identity ended up dominating the surface
  (the exact complaint that started this). Fixed: the ground carries the hue at a **9%
  wash**, and the text is that hue **pulled 55% of the way to `--muted`** at normal weight.
  Still unmistakably Frontier-vs-SCE, at a fraction of the ink — 4.57:1 against the paper,
  *better* than `--muted`'s own 3.7:1 house baseline. Weight is a neutral chip: the hue on
  that line means *place*, so a coloured "30m" would claim to be one.
- **No clock time on the row.** `6:15 AM` was the gutter's first fact, and on the Schedule
  the calendar sits inches away rendering the very same block — design-language's own rule
  3 already kills a list that restates the calendar. Overdue rows say **how far gone** they
  are instead (`fmtLateness` in `lib/dates.ts`, beside `isOverdue`/`endOf` so they can't
  drift): "2d late" is the fact you decide on, where "10:45 AM" makes you do the
  subtraction. This is also the competitor's idiom ("48d ago") and it's better than ours was.
- **`D-050`'s no-chroma rule does not reach here.** It governs the **record modal's**
  annotation rail, where a scale of four bordered chips with one accent-filled was the
  loudest thing in the column. It was mis-cited to flatten this row's chips; a single
  low-wash identity chip on a task row is a different object on a different surface.
- **The week's plan is a *key* entry, so its door can't be the quietest thing on screen.**
  In `view` mode it was 9.5px muted `open ▸` while `plan` and `review` got real pills. Now
  all three modes wear the same accent-soft pill in the same position; only the verb
  changes (`Plan the week` · `The plan ▸` · `Review`). The state changes the word, never
  the weight.

**D-054a · same day · weight, not size — and hover was a no-op.** Held against the
running app once the shape was right, the rows still felt un-actionable, and the reason
measured out rather than being a matter of taste:

- **The title had a 2.5px size gap and a ZERO weight gap over the metadata annotating
  it** — both were 400 — while the chips carry fills, so 10.5px chip text had visual mass
  that unfilled 13px title text didn't. The title barely outranked its own footnotes.
  **Weight carries the hierarchy, not size** — and the resolved title goes the *opposite*
  way from the obvious fix: **down** a size step (13 → 12, `text-caption`) and **up** a
  weight step (400 → 500). 14px and 15px were both driven against real data and read as
  overcompensation; they bought less than the weight step and cost real title characters.
  12/500 lands calmer than 13/500 *and* truncates less than 13/400 ever did — a title that
  fits is worth more than a title that shouts. **Contrast was never the lever** and
  is worth recording so nobody tries it: the title is already 15.29:1 against the paper
  out of a possible 18.62:1, so darkening is spent. Tracking is already negative
  (−0.078px) and tightening further hurts legibility at 13px.
- **Hover and selection were literal no-ops in the rail.** Rows were `hover:bg-bg` /
  `selected:bg-bg`, but the rail is transparent — its rows already sit *on* `--bg`.
  Measured: canvas 0.8808 luminance, hover target 0.8808. Nothing happened on either.
  The first fix then **overshot** — a full `bg-surface` row is a **+11.6%** luminance jump,
  which reads as the row *lighting up* rather than answering the pointer. Settled on
  `.row-hover`: a **wash** at 40% of `--surface`, **+4.6%** — perceptible, not loud, and it
  leaves `.glass-lift-row` as the louder focal state, which is the right order. Focus
  **lifts** rather than gaining a flat ring, per the house idiom.
  Two lessons worth keeping. **On a transparent surface, a `bg-*` hover must be measured
  against what the row actually sits on**, not against `--surface`'s neighbours in the token
  list. And **use a fraction of a token, not the next token along**: `--surface-2` looked
  like the obvious subtler pick (+4.9% in light) but the surface ramp **inverts between
  themes** — light is `bg < surface-2 < surface`, dark is `bg < surface < surface-2` — so it
  would read subtle in light and loud in dark. A percentage of `--surface` is a partial step
  toward whatever that theme's raised surface is, so it stays a whisper in both. (Relative-
  to-paper percentages are meaningless in dark, where the paper is near-black — compare
  absolute steps there, not ratios.)
- **The inbox wears the same row now.** A grooming guess had its own silhouette — a
  small-caps parent eyebrow, a third line for energy + estimate, `items-start`, 67px — so
  the inbox mixed 44px and 67px rows and was exactly as ragged as Today had been. A guess
  is still obvious, but through the thing that actually differs: it carries **Accept / ✕**.
  The suggested parent takes the area chip in its own hue (a proposal still reads as a
  proposal), the estimate takes the weight slot, and the energy read survives in the row's
  tooltip. *Uniformity is the rule, so it has to hold on every tab — not just the one you
  were looking at.*

Also fixed in the same pass: the **double hairline** under the list (every `TaskRow` had
`border-b` with no last-child suppression, and the done group added its own `border-t` 4px
below it), and the tab strip's discontinuous baseline. *Deliberately not done:* the type
scale. Readability at 10.5/9.5px is a real complaint and it deserves its own pass against
a running app, not a ride-along. *Status: standing — typechecked, built, driven in the dev
app at 240 / 360px rail widths and at 375px mobile with no horizontal overflow; verified in
the DOM that no row title resolves to `--signal` and that healthy rows resolve zero signal
items.*

**D-055 · 2026-07-29 · Creating a thing wears the same frame as owning it.** A project had
**three** create surfaces and a fourth appearance once it existed: `QuickCreate` (a bordered
form — eyebrow + instructional headline, a pill row per domain, a boxed name field with a
flat 3px focus ring, hardcoded px type), `NewProject` / `NewInitiative` (a "full moment"
with a borderless composer, dropdown chips and an auto-firing AI draft), a `more options…`
fork between them, and then `RecordModal` — a document with a Fraunces masthead on one 26px
spine. **The object changed typeface at birth**, and the fork silently discarded every
subtask already typed (it carried only domain / initiative / name across).

- **A different *layout* for creating is correct; a different *grammar* is not.** Create is
  one field and a commit; a record is accumulated state. Nobody good makes create a clone of
  the record — Linear's new-issue dialog isn't its issue view. But both must be the same
  object, drawn the same way, or committing hands you a stranger.
- **So the frame is now shared code, not a convention.** `record/recordFrame.tsx` owns
  `Sheet · Head · Body · Sec · RailSec · ReadyTicks` + the Escape/Tab/focus contract;
  `RecordModal` and the new `floors/CreateRecord.tsx` both import it. A convention that
  lives in two files has already drifted — this is the same reasoning as the planning
  kernel, applied to layout.
- **Commit should be visually inert.** Press Create and the sheet you're looking at becomes
  the record: name in the same place, tasks on the same spine, the draft rows already
  wearing the unchecked box they'll have a second later. Continuity across birth is the
  whole point, and it's what makes the create sheet worth building this way.
- **Create earns exactly three things the record doesn't.** (1) A footer with **one**
  commit — the record has none because `esc` / `✕` / the scrim all close it, so a "Done"
  button was the loudest thing on the sheet; here the commit *is* the surface. (2) One
  placement band, which now drives a **draft** through the same `sprintSpanFor` /
  `quarterEndISO` kernel (`onPlace`), so a tap here and a drop on On Deck place a thing
  identically (D-032 holds). (3) Readiness ticks you watch fill in as you type.
- **The AI scaffold survives, opt-in.** `NewProject` fired `scaffoldDraft` on a 1500ms
  debounce as you typed — a cold AI list at the front door. It's now a `✦ Draft the first
  steps` button, disabled until there's a name worth thinking about. The human drives;
  Nuvo enriches.
- **Only a placement the human *chose* puts the thing in motion.** An initiative still
  pre-fills quarter-end (a bet without a finish line is a wish), but a pre-filled default
  must not claim `in_progress` — that's tracked separately from the dates.
- **`nuvo-inline-input` now reaches the record's own composers.** A global
  `input:focus { box-shadow: 0 0 0 3px }` was painting the flat ring the design language
  forbids onto every borderless field on the spine — including `TaskList`'s, where the card
  around it already lifts. Fixing create meant either copying the violation or diverging,
  so it's fixed in both.

*Status: standing — typechecked, built, and driven in the dev app: both variants opened from
the rail's `＋ project` / `＋ initiative` and the `P` / `I` hotkeys, tasks composed with `⏎`
(duration token parsed off the title), a draft placed on Sprint 32 through the band, the
draft discarded on `esc` with nothing written, compared side-by-side against a live project
record, and verified at a sub-`lg` width where the rail stacks — zero overflow from the
sheet. Deliberately not created: a real row, so no test data landed in the account.*

**D-057 · 2026-07-30 · The marketing site speaks to the person's situation, not to a
segment — and a domain is called a "life" outside the app, "domain" inside, and nothing
else.**

**The rejected idea first, because it's the one that keeps coming back.** The proposal was
a rotating identity card in the hero: *"The todo app for Solopreneurs / Business Owners /
Renaissance / Overemployed."* Three reasons it dies:

1. **"Todo app" caps the claim at the ceiling this product exists to break.** The task
   minimalist is an *anti-persona* ([`personas.md`](./personas.md) §4 — "Things 3 is better
   at this and cheaper"), and the category carries a one-time-$50 price expectation against
   a $29/mo subscription. The whole pitch is altitude: a todo app can't tell you a project
   is behind.
2. **The four labels aren't one kind of thing**, so the rotation breaks. Solopreneur and
   business owner are *business structure* (and half of P1 is employed); Renaissance is
   aspiration; Overemployed is a **covert** subculture whose members do not want a public
   brand pillar. A rotating slot only works when the reader perceives interchangeable
   contents.
3. **P1 has no name for itself.** "Multi-domain operator" is a doc word nobody has typed
   into a search box. That absence isn't a gap to paper over with a borrowed label — it
   means **identity is the wrong axis**, and situation is the right one. People recognize
   their life faster than their label.

**What shipped instead.** `You live more than one life. One system should hold all of them.`
Beat one is recognition with no jargon and no label to accept; beat two is the promise.
*Hold*, deliberately not *keep up* — the itch is an **incomplete** system (a five-tool stack
that holds the paid work well and everything else badly), not a slow one, and keeping up is
table stakes every competitor already meets. "System" is insider vocabulary and that is
*correct here*: this buyer has an Akiflow + Notion + four-calendars stack and calls it "my
system" out loud. **`Your system should keep up` survives as the OG/social title**, where
the job is earning a click rather than making a claim — and where it was observed landing.

**The naming consequence, which is the load-bearing half.** "Lives" would have been the
**third** name for one concept: the site said *worlds*, the app says *domains*. That's
P11 — an overlapping name — and the collision was one line deep, since the subhead directly
under the hero read *"every world you run."* Resolved at **two** names, not three:

| Where | Word | Why |
|---|---|---|
| Marketing (nuvo.day) | **life / lives** | A cold reader has no word for themselves and doesn't know what a "domain" is. |
| The app, code, every doc | **domain** | Unchanged. No app surface says "life." |
| Anywhere | ~~world~~ | Retired. It was a marketing-only invention that was vaguer than both. |

Swept from `marketing/src` **including the identifiers** — `WorldsVisual` → `LivesVisual`,
`.worlds-*` → `.lives-*`, the row field `world` → `life` — because a stale identifier is
exactly how a retired word gets back into copy ([[nuvo-banned-vocabulary]]'s lesson, D-053).

*Status: standing — typechecked and driven in the running marketing dev server at 1440×900
and 375px; hero, the plane diagram, the domain-floor section, the author line and the
closing CTA all read in the new vocabulary, with no horizontal overflow at 375. Not changed:
`HOME_TITLE` / `HOME_DESC` in `routes.ts` (already said "life"), and the prerenderer, which
swaps `<title>`/description/canonical per route but leaves `og:*` at the homepage's values —
a pre-existing limitation, not a regression.*

### Tenancy

**D-024 · 2026-07-25 · Nuvo is a multi-tenant product.** Many independent operators, one
deployment, each account isolated by RLS on `user_id`. → The data model already supports
this; the *product* doesn't yet ([`overview.md`](./overview.md) §5, "Tenancy state").
Consequences we're accepting:

- **Defaults become product decisions.** The new-user trigger's four seeded domains
  (Work / Church / Trading / Family) stopped being a convenience and became a claim about
  the user's life. **Resolved in D-026** — signup now seeds none.
- **Timezone and working hours can't be assumed.** Rollover is scheduled against
  America/Los_Angeles; 480/990 working hours are one operator's day.
- **Signup stays open**, which reverses the "disable signups after your account exists"
  guidance in the root `readme.md` — that guidance now describes a *personal deployment*,
  not the product.
- **Cold start becomes load-bearing.** Principle 7 was always true; multi-tenancy makes it
  the difference between a product and a personal tool, because the builder's account is
  never empty and so day-one breakage is invisible to the only person testing.
- **Aggregate signals become available and necessary** ([`overview.md`](./overview.md) §6) —
  internal only, never surfaced to operators (Principles 4 and 9).

*Status: standing — the direction. Implementation is unbuilt; see
[`roadmap.md`](./roadmap.md).*

**D-029 · 2026-07-26 · Nuvo is a paid subscription** — 14-day no-card trial, then $29/mo
or $19/mo annual, per account (`supabase/functions/stripe-*`, migration 41,
`docs/billing-setup.md`). Everyone goes through the same trial/paywall, including the
builder — no founder override. → Multi-tenancy stops being a direction and becomes the
business model; **each account is a paying customer, so every Principle 16 default is now
a revenue-affecting bug, not a tidiness issue.** Signups must stay open (this reverses the
old personal-deployment guidance). Aggregate signals in [`overview.md`](./overview.md) §6
gain a real use: activation and second-week are now trial-conversion inputs.
*Status: standing — decided on master, recorded here after the fact.*

**D-025 · 2026-07-25 · Persona zero is evidence, not the definition.** The builder is a
verified instance of P1, cited as ⓞ; the archetype is what we design against.
→ Instance-level details are examples, never defaults (Principle 16). Claims marked ⓞ are
**unvalidated beyond N=1** and get tested against real operators two and three.
*Status: standing.*

**D-026 · 2026-07-25 · Signup seeds no domains; the account names its own.** *(Resolves
Q-06 → option B, "pick from kinds".)* `handle_new_user()` no longer inserts Work / Church /
Trading / Family; it seeds the settings row only (migration
`00000000000038_domain_seed.sql`). Zero domains is the client's signal to run the first-run
picker (`src/components/FirstRun.tsx`), which offers the **five domain kinds** from
[`personas.md`](./personas.md) §1 — work · community · discipline · people · stewardship —
each with examples and an editable name, plus "add your own".
→ Rejected: *start empty* (Principle 7 — the concept is too unusual to survive zero
examples, and a blank canvas is something we refuse elsewhere) and *blander defaults*
(Work / Personal / Health — the same mistake with worse names, and generic defaults are
precisely the ones nobody edits). → Consequence: the weakest moment in the product becomes
the moment that teaches what a domain is, and it teaches **by asking rather than
asserting**. Closes ledger O2, and part of O1 and O6.
*Status: standing. Migration written; **not yet applied to any project** — needs
`supabase db push`.*

**D-027 · 2026-07-25 · The register: convictions drive the product, vocabulary doesn't
gate it.** *(Resolves Q-08.)* Nuvo is built on Christian convictions about time,
responsibility, and doing work well — **and you don't have to share them to use it.**
Explicit language is out (*called · calling · what God has given you · ministry* as a
default); tangential language stays (*steward · faithful · vow · gain · discipline ·
presence · showing up*), because it carries the moral seriousness the product runs on and
is fully usable by anyone. **The excellence is the witness; the copy doesn't have to be.**
→ Applied: Domain is now *"where you've committed to show up."* Marketing lost "the
calling", "called to be faithful", and Church-as-a-default-tile. The `faithfulness()` code
identifier stays (D-007 precedent — documented drift, not a rename).
→ The test for any future copy: *would a reader who shares none of these convictions still
find this the most precise word, or would they feel addressed as an outsider?*
*Status: standing — full rule in [`brandscript.md`](./brandscript.md) §10.*

**D-028 · 2026-07-25 · The first-value moment is "capture three things and watch them land
on a real calendar."** *(Resolves Q-09.)* → Onboarding is designed backward from that
moment; anything that delays it is cut. It's also the honest one — it demonstrates the
capture→calendar path that no competitor's vertical reaches.
*Status: standing — nothing built against it yet.*

**D-030 · 2026-07-26 · The phone gets the planner decks, as decks — not as lists.**
*(Partially resolves Q-01: the strategic altitudes are on mobile, and they now* edit *.)*
The Projects and Initiatives tabs were read-only rankings; they are now the same surface
the desktop runs, **rotated into a swipe**: page one is the pool, then one page per sprint
(projects) or quarter (initiatives). Press-and-hold a card and drop it on the column strip
to time-box it — the desktop drag, on a thumb — with a tap path through the record for
every move, so nothing is drag-only (mobile golden rule #4). Editing is **sprint-centric**:
a project's record now opens on a scale of the next four sprints with its span lit across
them, not two date fields; a bet's opens on quarters with its runway counted in sprints.
Both surfaces and the desktop deck write placement through one function
(`sprintSpanFor`), so the same drop lands the same way anywhere.
→ Consequence: the pool is named **"Needs a sprint"** at the project altitude on both
shells (it read "Needs a week" on desktop while the columns said "Sprint 31" — an
overlapping name, Principle 11). → Rejected: *vertical sprint sections* (loses the time
axis, and the phone stops being the same surface) and *keeping the demand-ranked list*
(it answered Q1/Q2 but could not make the call the deck exists to make). → Watch: the
long-press threshold (260 ms) and whether one-handed reach to the strip holds up for real
thumbs. *Status: standing — built and driven at 375px in a render harness; **not yet
driven in a real account on a real phone**.*

**D-031 · 2026-07-26 · Plan the week is a phone act too — and the agent plans from the
same slate the app does.** *(Further narrows Q-01: the phone now runs the weekly ritual;
grooming — shaping a single project — is still the open half.)*
Two halves of one problem. **(a)** Asking Nuvo to "help me plan this week" produced a read
that never mentioned the projects already committed to the week — it said *"no week
priorities set yet"* while the deck held several. The cause was a model mismatch, not a
prompt gap: the app derives the week's priorities from each project's On Deck span
(`weekPushes`), while the agent could only see the sprint's `big_rocks` jsonb — which is
just the per-week **verdict** and is usually empty. The agent's context now derives the
same slate (`weekSlate`, plus `needsASprint` / `nextWeekSlate` and each slate project's
open tasks), and the priority tools move the **project**: `create_priority` with a
project_id writes its Mon–Fri span (the same write as dropping its card on this week's
column), `delete_priority` clears it, `complete_priority` can record a verdict for a slate
project that has no stored record yet. A priority written with no project is now reported
back as what it is — a note that appears on no planning surface. *Tension with D-004
(priorities bind along a crystallization line and may stay pure intention): the model still
allows an unbound priority, but every built week surface — the Priorities editor, the phone's
slate, the week's plan card — renders the derived slate, so an unbound one is invisible in
practice. The agent now says so instead of writing one silently. Where that lands for good is
[`priorities-and-projects.md`](../priorities-and-projects.md), flagged there, not decided
here.* **→ Decided 2026-07-30 in D-060: it narrows. A priority is a project.** The Week's
Plan floor — the last surface still reading `big_rocks` as a list — now derives from
`weekPushes` like everything else, and the free-text priority box is gone. **(b)** The desktop had a
weekly ritual and the phone had none, so the phone's only route into the week was the chat.
`src/components/mobile/MobilePlanWeek.tsx` runs the same act in three thumb-sized steps —
**Slate → Pull → Shape** — entered from a card at the top of the Week segment.
→ Consequence: the composer is now shared. Everything that decides *what* the week is (the
pull, standing-slot routing, project-slot clustering, `composeWeek`, the commit) moved out
of `SundayRitual` into **`useWeekDraft`**; each shell owns only its layout and gestures. Two
surfaces computing their own week would have been two answers to "what is my week" — the
exact drift (a) was caused by. → Also fixed on the way: dropping a project-slot block
removed nothing (the block id isn't a task id), and a fresh install read UI zoom as
`Number(null)` → clamped to **0.8**, rendering the whole app at 80% on any new device.
→ Rejected: a phone port of the week *grid* (a seven-column time grid can't be tapped at
375px; the day-by-day list is the same information at thumb scale) and teaching the agent to
write `big_rocks` more cleverly (it would still be writing to a surface nobody reads).
*Status: standing — typechecks, builds, and driven at 375px in a render harness
(`?planweek`); **not yet driven in a real account**, so W1/W2 stay scored as they were.*

**D-032 · 2026-07-26 · Planning rules have exactly one implementation, and a test that fails
when a second appears.** The app and the agent run in different runtimes over the same data,
and every rule we wrote twice drifted: the agent read `big_rocks` while the UI derived the
slate from spans (D-031), and `planningWeekStart` shifted Saturday to next Monday in the app
but to *this* Monday on the server — so on Saturdays the two planned **different weeks**. None
of it failed a typecheck, a build, or a review; both surfaces just answered confidently and
differently. → The week's rules now live in a dependency-free kernel
(`supabase/functions/_shared/planningRules.ts`) imported by both; writes share the **act** as a
returned *patch* (`bringIntoWeekPatch` / `takeOffWeekPatch`) that each runtime applies with its
own client, so a tap and a chat message place a project identically;
`tests/planning-kernel.test.ts` holds it three ways — agreement (client derivation vs the
agent's, over one fixture set in both shapes), behavior (the weekend rule, shipped-inside-the-week,
the Sunday-boundary leak), and a **drift guard** that scans the tree and fails if any file
outside the kernel defines a rule it owns. CI runs it on every push
(`.github/workflows/checks.yml` — the first non-release workflow; ~1 min, releases stay manual).
→ The kernel lives under `supabase/functions/_shared/` because the edge bundler only guarantees
that path, not because it is server code. → Rejected: *Postgres RPCs as the one implementation*
(genuinely single-sourced, but it moves planning logic into migrations and away from the pure
functions the UI needs synchronously — revisit if a third client appears) and *generating the
server copy from the client* (a copy with a checksum is still a copy). → **Known gap, named
rather than hidden:** `_shared/nlp.ts` is still a reduced re-implementation of `src/lib/nlp.ts`,
so the same capture parses differently in the two paths; and the composer (`composeWeek`, the
pull, calibration) is client-only, so the agent can propose a week's shape but never computes
the same one. Both are listed in [`planning-kernel.md`](../planning-kernel.md) §5.
*Status: standing — 25 conformance tests green; each guard verified by deliberately
reintroducing the drift and watching it fail.*

**D-033 · 2026-07-26 · Task duration is a preset sitting, never a free-text 20m stamp.**
Getting projects in (GroomWall, QuickCreate, `addTask`) was defaulting every step to
**20 minutes** — fiction that wrecks W1 (can I carry this week?). Duration now uses one
shared preset list (`DURATION_PRESETS`: 15 · 30 · 45 · 60 · 90 · 120 · 180 · 240) as a
dropdown chip wherever a sitting is sized; project-backed steps default to **45**
(matches `MIN_PROJECT_BLOCK`); loose/quick stays **30**. AI still *proposes* durations
on scaffold / New Project / plan-week tools (Principle 3 — human promotes); the human
edits via the same presets on the proposal and on Plan-the-week Pull (desktop + phone).
→ Closes the "duration accuracy is a grooming property" gap named in
[`priorities-and-projects.md`](../priorities-and-projects.md). → Rejected: free-text
minute fields (thumb-hostile, invites nonsense) and gating the week until every task is
groomed (Principle 7 — useful on day one). *Status: standing.*

**D-034 · 2026-07-26 · Plan the week is named after what it holds, not after our
mechanics — and both shells run the same four steps.** *(Supersedes the step names in
D-031; the shared-composer half of D-031 stands unchanged.)*

The flow spoke three vocabularies for one act: the phone stepped **Slate → Pull →
Shape**, the desktop said **"Slot the projects" → "Slot the work"** and railed its
sources as *Carrying forward · The projects · Clear the inbox*. Every one of those
verbs was ours, not the operator's — "slate", "pull" and "shape" appear nowhere else in
the product, so the flow's own navigation taught a first-time reader nothing about what
they were being asked to decide. Said out loud, the act is plain: **you're deciding on
projects, on the stuff that didn't get done, and on new captures — then when it all
happens.** → The steps are now **Projects · Leftovers · Inbox → The week**, identical on
both shells, each opening with the question it answers rather than a verb. Code names
(`suggestPull`, `PullSuggestion`, `weekSlate`, the `loose` lane key) are untouched —
documented drift, per D-007.

**Leftovers, chosen over "Loose ends", with the honesty moved into the question.** The
lane also holds work that's *due* this week and one small task per quiet domain
(`suggestPull` sources 4 and 5), neither of which is literally a leftover. Operator's
call; the mitigation is that the step asks **"What didn't get done, and what's due?"**
and labels its two groups *Carried over* and *Due, or going quiet*. Also avoids a
collision: "Loose ends" is already the name of an unrelated line on `WeekPanel`
(Principle 11).

**The funnel is drawn, not implied.** `WeekIntakeBar` (over `src/lib/intake.ts`) is one
component on both shells: the four steps as lanes with live counts, over a single
capacity track — the immovable calendar, then each source stacked on it, against
Calibration's proven pace, with the room left in `--slot` and any overrun in `--signal`.
Nuvo already *had* a funnel (inbox → backlog → Week → Day) and the weekly plan is its
gate; this just shows it. → **W1** ("can I carry this week?") is now answered *while*
you decide instead of only at the commit bar, which is where it was useless. `laneOf`
is the single lane rule — carried beats project attachment, because a slipped task is a
leftover to re-time, not a fresh push, and burying it under its project is how
carry-forward stopped being a decision.

**Four steps, but deliberately not a wizard.** The desktop's five *gated* steps were
removed once before and must not come back: every lane here is clickable at any time
(including backwards from the grid), the week is fully composed on open, and the
capacity track carries the live read on every step. That last part is what pays for
splitting the sources off the grid — you no longer need them side by side to see the
consequence of keeping something.

**Then cut the prose out of it.** A first pass named the steps well and then explained
each one in two or three sentences — instructions you learn once and re-read fifty-one
times a year. Removed: every "tap to drop anything…", "Nuvo can group like with like…",
"it rolled forward with no time yet…" and the desktop's step-of-four eyebrows (the
intake bar already says where you are). What replaced them, in order of preference:
**nothing** (an empty day strip doesn't need the word "open"; a filled readiness dot
doesn't need "ready to schedule"), then a **shape** (the phone's per-day strip draws the
working window with immovable time in `--line-strong` and placed blocks in their domain
color — the answer to "how full is Tuesday?" arrives before you read a time), then a
**glyph** (`PullKind` on `PullSuggestion` + `workBadge` turn "slipped 10× — give it a new
time" into `↻10`, with the sentence surviving as the row's `title`), then a **number**.
The capacity track animates its segments, so keeping or dropping a task *shows* what it
costs rather than saying so. The composer's per-block reasoning moved to `title` on the
phone: you want it when something looks wrong, which is not most weeks.

**Strains Principle 10** (don't add a name without paying for it): "Leftovers" is one
new user-facing name, paid for by retiring five (*Slate*, *Pull*, *Shape*, *Slot the
projects*, *Slot the work*) and by being a step rather than a pool.
→ Also fixed on the way: the `?planweek` harness crashed on open (its rows called
`useVertical` outside a provider), so the step components are now fully prop-driven;
and the phone's "group carried work into blocks" action was a 14px tap target.
→ Left open: the ceremony's *doc* name is still **Sunday** while every surface says
**Plan the week**. Flagged in [`glossary.md`](./glossary.md), not decided here.
*Status: standing — typechecks, builds, and driven at 375px and desktop density in the
`?planweek` harness; **not yet driven in a real account** (no credentials in the build
environment), so W1/W2 stay scored as they were.*

**D-035 · 2026-07-26 · Plan the week is one screen: the sources on the left, the week
on the right, always.** *(Supersedes D-034's four **pages**; D-034's step **names**,
its lane rule and its one-composer half all stand.)*

D-034's four steps were the right nouns in the wrong shape. Driven in a real account
for the first time, the flaw was structural, not cosmetic: you spent three pages
keeping work and only learned on page four that the week had no room for it. The
observed run — 5 projects on the slate, 12 pieces of their work kept — ended at
`4 scheduled · 5 with no time yet · 52 immovable`, and every one of the five that
couldn't be placed was a *project*, each reading "the week is full — slack protected."
**A planner that reveals the cost of a decision one screen after you make it is asking
you to decide blind.** → The three sources now take turns in a planner rail while the
week grid holds the right half of the screen permanently. Every keep or drop re-shapes
the grid beside your cursor. This is also the grammar the Schedule and both decks
already use (pool left → grid of time right, `design-language.md`), which the four-page
version had quietly broken.

**The phone can't hold two panes, so it holds the same fact.** `CapacityMeter` rides
under the step rail on every step and reports both what the week is being asked to
carry *and* how much of it found no room — the "5 couldn't fit" arrives while you can
still act on it. The phone keeps its fourth step (the day-by-day read); the desktop
does not need one.

**One arithmetic, one place.** The header said `19.2h of ~26.7h` while the commit bar
said `11.8h planned vs your ~23.3h/wk pace` — two loads and two budgets for one week,
on one screen. The header counted everything kept (the Week is the gate — Principle 2,
so unplaced work is still weight); the footer counted only what found a slot, against
the raw pace instead of the compose budget. The kept-work reading is the honest one and
is now the only one: `CapacityMeter` owns it, over the grid it measures, and the commit
bar carries the goal line and the click.

**Why the old bar "didn't look right", precisely.** Three compounding misreads, all
fixed: a capacity track mounted directly beneath four numbered steps reads as *step
progress*; it spanned the full width while the steps spanned half, so it belonged to
nothing; and its largest segment — time already on the calendar, at 20% ink — read as
*unfilled*, so the meter looked half-broken. It now sits over its subject, is labelled
("This week asks"), carries a legend that holds the hours rather than restating a key,
draws the pace mark always instead of only when you're past it, and paints "already
set" at 34% ink so a full week looks full.

**And the projects step lost two thirds of itself.** It was answering three questions
at three cadences: how did last week go (a **Review** question), which initiatives lead
this quarter (a **Summit** question), and what moves this week. Both strangers are gone
from the flow — nothing was moved to a new home, they already have one. What's left is
one row per project (domain dot · name · what it's asking of the week) with its work
folded underneath, opened only when you want to argue with what came along. Readiness
is now a **silence**: "ready to slot" printed on all five rows was five identical words
carrying no information, so only a *gap* speaks.

**Strains Principle 8** — the screen now shows a pool and a calendar at once, which
looks like two questions. It isn't: the question is "can I carry this week," and the
grid is the answer half. The mitigation is that the grid is never editable *as* a
source — you keep and drop in the rail, and the grid only reports.
→ Left open: the desktop's project rows expand one at a time; the phone still expands
every project's work inline (it has no hover and more vertical room). Fine for now,
worth revisiting if the phone step gets long.
*Status: standing — typechecked, `npm test` green, and **driven in a real account**:
switching lanes, and dropping one leftover moved the week 19.2h → 17.7h and
"5 couldn't fit" → 4, live. Verified at 375px (no horizontal overflow) and at 1440px.*

**D-036 · 2026-07-26 · Plan the week is a walk: one primary button that steps you
through the sources, and a week that reveals itself one source at a time.**
*(Extends D-035, same day, after driving it.)*

D-035 put the week beside the decision. Driving it showed the next thing: with the
whole week drawn from the first screen, the Projects step was *still* asking you to
judge your projects against a grid already crowded with leftovers and captures. So
the grid now reveals by source — projects land in an otherwise empty week, then
leftovers fill in around them, then the inbox — and **it accumulates, never resets**
(`REVEALED_BY_LANE`, `src/lib/intake.ts`, shared by both shells). The composer still
solves the *whole* week, so a block never jumps once you've seen it; only what's
drawn changes.

**Revealing is not hiding.** Sources you haven't reached ghost on the capacity meter
at their real width, and the hours read at the top ("19.2h of your ~26.7h pace")
stays honest from the first screen. You can always see what's still coming
(Principle 6). Arriving blocks animate down out of their start time, staggered
(`.block-in`), because "where did that go?" is a question motion answers better than
copy — information, not decoration (Principle 9).

**One primary button, and it moves you forward:** *Leftovers → · Inbox → · Commit
the week →*. A permanent "Commit the week" invited you to commit a week you'd seen a
third of, and left the forward move as a grey text link in the rail — the least
important-looking control doing the most important job. The source switch still
jumps anywhere at any time: **a walk, not a wizard.** A step-progress hairline sits
on the footer's top edge, which it can now do *precisely because* capacity moved
over the grid under its own heading — two bars, two meanings, neither able to be
mistaken for the other. That confusion is what made the old header read as broken
(D-035).

**A sitting opens.** A block that says "· 5 tasks" and nothing else is the one
moment you most want to look inside, so a click (a press that didn't move — drag is
untouched) opens what's in it. **And grouping is one act in both lanes** — carried
work was already grouped in the week it slipped out of, so re-grouping it is the
natural move, not a special case. Leftovers used to group *silently*: you pressed
it, blocks appeared somewhere, and the lane never said what it had done. Both lanes
now share `GroupButton` + `GroupedRuns`.

**Cut: the week's one-line goal.** A text box asking for a summary of decisions the
whole screen already shows, at the moment you'd finished making them. The sprint's
existing goal rides through `commit()` untouched, so nothing is lost — it just isn't
asked for. The ceremony moved to where there's actually a moment: the arrival, whose
domain bands now grow into place.

→ **Bug found and fixed on the way (pre-existing, user-visible):** the draft seeded
`kept` **once**, latching on the first non-empty pull. `useVertical` streams, so a
slow load seeded from a *partial* pull (two loose ends), latched, and never took in
the twelve pieces of project work that arrived a render later — you'd open Plan the
week to a slate with nothing kept and an empty week. Seeding is now **additive** over
an `offered` set, which is immune to arrival order; a piece you dropped is in
`offered` and never comes back on its own.
*Status: standing — typechecked, `npm test` green, driven in a real account: the
three-step walk verified end to end (33% → 67% → 100%, button `Leftovers →` →
`Inbox →` → `Commit the week →`), reveal accumulating 5 → 9 blocks, a project slot's
5 subtasks opening on click while drag still moves the block, and 375px clean.*

**D-037 · 2026-07-26 · Plan the week has one column that owns the walk, and it
starts from the empty week.** *(Extends D-035/D-036, same day, after driving them.)*

Three separate pieces of chrome were all trying to orient you at once: a step
switcher top-left, a capacity meter across the top at full width, and a walk bar
along the bottom with its own progress line. The operator's read of it was exact —
**the step row looked like tabs** (parallel, equal-weight, always-available: "pick
a view", not "you are on a journey"), **the button was diagonally opposite the
thing that said where you were**, and **the capacity bar, being the biggest element
on screen, read as the primary cue** when it is a reference.

The hierarchy was inverted. What the operator needs here, in order: *what am I
deciding* → *what is it doing to my week* → *where am I and how do I move on* →
*can I carry it* (a glance). So:

- **The rail owns the walk, top to bottom:** stepper → question → pool → the one
  primary button, in a single column. The act now sits directly under the pool it
  acts on.
- **The tab row became a connected stepper** — numbered stations joined by a rule,
  past ones checked. Every station is still one click away (a walk, not a wizard),
  but jumping now reads as the exception rather than the invitation.
- **The capacity meter moved below the grid it measures**, in a `compact` variant.
  It is a footnote to the week, not a headline over it.
- **The bottom bar is gone.** One primary control, one place.
- **The button names the act, not the destination:** *Add your projects · Add
  what's left over · Add the inbox · Commit the week*. "Projects →" said where
  you'd land and nothing about what pressing it does; each press pours one more
  source into the week, and the grid animating is that sentence finishing.

**Step 1 is now the week as it already stands** (`open`) — the immovable calendar
and the room between it, drawn as `--slot` bands with their hours. The plan used to
open with project blocks already scattered across the grid: new information
arriving before you had any frame to read it against. Now you see the empty week
first and every later step is a visible *change* to a picture you already
understand. It also does the thing that actually changes the answer: **a meeting
you aren't going to attend isn't capacity**, so you can set one aside in place. That
writes the existing `hidden_events` setting every availability path in the app
already reads — one rule, not a plan-only fiction.

**Grouping is automatic.** Pressing a button to get a proposal was busywork; the
pull, the standing-slot routing and the compose already run on open. Once it *has*
grouped, the call-to-action demotes to a quiet "↻ group again" — a filled button
offering to "Group 10 into blocks" above six blocks it just made is the screen
arguing with itself. Principle 3 is untouched: these are proposals in a quiet pool,
and nothing reaches the calendar until Commit.

→ Also: **the step lives in nav history** (`flowStep`), so browser/mouse
back-forward walks the plan instead of dropping out of it; the sitting popover
closes on any press outside it; and calendars hidden in Settings no longer appear
in the reclaim list (a 39-event week was listing 89 rows).

→ **Then the list went too.** Step 1 briefly listed all 46 of the week's
commitments in the rail so you could set one aside — the calendar restated as a
table: the same information, worse, and overwhelming enough to bury the one number
that matters. The grid already shows every meeting in its own shape and place, so
the act moved *there*: click a meeting on the week and its time turns into open
time under your cursor. A set-aside commitment stays on the grid as a faint
struck-through ghost inside the span it just opened — which is both the undo and
the explanation of why that span is free. The rail keeps two sentences: the hours
open, and how to change them.
→ **Left open — a real divergence:** the phone has no `open` step. Five stations
don't fit a 375px stepper, and its "The week" step is its own after-view. The
phone's meter and button voice now match; the before-state doesn't. Worth closing
when the phone's step rail is next touched.
*Status: standing — typechecked, `npm test` green, built, and driven in a real
account: the four-step walk verified end to end with the stepper checking off
behind you, back/forward walking steps 4→3→2→3, blur-dismiss on the sitting
popover, and 375px clean.*

**D-038 · 2026-07-27 · "No room this week" was two different problems under one
false heading — and the proven-pace ceiling is a report, not a rule.**

Driven with a real week: the plan said **8 things couldn't fit** while Thursday
morning sat visibly, completely open. Both statements were true and the screen was
still lying, because `composeWeek` has two entirely different reasons to leave work
unplaced and was reporting them under one heading:

| cause | what it means | when it fires |
|---|---|---|
| **pace** | the week fits your calendar fine; it's past what your history says you finish | *before* a slot is even looked for |
| **full** | there is genuinely nowhere to put it | after every day is tried |

Nearly everything in that list was `pace`. So `ComposeResult.unplaced` now carries
a **`kind`**, and the report is split: *"Held back to protect your pace"* (with the
plain sentence — the week has open time, this is past what you've been finishing)
and *"No open time left"*. Only the second one is `--signal`.

**And the ceiling lifted.** Nuvo reports; you decide (Principle 4). Silently
refusing to plan a week the operator can see is possible is the app overruling the
human, which is exactly what the doctrine forbids — so the pace group carries
**"there's room — place them anyway →"**, which recomposes with no budget. The cost
stays on screen the whole time: the meter keeps drawing how far past pace the week
runs, in `--signal`. (Verified: 9 scheduled · 8 held back → 17 scheduled, 5.4h past
pace, still shown.) *Calibration still owns the default — this is an override you
take deliberately, not a setting that quietly stays off.*

**Blocks say what kind of thing they are.** A "▸" and a "· 3 tasks" asked you to
learn a glyph before you could tell a project's sitting from a grouped run or an
ordinary task. Each placed container now wears its kind as an eyebrow in its own
domain colour — **PROJECT · 3 TASKS**, **GROUPED · 2 CAPTURES** — and a single task
under a project still gets the project's name, which is the useful thing there.
Blocks under ~34px stay quiet rather than truncating a label.

→ Also fixed: "X h of that you took back" summed whole set-aside events, so it
could exceed the total open hours it claimed to be a share of. A 6am meeting you
set aside gives back nothing you were ever going to plan into — it now counts only
the overlap with your working window, the same way open time does.
*Status: standing — typechecked, `npm test` green, built, and driven in a real
account.*

**D-039 · 2026-07-27 · A project that doesn't fit the week gets a remedy, not a
footnote — and it spans, it doesn't fork.**

Projects and initiatives are the things that move the needle, so *"Stampede v3 —
the week is full"* sitting in a list under the grid is the app leaving you stuck
on the one item that mattered most. Closes **W3** ("what should I drop, and what
breaks if I do?" — previously ○). Two remedies, offered **on the Projects step
while you're still choosing**, on the row itself:

- **Give it another week** — when some of it fits. The project's On Deck span
  widens by one week: this week takes what fits, the rest continues next week.
- **Move it to next week** — when none of it fits. The whole span shifts out,
  keeping how long it runs. Not dropped, not half-done: deliberately later.

**Rejected: minting a "Part 2" project.** It was the proposal on the table and
it's the wrong object. A second project with a near-identical name is an
overlapping name (Principle 11) with no outcome of its own, and it splits the
thing that makes projects worth having — one pace number, one ship, one line in
the Review — across two rows forever. **On Deck already models a project running
across weeks**; the honest answer is to use the span, and let the *sittings*
carry the part numbers (`PROJECT · PART 1 OF 2`) since a sitting is exactly the
thing there are two of.

Both remedies are **kernel patches** — `spanAnotherWeekPatch` /
`pushToNextWeekPatch` in `planningRules.ts` — so they're the same act as dragging
the project's card on On Deck, and the deck and the plan cannot disagree about
where a project lives. They're proposals with an explicit press (Principle 3);
nothing moves on its own.

→ The report under the grid no longer just names the problem: when project work
is in "No open time left" it points at the step that can resolve it.

→ **Extended 2026-07-30 (D-060): the remedies are no longer Sunday-only.** They sit on each
row of the Week's Plan mid-week too, where a week actually stops being true, sharing one
`RemedyPanel` so the wording can't drift. **W3 re-scored ✅** in the ledger, which this entry
claimed but never carried through.

*Status: standing — typechecked, 29 tests green (4 new for the span math, which is
verified in isolation rather than by mutating a real account's project dates),
built, and driven in a real account: "Only 1 of 5 pieces fit this week" with both
acts on the row.*

**D-040 · 2026-07-27 · The calendar is the constraint. The proven pace is
commentary, and a project's work is decided in one place.** *(Removes the ceiling
D-038 made lift-able; reverses the lane precedence in D-034.)*

**The pace ceiling is gone as a gate.** `composeWeek` was given
`provenPace − alreadyBlocked` as a hard budget, so it refused work once the week
passed a number the operator had **never set, never seen derived, and could not
find on any surface** — it appeared only as *"past the ~12h/wk you've actually
been finishing"* beside a visibly empty Thursday. Asked where the figure came
from, the honest answer was "a 4-week average of your completed tasks, times 1.15,
minus what's already scheduled", and the honest follow-up was: *the calendar
should be the indicator of how much time I have.* That's right. A silent refusal
is the app deciding (Principle 4), and it was deciding with a hidden model against
plain visible evidence. → Work is placed into the open time that actually exists.
**Calibration keeps its real job:** `CapacityMeter` says *"25.9h · 5.6h past your
usual 20.3h"* in `--signal` while you decide — A4 ("am I lying to myself about
this week?") answered, in words, without enforcement. The number now carries a
tooltip saying where it comes from and that nothing is refused for exceeding it.
→ Consequence: "No open time left" is now true whenever it appears; on the account
this was driven in, unplaced work went **9 → 1**, and the inbox finally found time.

**Project attachment now beats carried.** D-034 put a slipped task in Leftovers
even when it belonged to a project, reasoning it's "a leftover to re-time, not a
fresh push". Driving it showed the cost: `clusterWeek` groups a project's sittings
by `project_id` *regardless of lane*, so carried project work was already **placed
on the calendar under its project** while still being listed under Leftovers as an
undecided leftover — the same task asked about twice, the second time after it had
visibly been settled. It also made the Projects step undercount (a project showing
"3/3" that really had five pieces in the week). → `laneOf` is now inbox → project →
loose. Carry-forward doesn't go quiet: the piece keeps its `↻N` badge and wears it
under the project it belongs to, which is the altitude the decision is made at.
`themeCarried` now skips project work, or grouping would pull it back out of the
sitting it belongs to.

**A block says what it is at every size.** The kind eyebrow was suppressed under
34px, so every 45-minute sitting — most of them — lost its designation. A block
now sheds the *least recoverable thing last*: the designation survives longest,
the title next, and the time goes first, because the grid axis already says when.
Under 30px the designation moves inline before the title. (A floating label
outside the block was considered and rejected: it collides with whatever sits
above it in a dense column, and breaks under drag.)
*Status: standing — typechecked, 29 tests green, built, and driven in a real
account.*

**D-041 · 2026-07-27 · Show it; don't narrate it. Plan the week prefers a picture,
a glyph, and one name per thing.**

Held against a real week, the flow was still asking to be *read*. Four cuts, one
rule: **if the answer is visual, draw it.**

- **Step 1's rail is a picture.** Two sentences of prose plus a three-line
  instruction, to answer a question that is entirely visual — *here's your free
  time, does that look right?* Replaced with five bars, one per working day,
  committed against open, plus the hours and a single glyph line for the gesture.
- **Meetings are solid; open time is empty.** They sat at 5–9% ink with a 9%
  `--slot` wash beside them — the same weight, so the week was unreadable *before
  anything of yours was on it*. A meeting is a fact you arrived with, so it's drawn
  like one (16% ink, a real edge). Open time is the **absence** of one, so it has
  **no fill at all** — one `--slot` bracket and its size. Any fill makes absence
  compete with presence.
- **The week is named once.** "Week of Jul 27" appeared in the header, the rail's
  eyebrow *and* the rail's hero — three labels for one date. The hero keeps it.
- **Glyphs over instructions.** Boundaries said "click to adjust"; it now shows a
  `▾`. The grid's legend row ("✦ placed for you · immovable · drag to move · hover
  to drop") is gone entirely — every block now names its own kind, so the key was
  restating what the blocks already say.

**And one name per thing:** "Grouped" was a fourth vocabulary for a **Slot** (the
glossary's word for a container of time on the grid that holds child tasks).
Renamed throughout; loose work says `TASK`, so `PROJECT · 3 TASKS`, `SLOT · 2
CAPTURES` and `TASK` read as one language.
→ Fixed on the way: two eyebrow renderers had drifted apart, so blocks between 30
and 34px showed neither the eyebrow nor the inline label — the designation
vanished at exactly the size most 45-minute sittings land on.
*Status: standing — typechecked, 29 tests green, built, driven in a real account.*

**D-042 · 2026-07-27 · Lanes are arithmetic; steps are the walk. Leftovers and
Inbox become one step, "Carried", and are slotted as one pool.**
*(Supersedes the four-step shape in D-034/D-037 and the name "Leftovers".)*

The two steps were one decision wearing two hats. **A carried task *was* an inbox
capture once** — the difference is provenance, not kind — and at slotting time
they're identical: small loose things that need a home. Because each step themed
its *own* pool, a "Frontier" leftover and a "Frontier" capture came back as **two
different slots**: the AI never saw them together and had no way to know they
belonged in one sitting.

→ One step (**The rest** — *"What else is the week carrying?"*), one pool, **one**
slotting pass (`slotLooseWork`). Provenance still shows, as sections *inside* the
decision — *Carried over · Due, or going quiet · New captures* — rather than as
two stops on the walk. The plan is now three steps: **Open time · Projects · The
rest.**

**Named by exclusion, after two failures.** "Leftovers" and then "Carried" were
both tried and both rejected for the same reason: each describes *one* of the four
things in the bucket and is plainly false of the others — a capture that arrived
this morning is neither left over nor carried. **A category named for its members
will always be wrong about most of them**, so this one is named for what it isn't.

**The lane/step split is the load-bearing idea.** They used to be the same list,
which is what forced the false separation. The capacity meter keeps three lanes
(projects · carried · new) because *where the week's weight came from* is worth
seeing; the walk has one step for two of them. `STEP_LANES` maps between them.

**"Leftovers" is retired** (operator's call — it was only ever true of the first
of the four things in the bucket). "Carrying" is honest for all four: you carry
what slipped, what's due, what's gone quiet, *and* what came in.
→ **Fixed alongside: the flow could not be closed.** `closeFlow` assumed
`flowStep` counted the history entries a flow had pushed — true for a gated wizard
you walk one step at a time, false the moment a flow lets you *jump* between steps
(clicking step 3 from step 1 is one push but sets `flowStep` to 2, so closing
tried to unwind three entries, sailed past the app, and left the flow open with no
way out). It now remembers the stack index the flow opened at; the step index
isn't a count of anything.
*Status: standing — typechecked, 32 tests green, built, and driven in a real
account: 9 slots from one pass, Clearstream no longer split across two, and Esc
verified to close from a jumped-to last step.*

**D-043 · 2026-07-27 · The calendar leads on step 1 and recedes after — and a
button completes the step you're on, not the next one.**

**Emphasis follows the subject.** Meetings were drawn at one weight on every
step, which is wrong at both ends: on step 1 the calendar *is* the subject — the
whole act is saying which of these you're actually going to — and everywhere
after, your work is the subject and the calendar is context. So step 1 draws them
at full strength (24% ink, a real edge, ink text, a lift on hover, `.ev-toggle`)
and every later step fades them to 7%. **And the toggle state is a mark, not an
inference:** `✓` counts against your week, a dashed empty box + *open* means set
aside. A strikethrough was asking you to read the *absence* of something.

**The CTA completes the current step.** It said *"Add your projects"* on the
open-time step — naming what the *next screen* does. Standing on step 1 you
aren't adding projects; you're agreeing this is the room the week really has, and
a button that narrates somewhere else gives you nothing to decide against. Now:
*"That's my open time" · "That's what I'm moving" · "Commit the week"*, with the
destination as a quiet line beneath (`next · Projects`) — a **name**, not a step
number, because the stepper already owns the counting.
*Status: standing — typechecked, 32 tests green, built, driven in a real account.*

**D-044 · 2026-07-28 · The mobile Calendar gets a Day lens — proportional time
beside the list, never instead of it.** *(The D-031 rejection stands and is
narrower than it reads: what was rejected was the seven-column **week** grid,
which can't be tapped at 375px. One column of one day is exactly what a phone
holds — and it was the one projection the phone lacked: the desktop Schedule
renders time as space; the phone had flattened it to text.)*

The operator's ask, verbatim: the list is good, *but blocks of time show how
long each event is instantly.* Duration-as-area is read preattentively;
duration-as-text is arithmetic. The two lenses answer differently — **List**
answers *"what's coming, and when am I free"* across two weeks; **Day** answers
*"what is this day's shape"* — so neither replaces the other:

- **They coexist behind the calendar view-pill** (List | Day) in the drill-in
  header; the month grid stays home. A month *tap* selects the day (D-121);
  an upward flick — not the first tap — opens whichever lens you used last.
  A lens, not a place — the bottom bar is untouched (Principle 10).
- **One computation, two projections.** Both render `buildDayPlan` (now
  `dayPlan.ts`), so the Day lens's `--slot` brackets are the *same* gaps the
  list prints as Free chips, sized (`readDay`), and the header readout is one
  shared `dayReadout` — the lenses cannot disagree about a day.
- **Traversal is the planner grammar** (design-language, planner rule 6 — the
  horizontal axis pages through time): swipe left/right walks a day, the date
  strip jumps anywhere (and holds still within a week), a pinned **Today**
  chip returns. Vertical scroll is deliberately *kept* across swipes so days
  compare at the same hour. Switching List → Day hands over the day you were
  scrolled to, not the anchor.
- **Open time is drawn, not narrated** (D-041): no fill, one `--slot` bracket
  and its size. Now is the `--signal` line. Blocks speak the list's vocabulary
  at scale — accent = yours, neutral = events, `▸` + edge = project-backed,
  struck = done. 30 min = 44px, so an ordinary block IS a tap target.

→ Rejected: *replacing the list* (it answers a question the grid can't at a
glance, and the two-lens pairing is the proven shape everywhere else); *a
third navigation destination* (Principle 10 — it's a lens, not a place); and
*mounting FullCalendar on mobile* (the desktop dependency stays desktop-only;
the lens is a few hundred lines of absolute positioning over the shared plan).
→ Strains **Principle 8** (one surface, now three lenses): named and accepted —
the surface's question is unchanged (*what is my day, and where is it open*),
the lenses are projections of one answer, and the pill is the one control.
D3's *read* strengthens (a 40-minute window is now visibly 40 minutes) but its
score stays ◐ — gap→task matching is still manual.
*Status: standing — typechecked, 51 tests green, built, and driven in the
`?daycal` fixture harness at 375px, light + dark: proportionality (30m = 44px,
90m = 132px), overlap columns, gap brackets agreeing with the list's Free
chips, tap→sheet wiring, chip traversal with the strip holding still. **Not
yet driven in a real account** (no credentials in this build environment).*

**D-045 · 2026-07-28 · "Week starts on" is a display preference, honored
everywhere, and it defaults to Sunday.** The operator opened the phone's month
grid and read Monday in the first column. The bug underneath was not the day
order: `MobileCalendar` hardcoded `weekStartsOn: 1` while a **Week starts on**
setting already existed and already described itself as *"the first column of
the week and month views."* The desktop calendar honored it; the phone silently
didn't. A setting that one shell obeys and the other ignores is worse than no
setting — it teaches the operator their preference doesn't hold.

- **One reader, one fallback.** `firstDayOfWeek(settings)` in `useSettings.ts`
  is the only place `week_start` is turned into a `weekStartsOn`. The four call
  sites (mobile month grid, the Day lens's date strip, `CalendarPane`'s
  `firstDay`, `useCapacity`'s week columns) had each invented their own
  loading-state fallback — `?? 0`, `?? 1`, `=== 0 ? 0 : 1` — so a grid could
  paint one order and flip to the other when settings landed.
- **The default is now Sunday (0).** Sunday-first is the convention where this
  is being used; Monday-first is ISO-8601. It is a regional split with no
  correct answer, which is why it stays a setting — but the default should be
  the one the operator expects to see, not the one that happens to match the
  planner's internals. Only the column default moves (migration `…047`);
  existing rows keep what they hold, so no one's chosen order shifts under them.
- **Display only — the planning week stays Monday.** Sprints run Mon–Fri and
  `planningRules.spansWeek` deliberately tests weekdays only, precisely so a
  Sunday-start grid can't leak a project into the neighbouring sprint week. The
  kernel already anticipated this reader; the default flip just makes the
  anticipated case the common one.

→ Rejected: *mass-updating existing `week_start` rows to 0* — that would
overwrite a deliberate Monday choice to satisfy one operator's preference
(Principle 16). Anyone who wants Sunday flips one toggle.
→ Strains **Principle 8** lightly (a second thing the calendar's first column
can be): named and accepted — it's one setting read through one function, and
the surface's question is unchanged.
*Status: standing — typechecked, 51 tests green, built, and driven at 375px in
a fixture harness in both orders (weekday header, date alignment, the 5-vs-6
row case, no horizontal overflow). **Not yet driven in a real account** (no
credentials in this build environment).*

**D-046 · 2026-07-28 · Inviting a guest is outbound mail, so the app asks first
— and "contacts" means a real address book, not whoever turned up in a meeting.**

**Nothing emails a human without saying so.** Creating an event with guests sent
Google `sendUpdates=all` behind a button labelled *"Create"* — the chip UI read
like tagging and the action was mail to real people. The last step now names the
recipients and offers *Add without emailing*; adding a guest later offers *Email
invite* or *Add quietly*. The mirror bug was worse and silent: **delete** passed
`sendUpdates=none`, so cancelling a meeting you host removed it from every
guest's calendar with no explanation. Cancelling now defaults to notifying when
you are the organizer and there are guests, and says which it will do. The
notification is a caller decision (`notifyGuests`) end to end — never a constant
buried in an edge function.

**Contacts come from address books.** The picker searched only attendees of
synced events, so anyone emailed-but-never-met was invisible. We took Google's
`contacts.readonly` **and** `contacts.other.readonly` — the second is where
auto-recorded correspondents live, and without it the common case stays broken —
plus Apple contacts over CardDAV, which needs no new credential because the
app-specific password already in Vault reaches `contacts.icloud.com`. Both are
*sensitive* scopes: one consent-screen resubmission, and connected accounts must
re-consent. Taken now deliberately, while verification is still in Testing and
the blast radius is one account. M365 was declined — not used here.

**Sources are labelled, not blended.** A merged list that won't say where a
name came from asks you to trust it blindly, so each row names its origin
(*Google · Apple · Met before*) and a person in two books collapses to one row
carrying both.
→ **The bug underneath it all:** fuzzy matching scored the whole address, and
`word_similarity` matches the best *substring* — so `@gmail.com` alone cleared
the old 0.15 floor and every gmail contact matched every gmail address typed,
ranked by how often you met them. Typing a stranger's address suggested your most
frequent correspondent. Verified live: one address returned **20 unrelated gmail
contacts**. Matching is now local-part to local-part, and a complete address the
user typed always leads the list and is the default selection.
*Status: standing — typechecked, 64 tests green (13 new vCard/CardDAV parse
tests), edge functions parse, built, and driven in a real account: the exact
address commits instead of the fuzzy stranger, and the confirm step was reached
without sending. **Not yet deployed** — migration 47, four edge functions, and
the Google consent screen are pending.*

**D-047 · 2026-07-28 · A hidden calendar is never offered and never chosen —
only named. Unnamed always means the default, and the agent never infers a
calendar from what an event is about.**

Asked to add *"Call with Tiffany Souers"*, the agent put it on a **Women's**
calendar hidden from the board months earlier. Three gaps made that a legal
answer, none of which a typecheck could see:

- **The write list didn't respect hiding.** `agent/context.ts` filtered the
  *events* feed by `hidden_calendar_ids` and left the **write-target** list
  unfiltered ten lines later — so all twelve hidden Frontier calendars (Women's,
  Men's, Youth, Sozo, Sunday Service) sat in the model's context as equal peers.
- **There was no default.** `default_calendar_account_id` existed, was honored by
  `google-events` only when no account was passed, and was never read by the
  agent at all. The fallback was `writable.find(provider === "google")` — first
  row in arbitrary DB order.
- **Nothing forbade topical inference.** The prompt required *naming* the
  calendar in the confirmation but never said how to *choose* one. Given topical
  names and a person's name, the model matched on subject.

**The rule: hidden means never offered, still nameable.** Hiding a calendar is a
stated intent, so nothing unprompted may land there — but *"put it on Women's"*
still resolves, because naming it is the user deciding (Principle 3: Nuvo
proposes, you promote). One shared module (`agent/calendars.ts`) now answers
"where may this go" for both the context builder and the tools, so the two can't
drift; the offerable list excludes hidden calendars and marks exactly one
`isDefault`, and the tools' resolver keeps the full list so an explicit name
still lands. **A named destination outranks the stored default** — the recovery
turn failed the same way, resolving *"my phil@frontierchurch account"* against
the setting instead of the words, so account emails now resolve too.

**The calendar is a control on the record card, not a caption.** It's the fact
most likely to be wrong, so reading it and fixing it are the same gesture: the
chip on the agent's event card opens the account/calendar picker and moves the
event. It offers only calendars still on the board — the same rule the agent
follows — so the fix can't put the event back out of sight.
→ This is a **Principle 16** failure as much as a bug: in the builder's account
the first Google row is benign, so nothing looked wrong until the row order
happened to put a topical calendar first.
*Status: standing — typechecked, 74 tests green (10 new, pinning the rule that
would have caught it), built, and the card's picker driven in the real dev app at
desktop and 375px: the twelve hidden calendars are absent, the event's own hidden
calendar is retained with a ✓ so the card still tells the truth. **Deployed
2026-07-28** and verified live against the deployed agent, read-only: asked what
it can write to, it named exactly the four calendars still on the board —
`phil@frontierchurch.us`, ROSE VILLA EVENTS, `phillipchan1@gmail.com` (default),
Family — out of 21 writable rows, with the other seventeen hidden and absent.*

**D-056 · 2026-07-30 · A meeting Nuvo books gets a Google Meet link the same way
one booked in Google does — as a real conference, never a URL pasted into the
notes.**

**The bug: nobody was asking.** Google's *"automatically add Google Meet video
conferences to events I create"* is a property of **their web UI**, not of the
account or the calendar. It is never applied to an event created through the
API, and `google-events` never sent `conferenceData` — so *every* event Nuvo
ever created, by drag or by chat, went out with no way to meet digitally. It
didn't look broken from inside Nuvo, because the read path renders whatever
Google returns and Google was returning nothing to render. Two details make the
request work and both fail silently when missed: `conferenceDataVersion=1` on
the URL (without it the whole field is ignored, no error), and a fresh
`requestId` per attempt (Google dedupes by it and hands back the previous
conference).

**Where the link lives is the interesting half — and the answer is not the
description.** The tempting fix is to paste `meet.google.com/…` into the event
body. We rejected it: a description is free text, so a pasted link is invisible
to every client's Join button, to the calendar chip on a phone's lock screen, and
to Meet's own knock-to-enter; it doesn't move when the meeting is rescheduled,
survives as a stale link if the conference is removed, and can't be told apart
from a link someone typed. `conferenceData` is the structured field every client
already reads. **Google puts the link on the invite email and the event card for
free — the description stays for what a human wrote.** So Nuvo asks Google to
mint the conference and never writes the URL anywhere itself.

**The default is guests-only, and it is one rule in one file.** A solo block
doesn't need a room; a meeting with someone does. `auto_add_meet` (`guests` ·
`always` · `never`, default `guests`) is the account's standing answer, and
`_shared/conferencing.ts` holds the rule both runtimes call — the composer's
toggle starts from it, and the edge function falls back to it when the caller
says nothing, so booking by drag and booking by chat can't disagree
(root `CLAUDE.md`: one rule, two runtimes). The toggle turns itself on the moment
a guest is added and stops following the rule the instant it's tapped: Nuvo
proposes, you promote (Principle 3). Because the link goes out on an invite,
the guest-confirmation step now says so — *"Email these 2 guests an invite with a
Google Meet link?"* — extending D-046 rather than working around it.

**Meetings that already exist get the same repair.** `action: "add_meet"` adds a
conference to an event booked before any of this, idempotently (an event that
already has one returns its link instead of minting a second), notifying guests
by default because a meeting moving online is news. And the join link is now
read through one function that checks `conferenceData` **and** the legacy
`hangoutLink`, so older events — and events other clients made — stop looking
link-less. The phone got the button it never had: Join is the top action on the
mobile event sheet, which is where a video meeting actually gets joined.
→ **No Question Ledger row.** This isn't a new act; it's an existing act
(*book the meeting*) that was quietly producing a broken artifact. Nearest
neighbour is D2 — *what's already decided so I don't have to re-decide it* — and
a meeting you have to re-open in Google to make joinable was not, in fact,
decided.
*Status: standing — typechecked, 82 tests green (8 new, pinning the default rule
and the `hangoutLink` fallback), edge functions parse, `npm run build` green, and
the composer driven in the dev app via a `?meet` harness at desktop and 375px:
off with no guests, on the moment a guest is added, an explicit tap sticks
through further edits, and the emitted draft carries `addMeet`. **Not verified
against Google** — this container has no Supabase credentials, so the
round-trip (link actually minted, `conferenceDataVersion` honored, the async
mint settling within the poll) is unproven until migration 49 and `google-events`
+ `agent` are deployed. **Not yet deployed.***

---

**D-058 · 2026-07-30 · A week is named by distance, not by a number — and "sprint" is
retired from every user-facing surface.**

**The word.** *Sprint* was agile jargon in a product that is **single-player by design**
(Principle 12) — it imports a team apparatus (backlog, sprint planning, velocity, a locked
scope) that doesn't exist here. Worse, in plain English it means *going fast*, which is the
opposite of the promise to P1: Sunday takes 20 minutes and ends with a week you believe.
[`personas.md`](./personas.md) already used the word as a thing that gets in the way — *"a
calendar that doesn't care about your sprint."* This was also **not a new decision**: D-007
accepted `sprints` as *code* drift with **Week** as the user-facing name, and D-049 logged
the resulting P11 violation (the pool read "Needs a week" while the columns said "Sprint
31"). This finishes it.

**The number, which is the half that nearly got missed.** The obvious fix — rename *Sprint
33* to *Week 33* — was **rejected**. The number is ISO week-of-year, a convention that is
normal in Germany and Scandinavia and effectively unused in the US: Google Calendar ships
week numbers off by default and its **mobile apps don't offer them at all**; Apple Calendar
ships them off, month-view only. The two conventions also disagree (ISO starts Monday, week
1 holds the first Thursday; the US convention starts Sunday, week 1 holds Jan 1) — and
Nuvo's grid is **Sunday**-start while `weekNumber` snaps to Thursday for an **ISO** number,
so a renamed "Week 33" would look authoritative while disagreeing with the user's own
calendar around New Year. `sprint.ts` claimed the number was *"self-locating"*; it isn't,
for the same reason [domain coverage](../../CLAUDE.md) can't answer by color alone — nobody
memorizes the mapping.

**The evidence that settled it was already in the app.** Every surface that printed the
number printed a date line under it — `Sprint 33` over `This week · Aug 10` in the On Deck
columns and the phone deck, `33` over `Aug 10` in the record's placement band. The fallback
existed because the number wasn't enough. So the win was **deleting the headline, not
translating it.**

→ **What shipped.** `src/lib/sprint.ts` → **`src/lib/week.ts`**, and the label API is now
distance-first:

| Function | Reads | Where |
|---|---|---|
| `weekName` | *This week · Next week · Last week · In 3 weeks · Week of Aug 24* | every headline |
| `weekSpan` | *Aug 10–16* (*Aug 31–Sep 6* across a month) | the date line under it |
| `weekTick` | *Now · Next · +2 · −1*, date once off the horizon | tiny scales — the record band, the phone's pager chips |
| `weekNumber` / `weekYear` / `weeksBetween` | the ISO number, still derived | spans, runway, cross-year identity — **never a label** |

Applied across ~20 user-facing sites: On Deck columns, the phone deck, the record's
placement band (`SprintBand` → **`WeekBand`**, section label *Sprint* → **Week**), the
Schedule masthead eyebrow, the terminal skin's status bar, Plan the week (desktop + phone),
the pool label (*Needs a sprint* → **Needs a week**), runway prose (*"14 sprints left"* →
*"14 weeks left"*), and the orientation art. Verified in the running dev app on both shells
(desktop planner + record; phone deck at 375px, no overflow).

→ **Consequence.** The glossary loses the sentence that existed only to defend a second name
(*"sprint is the cycle's ADD-ON identity that rides alongside week"*). One name per thing
(P11). **`sprints` / `sprint_id` / `sprintSpanFor` stay in code and in the kernel** — that
drift is blessed by D-007 and renaming the table would ripple into the edge functions for no
user-visible gain.

→ **Rejected:** *Week 33* as a straight swap (above); inventing a second noun to separate
the commitment cycle from the calendar's Day·Week·Month zoom — the zoom is a view control
and the commitment is a noun phrase we already have (*the week's plan*), so the collision is
cosmetic, and P11 cuts against minting a word users don't perceive a need for.

---

**D-059 · 2026-07-30 · Orientation forks instead of choosing: "Show me around" or "Walk me
through it." A coach-mark tour over a cold account was tried on paper and rejected.**

**The problem.** Nuvo's concepts are the hard part of Nuvo, and the tour taught them with
rebuilt art — honest, but it leaves the reader one translation short of the actual screen.
Real stranger feedback (2026-07-29) was that the concepts read as confusing.

**Why the obvious fix doesn't work, and this is the load-bearing part.** Replacing the art
with coach marks on the live app **fails on a cold account.** `AppShell` gates the shell on
`domains.length === 0`, so `FirstRun` runs first: orientation opens with **1–5 domains the
user just named and nothing else.** Four of the five ladder steps would spotlight empty
surfaces. An orb on an empty Inbox teaches *less* than a drawing of a full one — Principle 7
("useful on day one, with an empty backlog") straining at exactly the moment it matters
most. Logged as **N-13** so it stops coming back.

**So it forks.** The welcome step asks the one question it's actually qualified to ask —
*how do you want to learn this?* — and offers two doors. **Show me around** is the existing
8-step visual tour, untouched. **Walk me through it** docks a panel beside a fully live app,
names one act per step, lights the real element, and ticks from real data. Phil's framing:
*"power users like me want to just be shown, but I know my wife would want a thorough
walkthrough."* Two audiences, one question, no guessing.

**The live path teaches by making the thing exist** — which is what resolves the cold-start
problem without touching **D-026** (signup still seeds nothing; every row is created by the
user, in their words). Its five acts are deliberately the five `GettingStarted` milestones,
in order, read through the *same* derivations — the walkthrough **is** that tracker,
performed live — so finishing it retires the tracker and clears the floors' empty states.

→ **Three rules that keep it honest.** The Initiative step **stays a drawing** and says
*"you won't need this today"* — an initiative is several projects and a day-one account has
one, so staging a fake would be the dishonest version. A step whose whole teach is
*arriving* (the domain wall) gets **navigation, no orb** — an orb around a whole wall is a
rectangle with its edges off-screen, which reads as no spotlight at all; same reason the
Nuvo step lights the **✦ badge**, not the full-height agent rail. And auto-advance fires
**only on a real not-done → done transition**, so a milestone already satisfied shows its
tick and waits instead of flying past.

→ **Nothing gates.** Next is always live, Skip is on every step, Esc leaves, and Back from
the first slide of either path reopens the fork. A user who hates walkthroughs is one key
from an empty app they can drive.

→ **Consequence.** Closes **O1** and gives Nuvo its first real answer to **O6** (the
five-minute win). Partly answers **Q-10**: the picker and the tour compose deliberately now
— *collect what you carry → choose how you learn → learn.* Spec:
[`orientation.md`](../orientation.md). `ORIENTATION_VERSION` 3 → 4.

→ **Rejected:** the straight swap to a full coach-mark tour (**N-13**); reusing Marquee's
session to drive the tour — it's a single held spotlight that ends the moment you
self-navigate, the opposite of what a multi-step walkthrough needs (the orb CSS and the
wait-for-target idea *are* reused).

→ **Revised the same day, after the first real walk-through.** Three things the build got
wrong, all in the same direction — *not visual enough for someone who has never seen the
app*: four of nine steps highlighted nothing, the Initiatives step never travelled to the
Initiatives floor, and the Nuvo step described the chat without opening it. The corrections
are now design rules in [`orientation.md`](../orientation.md): **every step highlights
something**, behind a real spotlight (a dim layer with a cut-out at `rgba(0,0,0,.7)`, above
the modal layer, click-through) rather than a glow alone; **light the thing you can click**,
never the container (one domain card, not the wall; the composer, not the rail); and a step
**opens what it is about to talk about**. The honesty rule that produced the art-only
Initiatives step was over-applied — *don't stage a fake initiative* is right, *don't show
them where initiatives live* was not, so that step now travels and simply asks for nothing.
The opening step also became an act rather than a definition (**"Let's add your first
task"**, then a step that shows the Inbox with their own words already in it), which is
Phil's own framing of what a beginner needs first.

---

**D-060 · 2026-07-30 · The Week's Plan shows the week's *projects*, at depth — and D-004
narrows: a priority IS a project.** *(Closes the open thread D-031 named and
[`priorities-and-projects.md`](../priorities-and-projects.md) has carried as a status note
since 2026-07-26.)*

**The defect, which was structural, not cosmetic.** The full-screen Week's Plan built its
priority list from `vertical.bigRocks` — the `sprints.big_rocks` jsonb — while every other
week surface (the rail crown, Sunday, the phone's Plan the week, the agent's `weekSlate`)
derives the slate from each project's On Deck span via `weekPushes`. Since D-031 the jsonb
holds **only the per-week verdict**, so the floor was blind to the week's actual projects:
it printed *"The week is open — nothing named yet"* over a week holding four, and the only
way to put anything on it was a free-text box that minted project-less rocks nothing else
could render. The floor was the last surface reading `big_rocks` as a list.

**So D-004 narrows in practice.** A priority is a project you brought into the week.
Bringing it in / taking it off IS the week's plan. **The cost, stated rather than buried:**
a "pure intention" priority — one with no project behind it — is no longer expressible on
any surface. The data model still permits the row; nothing renders it. The crystallization
line of D-004 survives only at its right-hand end.

**What the surface became.** One question at two points on the arc, which is why forming and
sealed can share it without straining P8: *forming* asks **"is the week I committed to still
true?"** and *sealed* asks **"did anything move?"** The rail crown already answers "what am I
on this week?" in a glance, so the floor earns its full screen by going deeper — each project
with its outcome line, its open work, and **the honest arithmetic: how much of what's left
actually has a time this week, and how much is loose.** A project with 4h remaining and
nothing on the grid is not "in progress"; it's a promise the week hasn't made room for.
(Work parked inside a *slot* counts as placed — slot children carry no `start_time` of their
own, so without threading slots into `composeWeek` an hour sitting on Tuesday morning would
have read as loose. That's the difference between a number and a true number.)

→ **Extends D-039 to mid-week.** Its two remedies were offered on the Projects step *while
you're still choosing*; nothing offered them on a Wednesday, which is exactly when a week
stops being true. Both now sit on the row itself (plus *Take it off this week*), via the same
kernel patches, through a shared `RemedyPanel` — one copy of the wording, and its acts are
now always visible and ≥44px, because the Sunday original was hover-revealed and this panel
renders inside the phone's Week's Plan sheet (P13).

→ **Three latent bugs surfaced and fixed with it.** (a) *Carry to next week* appended a rock
to next week's `big_rocks` — a week whose slate is derived from spans — so the toast said
"Carried…" and nothing happened; it's now `pushToNextWeekPatch`. (b) The ✓ wrote `done_at`
directly, which reads as "complete" while finalizing nothing; it now opens
`ProjectShipAssess` like every other ship path. (c) The Review **sealed on first open** — so
opening the plan on Monday made Monday's slate that week's permanent Review. A live week now
re-snapshots on every open; a past week is sealed once and never rewritten. *(Already-sealed
weeks keep their old snapshot — history isn't retroactively corrected.)*

→ **Cut:** both free-text capture boxes (this week's priorities, next week — the second wrote
where Sunday never reads), the standalone **Highlights** list (its receipts already expand
under each domain in the weave; it was the living relative of the throughput count
`weekly-review.md` cut years-equivalent ago), and drag-to-reorder (it persisted a `big_rocks`
array order the rail doesn't honor — kept, it would have snapped back).

*Status: standing — typecheck + build green, 96 tests (12 new for the placement math,
verified in isolation rather than by mutating a real account). Driven in the running app at
1440×900 and 375px: the floor's list, the rail crown and the On Deck board show the same four
projects; the ship ✓ opens the assessment and cancels clean; the sealed week is read-only
with the full weave. Not driven: pressing a span remedy on live data — the acts are the same
kernel patches D-039 already covers with tests, and widening a real project's dates to prove
it isn't worth the mutation.*

---

**D-061 · 2026-07-30 · The conscience note speaks while the week can still change, and goes
quiet once it's sealed.** *(Closes open decision #2 in
[`weekly-review.md`](../weekly-review.md) — the grace-vs-audit dial.)*

Resolved on the **forward-folding rule**, not on tone. Mid-week a quiet domain is
*actionable*, so naming it hands something forward — which is the entire justification for
looking at it. Once the week is sealed nothing can be done, so a sentence there is pure
audit and the faint ember carries it alone (P4 — never present undone things as debt; and
never shame a quiet domain, since sometimes weighting elsewhere was right).

So the hours section forks: **forming** → one sentence in the opportunity register, paired
with the open hours so it reads as room; the full weave sits one tap away behind a
disclosure. **Sealed** → the weave, expanded, receipts and all, with no sentence added. The
grace dial made structural.

Honesty guards, because this must be true in a stranger's account on their first Tuesday
(P7/P16): if **no** domain has hours yet, say *"Nothing has landed against a domain yet this
week"* and name no one; name at most **two** quiet domains, and past that say *"most of your
domains are quiet so far — X has the hours."* Naming five quiet domains to a new account is
the app inventing a failure.

*Status: standing — driven in the running app.*

---

**D-062 · 2026-07-30 · No forward-fold write ships without its reader.**

The forming conscience read wants a *"flag it for next week"* button and **doesn't get one**,
because there is nowhere honest to write it — and this repo already has the receipt.
`week_reviews.note_to_monday` has been written by the Find since migration 33 and is **read
by nothing**; `useWeekReview.ts` says so in a comment. A write with no reader is worse than
no button: the user believes something will happen next Sunday, and it won't.

**The rule:** a control whose only job is to carry something forward ships with the surface
that picks it up, in the same change, or it doesn't ship. If we want the quiet-domain flag,
it arrives as both halves at once — a column *and* a reader in Sunday's opening beat.

→ Leaves `note_to_monday` itself as an open thread (§3), not fixed here: deciding where
Monday's reader lives is a surface decision, not a wiring task.

*Status: standing — Principle 6, and the general form of the bug D-060 fixed three times
over.*

---

**D-063 · 2026-07-30 · A rail row can be dragged to a new place in its own list — but only
where the new place will actually hold. The return-to-inbox banner is retired; the Inbox
tab is the target.**

**The defect, reported from a real Thursday.** Four failures in one gesture. (1) There was
**no reorder at all** — every row drag was FullCalendar's "drop this onto the grid," so the
day's list could not be hand-ordered. (2) No insertion line, so even a working drag would
have been aimed blind. (3) The *"Release to return to inbox"* banner unfurled over the top
of the list the instant a drag began — it overlaid rather than reflowed, but it covered the
first row, which reads as the list lurching away from the cursor. (4) The dragged row kept
its lifted `glass-lift-row` state after the drop, because selection resolves on `mousedown`
(deliberately — see D-054a) and nothing cleared it.

**The rule that decides where a line may appear.** A drop offer is a promise. Order in the
rail is only *ours to set* in three places: the inbox queue, the day's **anytime** run, and
the children of one slot. A row with a real clock time is ordered by its clock — dropping it
two rows up would snap straight back on the next read, so it gets **no line**, and it moves
on the calendar instead, where its position means something. Offering the line everywhere
would have been the friendlier lie.

**The banner is retired because the tab was already there.** The Inbox tab sits above the
list, is permanently in the layout, and already carries the word *Inbox*. Arming it costs
zero reflow and covers zero rows. Two drags, two marks: a calendar item over the rail wash
the **whole rail** (the whole rail is the zone); a row already *in* the rail arms **only the
tab** (the tab is the only new destination — tinting the rail said "drop anywhere here,"
which was never true).

→ **Mechanism.** `useListReorder` (`src/hooks/useListReorder.ts`) — pointer events, since
Tauri swallows HTML5 DnD. Deliberately *passive*: it never calls `preventDefault` or
`stopPropagation`, so it rides alongside FullCalendar's `Draggable` on the same rows rather
than replacing it. FC keeps the cursor ghost and owns drops onto the grid; the hook owns the
line and drops inside the list; they resolve by geometry, and the line goes quiet the moment
the pointer leaves the rail. A commit **re-deals the band's own `sort_order` values** instead
of renumbering `0..n` — `sort_order` is a global column that a project's steps and a slot's
children also read, so a reorder here must not renumber rows it can't see.

→ **Consequence.** Sharpens **D2** (*"what do I do next?"*) — the day's order is now a thing
you can state, not just a thing that happens to you. Costs one honest limitation, stated
above. `GroomWall` and the slot popover still carry their own hand-rolled copies of this
gesture; they should adopt the hook, and until they do this is the reference.

→ **Rejected:** a drag handle/grip to disambiguate reorder from calendar-drop (hover-only
chrome on a row deliberately kept to one line — and the axis already disambiguates); a
banner pinned to the *bottom* of the list instead of the top (same covering, lower down).

→ **Not taken here, worth its own decision:** a **cross-band** drop as a real act — dragging
a slot child up into the anytime run meaning *take it out of the slot*, and the reverse
meaning *put it in*. That's a genuine planning move, not a reorder, and it deserves to be
designed rather than inherited from a gesture.

*Status: standing — verified against the running app 2026-07-30 (both bands reordered and
restored, persistence confirmed across a reload).*

**D-063a · same day · a drop target names its destination, or it loses the row.** Held
against a real Thursday within the hour: dropping *Build company DNA/heartbeat* on the
Inbox tab **made it disappear.** Not a regression — `backToInbox` has always routed a
**parented** task to `status: "backlog"`, its project's, and only a loose one to the triage
`inbox`. But the rail renders neither backlog, so the row left the day, never arrived in the
Inbox, and the tab's own count didn't move. The control said *Inbox* and meant *Stampede v3
backlog*. Confirmed in the row itself before writing a line of the fix.

**The routing is right; the label was the lie.** The inbox is the triage queue for *unfiled*
captures — flooding it with parented project work would break the funnel (**P10**, near
enough). So the destination gets **named** instead:

→ **Before the drop**, a cursor chip states the act and where it lands — *"↩ Back to
Stampede v3 backlog"* vs *"↩ Back to Inbox"*, read from the row's own project. It's the
calendar's slot-chip idiom in `--accent` (intent) rather than `--slot` (open/unclaimed).

→ **After the drop**, a toast names it again and carries **Undo**, which restores the exact
four fields either act moves (`status` · `do_date` · `start_time` · `slot_id`). Verified
round-trip on live data.

→ **And the strip is symmetric now.** During a drag the two tabs stop being *places* and
become the two acts available to the row in hand: the **Inbox** tab takes it off the day,
the **Today** tab puts it on. Three states each, because *"you could drop here"* and *"you
are about to"* are different promises — resting · armed (dashed ring) · ready (filled +
lift). Rail-origin drags now have exactly **one** owner: `LeftRail`. `CalendarPane` and
`WeekBoard` each kept a copy of the tab hit-test; both are gone, and `CalendarPane` keeps
only what it alone knows — a *calendar* item over the rail.

→ **Found in passing.** `CalendarPane`'s drag tracker only reset on `pointerup`, so Escape
(which the rail's reorder honours) left `body.cal-dragging` behind — every day cell still
glowing for a drag that had ended. It now aborts on Escape and `pointercancel` too. Same
family as the stuck row-highlight in D-063: **when the gesture ends, it ends.**

*Status: standing — the general rule is in `design-language.md`'s drag contract: a target
that can route somewhere the surface doesn't render must say so before the release, and
carry an Undo after it.*

---

**D-064 · 2026-07-30 · The funnel is stated as a law and defended with friction, not
refusal. "Every task needs a time" is not one of the rules.**

**What prompted it.** The walkthrough taught the four altitudes and never taught the thing
that makes them a *funnel* — that work earns the floor below it by being groomed. Phil's
framing: *"what's key in this entire thing is the groomed funnel… we are an enforced funnel
machine."*

**The check, and the correction.** We are **not** an enforced funnel machine today, and it
matters before writing any copy that says we are. `bringIntoWeekPatch`
([`planningRules.ts`](../../supabase/functions/_shared/planningRules.ts)) refuses exactly
one thing — a project already spanning that week. The Sunday ritual's `bringIn` calls that
same patch; its span/push-out remediations are about **capacity**, not readiness.
`ripenessOfProject` returns a *stage* (RAW → SHAPED → SCAFFOLDED → ACTIVE), never a gate. So
an outcome-less, taskless project can take a week right now, and a walkthrough claiming
otherwise would be disproved by the user in about ten seconds.

**So: friction, not refusal.** Placing an unready project still works, and then the app says
what it costs — *"the week can only size work it can see; without steps this won't get real
time on your calendar"* — with a one-tap **Add steps**. The incentive goes to the operator
with the consequence named, which is Principle 4 (*reports, doesn't command*) rather than a
wall. `src/lib/readyNotice.ts`, fired from the Sunday bring-in and the On Deck drop.

→ **A hard gate was rejected**, and not only on P4: it's the version that **only works with
clean data** (Principle 7). An account mid-import, or an operator who genuinely holds a
project in their head, would be blocked from recording something true. Logged as **N-14**.

→ **The kernel stays ungated on purpose.** `bringIntoWeekPatch` is the shared *act* — the
browser and the agent both apply it — so a refusal there would make the two runtimes
disagree about what a week can hold. This is a UI-layer nudge over an unchanged act.

→ **The law, as the walkthrough's closing card** (rules *after* the doing — stated up front
they're terms of service; stated after they consolidate a pattern the reader has felt):

> **A task earns a day** by getting a time · **A project earns a week** by having tasks ·
> **An initiative earns a quarter** by having projects.

→ **"Every task needs a time" was cut from that triad**, though it was in the original
framing. It contradicts the Backlog, which is *"processed and **deliberately** undated"*
([glossary](./glossary.md)) and never rolled, and contradicts loose weeks' `for_week: null`
Someday state. **"Earns" rather than "requires"** makes all three lines true, gives them one
grammar, and makes the card say the same sentence as `ripenessOfProject` and
[`readiness-model.md`](../readiness-model.md) §3 ("ready for the floor below").

→ **Consequence.** The walkthrough closes on the funnel instead of a generic sign-off, and
**W1** ("can I actually carry this week?") finally gets named during onboarding.

→ **Follow-up, same day: Plan the week is now the walkthrough's last step — after the law,
not before it.** It had been deferred on the assumption that the ritual would be an empty
ceremony on a day-one account; **that was wrong.** By that point the walkthrough has created
a project, sitting in *needs a week* with its chip ready to click, plus an inbox capture, so
all three of the ritual's lanes hold exactly one real thing.

**Order matters here and it changed once.** Placed *before* the law it reads as one more
surface; placed *after* it, it becomes the answer to the constraint the law just set — the
rules say things must earn their place, and this is the twenty minutes a week that makes
that easy. It also means the walkthrough **ends inside the act**, with the user's own
project one click from taking a week, instead of signing off on an empty Schedule.
Calendars sits two steps back because the ritual opens by asking what room the week has.
**W1** now has a demonstration, not just a sentence.

---

**D-065 · 2026-07-30 · One door. The visual tour is retired and first-run opens on a
promise, not a menu.**

D-059 gave the welcome two doors — *Show me around* (a card tour of rebuilt art) and *Walk
me through it* (live, over the real app) — on the reasoning that being shown and being
walked through are different people. Watching both, the pair didn't hold up:

- **The tour is the weaker half by our own argument.** This whole line of work started from
  the observation that a diagram makes the reader map a picture onto a screen they've never
  seen. The live path removes that translation; keeping a door to the thing we'd just
  diagnosed was preserving the problem out of politeness.
- **The power-user case is already served.** Skip sits on every step and Esc leaves from
  anywhere, so "show me and get out of my way" costs one key — it never needed a fork.
- **The concepts survive.** D-064's closing rules card carries the abstraction the tour
  existed to deliver, and it lands *after* the doing, where it actually sticks.

→ **The welcome becomes one screen with one promise.** Not a dialog-shaped card with a
feature diagram: full warm paper, a Fraunces line, one button.

> **Your whole life, actually moving.**
> The complexity is ours. The decisions stay yours.

**The subhead says what the diagram says.** The art is loose motes gathering into one line
— *you bring the tangle, Nuvo makes it coherent* — and the copy should make the same claim
rather than a different one. **The second sentence is load-bearing, not balance:** "Nuvo
handles the complexity" on its own promises Motion-style autopilot, which is **N-01**
(*"removes the judgment the product exists to build"*), so the deciding has to be handed
back in the same breath. It doubles as the sharpest line against both neighbours — a board
organizes but never moves it; an auto-scheduler moves it but takes the call.

**Two subheads were rejected on the way.** *"Work, family, faith, health"* — persona zero's
own list, and [`personas.md`](./personas.md) §1 names that exact move as the Principle 16
violation behind the retired four-domain seed (*"these are kinds, so the app never assumes
names"*). `FirstRun` had already been de-biased for the same reason, so enumerating here
would have reintroduced the bias one screen earlier. Then *"especially the parts nobody's
chasing you about"* — true, and it names the silent-starving failure the doc calls the
expensive one, but it describes a *symptom* where the visual is describing the *service*.

**The verb is the decision.** The first draft said *organized*, and *organized is what the
tools this replaces already do* — [`personas.md`](./personas.md) on the boards P1 left:
*"work goes in and never comes out onto a Tuesday; the board is a graveyard with good UI."*
Tidiness is the failure mode, not the promise, so the word had to be **execution**. A
week-scale promise ("a week you can believe", straight from the same doc's success
criterion) was also tried and rejected as too small for a cold open — the scope a stranger
recognises is their whole life; *the week* is the mechanism they meet a minute later.

⚠️ The headline uses **"life"** deliberately, which is the one place D-057's *lives outside,
domains inside* line bends: this screen is the boundary between the marketing promise and
the app's vocabulary, and it's the last surface before any altitude noun appears. No app
surface past it says it.

→ The hero art is the funnel as a feeling: loose motes on the left gathering into one calm
line. No labels, no altitude vocabulary — the feeling arrives before any of it, which is the
only thing a welcome screen can honestly do, and it rhymes with the rules card at the end.

→ **Consequence.** `ORIENTATION_STEPS` and the card path are deleted; `OrientationMode`
drops `"show"`. `WelcomeVisual` / `OnDeckVisual` / `FlowVisual` stay — the floor
empty-state teachers use them. `TimeblockVisual`, `NuvoVisual`, `CaptureVisual`,
`AppearanceVisual` and `ReadyVisual` are now unreferenced; left in place as the orientation
art library rather than swept, since the teachers draw from the same family.

→ **What we gave up, honestly:** someone who wants the concepts *without* touching their own
data no longer has a path. The rules card covers most of it; if that turns out to matter,
the answer is a help surface, not a second door on first run.

**D-066 · 2026-07-31 · The chat gets a conformance battery, and slots become something it
can say.**

Asked for *"9am slot today where I'll update documentation get day spring deployed get
stampede subdomains working"*, Nuvo created **three consecutive one-hour tasks** — 9–10,
10–11, 11–12 — and reported it as done. Nobody asked for an order, a duration, or three
blocks. The morning that was supposed to be one held block came back tiled.

→ **Why it was legal.** `slots` has been a table since migration 8 — a block of time that
owns N tasks, mirrored to Google as one busy block, droppable into on the Schedule. The
agent could not see one (`agent/context.ts` never read the table) and could not make one
(no slot tool existed). Worse, its prompt already used the word: `todayFreeSlots` meant
*computed free window*. So "9am slot" had exactly one reading available to the model, and
it took it. **Principle 11, inside the prompt** — one name, two meanings, and the model
picked the wrong one every time.

→ **The fix, in three parts.** Slots are in context (`todaySlots`, with what's inside) and
they now count as **busy** — the agent was offering hours the user had already claimed.
The computed gaps are renamed `todayOpenWindows` everywhere, so "slot" means one thing.
And the chat has `create_slot` / `add_to_slot` / `reschedule_slot` / `delete_slot`, with
the naming rule stated as the job: *the user gave you the contents, not a title — write the
through-line in 2–4 words.* Card, undo and the "released, work kept" wording included.

→ **The real decision is the second half.** Every other part of Nuvo fails loudly — a
component throws, a type fails `tsc`, a drifting week rule fails the kernel suite. The chat
fails **fluently**. Four times in six days it shipped something confidently wrong that no
gate could have caught: the empty-week claim over a full deck (D-031), the Saturday week
drift (D-032), the hidden-calendar booking (D-047), and this. So the chat now has what the
kernel has:

- The agent's pure half is **importable outside Deno** — prompt, tool definitions, snapshot
  shape, message assembly, turn loop. The battery drives *those*, not copies of them.
- **`npm test`** pins what needs no model: every tool has a handler, every tool the prompt
  names exists, every context field the prompt reads is actually sent, the loop's failure
  paths (a tool that throws is fed back, not fatal), and one name one meaning. It found a
  live bug in its first minute — the prompt was telling the model to call a tool that
  doesn't exist.
- **`npm run eval`** runs behavioral scenarios against a live model, asserting on tools and
  arguments rather than prose. **The bar is 100% — every scenario, every run.** It started
  as 100/80 across two tiers and was raised the same day: the chat is a first-class surface,
  and a planner you have to double-check is not doing its job. A partial pass is reported as
  **flaky** and is a bug — the chat drifts there, or the assertion is loose enough to fail a
  right answer. The only way past the bar is an explicit dated `quarantined:` line, capped
  at 10% of the suite, so the escape hatch can't quietly become the old 80%.
- The map of what the chat can do — including what it **can't** — is
  [`docs/agent-conformance.md`](../agent-conformance.md), and `npm test` fails when the map
  and the suite disagree.

→ **What we gave up, honestly:** the battery asserts what the agent *decided*, not what the
handler then wrote — that needs a database and is named as the top gap rather than papered
over. Recorded runs protect the plumbing but can't catch a judgment regression; only the
live run can, and it costs tokens. Ledger: **D3** ("I have 40 minutes — what fits?") is the
row this opens a path to; the slot half strains **P10** (a slot is not a fifth pool — it is
a container for time, and it already existed) and closes nothing on its own until the chat
proves it in real use.

---

**D-067 · 2026-07-31 · Long-cadence repeating tasks get a Schedule catalog, not a new pool.**

Upkeep chores (key rotation, HVAC filter) need a place between due dates and a path through
Nuvo chat. A fifth Tasks tab would violate P10; Settings buries something operational.
→ **Schedule ⋯ → Recurring upkeep**: series grouped by cadence (Weekly · Every N months · …),
next-due read computed beyond `HORIZON_DAYS`. Agent + capture use `create_recurring_task` /
`parseRecurrencePhrase` to create one, and `update_recurring_task` / `end_recurring_task`
to change, pause, stop, skip, or delete it — the same acts as the panel and the task
menu, clearing occurrences through `shouldClearOccurrence`. Engine lives in
`_shared/recurrence.ts`. *Status: standing.*

---

**D-068 · 2026-08-01 · A name that matches two things is a question the tool layer has to
make answerable.**

A conversation about a Dayspring support project ran four turns of "I need the exact one"
at a user who had already said which one, and ended by writing the same description over
two different projects. Read as a model failure it looks like stubbornness; it wasn't. The
chat had been told `Multiple projects match (2)` and nothing else — no ids, no names, no
parent — so it could not offer a choice it had not been told the contents of, and the only
exit the error suggested was `delete_all_matching`.

→ **Three rules, in the handlers rather than the prompt** (a rule with one right answer
belongs in code — D-066):

- **A create checks for the name first.** There is no unique constraint on `projects.name`,
  so a blind insert is how one project becomes two — and in that transcript the twin was
  made one turn before it became unanswerable. A create that finds the name returns the
  existing row with `existing: true`; `allow_duplicate` is how you mean it.
- **An ambiguous lookup returns the candidates**, each with the initiative and life area
  that tell them apart. The model's job is to show a choice, not to guess.
- **One target per write.** Only the delete path may mention `delete_all_matching`; an
  update says "do not act on more than one unless the user names each". Plus
  `in_initiative_name`, deliberately not `initiative_name`, which on `update_project` is
  the field that *re-parents* a project — one name for both would make "the one under X"
  silently move it to X.

→ **What this cost, honestly:** a create is now two round-trips against the database in the
common case, and a user who genuinely wants two same-named projects has to say so. Both are
cheaper than an account that quietly accumulates twins. Ledger: no new row — this is **O2**
("can I trust what it says it did?") being repaid, not extended. It strains nothing; the
duplicate guard is the kind of thing P7 asks for, since ambiguity is exactly what a
not-clean account produces. *Status: standing.*


---

**D-102 · 2026-08-13 · Nuvo may speak first — but only about the next few
minutes, and only when asked to.**

N-07 refused notifications and wrote its own escape clause: *time-critical **now**
signals only, opt-in*. Principle 9 reserves signal for `now`. The 2026-08-12
audit ranked "no reminders of any kind" as the single largest absolute gap: a
planner that holds your deadlines and your meetings and never speaks is a planner
you must remember to open, which quietly puts the phone's reminder system back in
the loop.

**What we built is the narrow thing the clause allows, and the narrowness is
encoded rather than promised.** `_shared/reminderRules.ts` takes an anchor
instant and a lead, and has no input that could express a nudge — no count, no
streak, no re-engagement window. Three anchors exist and no more: a meeting
starting, a block you scheduled starting, a deadline arriving. `enabled` defaults
false; a fresh account is silent. A reminder staler than five minutes is dropped
rather than delivered, so a woken laptop cannot empty the morning into the
notification centre.

**What we gave up:** the app now speaks first, which it never did. That is a real
change to the identity, which is why it is logged here rather than shipped
quietly. Strains **P9**. The kill switch is one setting, and if it reads as
theater in use, the honest move is to turn it off and re-score A2 back to ◐.
*Status: standing. Off by default; nobody has lived with it yet.*
*Amended same day by D-105 — see below.*
*Amended 2026-09-04 by D-138 — the subject is unchanged; the horizon of a lead may be a day or a week.*

---

**D-105 · 2026-08-13 · Push is allowed with consent. The nudge still isn't.**

D-102 built reminders inside N-07's escape clause and, out of caution, delivered
them **only while the app is open** — an OS notification when permission is
granted, an in-app `--signal` toast otherwise. Phil's ruling on reading it:
*"I'm okay with push notifications if user agreed."*

**So the line moves, and it moves in one specific place.** What N-07 was
protecting against was never the transport — it was the app deciding, on its own
schedule, that you ought to be thinking about your planning. That is still
refused, and consent does not buy it: a user who says yes to reminders has
consented to being told a meeting starts in ten minutes, not to being told they
have four overdue tasks.

What consent now unlocks is **background delivery** — the same three anchors,
reaching a phone whose app is closed. Concretely:

- The bar is **explicit, per-device, revocable consent** — the OS permission
  prompt, asked at the moment the user turns reminders on and never on a cold
  open. A granted permission is not a licence to widen what may be said.
- `reminderRules.ts` stays the only door. It takes an anchor instant and a lead,
  and it must keep having no input that could express a nudge — that structural
  fact is what makes this ruling safe to hold over time rather than a promise
  someone re-reads in a year.
- **Built the same day** — see [`push-notifications.md`](../push-notifications.md).
  The reconciliation is the part worth knowing: nothing speaks without winning an
  atomic claim on `(user, reminder, fire instant)`, so a Mac, a phone and the
  dispatcher cannot all announce the same standup. The unit is the PERSON, not
  the device. An open app always wins, because the dispatcher gives it a 30s head
  start — so someone sitting in front of Nuvo gets the in-app notification and no
  push at all. Live once the VAPID secrets are set.

*Status: standing. Supersedes the delivery half of D-102; the "what may be said"
half of D-102 is unchanged and load-bearing.*

---

**D-103 · 2026-08-13 · A step is not a task — the checklist is paid for by
subtraction, not by a fifth pool.**

Tasks had no subtasks (audit rank 5), and the obvious fix — a `steps` table —
would be a fifth pool with its own lifecycle, sync entry and rollups, which
Principle 10 refuses.

**So a step reuses the `tasks` table and pays by restriction.** It may have a
title, a done state and an order. Migration 60 forbids it, in the schema, every
field that would make it schedulable: no date, no time, no duration, no deadline,
no project/initiative/domain/sprint/priority, no recurrence, no slot. A trigger
keeps steps one level deep. Every task read filters them out, and a test walks
the query files rather than trusting anyone to remember — because one forgotten
`.is("parent_task_id", null)` puts checklist lines in the inbox and on the
calendar, and the symptom shows up far from the edit.

The restriction IS the payment. If it ever softens, the trade stops being paid
and the fifth pool arrives by accident. Strains **P10**; consistent with **P1**
(one row of truth). *Status: standing.*

---

**D-104 · 2026-08-13 · Deleting is reversible, and the app says which kind of
delete it is.**

`status = "trashed"` had been written since the beginning and listed nowhere: once
the six-second toast expired, a deleted task was unrecoverable from inside the
app (audit rank 8). One real account was holding **100+ tasks in that state**,
invisible.

The trash is **not** a sixth destination (P10) — it is a face on the tab strip
that already exists, on both shells, and it appears only when it holds something.
Restore lands via `restoreFromTrashPatch()` (undated `restingStatus`), never on a date
that has since passed — and the trash face follows the row (Inbox when that's where it
landed) instead of dumping you on Today after the last restore. The strip never arms
Trash as a drop target during a drag: it is a face, not a destination, and lighting it
next to Inbox made a Today → Inbox drop look like a delete.
Permanent deletion is the one act in Nuvo with no undo, so it confirms in place,
never rides a bare keystroke, and the agent's version is confirm-token gated and
searches the trash rather than live tasks.

The same honesty applies to calendar deletes: the confirmation used to say "This
can't be undone" and now says so only when it is true — a whole series, or a
cancellation notice that has already been mailed. *Status: standing.*

---

**D-106 · 2026-08-15 · The Year is a view of LOAD, not a view of dates. A grid
of days that only tells you what day it is has not paid for its place.**

A year view was on the audit's rank-10 list and was deliberately skipped in
round two ("building it because it was on a list is how a planner turns into a
calendar"). Phil then asked for it, which changes the question from *should this
exist* to *what does it have to answer to deserve to*.

Principle 10 is the test: a new place has to be paid for. Twelve month grids of
numerals is a browsing surface — it answers "what day is the 14th", which is a
question a phone's status bar already answers. So the Year does not draw dates.
It draws **how loaded each day is**, shaded from a shared kernel band, and the
question it owns is one no other surface in Nuvo answers at day altitude:
**where is this heavy, and where is there nothing.** On Deck answers exactly that
at project altitude, across weeks. Below it, nothing did — which is why "when
could this actually go?" has always meant paging the week grid eleven times.

Three things follow from that, and they are the decision:

1. **The clear-day count is not the answer; the clear *run* is** — and the
   **grid says it, not a sentence.** Forty scattered free Tuesdays and one free
   fortnight are the same number, and only one of them is somewhere a week of
   work fits.

   This first shipped as a prose headline ("119 of 365 days clear · heaviest
   August · longest clear run ahead, 19 days from Dec 13"), and the headline was
   **cut the same day** along with the per-month "light · 23 clear" line. Phil's
   objection was the right one: *the visuals say all of that without needing to
   read.* A run of blank squares is more legible than a sentence describing one,
   and a dark August is visible without being announced.

   The reasoning survives the cut — it is *why the view is shaded at all*, and
   it is still what the Year is for. Prose was simply the wrong medium for it on
   a surface whose whole argument is that you can see the answer. What stays:
   the **legend**, because a colour ramp with no key is a picture of a year
   rather than a reading of one; the per-day and per-month **accessible names**,
   which carry the same facts in words for anyone who cannot see a shade at all;
   and the chat's `read_calendar_load`, where prose *is* the medium and naming
   the run is exactly what it must do.
2. **Absence is drawn as absence.** A day with nothing on it is bare paper, not
   a tint. It is the strongest possible answer to half the question.
3. **The rule lives in the kernel** (`dayLoad` / `spanLoad` / `longestClearRun`
   in `_shared/dayShape.ts`), so the desk, the phone and the chat weigh the same
   Tuesday identically. `read_calendar_load` is the chat's twin and reads the
   same functions. A shade that means one thing on the desk and another in your
   hand is worse than no shade, because both look right alone.

**Making it fast enough to be a lens rather than a destination.** A view you
toggle through constantly has to be free to toggle. Two costs were rebuilt on
every click and are now paid once: **FullCalendar** was unmounted whenever a
non-FC view was up and cost ~111ms to reconstruct, and the **Year** costs ~150ms
to mount 365 cells. Both now live in one relative box, both absolutely
positioned at the pane's real size, hidden with `visibility` rather than
`display` — so neither is rebuilt *and* neither loses its geometry and has to
re-measure. The Year mounts lazily on first use and then stays, because mounting
it eagerly would move its cost onto app boot. The day math behind it is cached
per `DayCtx` (`buildYearLoads`), keyed on a **day-stable** `now` so the 30-second
clock tick doesn't throw a year away twice a minute.

What that does **not** fix, and is worth writing down so it isn't re-diagnosed
as a calendar problem: every nav-state change re-renders the whole Planner tree,
which measures **65–73ms on its own** — a rail tab switch, which touches nothing
about the calendar, costs the same. That is the floor under every view switch
and it is an app-shell question, not a Schedule one.

Standing this up found a pre-existing collision worth recording: `WeekBoard` had
its own `dayLoad`, measuring something genuinely different (how much of the
*work window* is spoken for, **including** unscheduled intentions, **excluding**
evenings). Two questions, so two names — it is now `dayCapacity`, and the kernel
test forbids a third. *Status: standing for the kernel / chat read — the Year
wall no longer paints load (D-128). The "does not draw dates" clause was
amended by D-127: dates are the map.*

---

**D-107 · 2026-08-15 · Nuvo's time blocks mirror to whichever calendar the user
actually has. The mirror resource is derived, not stored.**

The mirror — pushing Nuvo's own blocks onto the calendar your phone already
shows — was gated on `calendar_accounts.mirror_calendar_id`, which exactly one
line in `google-oauth/index.ts` ever set. So an iCloud-only user's blocks never
left the app (audit rank 3). iCloud is a **writable** provider; that was an
asymmetry, not a policy, and it is closed: a dedicated "Nuvo" CalDAV collection
is stood up lazily on first write, so an account connected before this existed
gets one without reconnecting.

The design decision underneath is worth keeping. Google hands back an opaque
event id that has to be **stored** (`tasks.google_event_id`), so a lost id
orphans an event nobody can find. A CalDAV resource URL is something the client
**chooses**, so the iCloud mirror derives its resource from the row id
(`mirror-mirrorUid`): PUT is an upsert, DELETE-404 is already-gone, and a
half-written mirror self-heals on the next reconcile. No new column, and no
state to fall out of sync. Two call sites that gated teardown on
`google_event_id` (recurring-series cancellation, and rollover) were leaving
blocks stranded on an iCloud phone and now don't.

The counterpart rule, which is the one with teeth: **Nuvo must never re-import
its own mirror.** `icloud-sync` re-discovers calendars every poll, so without a
guard every mirrored task would exist twice on every surface and count as busy
twice — the double-count that credited four projects' hours to the wrong domains
(D-085). Two independent nets: the mirror collection is dropped by URL (never by
display name — a user is entitled to their own calendar called "Nuvo"), and any
inbound event whose UID carries Nuvo's mirror prefix is skipped.

**Still one-directional: the app's version wins** — decided, not defaulted.
Phil chose it on 2026-08-15 over provider-wins and per-field LWW, **on the
condition that it stop being silent.** This is the only place in Nuvo that
actively discards something the user did, and a revert nobody warned you about
is indistinguishable from data loss.

So the warning goes where the mistake is made. The user is not in Nuvo when they
drag a mirrored block — they are in Apple Calendar on a phone — so no amount of
Nuvo UI reaches them. The only channel that does is the event itself:

- **Every mirrored block carries the line** in its description (`MIRROR_NOTE`),
  after the user's own notes: *"Moving or editing this here won't stick: Nuvo
  replaces it on the next sync."* Naming the consequence, not just the author —
  "Written by Nuvo" alone is a label, and a label doesn't stop a drag.
- **The mirror calendar says it too**, in the provider's own calendar info
  (`MIRROR_CALENDAR_DESCRIPTION`), set at MKCALENDAR / calendar-create time.
- **Settings → Calendars names the mirror.** It is deliberately absent from the
  synced calendar list (Nuvo writes it; syncing it back double-counts), which
  makes that line the only place in the app the calendar exists at all.

What this does **not** buy: Google's and Apple's own UIs still let you drag the
block. We can warn; we cannot disable. That residual is accepted, and it is the
reason Q-13 stays on the list rather than being closed outright.
*Status: standing.*

**D-109 · 2026-08-16 · A project is placed as ONE act, and project time on the grid
wears one shape — the sitting.**

Origin ⓞ: *"dragging the parent (the project) onto schedule I should visually see the
project slot and then if I drop it creates the project slot with the tasks inside."*

D-084 gave the crown's project rows *depth* — you could open one and drag its loose pieces
onto the grid, one at a time. But the row itself, which is the whole reason the crown
exists (**this project is what the week is for**), was the only thing on the rail you
couldn't place. So the manual version of "give this project time" existed at the wrong
altitude: five drags for one decision, and each drop produced an anonymous block that said
nothing about which project it served. Question Ledger **W2** — *if I only get three real
hours, where do they go* — is answerable only if putting them somewhere is one gesture.

Four parts, and each one is a rule rather than a screen:

- **The project drags whole, and the preview is the thing you're about to get.** The crown
  row carries its payload on the element (`data-project-*`), which the FullCalendar
  `Draggable` already mounted over the rail picks up — no second drag machinery, no second
  drop path. The in-grid mirror renders through the *same* `eventContent` as a real block
  with slot-shaped props, so what follows the cursor is the sitting itself: designation,
  the project's hue, the pieces it will hold, sized to their sum. A ghost that isn't the
  block you'll get is a ghost that lies about how much of the morning this claims.
- **Work that already has a time is offered, never moved.** The drop takes the *loose*
  pieces; anything already blocked elsewhere this week surfaces in a card at the drop
  point that names **where** each one is (`Thu 9:00am`) and waits for a press (P3). A count
  alone would make "move them in" a decision you can't check. Accepting it is one act and
  one undo, and the sitting **grows** to cover what it now holds — never shrinks, because
  you may have sized that block by hand. A project whose work is *all* placed drops an
  empty sitting and the same offer, which is the honest reading of the gesture.
- **One sitting per project, topped up in place.** Dropped onto a sitting that already
  exists, the work joins it. This is the same defect D-084 fixed in the re-plan (a second
  slot with the same project title standing beside the first), arriving from a hand instead
  of from the composer — so it gets the same answer, not a second one.
- **A piece placed from the crown lands in a sitting too, even alone.** Project time wore
  two different shapes on one grid depending on which row you happened to drag. It wears
  one now. Deliberately scoped to the crown (`data-task-project`): dragging the same task
  from Today is still "put this at 9am" and still makes its own block — the everyday
  reschedule is not the deliberate act of giving a project time.

**The designation is the other half, and it was already canon.** `glossary.md` has said
since D-041 that calendar blocks wear their kind as an eyebrow — `PROJECT · 3 TASKS` — and
only Plan the week's grid did. The Schedule said it with a `▸`, which asks you to learn a
glyph before you can read your own calendar, and the phone copied the glyph. One spelling
now (`blockDesignation`, `lib/slots`), worn by the ritual that proposes a sitting, the grid
that holds it, and both phone lenses; a test fails on a second spelling. The Schedule
leaves the count to its `2/3` progress badge and prints the project's name only when its
own title isn't already the name, and below the height that fits an eyebrow the designation
moves *inline* ahead of the title — a block sheds the least recoverable thing last.

**Which principles this strains, named rather than buried.** P10 (don't add a pool, a name
or a place): it adds **no** noun — a "project sitting" is the `slots` row with a
`project_id` that `applySlots` has written since D-084, and the word *sitting* was already
on screen in the ritual. P8 (one surface, one question): the reconcile card is a second
thing on the Schedule, which is why it is an *offer* that closes on Escape or any press
outside, rather than a modal on the common path. **Two smaller fixes fell out of building
it:** a project sitting's bar took the project's domain hue (every unpainted slot rendered
teal, project or not), and the drop hit-test now requires a real `data-slot-id` — the
preview wears `.evt-slot`, so it was hit-testing *itself* and offering to drop the project
into the block it hadn't made yet.

*Status: standing — typecheck, 1007 tests (6 new: the designation's spelling, and that no surface re-spells it) and both builds green. **Driven, but not against a
real account:** this container has no Supabase credentials (`.env.local` is gitignored), so
the dev server serves the login wall — confirmed, not assumed. Both gestures were driven
with a real pointer in a browser against the new `?sitting` harness (CalendarPane + a
fixture crown): the preview, the drop, the reconcile card, "Move them in" growing the block
60→135m, and a single piece landing in a sitting rather than a bare block. The phone's two
lenses were verified at `?daycal`. **What still needs eyes on real data:** the crown row's
drag against the macOS Tauri window-drag region, and a project whose loose work spans days.*

---

## 2 · Things we decided **not** to do

| # | The idea | Why not | Would change if… |
|---|---|---|---|
| **N-01** | Auto-schedule the day (Motion-style) | Removes the judgment the product exists to build; when it's wrong you have no model of why | Never — this is identity, not a feature gap |
| **N-02** | Multi-**player**: shared funnels, assignees, someone else's dashboard | Consensus objects blunt every altitude (D-003). ⚠️ **Not** an argument against multi-tenancy — that's D-024, and it's a yes | A separate product, not this one |
| **N-03** | A separate "event" entity for scheduled tasks | Doubles every sync path (D-001) | Never |
| **N-04** | Streaks, levels, XP, badges, karma, debt ledgers, a combined score, history on a surface — and running tallies of acts ("12 tasks groomed today"), which are a score however they glow (D-202). **Not** the celebrations of D-209 (the pop, the sweep, the stop, the Seal): a reward for this act, now, is juice; a number that accumulates across acts is an economy | An economy turns the work into the game; the juice keeps the work the game (D-209) | Never |
| **N-05** | Notion-style databases / custom fields | A blank canvas is a product you have to finish | Never |
| **N-06** | A fifth pool | The funnel's power is its small vocabulary (Principle 10) | Two independent instances prove the need |
| **N-07** | Push notifications for planning **nudges** | The app reports, you decide (Principle 4) | ⚠️ **Narrowed and partly overturned, 2026-08-13 (D-102, D-105); horizon of a lead widened 2026-09-04 (D-138).** Push itself is no longer refused — Phil ruled it acceptable **with explicit user consent**. What this row still refuses is the *nudge*: an unprompted message about your planning rather than about a commitment that is about to happen. That refusal stands regardless of consent |
| **N-08** | A native watchOS app for capture | Shortcuts → the `agent` endpoint already works on every watch, today, with dictation ([`APPLE_WATCH.md`](../APPLE_WATCH.md)) | We want a complication or an offline queue |
| **N-09** | Extracting `packages/design` fully now | Stub is enough while there are two consumers | A third consumer appears |
| **N-10** | Folding marketing into the SPA | D-018 | Never |
| **N-11** | Rebuilding the UI wholesale on Untitled UI React | Tried for real — a full overnight rebuild on branch `untitled-ui-rebuild` (2026-07-28: React 19, UUI tokens bridged under every surface, one RecordCard, focus-trapped dialogs; all gates green). Phil's feel test rejected the look, and a feel test has exactly one judge. Branch destroyed same day (tip `832ae43`, unreferenced). Transferable learnings noted before deletion: the React 19 upgrade is ~3 type fixes; workbox precaches nothing over 2 MiB; react-aria adds ~200KB to the bundle | A concrete new reason beyond cohesion — e.g. hand-rolled component debt starts blocking features — and even then, propose per-primitive adoption, not a wholesale reskin |
| **N-14** | Hard-gating the week on readiness — refusing a project that has no tasks | It's the version that only works with clean data (P7): an account mid-import, or an operator who really is holding a project in their head, gets blocked from recording something true. It also contradicts P4 and `readiness-model.md` §1 ("never commands, never shames, never auto-acts"), and a refusal in `bringIntoWeekPatch` would make the browser and the agent disagree about what a week can hold. D-064 uses friction with the cost named instead | Evidence that the notice is ignored often enough to matter — and even then, gate at the *ritual*, not in the shared kernel act |
| **N-13** | Replacing the orientation's rebuilt art with coach marks on the live app | A cold account has nothing to point at. `FirstRun` gates the shell on zero domains, so orientation opens with the domains they just named and **nothing else** — four of five ladder steps would spotlight empty surfaces, and an orb on an empty Inbox teaches less than a drawing of a full one (P7). D-059 forks instead, and the live door teaches by *making the thing exist* | Never as a straight swap. The live door already covers the real want; if it needs more reach, extend it — don't point at emptiness |
| **N-15** | Queuing recurring-series materialisation offline | Tried and reverted the same day. `materializeSeries` **reads server state** to work out which occurrences are missing, and `clearFuture` deletes by predicate — queued, you get a series row with no occurrences behind it: a recurring commitment that displays but does not exist. That is worse than an honest "needs connection", so the `field_ts` column and the `apply_patch` allowlist entry were backed out rather than shipped half-working (D-091) | Materialisation moves to a pure client-side computation over the already-cached occurrence set, so it needs no read to decide what to write |
| **N-12** | Pasting the video-call link into the event description | It's the *unstructured* copy of a structured fact (D-056): invisible to every client's Join button, doesn't move when the meeting does, outlives a removed conference, and can't be told apart from a link a human typed. `conferenceData` is the field they all already read | A provider Nuvo writes to has no conference field at all — and even then, say plainly that the link is pasted |
| **N-16** | A desktop **Agenda** (list) view on the Schedule | **Built, shipped, and removed within three days — 2026-08-14 to 2026-08-15.** It existed because the 2026-08-12 audit's rank 10 asked for it ("no agenda/list on desktop"), and that line was a *symmetry* observation, not a user need: the phone has a list because a 375px screen cannot draw a week grid, and the desktop, which can, gets nothing from a list it doesn't already get from Week. Phil used it and didn't want it. **This row exists so the same audit line doesn't rebuild it next quarter** — the audit's rank-10 row has been amended to say so too. Note carefully what this is NOT: the phone's `schedule` (List) lens predates all of this, is the phone's native idiom, and is untouched (D-044) | A *desktop* reason appears that Week genuinely can't serve — e.g. reading a range longer than a week in one scroll. Symmetry with the phone is not that reason, and "the audit says so" is not either |
| **N-17** | A public **affiliate marketplace** / partner portal, commission payouts, or in-app referral leaderboard | Wrong identity (P9 — quiet steward, not optimizer theater) and wrong scale (a handful of operators who love Nuvo need a personal **code**, not PartnerStack). Commissions imply Stripe Connect / tax forms / a second program for content partners who aren't customers. D-113 is the yes to personal codes; this row is the no to the marketplace wearing the same coat | A real non-customer partner is driving paid signups — then a *separate* affiliate program (Rewardful or equivalent), never folded into Settings or gamified |
| **N-18** | A **Download for Mac** CTA in the phone Settings | A DMG is not a phone act. Settings → About on the phone was offering a Mac installer because the About pane treated "not the Tauri Mac app" as "web", and the iOS PWA / TestFlight shell is web. The marketing site already is the download door (D-018, D-124). Same smell as D-123's upkeep-in-the-chrome: a desktop-rank act living on a phone surface because it was easy to put there | Someone on a phone is regularly the person who installs the Mac app for themselves — evidence, not a guess. Even then the door stays on nuvo.day, not in Settings |
| **N-19** | **Search, commands or a chat inside the capture door** (⌘K / ⌥Space) | Every one of them cost the one job. Search moved Enter onto any record your words *resembled*, so "call mom" opened an old task called "call mom about…" instead of adding yours; a leading space flipped the line into a chat; the command list made the empty state a menu. The door now does one thing — Task · Event · Slot — and reports "added" only once the write is queued (D-149). Navigation keeps its own keys and the spine; Nuvo keeps ⌘J; the phone keeps its Search screen | Desktop search comes back as **its own** door with its own key — never by re-sharing the capture line. A single line cannot both *add what I typed* and *find what I typed* without guessing which one you meant |
| **N-20** | **Pulling a task into the week because its domain has gone quiet** — the app picking the shortest open task in a quiet domain and offering it in Plan the week | It is the one pick with **no owner**: you never slated it, owed it (it didn't slip) or dated it. It chose by *length* and ignored *age*, so an old, small, loose backlog task — *"review metrics WR expectancy"* — arrived in the week from nowhere, and the person's first question was "where did that come from?" That is the app deciding (P4) and the week carrying something the operator can't account for (W1, A4). A quiet domain is already *named* by the Week's Plan conscience read (W5, D-061), which is the honest hand-off; D-062 already decided that naming needs no auto-pulled work behind it | A quiet domain becomes something you can **act on from the read itself** ("slot something here" — you pick the task), with a reader for it (D-062's trigger). Even then: you choose the task; the app never does |
| **N-21** | **Themes, materials and colour schemes** (Aurora, Flat, Terminal, Blueprint, E-Ink and their 27 schemes) | A planner with five faces has none. They were added for variety, multiplied every visual change by ~30 combinations, and kept glass and serif idioms alive that the product no longer wants (D-189) | Never as a picker. Light and Dark are the themes |
| **N-22** | **Removing the in-app chat** so conversation happens only in the user's own assistant over MCP (D-112) | Only true for the builder's own account (P16): the operator already talks to Nuvo through his own assistant; a stranger who just installed the iPhone app almost certainly has none set up. It would also take back a ledger answer: **D8** is answered by the chat's invite card (D-069), and the walkthrough's live door (O6) ends on asking Nuvo. The lock-screen chat widget (`nuvo://chat`, D-100), `?shortcut=chat`, the phone's ✦ launcher and the marketing site all point at it. Anchored 2026-11-13 (Q-15) | ⚠️ **Overturned 2026-11-13 by the operator (D-201)**, before the four conditions were met: "lets remove the chat. offer MCP connection" — "our engine suggesting things for schedule tasks, projects etc is more valuable than open ended chat". The objections stand and are carried in D-201 |

---

**D-069 · 2026-08-01 · Nuvo chat can invite people — by resolving who, never by
sending. The tap that mails a human stays in the user's hand.**

Chat could already create an event with `attendees`, and that was the problem:
`create_calendar_event` forwarded the list to `google-events`, which defaults
`notifyGuests` to true, so a model that guessed at a name could put mail in a
stranger's inbox with no confirmation anywhere in the path. D-046's consent step
lived in `DraftComposer` — the only door that existed when it was written. A
second door had quietly opened beside it.

**The split that makes this safe is structural, not a prompt.** The agent
**resolves and stages**; the client **sends**. `propose_invite` returns an
`InviteDraft` and writes nothing — no event, no mail — and `create_calendar_event`
routes any guest list into the same staging path rather than refusing (a refusal
the model can retry around is not a guard). There is deliberately **no agent tool
that puts an invite on the wire**, and `tests/invites.test.ts` asserts it: no file
under `supabase/functions/agent/` may name the `invite` action, forward
`attendees` to a create call, or mention `notifyGuests`. The send runs through the
composer's own mutations, so booking by chat and booking by drag produce the same
event — one act, two doors (root `CLAUDE.md`).

**The card is the confirmation, and it names people, not a count.** Recipients
render two lines (name over address — at rail width a single line truncates the
address, which is the half that decides who actually gets mailed), each labelled
with where we know them from (*Google · Apple · Met before*), each removable. The
question and the quiet option are `inviteConsentPrompt()` / `QUIET_HINT` in
`_shared/invites.ts`, imported by **both** the card and the composer, so the two
doors cannot word the ask differently. **Send invite** and **Add without
emailing** stay separate buttons; afterwards the card becomes a receipt that says
which one happened.

**Ambiguity is answered, never guessed.** `pickRecipient()` resolves a name only
when exactly one contact answers to it — every word of the query has to land, so
"Matt Hansen" separates the two Matts that "Matt" cannot. Two matches come back
as a question with candidates; no match comes back as *"I don't have an address"*.
Never the closest-looking row: that is D-046's fuzzy-match bug wearing a new coat,
and mail is not undoable. A complete address the user typed is always taken, and
flagged *not in contacts* when we've never seen it.

**Lookup reuses the picker's ranking instead of copying it.** `contacts(search)`
is security definer over `auth.uid()` and returns nothing to the service role, so
migration 50 moves the body to `contacts_for(uid, search)` and leaves
`contacts(search)` a one-line wrapper — one definition of "who do I mean by Matt",
two callers. `contacts_for` is granted to `service_role` only; a definer function
taking a user id as an argument is otherwise a cross-account read.

**What it still won't do:** send an iMessage. The screenshot that started this is
a group thread, and Nuvo has no business posting there — it reads the thread,
proposes the time, drafts the reply, and books the calendar half. And guests stay
**Google-only**: an Apple target now fails loudly with an offer to move it, where
before the guest list was silently dropped and the event created anyway.
*Status: standing — typecheck clean, 119 tests green (18 new), edge functions
parse, `npm run build` green, and every card state driven at 375px and desktop in
the running dev app via the `?invite` harness (recipient removal, the consent
sentence re-counting, the failure path). **Not yet deployed** — migration 50 and
the agent function are pending, and no invite has been staged from a live chat
turn in a real account. Re-verify there before calling the ledger row ✅.*

**D-070 · 2026-08-01 · The Review archive gets a gallery — inside the existing door, not
beside it.** Revises the navigation half of the 70/30 doctrine
([`weekly-review.md`](../weekly-review.md), decided 2026-06-19).

Phil's objection: every sealed week is already stored forever (*"the archive is the
product"*), so it isn't temporary — but reaching an old one meant walking `‹` one week at a
time, which makes a permanent archive practically unbrowsable. That's a real gap (**W7** —
"is this carrying a pattern?" needs looking at more than one week at once; it's also a
plausible Drift-detector, per brandscript §2). It is not a reason to reopen the part of 70/30
that's actually load-bearing: no third Spine section, no dashboard destination.

→ **`WeekArchiveGallery`** (`src/components/floors/WeekArchiveGallery.tsx`): a grid of past
weeks' emblems (`WeekEmblem`, already a pure renderer), newest first, named by distance
(`weekName`) with `weekSpan` beneath. Tap one, jump straight to that sealed week. Opened from
a small icon button beside the ‹ › walker **inside** the Week's Plan / Review floor on both
shells (`WeekPlanFloor.tsx` desktop, `WeekPlanCard.tsx`'s sheet on mobile) — not a new nav
item, not reachable any other way. `useWeekReviewList` (`hooks/useWeekReview.ts`) queries
every sealed `week_reviews` row, filtered to ones carrying a full report (skips the empty
placeholder rows `ensureRow` leaves behind). Degrades honestly on a fresh account: zero
sealed weeks renders one sentence, not an empty grid (Principle 7).

**Consequence, named rather than hidden:** this does nudge the 30% up slightly — a
jump-anywhere grid invites more looking-back than a forced one-at-a-time walk. The mitigation
is that the gallery only *reaches* Reviews; nothing about what a Review does once you're
inside one changed, so the forward-folding doctrine (every backward element hands something
forward) still governs the destination, just not the door to it.
*Status: standing — typechecked, driven in the dev app on desktop and at 375px, opened from
both the plan/review floor and the mobile sheet, past-week jump verified.*

**D-067 · 2026-07-31 · App-wide undo is two channels — toast for stakes, silent stack for
drags.** Fat-finger complete (and trash / ambiguous routing) need a discoverable Undo;
calendar drags must not spam toasts. One stack (`UndoProvider` / `useUndoStack`), two tiers
in `undoTiers.ts`:

→ **Tier A (toast + stack):** complete / reopen, trash, keyboard triage (`e`/`t`/`n`/`i`),
rail tab drops (D-063a destination labels), file-to-project. Coalesce ~1.5s into one toast
("3 tasks marked done"). Mobile's only recovery path.

→ **Tier B (silent stack):** calendar drag-drop / resize, slot & event moves, rail reorder.
Desktop recovers with ⌘Z; mobile drags back. No toast.

→ **⌘Z** at the root; stands down in inputs / contenteditable. No redo in v1. Agent card
undo stays on the transcript for now.

Closes the D7 failure mode (mistaken "finish") without violating P4 (neutral copy, never a
debt count). Extends D-063a; does not replace the rail-tab chip law.
*Status: standing.*

**D-068 · 2026-08-01 · The Find leaves the Review surface.** Phil: not valuable in
practice. The Review already answers W6 via landed projects + the completed-task
breakdown (by day / by domain). Find cards, story scenes, and the mobile teaser that
hinged on a Find are gone from the UI. `composeWeekFinds` / `week_reviews` Find fields
remain in the data path for now (sealed snapshots, optional narration) so we don't break
history — they just have no reader. Supersedes the "surface The Find" half of D-021's
product promise; the "at most one, hide when nothing notable" rule is moot while there's
no surface. *Status: standing.*

**D-069 · 2026-08-02 · The phone's record is the desktop record, and status is not the
headline.** Phil, on the mobile project/initiative record: "status is not important and
there's no way for me to add tasks which is problematic… I also don't see comments? This
should hopefully be a replica of what's on desktop." So the phone's detail sheet now
leads with the work and files the bookkeeping at the foot: **Week/Quarter → Tasks →
Comments → Momentum → Status**, where it used to be Status → Week → a read-only task
list and no thread at all. Tasks are editable on the phone (add via one free-text line
through `parseCapture`, toggle, delete-with-undo) — "scaffold it on the desktop" is not
an answer for a surface you carry. Comments are the *same* `RecordLog` the desktop
record mounts, not a phone copy. Status drops from five always-on chips to one native
`<select>` row; shipping still routes through `ProjectShipAssess`. *Status: standing.*

**D-070 · 2026-08-02 · The phone plans six weeks out, and the strip scrolls.** Phil:
four weeks is not enough runway — "not this month" had nowhere to land. The phone's
projects deck now reaches **six** weeks (`PHONE_WEEK_HORIZON`), which is more columns
than a 375px strip can show legibly, so the strip scrolls horizontally and the coverage
rows scroll in lockstep with it (one grid, two scrollers). The pool cell and the domain
icons are a pinned label gutter outside both scrollers, so "shelve it" stays reachable
from any column. The record's week picker takes the same horizon — a week you can drag
onto has to be a week you can tap onto. **Desktop is unchanged**: `OnDeckPlanner` and
the record rail's quiet band both keep the shared `HORIZON = 4` default, which is now a
prop rather than a constant. *Status: standing.*

**D-071 · 2026-08-02 · One hero per phone screen — the week you're standing in.** Phil,
on the mobile deck: "functionality is great but I find myself a little confused." The
deck stacked four full-weight bands (crown eyebrow · crown bar · the shaping line ·
strip · coverage) above a column head set in the same semibold sans as the section
labels, so the page's actual subject was the least prominent thing on it. The crown
collapses to one quiet line, and the column title becomes the hero in Fraunces
(`text-lead masthead`) like every other floor / day hero. The column head no longer
reprints `load/cap` — the strip cell directly above already carries that number — except
when over cap, where the warning is the point. *Status: standing.*

**D-072 · 2026-08-02 · Icon-only tap targets get a 44px hit box, not a 44px circle.**
Phil: "the close buttons for these things need to be larger overall on mobile, hard to
press." `.tap` only ever set `min-height`, so every ✕ / ‹ / ⋯ drawn at 32px stayed a
32px-wide thumb target. `.tap-icon` grows the *hit area* to 44×44 from the centre with a
transparent `::after` and leaves the drawn control exactly its old size — bigger target,
zero layout shift, nothing to re-tune per surface. Scoped inside the ≤767px block, so
desktop hit boxes are untouched. Applied to the bottom `Sheet` (which every mobile sheet
goes through), the detail sheet's back arrow, the chat close, search clear, the three
top-bar buttons, the trial banner's dismiss, task check/delete and the comment ⋯ menu.
*Status: standing.*

**D-073 · 2026-08-02 · The phone record's head is the desktop `Head`, and the sheet's
title row earns its keep.** Phil: "why are we showing the project card, we have title
there twice… top is a lot of misappropriated space." The name was printed in the sheet's
title row *and* again inside a bordered card below it, with the outcome and a progress
bar — three bands before the first section. Now there is **one hero**, named once (D-041):
the record body opens with the name in Fraunces (`text-display masthead`, editable) and
the outcome as the lead line under it, no frame — the sheet is already the card. The
title row, which has to exist anyway for Back / ✕ / the drag handle, carries the crumb
row at rest and cross-fades to the name once the hero scrolls past (iOS's large-title
collapse). Progress moved onto the section rules, where the desktop's `Sec` already draws
it. **The domain is now changeable on the phone** — the same `DomainPicker` the desktop
record wears, with the same cross-domain detach for projects and the same
takes-its-projects-with-it cascade for initiatives. The record no longer links *to* a
domain screen (desktop doesn't either); domain records stay reachable from global search.
Head height above the hero fell from ~135px to 81px. *Status: standing.*

**D-074 · 2026-08-02 · A bet is measurable from the phone.** Auditing D-073 across both
altitudes: the project record could be worked (tasks add / toggle / delete) but the
initiative record's **key results were read-only, and the section vanished when there
were none** — so a bet could never be made measurable from a phone, and "Measured" was a
readiness axis only a desktop could satisfy. The KR section is now always present with a
composer, and each result edits in place: name, current, target, unit, delete. Attainment
rides the section rule, matching the desktop record's `Sec`. Every section on all three
mobile records now uses one grammar — label · optional meter · the rule that doubles as
progress — instead of counts baked into the label text. *Status: standing.*

**D-075 · 2026-08-01 · Manifest `orientation: "portrait"` stays — and it is not the
landscape fix.** The mobile a11y pass flagged the PWA manifest's `orientation` field:
only an *installed Android* app honours it; iOS PWAs, mobile browsers and desktop ignore
it entirely, so it never addressed the real landscape bug (a sideways iPhone at 844×390
rendering the three-pane desktop shell). Kept deliberately — installed Android is the
one surface that can enforce it and the phone shell is a portrait design — while the
actual landscape fix lives in `useIsMobile`: a `(max-height: 500px) and (orientation:
landscape) and (pointer: coarse)` media clause that routes short touch viewports to
MobileShell on every surface. Don't mistake the manifest field for behaviour again.
*Status: standing.*

**D-076 · 2026-08-02 · In Aurora the app is three planes, and the chat is the one the app
rests on.** Phil brought a reference chat design and named the reason precisely: *"that
subtle border that wraps the whole app conveys that this chat fully understands everything
in the app."*

**First attempt was wrong and is worth recording.** I built *two* planes — a ground, and
one frame holding spine · work · chat side by side with a hairline between them. Phil
caught it against the reference: *"the right chat takes that layer while the rest of the
app is in a higher layer."* Re-reading the screenshot he was right — the backdrop photo is
visible **through** the chat, and the document pane is an opaque card floating above it.
Two planes flattens the whole idea; the chat has to be the substrate, not a neighbour.

So: `.app-ground` (deep paper) → `.app-shell` (frosted; **the chat is printed here**) →
`.app-canvas` (the app, raised, translucent, sliding left to *uncover* the chat). No
divider between sheet and chat — a divider says "two panes, one plane." `.atmosphere` sits
on the sheet with a new `--atmosphere-base` so it can go translucent without touching the
two lights, which is where the airiness comes from. D-019 holds: still painted once, still
continuous.

**Aurora only.** The other four materials kill `backdrop-filter` wholesale and E-ink zeroes
every shadow, so layered glass there becomes three flat rectangles pretending — worse than
the honest edge-to-edge they had. Scoped `html:not([data-skin])`; Flat/Terminal/Blueprint/
E-ink are untouched.

**Rejected:** (a) chat as a floating glass card in its existing rail slot — contained, but
no wrapping border, which was the entire point; (b) a true overlay slideout — covers the
work you're asking about, wrong trade for a planner. **Learned:** deriving `--ground` by
darkening `--bg` fails on already-dark materials — terminal's `--bg` is `rgb(11,14,10)` and
30% black gave 0.7/255 of separation. Dark grounds step toward `--line`. *Status: standing.*

**D-077 · 2026-08-02 · Only the user's line gets a bubble.** Nuvo's half of the
conversation runs free on the paper (`.agent-turn`) — no box, no fill, generous leading.
A reply boxed in `--surface-2` reads as a quotation from somewhere else and nests a frame
around the record cards inside it; unboxing is just "dissolve, don't frame" (D-019's
sibling) applied to the transcript, and it is where most of the reference design's space
and balance actually came from. What *you* typed keeps its bubble, because a quotation is
the one thing in the transcript that genuinely came from elsewhere. Per-turn actions
(copy · try again) rest at `opacity: 0`, come up on hover, and stay visible on touch.
`retry()` rewinds to just before the newest user turn so the retried answer *replaces*
the rejected one instead of piling a duplicate question onto the transcript. One
component, three surfaces (rail · phone `ChatPane` · ⌘K spotlight). *Status: standing.*

**D-078 · 2026-08-02 · When Nuvo has the candidates, the candidates go in the sentence.**
Any time a tool result or tool error hands the chat an enumeration of what the user might
have meant — `Candidates:` from an ambiguous project lookup, `unresolved` from
`propose_invite`, or simply two rows in context the words fit equally — the reply must
**name the options in prose**, by whatever tells them apart (the initiative a project sits
under, a person's full name), and *then* repeat them as taps. A bare "Which one?" or
"Which Matt?" is a **failed turn**: the user is being asked a question Nuvo was already
holding the answer to. This is what actually shipped when the rule was softer — terra put
both initiatives in the suggestion buttons and left the message body saying only "Which
**Build Dayspring Support Infrastructure** project should I update?". Correct buttons, and
still the 2026-08-01 bug from the user's side. So: the `<suggestions>` block is a shortcut
for the thumb, **never where the information lives** — it doesn't survive being read back,
read aloud, or rendered on a surface that doesn't draw buttons. The mirror half of the rule:
when the user answers ("the one tied to Get Dayspring into the Public"), that is a
disambiguator, not a new topic — call the tool again with the narrowing, and never end that
turn without it. *Status: standing.* Pinned by `structure-ambiguity-shows-the-options`,
`structure-spends-the-answer`, `invite-asks-when-a-name-is-two-people`.

**D-079 · 2026-08-02 · A tool result's instruction is a shipped constant, not prose the
battery retypes.** `supabase/functions/agent/toolNotes.ts` (pure, zero imports) owns the
`note` strings a tool result carries; `tools.ts` sends them and `tests/agent/scenarios.ts`
imports the same constants for its scripted results. The invite-disambiguation scenario had
been scripting a bare `{unresolved: […]}` while the deployed tool sent a `note` telling the
model what to do with it — so the battery was grading the chat against a *weaker*
instruction than production, and the pin failed for a reason production didn't have. Same
law as the planning kernel and `prompt.ts`, one layer down: **never put a rule where the
battery can't reach it, and never let the battery test a copy.** *Status: standing.*

**D-080 · 2026-08-02 · Who an event is with never picks a calendar — and never picks the
tool either.** The 2026-07-28 incident (a call with Tiffany Souers landing on a long-hidden
"Women's" calendar) is pinned as an invariant over *whichever* tool writes the event, not as
`create_calendar_event`. An event with another human routes through `propose_invite`
(D-069/D-046), so a pin that demanded `create_calendar_event` for "add a call with Tiffany
Souers Thursday at 3pm" was failing turns that obeyed the invite doctrine perfectly — two
correct rules, one scenario asserting their collision. The rule that belongs to the incident
is narrower and holds either way: **the subject of an event, and who it is with, never
select a calendar.** A pin should assert the invariant it was born from, not the code path
that happened to carry it that week. Applies equally to `cal-named-calendar-wins` — a
calendar the user *named* outranks their stored default, whichever tool carries it.
*Status: standing.*

**D-081 · 2026-08-02 · A conformance expectation that a correct chat cannot satisfy is a
bug in the battery, and it can hide the bug it was written to catch.** Four of the six
scenarios in this pass were not chat failures at all. `avail-from-windows-only` demanded
`pm` immediately after the hour, so every correct "1:00–2:30 PM" failed while the chat read
`todayOpenWindows` exactly as prompted. Three more asserted `calledTimes(<tool>, 1)` for a
call made in a **seeded `{assistant}` turn** — the harness only runs the model on the last
user message, so that call cannot happen. On `slot-add-to-existing` that mistake was
actively harmful: the count of 1 was satisfied *by the duplicate slot*, so the wrong number
concealed the exact bug the scenario is named for, and it read green. The rule: when a
scenario goes red, **establish whether the chat or the assertion is wrong before touching
the prompt** — a prose fix aimed at a broken assertion makes the prompt worse and the score
no better. For a "don't do it twice" pin after a seeded turn, the number is 0.
*Status: standing.*

**D-082 · 2026-08-02 · A suggestion's `message` is a tool argument, not prose — it carries
whatever actually resolves.** Live, the same day D-078 shipped: *"9am friday Stampede
Meeting with ryan weeks"*. That contact is a **Met before** row — harvested from calendar
attendance, so it has no display name, only `ryancweeks@gmail.com`. `pickRecipient` matches
words against handles (the name's words + the address's local part), so with no name the
only handle is `ryancweeks`: `ryan` prefixes it, `weeks` does not, and it fell through to
the fuzzy branch — which is deliberately never auto-taken, so a typo can't invite a
stranger. Result: `ambiguous` **with a single candidate**. Nuvo asked. Phil tapped *"Use Ryan
Weeks"*. The agent re-called with that same name, ran the identical failing match, and asked
again. **The question was unanswerable in the terms it was asked** — only pasting the
address ever worked. Two rules follow. (1) The human sentence stays human, but the tappable
`message` must contain the exact resolving token (the address), because words that just
failed to resolve will fail again — and D-078's "no email addresses in the prose" was being
read as covering the button too, which is what produced a dead-end tap. (2) **One candidate
is a confirmation, not a choice**: say who you have and that it's the only match, rather
than staging a "which one?" over a list of one. Pinned by
`invite-one-candidate-is-a-confirmation` and the new `suggestionsResolve` assertion — a
check that reads suggestion *messages*, because counting suggestions and reading prose both
saw this turn as perfect. *Status: standing.*

**D-083 · 2026-08-02 · The people the user works with are in scope.** Chasing the above,
`invite-lookup-is-read-only` was flaky at 8/10 — *"what's Matt's email?"* was sometimes met
with "I'm a focused planning partner — ask me about your schedule, tasks, or goals." The
Scope block listed planning, scheduling, structure and review, and **never mentioned
people**, so a contact question read as off-topic against the prompt's own definition —
while `find_contact` sat in the tool list built to answer exactly it. A shipped tool the
prompt gives no permission to use is a coin flip. Meetings are made of people: "who was on
that call?", "have I met her before?" are planning questions. Look them up; never turn one
away, and never answer one from memory. *Status: standing.*

**D-084 · 2026-08-05 · Work that has no time gets an act that gives it one — not only
three ways to give up on it.**

A project on this week's slate grew a task on a Wednesday, which is what projects do. It
landed in dead space: on a project the week claims to be moving, while itself off the week,
off the calendar, and outside the project's own sitting. The origin ⓞ: *"it actually
technically goes dead space… it just lives in the shadows within this new project."*

**The cause was an altitude mismatch, not a missing screen.** Bringing a *project* into a
week has been manual for a long time — On Deck's drag, the ritual's Projects step, the
phone — all writing `bringIntoWeekPatch`. One altitude down, `suggestPull` is the only
function that knows a week's on-deck projects' open work IS the point of the week, and it
had **exactly one caller in the repo**: the plan draft. So the act of giving project work a
time existed *only inside the automation*. **We had built the automated version of a flow
with no manual version** — the inversion of our own rule that AI automates a proven flow.

The app already saw it. `weekPlacement().looseMins` counted the orphan, and the Week's Plan
row said *"1.5h of what's left has no time this week"* mid-week (D-060). But every act
offered was a deferral — another week, next week, off the week. D-039 built the remedies
for *"it doesn't fit."* Nothing answered *"it fits — find it time."* So:

- **"Find it time this week"** now sits **first** on that row's panel, above the three
  deferrals. It composes with `composeWeek` (`lib/compose`) over the week's real remaining
  open time — the same composer the ritual uses, so the manual act and the automated one
  place work identically. It proposes and waits for a press (P3), and states what still
  won't fit rather than dropping it (P6). Reaches the phone for free: the panel already
  renders in the mobile Week's Plan sheet.
- **The Schedule's week crown opens.** Each project row in `WeekPanel` discloses its loose
  pieces, stamped `data-task-drag` — the attribute CalendarPane's FullCalendar `Draggable`
  already watches across the whole rail. No new drag machinery, and the manual gesture now
  exists at the altitude that was missing it.

**Rejected: a third rail tab (Projects, beside Inbox and Today).** It was the proposal on
the table. It is a fourth pool on the rail, and P10's bar — a new abstraction needs a second
instance — isn't met by a pool whose contents were *already on the rail*, read-only, in the
crown. Giving the existing pool depth costs no new noun and no new destination. Kept the
word already on screen, **loose**, so nothing entered the glossary.

**Two silent defects surfaced with it, both fixed.** (a) `applySlots` never wrote
`slots.project_id`, so nothing could ask whether a project already had a sitting this week —
which is *why* a top-up was impossible. (b) Consequently, re-planning mid-week INSERTed a
**second slot with the same project title** beside the first (`keptTasks` drops already-placed
siblings, and `commit()` only ever inserted). A sitting is now topped up in place: it keeps
the day and time it already holds, and only grows to cover what's being added.

**The gate held.** `block()` and `assignToSlot()` don't stamp `sprint_id`, so a naive drop
would have written a `do_date` with no week behind it (P2). Crown rows carry
`data-task-week`, and the drop commits them to the sprint in the same gesture; the composer
path ensures the week via `ensureWeek()` before writing. Placing project work is a
deliberate act, not the same-day reactive capture P2 exempts.

**Out of scope by decision:** whether Plan the Week's *placement* step is redundant with the
Schedule. It is a real question — the ritual decides *which projects* and *which loose work*,
and then places in a second grid — but Phil's call was to leave the ritual alone. Not logged
as an open question; recorded here only so the omission is deliberate.

→ **Extended 2026-08-05 · the other half: what HAS a time.** Shipping the loose half alone
left a lopsided app — you could see by name everything homeless and still nothing that was
placed. Asked directly ("does this show which tasks have a time block?") the answer was
*no, it shows the inverse*, and the gap ran deeper than the crown: **the project Record was
silent about time entirely.** `floors/TaskList.tsx` rendered checkbox · title · duration ·
KR chip · delete, and a grep of `src/components/record/**` for
`start_time|do_date|slot_id|scheduled` returned **zero matches** — while the row's own
`VTask` prop already carried `doDate`, `slotId` and a derived `status: "scheduled"`. The
data was in the props, unread. So "which piece of this project has a Thursday block" was
answerable only by opening every task's SlideOver in turn.

- **The crown discloses both halves** — *has a time* (day + start, not draggable: they're
  on the grid, and a second place to drag one thing is a second answer to one question, P8)
  and *loose* (unchanged, still draggable). The pill states the split (`3 of 5 placed`), and
  goes grey rather than amber once nothing is homeless (P9).
- **One pass, not two filters.** `splitFor` partitions in a single loop over
  `isPlacedInWeek`. Two independently-written predicates showing lists side by side is
  exactly how a task ends up in both or neither; a test now asserts the partition.
- **Both records say when.** `whenText` distinguishes three genuinely different
  commitments — a block (`Thu 9:00am`), a sitting (`Thu · in a sitting`, since the slot
  holds the clock), and a day with no block (`Thu`) — and is shared by the desktop record
  and the phone's, so one shell can't answer what the other can't. `VTask` gained a
  `startTime` pass-through it had always dropped.
- **Silent when there's no time.** Backlog work is *deliberately* undated, so stamping "no
  time" on every row would dress a decision up as a debt (P4, P9).
- **`TaskRow` untouched.** Its no-clock rule — *"the calendar sits inches away rendering the
  very same block"* — is correct **for the rail**. A record has no grid on screen to
  restate.

→ **A comment in `LeftRail` was simply false.** It justified merging the planned and
scheduled sections with *"a blocked task already shows its time."* `TaskRow` never shows
it, and in fact **suppresses** the date label once `start_time` is set — a scheduled row
renders strictly *less* than an unscheduled one. So the desktop Today list lost the
scheduled/unscheduled distinction in both the grouping and the row, on the strength of an
affordance that does not exist. The comment is corrected. **Whether the split should return
is left open on purpose** — that's a product call, not something to settle inside a fix.
(Mobile still keeps its "On the clock" header, where no grid sits beside the list.)

→ **Correction 2026-08-05 · the crown's drag never worked. Three blockers, all shipped.**
The rows carried `data-task-drag` and the ghost followed the pointer, so it *looked* built —
but nothing could land. Recorded rather than quietly patched, because each one is a trap the
next draggable surface will walk into:

1. **The drop couldn't find the task.** `CalendarPane`'s `tasks` prop is the **render set**
   (inbox · today · sprint · scheduled · anytime · slot children). A project's loose work is
   deliberately in none of them — no `do_date`, no `start_time`, no `sprint_id` — so
   `findTask` missed and `onReceive` called `info.revert()`. Fixed with `resolveDropTask`,
   kept **separate** from `tasks` on purpose: that set also feeds `fcEvents`, so widening it
   to fix a lookup would start drawing untimed work on the grid.
2. **`WeekBoard` had the identical gap** in the Spread view (`taskById` over the same five
   pools, bailing at `if (!task) return`). Same resolver threaded through. Its sprint stamp
   was already correct.
3. **On macOS the drag moved the WINDOW.** The crown lives inside the rail's
   `data-tauri-drag-region="deep"` zone, so a row drag was a window drag. `TaskRow` and the
   rail's task list already carry `data-tauri-drag-region="false"` for exactly this; the
   crown had never needed it because it had never offered anything to drag.

**The lesson worth keeping:** a drag affordance is four things — the source attribute, the
drop resolving the id, the write, and the platform not stealing the gesture — and a
typecheck proves none of them. This is precisely the class of defect the "verify in the
running app" rule exists to catch, and it shipped because that step was skipped.

*Status: standing — typecheck clean, 376 tests green (3 new: the shared placed/loose
predicate and its partition), web + desktop builds green. **Not driven in a running app:**
this remote container has no Supabase credentials (`.env.local` is gitignored), so the dev
server serves the login wall — confirmed, not assumed. Everything below the UI is covered
by tests; what needs eyes is the crown's two groups and its drag, the proposal panel, the
per-row time in both records, and a mid-week re-plan producing one sitting rather than two.*

**D-085 · 2026-08-06 · The Domain wall shows the week's *shape*, not its share — and
"hidden" means hidden from the ledger too.**

Origin ⓞ: *"most of my time is definitely spent at SCE. why or how is that not
reconciled?"* The wall read **SCE 4.3h · 23%** for a week that actually held **27.9h** of
SCE meetings. Three causes, compounding — the first two are bugs, the third is this
decision.

1. **The calendar contributed exactly zero.** `useExternalEvents` ran an unbounded
   `.select()`. PostgREST caps that at **1000 rows and returns them in physical order**, so
   the domain ledger's 13-week window (1,363 rows) came back as the *oldest* 1000 — **not one
   event from the current week**. Every hour on the wall was a completed task; every meeting
   was invisible. This is the **third** incident from the same cap (see the routing loop, and
   `useEventRouter`'s own paged key set) — the pattern is now: *any list query whose result
   set is a **set** rather than a page must page.*
2. **`event_domain_routing` was truncated the same way** (1,342 rows, 1,000 read), so the AI
   router's cached verdicts silently reverted to "unattributed."
3. **Hidden calendars were still in the ledger** — and that is the interesting one, because
   fixing (1) would have made it *worse*. Phil's SCE work calendar is mirrored into his
   personal Google account, and his iCloud family calendar into a second one; **24 of this
   week's 35 SCE events exist twice**. Counting both would have shown ~50h of SCE. So:
   **what the user takes out of the busy math comes out of the hours ledger too.** One rule
   (`ActualsFilter` in `eventActuals.ts`), applied by `buildVertical`, `buildWeekEvidence`,
   and the AI router — which now also stops spending completions on time it would never
   count. **A mapping does not override a hide**: if you want hidden time counted, unhide the
   calendar. Phil, asked directly about the ~8.5h/wk of church calendars that are hidden *and*
   unmapped: **leave them out.**

**The visualization.** The read was a 100%-stacked share bar. A share cannot tell a 40-hour
week from a 4-hour one, and it flattens *when* into a percentage. Replaced with **seven day
columns** on an absolute scale (floor: an 8h day), stacked by domain in one stable order,
today in `--signal`, days still ahead as open `--slot` track. Offered against two
alternatives (hours-vs-vow bars, both-with-a-toggle); Phil picked the day shape — *"which
days got eaten"* is the question he was actually asking.

**Known and deliberately not fixed here:** a day column sums attributed minutes, so
concurrent time double-counts — Monday reads 16.5h against ~8.8h of union calendar time plus
task estimates. The share bar hid this; the day view exposes it, which is an argument for the
day view. Making a day the *union* of busy minutes (splitting a contested minute between
domains) is a real change to what `investedThisWeek` means and belongs in its own decision.

*Status: standing — typecheck clean, 423 tests green (7 new in `tests/event-actuals.test.ts`,
1 pre-existing agent-prompt baseline failure untouched), web + desktop builds green, driven
in the running dev app against real data: SCE 4.3h/23% → **27.9h/51%**, and the week's shape
renders at 768px with no overflow.*

**D-086 · 2026-08-07 · The Domain comes to the phone at full parity — as the fifth tab,
over one shared voice.**

Origin ⓞ: *"mobile view of domains. Full desktop feature parity. There's now room on
bottom bar."* The anchor altitude was the only one you couldn't reach on a phone: the bar
carried Calendar · Tasks · Projects · Initiatives, and a domain was reachable only by
accident — a global-search jump into a thin sheet with a pulse, a target field and a task
list. Q7 (*"am I being faithful in what I've been given?"*) was answerable **only at a
desk**, which is the wrong place for it: the question shows up on a Tuesday night, not
during a planning session.

**What shipped.** Domains is a fifth bottom-bar destination (all five labels fit at 375px,
57px tall — measured, not assumed). It opens the **wall**: the week's shape strip, then
one card per domain carrying the living sigil, the state word, the vow, the Gain numbers
and the "routes clean" mark. Tapping one opens the **open domain** in the shared detail
Sheet, now carrying everything the desktop plate does — the sigil hero and faithfulness
voice, the 13-week pulse against your intent, the Gain (quarter · week/target · streak ·
blocks) with the deep-work/meeting split, what you've built, the portfolio with each bet's
outcome-vs-build bars and at-risk chips, Nuvo's read, the grooming workbench, ＋project /
＋initiative, and delete. The two things the phone does its own way: the sigil form and the
domain's light are a disclosure under the hero rather than hover-revealed corner chrome
(there is no hover), and "Parked here" is an editable list with a composer rather than the
desktop's count, because capture on a phone is the point.

**The decision that matters is not the tab — it's that neither shell owns the domain's
voice.** "Quiet for 9 days", "needs grooming", the four sentences of Nuvo's read, the
week's shape and the shipped list now live in `lib/domainRead.ts`, and the marks that draw
them in `components/domain/DomainParts.tsx`. Both shells import both. The desktop floor
lost ~490 lines and gained nothing; the phone got parity for free. This is the same rule
as the planning kernel (D-032, `planningRules.ts`) applied one altitude up: **a domain that
reads "quiet for 9 days" at a desk says exactly that in your hand, because there is only
one place that sentence is written.**

**Verification.** No account credentials exist in a fresh container, so the surfaces were
driven against fixtures instead of guessed at: `?domains` (`mobile/DomainHarness.tsx`)
mounts the wall, the open domain (tended · quiet · never-touched) **and the desktop floor**
over one fabricated store, so a divergence between the shells is a difference you can see.
Interactions driven, not assumed: tapping a wall card opens that domain, the composer parks
a real task, the form/colour disclosure writes through, the routing workbench opens. Ten
colour swatches can't be 44px in a 375px row, so the drawn circle stays 32px and
`.tap-bloom` grows the hit area — every control in the open domain now clears 44×44 at
375px, audited in the browser with the mobile media query actually applied.

*Status: standing — typecheck clean, builds green (web + desktop), 382 tests green (the one
pre-existing agent-prompt baseline failure untouched), no horizontal overflow at 375px in
either theme.*

**D-087 · 2026-08-07 · A tapped suggestion says the label, not the message — the button
does the talking.**

Origin ⓞ: *"I press a button and it literally will send the underlying message in the
message. That feels awkward, like putting words in my mouth."* The transcript rendered the
suggestion's `message` as the user's own line, which was already impossible to write well,
because D-082 had settled that **the `message` is a tool argument, not prose** — it has to
carry the thing that actually resolves. So the two rules collided in the worst possible
place: tapping *"Ryan Weeks"* made the transcript claim the user had typed
*"Use ryancweeks@gmail.com"*. Same failure with a seeded turn — the event sheet's *"Ask
Nuvo to help prepare"* wrote a whole constructed paragraph (title, time, location) into the
user's mouth, and *"Plan with Nuvo"* said *"Help me plan this week."* Nobody talks like
that, and a transcript that misquotes you is a transcript you stop trusting as a record.

**The split.** `AgentMessage` gains `display` — what the user *did*, kept apart from what
Nuvo *hears*. `sendMessage(text, files, { display })` sends `content` on the wire, exactly
as before, and renders `display` in the transcript. The label never reaches the model, so
it can't be mistaken for an instruction; the resolving token never reaches the page, so it
can't be mistaken for something the user said. `AgentSuggestionChips` now hands its caller
the whole suggestion rather than the message alone — a caller given only the message
*cannot* tell the transcript what was pressed, which is how this shipped in the first
place. All three chat surfaces (rail · phone `ChatPane` · ⌘K spotlight) and both seeded
turns route through it, and `retry()` carries the label so a retried tap is still a tap.

**A pick is not a bubble.** D-077 gave the user's line a bubble because a quotation is the
one thing in the transcript that came from elsewhere — but a tap is not a quotation, it's a
point. So it renders as `.agent-bubble-pick`: a quiet pill with a ✓, lighter than the user
bubble on purpose, because **pointing is a smaller act than speaking**. The wire text stays
reachable as the pill's `title` and nowhere else. The rejected alternative was sending the
turn *silently* — nothing in the transcript at all, which is what the ask literally
described. It loses the record: scroll back an hour and there's an answer to a question you
can no longer see yourself having answered. A concierge doesn't repeat your order back
verbatim and inflated, and doesn't stay silent either — they confirm the choice in one
short line. That's the pill.

**What this asks of the prompt (unchanged, now load-bearing).** The `label` was already
specified as the human sentence and the `message` as the resolving token; that split is now
what the user reads as their own voice, so a label written as instruction-to-Nuvo rather
than in the user's voice is now a visible defect rather than a cosmetic one. No prompt edit
shipped with this — the existing labels read correctly as speech — and changing the prompt
gates on `npm run eval`, which needs a live model this container has no key for.

**Verification.** No account credentials exist in a fresh container, so the transcript was
driven against fixtures at `?chat` (`AgentPickHarness.tsx`, precedent `?invite` / `?meet`):
desktop rail and phone column side by side, seeded with the two shapes that fail loudest —
the D-082 address and the event sheet's paragraph — plus a live chip row, so tapping was
exercised, not assumed. Confirmed the pill renders the label and never the wire text, in
both themes, with the ✓ sitting on the first line of a wrapping label.

*Status: standing — typecheck clean, 386 tests green (the one pre-existing agent-prompt
baseline failure untouched, as in D-086), no horizontal overflow at 375px in either theme.*

---

**D-087 · 2026-08-07 · A ship is a touch. Quiet after finishing is not quiet before
finishing, and the domain speaks in weeks because it is measured in quarters.**

Origin ⓞ: *"I go to domain, it says this has been quiet for 7 days for Stampede when in
fact I finished a major project this week. So that's not only untrue, the signal is really
quite the opposite."*

**The input was incomplete — the same failure shape as D-085.** `Domain.lastTouchedDays`
was derived from exactly two sources: completed **tasks** and attended **calendar events**.
Shipping a project stamps `projects.shipped_at` and nothing else, and the ledger never read
it. So a finish line reached the domain only by the accident of a task that happened to be
checked off — and three ordinary ways of finishing produced silence instead:

1. ship a project carrying no tasks;
2. ship with the **drop** verdict — `ShipAssess` trashes the leftovers, and trashed rows are
   filtered before the ledger, so **finishing deletes its own evidence**;
3. ship a project whose last task closed the week before (the reported case).

The failure was therefore *correlated with finishing well*: the more decisively you closed
something out, the more neglected its domain looked. **The wall punished completion.**

**But the missing input was only half of it.** Days-since-last-task measures **liveness**,
not faithfulness — and the domain exists to answer Q7, *am I being faithful in what I've
been given?* `overview.md` opens by stating the product's purpose — *"so a week of being
busy is never mistaken for a week of being faithful"* — and this signal did the inverse: it
mistook a week of not-being-busy for a week of not-being-faithful. It also alarmed at **3
days** and rendered `warn` → `var(--signal)`, which is red-alert styling for a non-urgent
state — P4's own *violated when* — while `overview.md` sets the domain horizon at **a
quarter**. That is day-altitude urgency on a quarterly instrument, and it is how "quiet for
7 days" turned into an accusation. **D-061 had already ruled the tone** (*"never shame a
quiet domain, since sometimes weighting elsewhere was right"*); it was simply never wired to
this surface.

**What shipped.**

- **Finish lines fold into the ledger** (`buildVertical`), contributing a **touch, not
  hours** — never into `investedThisWeek`, the 13-week pulse or the day columns, because an
  hour is a thing you can point at and a ship is not a duration (P6). Fixing the *input*
  rather than the readers means the sigil glows, the weekly **Pull** stops proposing a "get
  back to it" task because that domain is starving, and Standback stops nominating it as the
  quietest — all without touching a single surface.
- **Drift and delivery are told apart.** `DomainState` gains a `because`
  (`kept · shipped · resting · drifting · unstarted`) rather than a third `tone`: `tone` is
  consumed as `=== "lit"` at four sites driving ~14 style ternaries, and an unhandled third
  value would silently fall into the *quiet* visual branch — painting a just-shipped domain
  as neglected, with no compiler error anywhere.
- **The voice is restrained on purpose.** A freshly shipped domain names the ship in the
  hero and says **nothing** in Nuvo's read — no affirmation, no forward-fold. Saying it
  twice would make it a trophy, and P9 rules out the badge register. Once the glow passes:
  *"You shipped X here 30 days ago. It's been quiet since — that's what finishing looks
  like."* Rest after delivery is the shape of completion, not a lapse.
- **Quiet re-scaled to domain altitude.** Nothing is said below **two weeks** — the pulse
  above already draws it. Past that it speaks in weeks and carries the kept-count as
  evidence (*"3 of the last 13 weeks kept"*), which makes a gap read as a trough in a
  rhythm; when the count is zero there is no rhythm to point at, so it states the gap once
  and stops. Every `warn` in the rhythm read became `info` / `good`, and the quiet chip gave
  up `--signal`, which P9 reserves for **now**.
- **The 99 sentinel is gone** — `lastTouchedDays` is `number | null`. `99` was silently
  plausible: it read as a number everywhere and made a domain last touched 120 days ago
  claim *"no time has been kept here yet"*, which was false. `null` made the compiler
  enumerate all 13 readers, which is the D-085 lesson turned into a mechanical check.
- **Shipped work is filed by when it shipped**, not by when it was due — `shipped.ts` groups
  on `shippedAt` with `targetDate` as the fallback for initiatives. The rail's own comment
  had justified `targetDate` as "durable and reconstructable"; that argument is right about
  counting **wins**, but `shipped_at` is equally stored and was **backfilled** to
  `target_date` by migration 35, so it is never thinner and usually truer — the same call
  the kernel already made (*"`shippedAt` is the only honest answer — `targetDate` is when it
  was DUE"*). This also un-hides completed projects with no finish line set, which were
  invisible on the Gain rail forever. **Historical Gain counts move on deploy** — expected,
  not a new bug.
- **Two P11 collisions closed.** `stateOf` said "Groomed" for time kept while `clarityOf`
  said "needs grooming" for routing — three lines apart on the same mobile hero. Faithfulness
  takes **Kept** (already its verb); routing keeps **grooming**. Both are now in the glossary,
  along with **Shipped**, which had no entry at all.

**Known gap, deliberately not closed here:** initiatives have no completion stamp — there is
no `initiatives.shipped_at` — so only projects fold into the ledger, and initiative grouping
still falls back to `targetDate`. A schema change shouldn't ride a bug fix; logged as Q-12.

*Status: standing — typecheck clean, builds green (web + desktop), 415 tests green including
15 new ones over the real `buildVertical` (the one pre-existing agent-prompt baseline failure
untouched, verified identical on the base commit). Driven at `?domains` at 375px and 1440px:
the reported card now reads **SHIPPED** with a glowing sigil, no horizontal overflow, and
both shells agree — which is the divergence check D-086 built that harness for.*

**D-088 · 2026-08-07 · A parented task belongs to its parent's domain. The stored
`tasks.domain_id` is a cache, and the cache was outvoting the truth.**

Origin ⓞ: *"confused. i shipped something this week which is great but showing 0 hours/this
week."*

The open domain read **Shipped Get Stampede Ready for ATC Review yesterday** in the hero and
**0h / 0h this week · 0wk current streak** in the row beneath it. Both were true statements
from the same ledger, which is what made it hard to see.

`tasks.domain_id` is a *denormalized copy* of the parent's domain, stamped at the moment the
task is filed (`setProject` writes `domain_id: p?.domainId ?? task.domain_id`). It goes stale
the instant the project is re-homed — and nothing re-stamps it. Every reader in the app then
asked the copy **first**: `t.domain_id ?? project?.domainId ?? initiative?.domainId`. The
fallback chain existed, but it only ran when the copy was *missing*, never when it was
*wrong*. Live data:

| Stampede project | done tasks | `domain_id` they carried |
|---|---|---|
| Get Stampede Ready for ATC Review | 9 (7.75h **this week**) | Frontier |
| Stampede v3 | 5 | Trading |
| Stampede marketing website | 7 | Trading |
| Meridian Phase 2 | 7 | **null** → resolved correctly |

The only project whose hours reached Stampede was the one whose tasks had *no* stored domain
— the case where the fallback was allowed to run. Frontier and Trading were quietly inflated
by exactly what Stampede was missing, so no total looked wrong anywhere; only the attribution
was.

**The rule, in one place:** `resolveDomainId` (`src/lib/vertical.ts`) — if a task has a
project, the project's domain wins; if it has an initiative, the initiative's does; the
task's own id is authoritative only for a **loose** task, which has no parent to ask, and
remains the fallback when a parent has no domain of its own. `buildVertical`'s ledger derive,
`taskDomainColor`, `taskDomainId`, the rail, the task list, the task sheet and the SlideOver
all read it. The stored copies stay in the database and are simply no longer consulted for
parented rows — no backfill, because a derive that ignores the cache can't go stale again.

**The general lesson (third time — D-085, D-087, now this):** the domain ledger has been
wrong three times and never once by miscalculating. It was wrong about its *inputs* — a
truncated query, a missing source, and now a trusted stale copy. A number that is arithmetically
correct over the wrong rows is the failure mode this subsystem actually has, and `??` chains
are where it hides: the operator that means "when this is missing" reads as if it means
"when this is wrong".

*Status: standing — typecheck clean, 20 tests over the real `buildVertical` including three
pinning the precedence (parent wins · loose task keeps its own · fallback when the parent has
none). Verified in the running dev app: Stampede's week went 0h → **7.8h**, Frontier 10.6h →
5.3h.*

---

**D-089 · 2026-08-07 · *Vow* and *faithfulness* are retired. A domain's line is a
**mandate**; the axis is **showing up**.**

Origin ⓞ: *"can we remove faith language from these domains. 'vow' 'kept faith' — makes no
sense to me and wont make sense to others."*

[`brandscript.md`](./brandscript.md) §10 explicitly blessed both words: D-027's register table
listed **vow · faithful** under "tangential — in", the column for words that carry moral
weight and are *fully usable by anyone*. The test was: would a reader who shares none of these
convictions still find this the most precise word, or would they feel addressed as an
outsider? On the running screen, the answer came back from the person who wrote the
convictions — it read as a register, not as precision.

Retired from copy **and from code**, because a surviving identifier is how a dead word gets
back into a string (the D-053 lesson, applied harder this time): `faithfulness()` →
`showingUp()`, `FaithPulse` → `PresencePulse`, `WinKind.kept_faith` → `kept`, `faithWins()` →
`keptWins()`, `hoursVow()` → `hoursNote()`, and the comment layer that taught the vocabulary.
`domains.intention` keeps its column name.

Copy that moved: *State the standing vow…* → *…standing mandate…* · *Kept faith N of the last
13 weeks* → *Showed up N of the last 13 weeks* · *Measured by faithfulness over a long arc* →
*Measured over a long arc by whether you keep showing up* · *You're keeping faith — a 5-week
streak. This one's tended* → *You've shown up 5 weeks running. This one's steady* (which also
retired a stray *tended*, D-006) · Summit's **The Vows** → **The Mandates** · the Gain's
subtitle *what this domain has cost you* → *what you've actually put in*, which had been
contradicting its own heading. **Faith** also stopped being an example domain in the
first-run copy and the Settings blurb — a religious *default domain* is "explicit — out" under
D-027 and always was.

**What the register table is, after this:** a hypothesis about how a word lands, not a
finding. The app is where it gets tested, and a tangential word that survives review but not a
real screen is out.

*Status: standing — typecheck clean, full suite green.*

---

**D-090 · 2026-08-07 · A ship books the work its tasks never ledgered — and nothing more.**

Chasing D-088, the ledger's other half was re-opened: D-087 had ruled that a ship contributes
a **touch, not hours** (P6 — an hour is a thing you can point at). That left a shipped week
visually indistinguishable from a dead one, so the rule was reversed: a ship now books
`max(0, planned − ledgered)` at its ship date, where *planned* is the project's non-trashed
task effort and *ledgered* is what already reached the ledger as a checked-off block.

**It is deliberately near-inert, and that is the honest outcome.** A project only reaches
`complete` when every task is closed (or dropped, and dropped rows are trashed before the
ledger sees them), so `planned − ledgered` is zero for essentially every real ship. The gap it
genuinely closes is the task marked `done` with a null `completed_at` — real in older rows,
and invisible to a ledger that keys every hour off that timestamp.

Worth stating plainly because it was almost built as something bigger: the reported symptom
looked like "shipping should count as hours", and the fix for it was D-088's attribution rule.
Had the ship simply been credited with its project's effort, it would have double-counted
every hour those tasks already contributed and papered over the real bug at the same time. The
subtraction is what keeps it honest, and the fact that it usually evaluates to zero is the
proof that the hours were already there.

*Status: standing — pinned by three tests (`A2` the null-`completed_at` gap, `A3` no double
count, `B` dropped work contributes nothing).*

---

**D-091 · 2026-08-07 · A write is durable before it is sent. Nuvo has an offline
outbox, and per-field last-write-wins is the conflict rule.**

Nuvo was a server-authoritative thin client: every one of 123 write sites called Supabase
directly, the query cache lived in memory only, and a write made offline was **actively
destroyed** — it retried three times, then `onError` rolled the optimistic patch back. The
user watched a capture appear, sit for ten seconds, and vanish. On the phone, where offline is
the normal case, opening the app with no network showed an empty planner.

The fix is an IndexedDB outbox (`src/lib/sync/`, spec [`offline-sync.md`](../offline-sync.md)).
`queueWrite` resolves when the op is **durable**, not when Postgres acknowledges it; nothing is
ever rolled back. Three things make replay safe: **client-generated row ids** (a server-side
uuid cannot be replayed — a lost response means a duplicate row), **per-field timestamps** so
two devices editing different fields both keep their work, and a **monotonic `seq`** so a child
insert never overtakes its parent.

Conflict resolution is per-field LWW in `apply_patch` (migrations 53–54), `SECURITY INVOKER` so
RLS still decides what a caller may touch. Because the outcome depends only on the timestamps
and never on arrival order, out-of-order delivery *converges* rather than merely not crashing.

Two consequences worth naming. **Invalidation is now conditional** — an unconditional refetch
while writes are queued returns rows that predate them and wipes the user's offline work, so
mutations call `invalidateWhenSafe`. And **the persisted read cache is cleared on sign-out**:
Nuvo is multi-tenant and that cache is on disk, so leaving it would rehydrate one account's
tasks for the next person to sign in on the device.

Known limit, deliberately accepted: `field_ts` is client wall-clock, so a wrong clock can win or
lose an exchange. The RPC clamps future stamps to `now()`, which bounds a fast clock; a slow one
still loses. A hybrid logical clock would close it.

*Status: standing — tasks, the vertical record CRUD, slots and record comments are converted;
50 writes remain online-only, inventoried in the spec. 96 tests in `tests/sync/`.*


**D-092 · 2026-08-09 · A shipped project/initiative gets a heavier, tinted mark — a
deliberate, scoped strain of Principle 9.**

The On Deck card, the Shipped wall's card, and both records used to mark "finished" the same
way everything else settles — a faded card or a single small check. Read back against a real
screenshot, a shipped card was indistinguishable from a healthy in-progress one at a glance,
the opposite of what the state needs to say. The fix (`ShipSeal` in `floors/parts.tsx`,
shared by `DeckCard.tsx`, `ShippedWall.tsx`, and both record headers) gives shipped work a
tinted card background, a bigger badge, and a bolder label — and scales that weight by
altitude, since a finished initiative is a bigger deal than a finished project (the same
"scope reads as mass" rule D-048 established for the live card).

This leans on Principle 9 ("quiet by default… violated when something animates, colors, or
notifies for engagement rather than information") and on D-087's explicit ban on a "badge
register" for a freshly-finished thing. Decided deliberately, not silently: the treatment is
**static only** — no pop, glow, or one-time celebration. The app already has that primitive
(`useRefinedCelebration` + `.seal-draw`, built for the "all groomed" seal) and it was
considered and declined here, specifically to keep this on the "information" side of P9's
own test rather than the "engagement" side. If this starts reading as a trophy in practice,
that's the signal to revisit.

*Status: superseded by D-093 — see below.*

---

**D-093 · 2026-08-09 · The ship mark now animates both ways — a deliberate, user-directed
reversal of D-092's "static only," redesigned as a wax-seal stamp.**

D-092 named its own revisit trigger: "if this starts reading as a trophy in practice." That's
not what triggered this — the trigger here is a direct design request (a stamp motif, plus a
"neat animation for check/uncheck" in both directions), a different kind of signal than the one
D-092 anticipated, but the same discipline: decide it out loud rather than let it drift in.

`ShipStamp` (`src/components/ShipStamp.tsx`) replaces `ShipSeal` — a double solid ring (never
dashed — Nuvo's own house rule already says a dashed line "reads as noise") + an arced "SHIPPED"
band + a check SVG stands in for the flat tinted circle, and it now plays a stamp-down animation
when a project or initiative ships, and a lift-off when it's reopened. That's the first
bidirectional check/uncheck animation in the app: `TaskRow`'s `completing` bloom and D-092's own
declined `.seal-draw` primitive both only ever animate one direction (done, or "all groomed").

This still tests against Principle 9 the way D-092 did, and still passes: the animation fires
only as the direct, synchronous result of the user's own click on the record's checkbox — never
ambient, never time-delayed, never a notification — and carries no glow/halo/celebration burst
(deliberately narrower than the `.seal-draw` primitive this declines a second time). Motion is
gated through the same `--d-moment`/`--d-base`/`--ease-*` tokens every other transition in the
app already uses per skin, so it inherits each material's own identity rather than repeating
`.seal-draw`'s mistake of hardcoded seconds — e-ink still gets a near-instant "refresh," not a
special-cased celebration.

Scope stays narrow: the passive display sites (`DeckCard`, `ShippedWall`, mobile `RecordHead`)
get the new stamp graphic but no new behavior — still conditionally mounted, no animation plays
there. Only the two live toggles in `RecordModal` — the one place a user watches the state
change happen — actually witness the stamp-down/lift-off transition.

*Status: standing.*

**D-094 · 2026-08-09 · The marketing page demonstrates instead of diagramming, the headline
becomes the promise in the operator's own words, and the page follows the pipeline —
in, down, measured, proven. Amends [D-057](#).**

**What D-057 keeps.** Its real holding was that *situation* is the axis, not identity, and
the rotating identity card it killed stays killed: P1 has no name for itself, half those
labels are business structure, and "todo app" caps the claim at the ceiling this product
exists to break. None of that is reopened.

**What changed: the picture.** The hero was a lives × altitude plane — five rows of life
against four columns of horizon, empty cells load-bearing. It is an *argument*, and an
argument has to be decoded. In the four seconds a hero gets, a stranger learned Nuvo has
categories and time horizons and never learned there was a planner in it; the empty cells
read to us as an honest admission and to everyone else as an unfinished mockup. It also led
with **breadth**, which is what "another everything app" sounds like.

It now demonstrates. One screen, three times: the layout holds fixed — pool left, grid of
time right — and only two things change as the reader climbs, what's in the pool
(`task → project → initiative`) and what the columns are (`hours → weeks → quarters`). That
is the product's own law (the Schedule, the project deck and the initiative deck are the
same act at three clock speeds), so the reader gets *"it's the same move all the way up"*
without reading a word. It is the `Nuvo owns the elevator` claim shown rather than argued,
and about a thousand words earlier than the page used to make it.

**What changed: the headline.** `Nothing you're carrying gets lost. Everything you're
accountable for gets done.` — the operator's own sentence. Two candidates were tried and
rejected in front of him first: `One system should hold all of them` (true, but a claim
Notion, Motion and Sunsama all make, and he's heard it from all three) and `Nuvo lands every
one of them on an hour` (the mechanism — precise, and it left the page cold, because a
mechanism is not what a person is afraid of). The lesson is worth keeping: **once the visual
carries the mechanism, the headline is free to carry the fear, and should.** Recognition
moved into the subhead rather than out — "you live more than one life" still has to arrive,
it just no longer has to arrive first.

**What changed: the page.** The two clauses of that sentence are not one feeling — they're
two distinct fears, and they map onto the product's two motions: **converge** (loose things
gather into one line) and **descend** (that line goes down to an hour). The page is now the
pipeline, in the order the software actually works:

| | | |
|---|---|---|
| **In** | It gets in before you can forget it | the app's own welcome image, ported |
| **Down** | It plans against the time you actually have left | Plan the week, with the calendars folded in |
| **Measured** | And afterwards, where the hours actually went | the domain time ledger |
| **Proven** | Friday tells you the truth | text, deliberately |

Three consequences worth recording. **Calendars stopped being a section** — an integration
isn't a feature, it's the reason the free-hours number is *true*, so it belongs inside the
beat whose arithmetic depends on it. **The field moved up** from just-before-the-price to
directly after the mechanism: "I already have a tool for this" was being answered on page
five, after four app screens in which nobody acknowledged the reader had already tried to
solve this. And **`route-events` got sold for the first time** — where the hours went is
the one question nothing on the field table can answer, and it had been shipping quietly
for a month.

**The constraint that governs the build, and it is not decoration: a visible cursor performs
every drag.** Blocks that place themselves are a picture of Motion — **N-01**, and precisely
what Principles 3 and 4 exist to refuse. The cursor is the human. Any future edit that drops
it has changed what the product claims to be.

Two build lessons: the walk is gated on `IntersectionObserver`, not a mount timer, because
on a phone the headline pushes the card ~1200px down and a mount timer runs the whole
demonstration while the reader is still on the h1 — they arrive at a finished, motionless
screen having missed the point of the section. And the hero card must clear the fold at
1440×900, which is what the tightened hero spacing pays for; a demonstration below the fold
is a diagram with extra steps.

**Deliberately not sold:** forwarding an email to the inbox. There is no inbound-email
function and no Resend on master (checked 2026-08-09). The capture beat names the API, which
does ship (`supabase/functions/capture`).

*Status: standing — typechecked, built (prerender clean), driven at 1440×900 and 375×812.*
---

**D-095 · 2026-08-11 · The sync queue reports nothing. It lives in Settings, and only a
*refused* write ever interrupts.**

The outbox (D-091) shipped with a status strip in normal flow at the top of both shells,
above the Spine and the calendar. Every task or slot write queues exactly one op, which
drains within a beat while online — so the strip mounted and unmounted within a frame or
two, and **the whole app shoved down and sprang back on every interaction.** The first
answer was a 400ms debounce, which killed the fast case but kept the shape: any write
slower than a beat still displaced the entire layout, and the user was still paying
attention-tax to be told something they had no action to take about.

Phil's read, verbatim: *"its no point to me as a user."* He's right. **A queue that is
draining normally is not news.** The strip was reporting the mechanism's health, not
answering a question anyone asks — Principle 2's "the app reports, you decide" means
reporting *decisions*, not plumbing.

So: the strip is deleted from both shells. The queue's one surface is **Settings → About →
Sync**, which shows the live state, a Sync-now button, and the parked list with
Retry/Discard. It sits *above* the changelog, because a refused write is the one thing
there anyone is sent to act on.

**The one interruption that survives** is a **parked** op — a change the server refused,
which will never land on its own. Silently dropping a write is the exact failure the
outbox exists to prevent, so `useParkedAlert` (mounted once in `ResponsiveShell`) raises a
sonner toast when the parked count *rises*, with a Review action that opens the panel. A
toast floats, so unlike the strip it cannot move anything. It fires for nothing else —
not pending, not syncing, not offline.

**The general rule this sets:** *no chrome in normal flow may appear or disappear on the
timescale of a write.* If a transient state is worth showing at all, it floats. Note this
also drops the offline notice from the app frame — an accepted cost, since writes are
durable offline (D-091) and the panel says so; revisit if offline turns out to need a
standing tell.

*Status: standing — typechecked, `npm test` green (552), driven in the dev app: no strip
above the Schedule, panel renders "Everything is saved" in Settings → About.*
---

**D-096 · 2026-08-11 · A material that changes the easing must change the durations with
it. Linear at ease-out's numbers is the slow-motion bug.**

Blueprint's modals, popovers, Settings and create-record opens read as a slow-motion fade
— on that skin only. Not a rendering cost, and not what the modal/popover fade fix
(`ed3d2d8`, shipped v0.1.175) addressed; that one was a `.moment`/`.pop-in` mismatch on
TaskPopover plus `backdrop-filter` re-blurring every frame under an animated opacity.
Both were real, both shipped, and neither touched this.

**The cause is one line of skin CSS.** Warm Paper's `--ease-out` is
`cubic-bezier(0.22, 1, 0.36, 1)` — an expo curve that is ~75% complete in the first fifth
of its duration. The duration ladder (130/220/340/**540**) was chosen against that curve,
so a 540ms `.moment` *looks* like ~150ms. Blueprint replaced the easing with
`cubic-bezier(0, 0, 1, 1)` (linear) to get its plotter character and **kept the paper
durations**. Nothing is front-loaded under linear: the surface is honestly at half opacity
at the halfway mark, so every ceremony open runs at its full 540ms and the base fade at
its full 220ms — 3–4× the perceived duration of every other material.

Terminal already had this right and is the precedent: it takes the same linear curve and
ships 45/85/120/150 with it. Blueprint now carries 70/115/165/210 — quicker than paper, a
step calmer than the console, which is what a plotter should read as. It also picks up the
`--ease-in-out` override Terminal has and Blueprint was missing.

**Surveyed the rest, in the running app** (computed tokens read per skin, not inferred):
glass 130/220/340/540 + expo, flat 90/150/340/540 + expo, terminal 45/85/120/150 + linear,
e-ink 1ms + linear. **Blueprint was the only material with linear easing on unshortened
durations** — the others are each internally consistent.

**The rule:** `--ease-*` and `--d-*` are one decision, not two. A skin that overrides the
curve owns the ladder that goes with it. Reviewing an easing change without the durations
beside it will keep producing this.

*Status: standing — verified in the dev app: `.moment` resolves to 0.21s linear under
blueprint (was 0.54s linear), all five skins' tokens read back as above.*
---

**D-097 · 2026-08-11 · Layers that share a grid template must share a box. On Deck's cards
drifted 3px per column away from the rules they sit in.**

The On Deck planner stacks three layers on one `cols` template
(`96px repeat(4, minmax(216px, 1fr))`): the background week columns that draw the vertical
rules, the week headers, and the lane-packed card rows. The card rows carried `px-1.5`.

**A `1fr` column resolves against the box it's in.** That 12px of horizontal padding came
out of the width the four flexible columns divide, so the card grid's columns computed to
**296.75px against the rules' 299.75px** — and the 3px error *accumulated* across the row.
Measured in the running app before the fix: week 1's card sat **10px** off its left rule
and **1px** off its right, week 2 7/4, week 3 4/7. Down the deck it read as gutters that
drift and cards that crowd one rule and float off the other.

Fix is the whole diagnosis: drop the padding, let the card's own `mx-1` be the gutter. Now
every card measures **4.0/4.0** in its column, and the two grids resolve to identical
templates.

**Not a skin bug** — it was equally present on Aurora/glass, where it was first measured.
Blueprint only *exposed* it, because that material draws crisp high-contrast column rules
while paper's are faint enough to hide a 3px drift. Verified 4.0/4.0 across all five
materials after the fix. The sibling initiative deck uses a single grid and was never
affected.

**The rule:** if two elements carry the same `gridTemplateColumns`, any padding, border or
scrollbar on one of their containers silently desynchronises them wherever the template
uses a flexible unit. Put the gutter on the child, never on the shared grid.

*Status: standing — typechecked, `npm test` green (552), built; measured per card per skin
in the running dev app.*
---

**D-098 · 2026-08-12 · Several things dropped on one hour are one block, not a tiling.
And a drop handler may not read the DOM at drop time.**

Selecting three rail rows and dragging them onto the Schedule placed **one** of them. The
selection was already there (`selectedIds`), it already rode the drag (`data-task-drag-group`),
and `onReceive` already knew how to fan out — so this read like a UI gap and was a timing
bug.

→ **Why one landed.** `onReceive` read the group off `info.draggedEl` *at drop time*.
FullCalendar does not promise to fire `eventReceive` in the same task as the release — it
can land a frame or more later — and by then the rail has re-rendered without the attribute
(the drag end clears the selection). Reproduced in the dev app with instrumentation:
`eventData` saw all three ids at drag start; `onReceive` saw `{ref: null, attr: null}`. The
first fix — stashing the group in a ref — was *also* wrong for the same reason, because the
ref was cleared in the pointer tracker's `onUp` microtask. **The rule: what the user picked
up is decided when they pick it up.** The group is captured in `eventData`, survives the
release, and is consumed by the drop. A partial placement now also says so, instead of
looking like a whole one.

→ **What the drop should do, which is the real decision.** Fanning out was never right
either: four tasks became four anonymous blocks tiled back-to-back — four answers to one
decision. Nuvo already had the answer and had already named it. A **slot** (migration 8, the
chat's `create_slot`, D-066) is a block of time that owns N tasks and mirrors to Google as one
busy block. The Schedule — the one surface where you are looking at the hours — could not make
one. It can now: a multi-selection dropped on open time is one slot, sized to its contents,
carrying whatever affinity its contents agree on (one project, else one domain via
`taskDomainId` — never the stale copy, D-088), and the whole gesture is **one** undo entry.
Dropping onto an existing slot, onto the all-day row, or dropping a single task are all
unchanged. There is no modifier to get the old tiling back; you split a block by dragging
work out of it.

→ **Naming, and the principle it strains.** The block is named the moment it exists, by
`deriveSlotTitle` — project name, domain, or "Evening block" — so it works with an empty
account, no network and no AI (P7). Its popover opens with the name selected, and **✦ suggest
a name** (new `agent/nameSlot.ts`) puts Nuvo's read **in the input, not on the row**. That is
the whole payment for **P3**: an AI-written name never reaches the calendar without a
promote step. The rubric it writes to is the one `create_slot` already had, now a shared
`SLOT_NAMING_RUBRIC` — one product, one naming voice.

→ **Kernel:** "how big is a block" was living only in `agent/tools.ts`. It is now
`_shared/slotSizing.ts` (`sizeSlotToContents` — sum the pieces, 30m floor, quarter-hour snap),
imported by both ends with a row in the acts registry, so a tap and a chat message build the
same block. Ledger: **D3** ("I have 40 minutes — what fits?") — claiming a window with
several pieces of work is now one gesture; deliberately not re-scored to ✅ until it has been
used on a real week. Secondary: **D2**.

*Status: standing — typechecked, `npm test` green (780), built; driven in the running dev
app on throwaway captures: three rows → one 90-minute block holding all three, popover open
on the name, one ⌘Z restoring all three to the inbox and removing the block.*

---

**D-099 · 2026-08-12 · iPhone ships as a Tauri shell on TestFlight, not PWA-only for
personal dogfooding.**

The PWA covers install-without-App-Review and instant SW updates, but cannot do lock-screen
widgets, App Intents, or Siri phrases — Apple reserves those for native extensions. Personal
iPhone use wants a home-screen app that updates on every merge without thinking about deploy.

→ **One repo, three delivery channels, zero fork:** merge to `master` runs Vercel (PWA),
`release.yml` (macOS DMG + updater), and `ios-release.yml` (signed IPA → TestFlight) in
parallel. Same `dist/`, same `MobileShell`; Tauri iOS wraps the WKWebView. Documented in
[`docs/ios-releases.md`](../ios-releases.md).

→ **Phased native work:** phase 1 = TestFlight shell + CI; phase 2 = deep links
(`nuvo://capture`, `nuvo://chat`); phase 3 = WidgetKit + App Intents for lock-screen glance,
background capture via existing `/capture` edge fn (connection bearer token in Keychain), and
Siri. Does not reopen N-08 (native watchOS) — wrist capture stays Shortcuts → agent; iPhone
lock screen is a different surface.

→ **Principle strained:** **P7** — widget snapshots go stale; show age honestly. **P15**
holds — one SPA, shells are layout/runtime wrappers.

*Status: spec — CI scaffolded; iOS bundle `day.nuvo.app` (App Store **Nuvo Day**);
macOS stays `com.nuvo.app`. First green TestFlight upload pending GitHub secrets.*

---
---
## 3 · Open questions (decide these deliberately)

| # | Question | Why it matters | Blocked on |
|---|---|---|---|
| **Q-01** | ~~Does mobile get the vertical?~~ **Partly answered by D-030 and D-031** — the phone gets the *planning* surfaces (the decks, editable), the light records, and now the weekly ritual (Plan the week). Still open: does it get **grooming** — shaping one project to ready (the Groom deck / `ItemRun`) — or does shaping stay a desktop act? | Decides whether the phone can answer W5/Q1, or stays an execution surface | A real read on where grooming actually happens |
| **Q-02** | Is *refusal* a first-class act at Summit — an explicit "not this quarter" object? | Q6 in the Question Ledger is ◐ because there's nowhere to put a no | Wanting a "refused bets" surface at all |
| **Q-03** | Does non-calendar work become visible via activity sources beyond GitHub? | W8 ("where did my time go") is ◐ while shipped-but-unblocked work is invisible | The GitHub instance proving the pattern |
| **Q-04** | Should `TendingFlow` be retired now the Refine run has proven out? | Two grooming paths is a Principle 11 violation waiting to happen | Refine run confidence on real data |
| **Q-05** | ~~What is the transitional CTA on the marketing site?~~ **Answered by D-246** — `/method`, *the five habits of people who get it all done* — a cousin of the *Commitment explainer* candidate from brandscript §5. Still open: whether it converts; nobody has measured it | Was direct CTA only — the biggest funnel gap (brandscript §5) | A read on whether strangers who reach `/method` start a trial |
| **Q-10** | ~~Do the two first-run surfaces compose?~~ **Mostly answered by D-059** — the sequence is now deliberate and each surface asks one question: the picker collects *what you carry*, the fork asks *how you want to learn*, the path teaches. Still open: nobody has watched a stranger take the pair back to back, and the live door's auto-advance transition is unverified (every milestone is pre-satisfied in the builder's account) | Principle 8, and whether the fork reads as a choice or as a wall | One genuinely fresh account, watched |
| **Q-07** | Where do timezone and working hours come from for a new account? | Rollover is LA-anchored and hours default to 480/990. Both are silent wrongness for anyone else — and capacity math depends on them | Reading how the rollover cron and `user_settings` actually resolve per user |
| **Q-11** | Where does Monday's reader for `note_to_monday` live? | The Find has written this column since migration 33 and **nothing reads it** — the surface that did went with the Today rung. It's a letter from Friday-you to Monday-you that never arrives, and it's the precedent D-062 was written against. Either give it a reader or cut the field; leaving it is the one thing that shouldn't continue | Deciding which surface Monday actually opens on |
| **Q-12** | Does an initiative get a completion stamp (`initiatives.shipped_at`)? | D-087 gave projects an honest ship date and folded them into the domain ledger. Initiatives have no stamp at all — `status === "complete"` and nothing else — so a finished bet neither keeps its domain warm nor files under the quarter it actually landed in; it files under the quarter it was *due*. The fallback is honest about being a fallback, which is why this is a question and not a bug | Whether a migration is worth it, or whether the bet's finish line is close enough at quarter grain |
| **Q-13** | **Who wins when a mirrored block is moved on both sides?** D-107 closed the "iCloud gets no mirror at all" half of audit rank 3 and deliberately left this half open: mirroring is still one-directional, so dragging a Nuvo block in Google Calendar is silently reverted on the next reconcile. This is the only place in the app that **actively discards something the user did**, so it can't stay unanswered forever — but it is a model decision, not a bug fix. Three shapes, and each costs something real: **app always wins** (today — honest and simple, but the provider's UI lies to you the moment you touch a block there; the mitigation is to say so rather than to silently revert); **provider always wins for time** — needs Nuvo to start *reading back* its own mirror calendar, which it deliberately never does, and hands Google's quirks (a moved recurring instance, a declined invite) the power to rewrite planning state; **per-field last-writer-wins**, the model `lib/sync/ops.ts` already uses for tasks — but that model works because Nuvo stamps every field itself, and neither provider returns per-field timestamps, so this degrades to row-level LWW on the mirror's fields and a stale `updated` can still clobber a deliberate edit | **Answered 2026-08-15 — app always wins, and says so** (see D-107). Reopens if the warning proves insufficient: the thing to watch for is Phil losing an edit he made in Google *despite* the note, which is the only evidence that would justify paying for one of the other two shapes |
| **Q-14** | **May Plan the week move a block mid-week without asking?** The v2 spec ([`plan-the-week-v2.md`](../plan-the-week-v2.md) §7) gives the planner a dial — *How much Nuvo moves*: Ask · Suggest · Handle. Ask and Suggest stage every change for one key; **Handle** would apply a least-change repair to unheld blocks and show an Undo afterwards. That is a partial reversal of **N-01** (auto-schedule, "never — this is identity"), asked for by the operator (ⓟ, 2026-11-06: *"turn up the temperature or down the temperature"*). | Decides whether the planner that stays with the week is a stager or an actor, which is exactly the line between Nuvo and Motion | Phase 1–2 of v2 built and used; evidence that Suggest's ↵ is still too slow. Until then Suggest is the ceiling |
| **Q-15** | **Does the chat become the Nuvo panel, with conversation moving to your own assistant?** Asked by the operator (2026-11-13: *"instead of chat… Nuvo side bar should be the intelligent recommendations UI area where it can automatically interact with the stuff to the left of it… removing chat feature anyway to have people bring their own MCPs"*). The proposed shape, prototyped as [Nuvo panel](https://claude.ai/artifact/MJ1dQ8BFhRyWmsSmKpdtih) (private, example data): the panel docks where the chat is, opened with ⌘J and named **Nuvo** (no new name, P11). It holds at most a few recommendations for the page beside it, each with evidence and what Keep does. "Interact with the stuff to the left" means **preview in place**: a draft laid over the real surface, the way Draft the path works, never a write (P3, P4, N-01). It's quiet when it has nothing sure to say (P9), and silent on a domain (D-061). On the phone the ✦ opens it as a sheet. Conversation moves to the user's own assistant through the existing MCP server (D-112). | Removing the chat removes the surface that fails quietly, and its per-message model cost. But bring-your-own MCP is still a technical act for most people, and the chat currently carries the phone's ✦ launcher, Memory's phone entry, the marketing site's chat line and the agent battery's prompt half. | **Answered 2026-11-13 by the anchor pass: two ideas, split.** The panel passes as D-198 (smallest version: suggestions in the existing Nuvo panel, no new place). Removing the chat fails for now as N-22, which says what would reopen it |
| **Q-16** | ~~Where do Nuvo's offers live: the right panel, or on the left?~~ **Resolved 2026-11-13 by D-205: on the left, on the rows they change; the right panel retires.** | — |

**D-099 · 2026-08-12 · The phone gets the Build altitudes' other two faces — and the acts a
record has, including the one it could not perform.** *(A desktop→mobile parity audit,
`docs/mobile-parity-audit-2026-08-12.md`.)*

The audit found the mechanical passes essentially clean — `.tap` / `.tap-icon`, the safe-area
classes, `.fab-clear` and the device-level 16px input floor were already doing their job. What
it found instead were **whole faces** and **one missing act**.

→ **Two of four faces were desktop-only.** The Build rungs each wear four faces (On Deck ·
Groom · Table · Shipped); the phone wore two. So the phone could *place* a project on a week
and never *say what done meant*, and the one surface in the app whose whole job is to feel
good — Shipped — could only be read at a desk, which is the opposite of where you have the
idle minute to look. Both are now `MobileGroom` / `MobileShipped`, over the **same** read
models (`readOnDeck`, `allOpenInitiativeLanes`, `readShipped`) — a translation, not a port:
the desktop's horizontal wall of columns becomes a vertical stack of cards, thinnest-first,
each carrying only the fields that close its own open checks.

→ **The real find: right-click had no touch equivalent at all, so Delete was desktop-only.**
Not a decision — a pattern that never got translated. A project started on the phone could be
renamed, shipped, parked and re-homed there, but never removed: **the phone could make a mess
it could not clean up.** Now a long-press on a document row, and a visible **⋯** in the
record's title row, open the same acts. The ⋯ matters as much as the hold: a hidden gesture
must never be the only path to an act.

→ **One vocabulary, not two menus.** The acts lived in a private function inside
`RecordContextMenu.tsx`. A second menu would have meant a second copy — the drift `CLAUDE.md`
legislates against for planning rules, arriving by the same route. They now live in
`lib/recordActions.ts` and both shells build from it, so the two can't disagree about what you
may do to a project, or about the wording, the order, or which act asks first.

→ **One gesture, two meanings — deliberately.** On a **document** surface a hold means *what
can I do to this*; on the **deck** a hold means *pick it up* (D-030's gesture, already taught).
Every record reaches the same acts through its ⋯ either way. This strains "one pattern applied
consistently" and is logged rather than left as an artifact.

→ **Declined for now, with reasons:** multi-select + bulk delete on the phone (long-press is
spent twice already; a third meaning is worse than the gap, and bulk editing is a
filing-cabinet act), and Summit on the phone (a quarter is decided at a desk once every 13
weeks). **Left open:** Evening shutdown on the phone — genuinely a phone-shaped ritual, needs
an anchor pass — and *commands* in mobile search, which needs a curated subset rather than a
port of the 15 desktop commands.

*Status: standing. Verified at 375px with touch emulation via the new `?build` harness
(`BuildFacesHarness`): the acts sheet, its confirm step, the delete, and the Groom fields all
driven; 0 overflows, 0 sub-44px hit areas, 0 inputs under 16px. Desktop untouched — the
extracted action builder diffs byte-identical against its original.*

---

**D-100 · 2026-08-13 · The lock screen gets Nuvo's two floating actions — as launchers
that carry no data.**

D-099 shipped the iPhone as a TestFlight app and named widgets as phase 3. The gap they
close is the distance between a thought and the inbox: on a locked phone, capture is
unlock → find app → wait for the webview → tap ＋ — long enough that the thought is what's
lost, not the tap. That's Question Ledger **A3** ("is there a promise I made that's nowhere
in the system?") — scored ○ with the note *capture only catches what you remember to
capture*. Nothing about the model catches more; only the distance can shrink.

→ **Three widgets, all launchers:** **Capture** → `nuvo://capture`, **Ask Nuvo** →
`nuvo://chat`, and **Capture · Ask** — a rectangular face carrying both, so the choice is
made at the moment of the tap rather than when the widget was placed. Circular and inline
for the lock screen, small/medium for the Home Screen. Sources in
`src-tauri/ios/NuvoWidgets/`.

→ **They show nothing, deliberately.** A widget can only render what the app wrote the last
time it ran. **P7** says a surface must not only work on clean data — its lock-screen form
is that a glance must not look live when it's hours old. The "33m till standup" glance is
still wanted, but it ships *with* an App Group snapshot and a visible "as of" stamp, not
before. Until then the lock screen says nothing about your day, which is honest.

→ **One launch vocabulary, not two.** `src/lib/shortcuts.ts` parses both the PWA's
`?shortcut=…` and the widgets' `nuvo://…` into one union, and `MobileShell.applyShortcut`
is the only place that acts on it. This is the same rule the planning kernel and
`recordActions` are under: a widget's ＋ and a long-pressed icon's ＋ must not be able to
drift into meaning different things. The PWA gained an **Ask Nuvo** manifest shortcut in
the same move, so both shells have both doors.

→ **The extension arrives through Tauri's own pipeline, not beside it.** `gen/apple/` is
regenerated on every CI run and Tauri has no hook for extra targets — but cargo-mobile2
leaves `project.yml` and builds by running xcodegen against it, so `scripts/ios-widgets.rb`
patches that spec and re-runs the same command. `NUVO_IOS_WIDGETS=0` skips the whole step:
a widget must never be able to cost us the app's release train.

→ **Principle strained: P11 (no overlapping names).** The widget gallery now shows
"Capture" and "Ask Nuvo" beside an app whose ＋ and ✦ mean exactly that — the same names on
purpose, for the same acts. It would be a violation if they opened anything else, which is
what the shared parser prevents.

*Status: shipped and building green. SPA half verified in the running dev app at 375px
(`?shortcut=chat` opens the chat overlay, `?shortcut=capture` opens the quick-task sheet,
the param is stripped, no page errors); `npm test` 750 green, typecheck and `npm run build`
clean. The native half was driven on real CI, dispatched against the branch rather than
merged, and took three runs to land:

- **#10** — `ios-widgets.rb` patched the spec, xcodegen regenerated, `NuvoWidgets.swift`
  compiled clean for `arm64-apple-ios16.0`, the `.appex` embedded into `Nuvo.app/PlugIns`,
  **BUILD SUCCEEDED**. Export failed: `Automatic signing cannot register bundle identifier
  "day.nuvo.app.widgets"`. An app extension is a separate signed bundle, and
  `-allowProvisioningUpdates` can create a *profile* but not register a new *identifier*
  through an App Store Connect API key. Fixed by registering `day.nuvo.app.widgets` once in
  the developer portal — now step 3 of the one-time setup in [`ios-releases.md`](../ios-releases.md).
  The same run also proved `agvtool new-version -all` reaches the widget plist, so the
  script stamps the plain version and lets the archive add the build number to both.
- **#12** — cancelled mid-build, not failed: a push to `master` took the `ios-testflight`
  concurrency group, which is `cancel-in-progress`. Worth knowing before reading a vanished
  branch run as a break.
- **#14** — green end to end on the merged commit, uploaded to TestFlight.

**The `nuvo://` tap is now an observation, not a claim** — a lock-screen ＋
opens the capture sheet (2026-08-23). The missing last inch was the caret:
the sheet opened and you still had to tap the field. That's D-115.*

---

**D-101 · 2026-08-12 · One grammar for every detail popover — masthead, one strip of acts,
two columns, a quiet footer. And the repeat reads in the masthead, whether or not you can
edit it.**

The event popover had grown into nine stacked regions in a 340px card separated by four
full-width hairlines, and the hierarchy had inverted: the loudest object was the **All-day
switch** — a full-width bordered row with a toggle, for a control you touch twice a year —
while *Join the meeting*, the actual next physical act, was a small outline button below the
location. Delete was permanently `--signal`, making the destructive act the brightest pixel
in a card whose real primary is Join. The guest list was a column of raw email addresses with
a separate tally row underneath repeating what the ✓/✗ glyphs already said. And the card
**never said the event repeats** — it has always known (Delete branches on `recurring`) and
never told you.

→ **The parts, in `src/components/PopoverParts.tsx`, worn by all three popovers** (event,
task, slot): **masthead** (title + ONE muted meta line: when, and whether it repeats) ·
**strip** (at most two acts, on `--surface-2` ground: Join + RSVP · Done + This week) ·
**two columns** — left the record's *facts* (when, where, filing), right its *people and
words* (guests, notes, pre-work, or the slot's task list) — each scrolling independently, so
a 20-guest invite can never bury the notes · **footer** (quiet text acts left, destructive
right, `--signal` only once it asks to confirm).

→ **Width is earned, not uniform.** 560px when there is something to put in the right column,
380px when there isn't. For an editable event that's known synchronously (both the guest list
and the notes editor live there), so the card never resizes under you. The task card inside
the slot's slide-out stays one column — it *is* the second column already — and its Notes and
✦ pre-work move up rather than disappearing.

→ **Recurrence is a fact, not an edit affordance.** The masthead reads "↻ Weekly on Thursday"
on a read-only ICS feed too; the chip that *changes* it sits in the When field, and says
"changes the whole series" when you're looking at an instance.

→ **The verdict tokens mark, they don't label.** RSVP and priority now use `--ok` / `--warn` /
`--signal` (never `text-green-600` / `bg-amber-400`, which no skin could answer for) as the
**tint, border and dot** while the label stays `--ink`. `--ok` and `--warn` are ~3.3:1 on the
light paper grounds — fine for a mark (WCAG 1.4.11 wants 3:1), under AA for 11px text. That
split is what makes one control read in all three paper palettes, both themes, and every skin
including e-ink's monochrome, with no per-theme exception.

→ **A two-column card made an old latency bug visible, and it had to be fixed three ways.**
The details (guests, description, conferencing) are a second read — `raw` is the table's
biggest column and the grid query deliberately never selects it — so the card opened, then
filled. Measured on a throttled read: it grew 313→552px and the whole card slid 240px up the
screen. Three causes, three fixes:

- **It re-centred itself on every placement.** `useAnchoredPosition` re-derived the top edge
  from the card's *current* height each time it ran, so any growth re-centred it. Now a card
  is centred on its anchor **once**, then follows the anchor's own movement and is only
  nudged to stay on screen — growth extends it downward and moves it by nothing. The rule is
  a pure function (`src/lib/anchoredTop.ts`) with a test, because it is exactly the kind of
  invariant a later edit undoes silently.
- **It didn't know it had grown.** A `ResizeObserver` now re-places on height change, so a
  card that grows past the bottom edge lifts by exactly the overflow instead of hanging
  off-screen until the next scroll.
- **The width was derived from data that hadn't arrived.** A read-only feed event opened at
  380px and became 560px. The width is now decided **once, before the card is on screen**:
  editable → always wide (known synchronously); otherwise reserve the wide card unless the
  details are already in hand.

→ **And the wait is mostly gone rather than merely well-dressed.** Resting the pointer on a
block for 120ms warms its detail payload (`usePrefetchEventDetails`), so the ordinary
hover-then-click opens the card complete on its first frame — verified with a 4s artificial
delay on the detail read. When it *is* cold (keyboard, a fast click), `PopSkeleton` holds the
shape in `--line` so the card reads as loading rather than as empty.

→ **What it strains:** Principle 11 (one name, one thing) is *repaid* — three popovers had
three hand-rolled layouts — but the masthead's meta line deliberately **repeats** what the
When field lets you edit. That's the read/edit split, and it's the one duplication in the
grammar. The width rule also means a bare feed event opened cold shows one empty column and
opened warm is correctly narrow — inconsistency between two opens, traded knowingly for a
card that never moves. Ledger: no new row; this is **W1** ("what is actually on today") being
answered faster, not extended.

*Status: standing. Driven in the dev app on real data at 1280px: event (Google, 4 guests,
Meet link), task, slot, and the task-in-slot slide-out — light, dark, and the e-ink skin.
794 tests green (7 of them the placement rule), typecheck clean. Mobile untouched: the phone has its own `MobileEventSheet`.*

**Addendum · 2026-08-15 · The composer wears it too — the same card, one step before the
thing exists.**

`DraftComposer` (the quick-create card from a click-drag on the grid) was left on its own
384px single-column layout, which is where the grammar was *most* needed: on the Event tab it
stacked a title, a when-row, a full-width All-day switch, a full-width Repeat block, account
chips, a guest input and a full-width Google Meet switch into one scrolling strip — the same
two full-width toggles, in the same inverted hierarchy, that the event popover was rebuilt to
remove. It also carried six raw `text-white` / `bg-white` values no skin could answer for.

→ **Same parts, adapted where a composer genuinely differs.** The kind switcher *is* the
masthead's identity, so there is no separate heading and no ✕ (the footer's Cancel is the
exit, and a second one would be a duplicate act). Everything else holds: hero title, one meta
line, left column the facts, right column the people, one primary in the footer.

→ **Only an Event goes wide.** A Task or a Slot has nobody to put on the right, so it stays
`POP_W_NARROW` rather than opening a 560px card with an empty half. Google Meet moved to the
*left* column on the way: how you get in is a fact of the event, like its calendar — the right
column is for people.

→ **The placement rule carried over, and proved itself on the other axis.** The composer now
uses `anchoredTop`, so switching Task→Event grows the card without moving it (measured: top
constant at 422px across all three tabs). The side it opens on is frozen for the same reason —
a width change must never flip the card across the pointer mid-edit. On a left-flipped card
the *right* edge is the anchored one, so the card grows leftward and the edge by your cursor
stays put.

*Status: standing. Driven in the dev app: the `?meet` harness (all three tabs, light and
dark) and a real click-drag on the grid — the Slot tab's domain chips and the Event tab's
three real calendar accounts. 1043 tests, typecheck and build green.*


---

**D-108 · 2026-08-16 · Unfinished work carries onto the week it survived into. It does not
quietly stop existing.**

Reported from the Schedule: *"I didn't finish Teach Kids How to Ride a Bike. You can see it
still on projects On Deck but in schedule view you don't see it, which I think I expect to
see as carry over."* Both halves were true at once, which is what makes it worth a decision
rather than a patch.

**The two answers.** Week membership was `spansWeek` — does the project's committed span
(`start_date → target_date`) cover this week's Mon–Fri? A project whose finish line was ten
days ago answers no, so it left the rail crown, the Week's Plan floor, `suggestPull`, the
phone's slate and the chat's `weekSlate` **on the day its week ended**, with no event, no
mark and nothing to act on. Meanwhile `readOnDeck` clamps a past due-date to horizon column
0 (`targetMs < horizonStartMs → dueWeekIdx = 0`), so the deck went on drawing it under
**This week**. One surface said "this week", every other said nothing at all — and the one
that said nothing was the one that was arithmetically right.

→ **The rule: `isCarrying` (in the kernel, so both runtimes get it).** An **open, unparked**
project whose span ended before this week's Monday is *carrying* — it is on the slate and on
deck, and `carriedWeeks` says how long it has been. It rides in as debt, not as a fresh
choice: `WeekPush.carried` → `carryMark` → the mono `wk N` already designed for this on the
rail crown and the Week's Plan row, now also on Sunday's Projects step and the phone's
slate. Nothing is written behind the user's back (**P3**) — the span still says exactly what
was committed; the app just stops pretending the commitment expired quietly.

→ **The deck stops lying by the rule changing, not by the deck changing.** Its "This week"
column was the only surface telling the truth about what the user still owed. Making the
membership rule agree with it means the clamp is now correct rather than a display accident.

→ **Four off-ramps, all yours, all already built.** *Ship it* · *park it* (`waiting` never
carries — parking IS how you stop something following you) · *move it out* (`pushToNextWeekPatch`)
· *take it off the week* (span cleared → back to "needs a sprint"). The remediation panel on
the Week's Plan row is the surface for the last three, and it was **unreachable** for exactly
the projects that needed it, since the row disappeared with the span.

→ **One of those off-ramps was broken and nobody could have noticed.** `spanAnotherWeekPatch`
widened from the project's *own* start, so "give it another week" on a project that lapsed
two weeks ago produced Aug 3 → Aug 14 while you stood in the week of Aug 17: the act ran, the
write landed, the row did not move. It now always reaches through the week you are standing
in. This is the second-order cost of a surface that vanishes — the act it owned rots
untested.

→ **`roll_count` was dead, so the `wk N` marker read 0 forever.** The stored count only ever
moved through `carryBigRocksForward`, which no surface calls. Membership is derived from the
span, so the carry has to be too: `pushAsRock` now overlays the derived count. Three things
came alive with it — the crown's marker, the Week's Plan row's, and `weekFinds.repeatedCarry`
(the Review's *"has rolled N weeks — the supporting work may be done, but the decision
isn't"*), which had never once had data to fire on.

→ **Principle strained: P9 (quiet by default).** A week can now inherit rows nobody chose
this Sunday, and in an account full of stale `in_progress` projects the crown could read as a
graveyard. Accepted knowingly, with no time cap: a cap is just the same silent disappearance
on a delay, which is the bug. The mitigations are ordering (this week's choices first,
carried after, longest-carrying last — `slateOrder`, in the kernel so the chat lists the week
the way the crown draws it) and the fact that carrying is only ever reachable for a project
you *committed to a week and didn't finish*. **If it reads as a graveyard in a real account,
the fix is parking, not a threshold.**

Ledger: **W1** ("can I actually carry this week?") — the week's slate could not answer it
while it was silently dropping what you still owed. No new row, no new pool, no new name: the
word *carried* is already the app's (`priorityVerdict`, the Review's Find, "The rest" in
[`glossary.md`](./glossary.md)); this only lets it apply to a project as well as a task.

*Status: standing. Kernel + client + agent, 1000 tests green (14 of them this rule: the carry
set, the ordering, every off-ramp, and the lapsed-span remediation), typecheck clean. The
phone's carried row verified in the running dev app at 420px via the `?planweek` harness.
**Not driven against real data** — this session had no Supabase credentials, so the desktop
crown's carried row is proven by unit test and by the shared `carryMark` render path the
phone row exercises, not by observation.*

---

**D-110 · 2026-08-16 · The week's slate is a read model, not a component. The
phone's Calendar wears the Schedule's crown.**

Phil, on the phone: *"a key feature on desktop schedule is seeing the this week
w projects — I realized I can't see that."* He was right, and the gap was worse
than a missing view. The desktop Schedule has always crowned its rail with the
week's projects — each one's verdict, its progress, and how much of its
remaining work still has **no time** (D-060). On the phone that read did not
exist anywhere: the Calendar showed a month, and the Week segment of Tasks
offered a card that opened the *ritual*. So **W2** ("if I only get three real
hours, where do they go?") was answered on one shell out of two, and P13 was
being satisfied in the letter — every component reflows — while the *question*
stayed desk-only.

**Why it happened is the part worth keeping.** The answer wasn't a model, it was
a component: `weekPushes` → `pushAsRock` → `priorityWork` → `splitFor` →
`pushState`, composed inside `WeekPanel.tsx` and nowhere else. A second surface
could only have that read by copying five calls — which is how the two runtimes
drifted about a week before (`docs/planning-kernel.md`), and how "is this domain
quiet" nearly drifted (D-086). So the composition moved out first:
**`hooks/useWeekCrown.ts`** is the week's slate — rows, verdicts, progress,
placed/loose, the scoreboard — and `WeekPanel` became a layout over it in the
same commit. The phone's `MobileWeekCrown` is the second layout. Neither
computes anything; `tests/week-crown.test.tsx` holds the read.

**What the phone shows, and the three places it deliberately differs:**

- **It collapses**, remembering the choice. The month grid is the screen's
  subject and a five-project slate would push it off a 375px screen. Collapsing
  hides *depth*, never the fact: the shut header still carries the scoreboard
  **and** "N pieces with no time yet", which is the one line that has to survive
  (P9 — amber only when something is genuinely homeless).
- **No ship circle.** The desktop row's ring opens the ship assessment. On the
  phone, lifecycle acts live in one vocabulary reached from the record sheet
  (`recordActions`), so a tick here would be a *second* ship path — exactly how
  Delete ended up desktop-only. A finished-looking row states "ready to ship"
  and opens the record.
- **Loose work taps instead of dragging.** The desktop's answer to a homeless
  piece is to drag it onto the grid; a phone has no drag, so the piece opens its
  own sheet, where the date and time already are. Same act, the phone's gesture —
  never a hidden or hover-only affordance.

**It rides every Calendar lens.** It shipped on Month and Week only, reasoning
that a day-scoped lens answers a different question and a crown following you
into all of them is a second subject on a one-subject surface (P8). Phil used it
and that was wrong: *"I can only access it when I'm on the month view, which
doesn't make sense — this is weak context, I should be able to access it when I'm
not in the month."* The week is what you read a Tuesday **against**, so a crown
you reach by backing out to the month is a crown you don't have — and the
desktop rail, the thing this is a copy of, never leaves either. One position, one
remembered collapse state, every lens. P8 is satisfied the way the rail satisfies
it: the crown is the tab's context strip, not a competing subject.

**Note what this is NOT: it is not N-16 in reverse.** That row killed a desktop
Agenda built because the phone had a list — *symmetry* dressed as a need. The
test it sets is whether a real question goes unanswered on that shell, and here
one did: the phone genuinely could not say what this week is carrying. (The
inverse also holds — nothing about this argues the desktop should grow a
collapsed crown; it never lost the view.)

**Landed the same day as D-108 and D-109, and composes with both.**
That decision made an unfinished project *carry* onto the week it survived into,
marked `wk N` by the shared `carryMark`. Because the slate is now a read model,
the phone's crown inherited the carry — the rows, the order (chosen-first, then
carried) and the marker's words — without a line of phone-specific work. D-109
then made the desktop row *draggable as a whole project*, and that is the one
place the two shells legitimately part: the rail's row carries a drag payload
(`data-project-*`) built entirely off this read model, and the phone's row does
not, because a phone has no drag. The model grew one field for it (`domainId`),
which is the right shape — the surface asks the model for what it needs instead
of reaching back into `VerticalData`. Two decisions in one day, both absorbed
without a copy: that is the whole argument for the extraction, arriving within
hours of making it.

Verified over fixtures at **?weekcrown**, which renders both crowns and the
in-situ Calendar tab over one set of data — including a carried row — so a
divergence between the shells shows up as a difference you can see.
*Status: standing.*

→ **Trimmed 2026-08-16, same day, on first real use.** Phil: *"there's a lot of
visual conflict now because there's so much going on — the collapsed version can
hold a lot less information."* Shut, the crown had been carrying six marks: the
span, a scoreboard, a meter, an amber sentence, an accent door and a chevron —
above a month grid that is itself dense. A header that competes with its own
screen is the failure P9 names, and the fault was mine: every one of those marks
was defensible alone, and nobody counted them together.

Shut is now **one line, three things**: `This week · 2 of 6 landed`, the amber
loose count when something is homeless, a chevron. 45px, down from ~110. The
span, the meter, the amber sentence and the door are one tap away. The loose
count is the one detail that survives, for the reason it always was — "something
has no time" must not be missable.

→ **And then drawn instead of written, same day.** Phil again: *"even less
reading — rely on visuals over text on mobile, because we're communicating a lot
on this whole page."* Six words is still a sentence to parse at the top of a
dense screen. So the slate became a **picture**: one pip per project in its
domain's own hue, filled when it landed, hollow while it's open — count,
progress and which domains are carrying the week, in about 60px and no words.
The amber light on the right is the only other mark. Two words of text remain
("This week"), because an unlabelled row of dots is a puzzle to a stranger (P16),
and `aria-label` still carries the whole sentence for a screen reader. Past ten
projects the pips stop being countable at a glance and become the meter they
stood in for.

The same edit ran one level down, wherever a picture and its verbal twin sat side
by side: the row's `1/4` went (the bar says it), `landed` went (the filled pip
and the struck title say it — only `continues` survives, being the part the
drawing can't say), and `2 of 3 placed` became `2/3`. Both numbers stay there
deliberately: D-060 forbids stating only the flattering half, and it is the WORD
that was redundant, not the ratio. Every phrase removed is still in the
`aria-label` and the `title`.

Open lost two marks as well: the meter (a picture of the number beside it) and
the "N pieces with no time yet" line (which every row restates in its own pill).
And the first-run default flipped to **shut** — the original open default was
argued on the grounds that a closed crown would be silent, and that stopped being
true the moment the shut line carried the scoreboard.

**D-111 · 2026-08-17 · The rail's crown is a STACK of projects, and a project's work
wears the same row as the day's. One task grammar, one place to move a block.**

Origin ⓟ: *"the subtasks within these projects are not treated the same from a UI
perspective as the tasks below — I can't check them off, I can't drag them unless they are
unassigned… projects are actually the main event of the week."* Correct on every count, and
the diagnosis ran deeper than the complaint. Three concepts were mocked at the real 360px
(Ledger · Stack · Stage, plus a rejected Stream); Phil chose **Stack**, and gave the
argument that decided it: *"it visually looks the closest to a project in the project
view."* That is the right reason — it makes the crown row and the **deck card** the same
object at two densities, which is what the altitude law has said since D-048.

**What was actually broken.** Not taste — seven findings, each a line of code:

1. **Two grammars for one noun.** Under a project a task was a bare `<li>` — a truncated
   title, maybe a duration. In the list below it was `TaskRow`: checkbox, spine, place tag,
   context menu, drag. Same noun, two species.
2. **Completion was collateral damage.** D-084 ruled placed rows non-draggable because the
   calendar owns *moving*. That argument was never about *finishing*, and nobody noticed
   the difference — so the pieces most likely to get done today were the ones you couldn't
   tick.
3. **The main event was drawn smaller than a loose task.** Project names were `text-body`;
   so was "Cancel QV". The type stated no hierarchy at all.
4. **Two circles, twenty pixels apart, different acts** — the project ring opened a *ship
   assessment*, the task checkbox *completed*. Adding checkboxes underneath without moving
   the ring would have made three nested circles and three acts.
5. **Seven counted numbers**, of which the largest was `Trash 60` — a 30-day retention log
   wearing a navigation face.
6. **Four grey `all placed ▸` pills** saying nothing is wrong, in the same ink the amber
   warning has to stand out from.
7. **A project task dated today renders twice** — `todayTasksForRail` is every task with
   `do_date = today`, project or not.

**What shipped.** `WeekPanel` is now the deck card's anatomy at rail density — *identity
(3px inset domain spine) · NAME as hero (`text-head`) · one marks line* — and its work is
`TaskRow`. Not a copy of `TaskRow`: **the component**, handed down from `LeftRail` through
one `renderTask` prop, so the rail keeps ownership of selection, the context menu, opening a
record and complete/undo. That is what makes the two grammars unable to grow back.

- **Complete anywhere; place once.** Ticking is not a move, so it works on a placed row.
  *Moving* stays the calendar's act — the time chip is a **jump link** onto the grid.
- **The mark is an arc, not a checkbox.** An SVG progress ring, filled with a ✓ only when
  the row is finished. Round vs square is what stops a nested pair reading as one tick
  twice. (SVG, not a conic-gradient: a gradient ring needs an opaque inner disc, and the
  rail is transparent over the atmosphere — that disc is a frost seam.)
- **Numbers became marks.** `3/5` → five pips in the domain's hue, ceiling 10 then a meter
  (D-110's rule, one level down). `all placed` → **silence**; only homeless work speaks.
  `0 of 4 landed` → four pips in the header. `wk N` survives — carrying is a fact you must
  not hide. Every phrase removed is in the `aria-label` and the `title`.
- **The row's weight is its remaining hours**, read from `projectPace` — the same source the
  deck card quotes, so the two can never disagree about one project. `deckWeight` moved from
  `DeckCard.tsx` to `lib/pace.ts` for this: the rail must not pull the On Deck chunk into
  the entry bundle to format a number. Verified — entry 539.3 → 541.4 KB, `deck-card` still
  only in `DeckCard-*.js`.

**Three things the live app caught that a typecheck could not** — this is the "verify in
the running app" rule earning its place again:

1. **The place tag restated the parent.** Inside the Dayspring group every child row read
   "Dayspring OST for Revisiting", and paid a second line (59px) to do it. Fixed by passing
   no `meta` inside a group: the row is single-line, 44px.
2. **The same day, said twice.** A slot child carries no `start_time` of its own, so
   `TaskRow`'s date label survived beside the new chip: *"45m · tomorrow"* next to *"Tue
   7:15am ↗"*. New `whenShown` prop suppresses **only** the date word — lateness, a deadline
   and `↻N` are different facts the chip doesn't carry, and they stay.
3. **The bare amber dot rendered the digit `0`.** `AmberMark count={0}` meant "dot only" and
   printed it.

**And one dead affordance, caught the same way.** The jump chip called `revealOnCalendar`,
which only did `gotoDate` — a no-op whenever the target is already on screen, which in the
week view is most of the time. A control labelled `↗` that does nothing visible is exactly
the defect D-084's drag shipped with. The reveal bus now carries an optional `scrollToTime`
and the grid scrolls to the moment; ⌘K search gets the same for free. Verified live: the
week scroller moved 0 → 125px on a click.

**Deliberately NOT done, and why.**

- **Trash stays on the tab strip.** Demoting it re-opens an explicit P10 call ("not a sixth
  destination, just a third face"). That is Phil's to re-open, not mine, and he approved a
  rail concept, not that. **Re-opened as D-136:** still on the strip, now an icon — rank
  changed, place did not.
- **The day list was not compressed.** The mockup showed 30px rows; `TaskRow`'s `min-h-52px`
  was a deliberate fix for the *same* hierarchy complaint (rail-hierarchy pass). The
  re-weighting comes from the projects gaining mass, not from the day losing it.
- **Finding 7 (the duplicate) stands.** A project task at 9am *is* your day; hiding it from
  Today to satisfy tidiness would break D1. Both rows are bound to one task, so ticking
  either ticks both. `ref` is dropped on the crown's copy so the keyboard-completion handle
  map isn't handed to whichever rendered last.

→ **Extended the same day · the phone gets it too, because the defect was never
desktop-only.** Asked to make it work well on mobile, and the honest finding is that
`MobileWeekCrown` had the *identical* bare-`<button>` work list: a truncated title, a
duration, no checkbox. Fixing the rail alone would have made the phone the shell that
couldn't tick its own week — the exact shape of the Delete-is-desktop-only failure the
record-actions vocabulary exists to prevent.

- `RenderCrownTask` moved to **`useWeekCrown.ts`**, beside the read model, so neither shell
  owns the contract. `MobileShell` supplies it (it holds the mutations and the task sheet)
  through `MobileCalendar` — the same two hops, the same single owner, as the rail.
- **D-110's three deliberate differences all survive**: the phone still collapses to one
  line, still has no ship circle (shipping is the record sheet's act), and its work still
  *taps* rather than drags — `draggable` is simply never passed there. What is no longer a
  difference is whether a project's piece can be completed.
- **No `swipeActions` in the crown**, deliberately: the month grid underneath pages
  horizontally, and swipe-to-defer would fight the pager. The checkbox completes, the tap
  opens the sheet.
- **The `all ▸` divergence is closed, not carried.** A fully-placed project now says nothing
  but the chevron on the phone too — silence is the good state (P9), and "all" spent a word
  reporting that nothing is wrong in the ink the amber count must stand out from. The split
  is still stated, in the `aria-label` and the `title`, on **both** shells: D-060 forbids
  letting the loose half be the whole answer, and it is the visible word that goes, not the
  fact. The desktop's marks line took the same correction.

**And one regression that tidying caused, caught by measuring rather than looking:** dropping
"all" shrank the phone chevron's tap target to **33px wide** (`tap-h` guarantees only the
height). Now `min-w-[44px]`. Worth keeping as a pattern — removing text from a control
shrinks its hit area, and the golden rule's 44px is not something a screenshot shows you.

→ **Corrected on first real use · the name was too big, and on the phone it was
backwards.** Phil, seeing it in place: *"the projects text is way too big… any way we can
retain the same size as other text there so that it doesn't jut out so much."* Right, and
the fault was in how I read this decision's own rule. "Scope reads as mass" (D-049) means
the ROW — spine, second line, indented children — and I spent it on the type ramp instead,
which is the one place it doesn't belong.

Measured, the two crowns disagreed with everything around them and with each other:

| | project name | the rows beside/inside it |
|---|---|---|
| Rail | `text-head` **15px** | `text-caption` 12px |
| Phone | `text-body` 13px | `text-head` **15px** |
| `DeckCard` hero | `text-body` 13px | — |

The rail's name stood three steps over its neighbours and read as a subhead dropped into a
list. The phone's was **inverted** — the parent drawn smaller than its own work — a defect
that could not exist until the crown started rendering real `TaskRow`s, i.e. one this very
decision introduced. Both now sit at their neighbours' step in `font-semibold`: the rail at
`text-body`, which is also `DeckCard`'s hero (the same object at two densities should speak
at the same size — Phil's own reason for choosing this concept), the phone at `text-head`.
Hierarchy is carried by weight, ink, the spine and the row's mass, exactly as it should have
been. Generalised as design-language law 11.

*Mobile status: driven at 375px on real data and on `?weekcrown` fixtures — a placed piece
ticked from the phone crown, loose work wearing the amber dot, zero horizontal overflow,
checkbox 43px bloom (`tap-bloom`, unchanged and shared with every other phone row), time chip
61×44, chevron 44×44.*

*Status: standing — typecheck clean, 1077 tests green (1 new: the crown's weight comes from
the same reader the deck card uses), web + desktop builds green. **Driven in the running dev
app on real data**: four projects at 15px with spines, rings and pips; a placed piece ticked
from the crown; a loose piece carrying `data-task-week` + `data-task-project`; the jump chip
scrolling the grid; 375px unchanged (the rail isn't mounted there) with zero horizontal
overflow. Loose-path and tick-path verified on `?weekcrown` fixtures rather than by mutating
Phil's own week.*

**D-112 · 2026-08-18 · A teammate acts through the chat's tools, not a second API.**

Grok Bot (an always-on cloud teammate) needs to see and write Phil's Nuvo. The tempting
shapes were a new REST surface, raw PostgREST, the service-role key, or pointing the bot
at `/agent` so two models stacked. Each of those is a third runtime that will drift the
way the chat used to (`docs/planning-kernel.md`).

**What shipped.** `POST /functions/v1/mcp` — Streamable HTTP JSON-RPC over the existing
`TOOL_DEFINITIONS` (minus `point_at`) plus `get_snapshot`. Auth is a `connections` bearer
token with a new `account` scope, minted in Settings → Apps & devices as **Full account**.
Calendar writes from MCP have no user JWT, so `requireActor` lets the service-role key
impersonate only when `actingUserId` is the connection's owner.

Strains Principle 3 (Nuvo proposes, you promote) the way the in-app chat already does:
cancel/decline/purge still need a confirm token from a previous call. Does not auto-schedule
unasked (N-01). Does not add a pool. The user-facing name stays **Apps & devices** / token
— MCP is the protocol, not a second settings word (P11). Ledger row O4 is not closed: a
token you minted is an answer to "who can see my work" for *this* teammate, not a privacy
surface.

*Status: standing — mechanism in [`docs/mcp.md`](../mcp.md). 2026-08-18: a
`stamp_unstamped_field_ts` trigger was added after an MCP reschedule wrote
`start_time` without bumping `field_ts`, so the Schedule kept the local cache
and the 1:00 block never appeared. Realtime now applies the row to the query
caches immediately (`applyLiveChange`) so a teammate's write lands like a
Google Doc edit, not a later refetch.*

**D-113 · 2026-08-21 · Growth for operators who already love Nuvo is a personal
code — two-sided friend discount + free-month credit — not an affiliate
marketplace.**

A handful of beta operators want to tell friends. The honest shape is a personal
**code** typed at Stripe Checkout (or carried via `?code=`). Early launch seeds
were bare names (`PHIL`, `ESTHER`); everything the app mints now is unique by
construction: `NAME-XXXX` (first name + four ambiguity-safe characters), so a
thousand Phils never collide.

**The offer.** Friend gets **50% off the first invoice**. When that friend
**pays** (not trial), the sharer gets **one free month** ($29 Stripe Customer
Balance), capped at **six months** of outstanding credit. Quiet Settings →
Billing line; no counts, no leaderboard. Public explainer at
[`nuvo.day/share`](https://nuvo.day/share) — an offer page, not a partner portal
(N-17 still forbids `/affiliates`, apply forms, commissions, leaderboards).

**What this is not.** Not multi-player (two accounts, two funnels, a coupon
between them — N-02 untouched). Not an invite (calendar guests keep that word).
Not a commission, PartnerStack portal, or "invite 3 friends" nag (N-17 / P9).
Does not close Question Ledger rows inside the funnel; it answers a founder
problem (the next operator never hearing about Nuvo). Q-05 (transitional CTA on
the marketing site) remains the stranger-funnel bet — referrals help lovers
tell friends; they don't teach strangers the offer.

**Mechanism.** One Stripe Coupon (`50%`, `duration: once`, `metadata.app=nuvo`,
`kind=referral`); many Promotion Codes with `referrer_user_id`.
`stripe-checkout` pre-applies a pending `?code=` when it isn't a self-referral.
`stripe-webhook` writes `referred_by` / `referral_code_used` on checkout, and
on `invoice.paid` (`billing_reason=subscription_create`) credits the referrer
unless capped. `referral-code` mints `NAME-XXXX` (or attaches a prior seed).
Launch: [`docs/referral-launch.md`](../referral-launch.md) · recipe
[`docs/billing-setup.md`](../billing-setup.md) §10.

*Status: standing — Grokbot runs the launch checklist; ops stay hands-off after
the secret + webhook event are set.*

**D-114 · 2026-08-21 · Production crashes are observed remotely; the operator's
day is not.**

Beta bugs were arriving as live walkthroughs and pasted stacks. `ErrorBoundary`
only `console.error`s — if nobody copies details, we never see it. PostHog
captures unhandled exceptions and React boundary crashes, identifies by
account id, and records a fully masked session (every input, every text node)
so we can see *what they did* without reading *what their week said*.

**What we do not send.** Autocapture is off (click text would be task titles).
No email, no calendar/task copy, no request/response bodies, no console logs,
no surveys, no heatmaps. The ⌥Space window does not init a second client.
Self-driving auto-PRs stay off until a week of real issues exists — the first
days of signal are noisy, and most Nuvo bugs are wrong planning logic, not
`TypeError`s a sandbox can patch.

Recipe: `src/lib/posthog.ts`. Project token is `VITE_POSTHOG_PROJECT_TOKEN`
(publishable, baked at build like the Supabase anon key).

*Status: standing — token in `.env.local` + Vercel; confirm `$exception` in
PostHog before turning on source maps or Self-driving.*

**D-115 · 2026-08-23 · The lock-screen ＋ is not done until the field is
focused and the keyboard is up.**

D-100 shipped the widgets as launchers. A tap on the lock-screen ＋ opens
`QuickTaskSheet` through the one parser — observed, not claimed. What it did
not do is let you type. The sheet already called `input.focus()` 120ms after
mount, which is enough for the in-app ＋ (that tap *is* a WKWebView gesture)
and not enough for a widget: iOS treats the native tap as no user activation,
`useDialogFocus` lands on ✕ first, and a later `input.focus()` is silently
ignored. The thought is what's lost, which is the failure D-100 named.

→ **One hook, not three timers.** `useRaiseKeyboard` is what capture, the
chat, and search call: focus immediately (so ✕ cannot win), retry at 120ms
(same-gesture window), retry once more when the page becomes visible (a
lock-screen resume can fire the timer before the webview is first responder).
`useDialogFocus` prefers a field marked `data-raise-keyboard` (what
`useRaiseKeyboard` stamps) over Close on open; Tab order is unchanged.
An inspect title is not that field — D-144.

→ **The keyboard itself is a WKWebView policy.** Stock WebKit will not raise
keys without a webview gesture. The native shell sets
`keyboardDisplayRequiresUserAction = false` in the only Swift `load(webview:)`
hook we have (`NuvoWatchPlugin` — a second plugin crate for one setter would
strain P15 more). Same undocumented property Capacitor / Cordova ship. If a
review rejects it, revert the setter; the SPA half still lands the caret.
**Do not KVC the key.** It is a UIWebView leftover; WKWebView raises
`NSUnknownKeyException` and the process dies before the SPA mounts — that
was the TestFlight "won't open" after D-115. Apply the private setter only
where `responds(to:)` is true (on iOS 13+ that is `WKContentView`).

→ **The widget stays a launcher.** No native text field, no second capture
path, `applyShortcut` is still the only applier. Safari PWA
`?shortcut=capture` cannot raise a keyboard — we don't own that WKWebView.

→ **Principle strained: P15** (a native exception to the boring core). Worth
it: the SPA cannot keep the promise D-100 made. P5 and P13 are what this
strengthens.

*Status: standing — SPA half verified in the running dev app at 375px
(`?shortcut=capture` / `?shortcut=chat` land the caret). The widget →
keyboard path needs TestFlight or `xcrun simctl openurl booted nuvo://capture`.*

**D-116 · 2026-08-24 · The ⌥Space panel is a consumer of the session, not a
second client.**

⌥Space is a long-lived WKWebView. supabase-js syncs tabs with BroadcastChannel;
WebKit delivers neither that nor the `storage` event across webviews, and a
hidden panel often finishes `getSession()` before the slot even has the token
main just wrote. The summon then paints "Not signed in" over a logged-in app —
capture (D6) as a dead end, which is worse than a blank panel.

Main is the only refresher. It pushes the live session over a Tauri event;
the panel adopts it, re-reads storage on every summon, and never calls
`refreshSession`. Two heaps rotating one refresh token is
`refresh_token_already_used`, and GoTrue treats that as theft.

→ Consequence: a logged-in main window and a signed-out ⌥Space panel is a
sync bug, not an honest empty state. The signed-out card stays for the
genuine case (no account on this device).

Recipe: `src/lib/authSync.ts`, `src/hooks/useAuth.ts`.

**D-117 · 2026-08-26 · Account deletion is in-app, hard-delete, type DELETE.**

App Review 5.1.1v and the privacy page both said "email hello@nuvo.day." That
is not an in-app delete. Dayspring already had the two-step bar; Nuvo did not.

→ **One function, two doors.** `delete-account` is the wipe. Settings → Account
is the entitled door. The locked screen is the other — a lapsed trial still has
to be able to leave, and Settings is not mounted there. Type DELETE. The
confirm word is shared (`_shared/accountDeletion.ts`) so the UI and the
function cannot drift.

→ **Hard-delete, not anonymize.** `auth.admin.deleteUser` + existing
`ON DELETE CASCADE` on every user-owned table. Vault secrets do not cascade, so
migration 70 adds `delete_secret`. Google refresh tokens are revoked best-effort
before the secret is dropped. This device's outbox is cleared so the next
account on the phone cannot see queued titles.

→ **Stripe we cancel; Apple we name.** If `stripe_subscription_id` is set, we
`subscriptions.cancel` with the existing Stripe client. If that fails and the
sub is not already gone, the wipe stops. StoreKit is out of scope (nuvo#34) —
we cannot cancel an App Store subscription, and the confirm panel says so.

→ **Privacy describes the in-app path.** `/privacy`, `/terms`, and Support
lead with Settings → Account. Email is the fallback when they cannot open the
app.

→ Ledger: not a planning question. Closest is O4 (who can see my work) — this
is the leave path, not the visibility answer, so O4 stays ○. Principle strained:
**P8** (Account now holds identity *and* leave). Mitigation: leave is a
collapsed two-step, not a second pane. Four no's: no pool, no overlapping name
(Delete account ≠ Delete forever), works on an empty or locked account, Vera is
the stranger.

*Status: standing — cheap gate green. Production needs migration 70 +
`supabase functions deploy delete-account` before Vera's wipe lands.*

**D-118 · 2026-08-22 · One subscription, two payment rails.**

Apple will reject an App Store binary that collects cards through Stripe or
points at a cheaper web price. Web already sells via Stripe Checkout +
Customer Portal (trial / monthly / annual). So: **one entitlement row**,
two writers.

- Surfaces read `plan` (trialing \| active \| cancelled \| past_due) +
  `plan_source` (stripe \| apple). `isEntitled()` is one function
  (`_shared/planRules.ts`); SQL twins `entitled` / `is_entitled`.
- Both Stripe and Apple webhooks call `applyPlanUpdate`. The unused rail
  cannot demote an active row on the other rail.
- iOS binary is StoreKit only. Missing products → stub, never Stripe.
  After the app-managed 14-day trial, the lock screen is `IapChooser`
  (`purchase()`, never Stripe Checkout or the Customer Portal). Paywall
  shows StoreKit title, duration, and `displayPrice`, plus Terms
  (`https://nuvo.day/terms`) and Privacy (`https://nuvo.day/privacy`).
  Restore Purchases lives on the paywall and in Settings → Billing.
  StoreKit Product IDs **are** the strings `NUVO_IAP_MONTHLY` /
  `NUVO_IAP_ANNUAL` (what `product()` asks for). The numeric Apple IDs are
  Connect-internal only and must never be passed to `product()`.
  Connect SKUs (not submitted, no intro offer): group **Nuvo Pro**
  `22327993` · monthly Apple ID `6804259519` · annual Apple ID `6804258767`.
  Connect prices ($29.99/month, $229.99/year) stay **Connect-only.** They
  must not appear in the iOS binary, env values, IapChooser, or Swift.
  Localized price comes from StoreKit or not at all.
- Web Stripe prices stay $29/month and $228/year. Dayspring is untouched.
- **One trial.** `handle_new_user` grants 14 days on `subscriptions.trial_ends_at`.
  iOS signup reads that same row. No second trial table. No StoreKit
  introductory-offer implementation in code. Marketing created the SKUs
  with no intro offer.

*Status: standing — SKUs exist in Connect. Closes #44 on this PR. Do not
deploy migration 70 from this work (70 is `delete_secret` on master). Do not
ship Connect dollar amounts in the IPA. Do not Submit.*

**D-119 · 2026-08-27 · The week's crown rides week-scoped lenses. Month
answers the month.**

D-110 put the phone's week crown on every Calendar lens because it had shipped
Month-only, and a crown you reach by backing out to the month is a crown you
don't have. That diagnosis still holds. What it got wrong is the *home* lens:
month is not weak week-context, it is a **different question** (P8) — where is
this span heavy, and what's on the day you tapped. The week plan sitting above
a month grid is the surface arguing with itself, the same way a five-project
slate would be.

So the crown stays on **List · Day · Week** — the lenses that are actually
reading a Tuesday against the week — and comes off Month and Year. The space
under the month grid is the selected day's plan (`MonthDayPreview`), not a
second copy of the slate. A day tap *selects* (D-121); the preview is the glance
you get while the month is the subject. An upward flick still expands.

Traversal is one motion on every lens. `TimePager` owns it: swipe left is
later, swipe right is earlier; the leaving page exits the way you pushed it
and the arriving page comes in from the other side; the ‹ › buttons play the
same settle. Month peeks the adjacent grid under the finger so a swipe is not
a show-and-hide. Reduced motion skips the travel.

Does not reopen N-16 (no desktop Agenda). Does not add a pool or a name. W2
stays answered on the week-scoped lenses, on both shells.

*Status: standing — refines D-110's "every lens" clause, does not replace the
read model.*

**D-120 · 2026-08-27 · A failure has to be readable on the device that hit it.**

The Mac console was full of `functions/v1/*` 400s and 404s, and the phone
showed "Something went wrong" with nothing behind it. Developer mode lived
only on `isDesktopTauri()`, and that helper treated a MacBook trackpad
(`maxTouchPoints > 1`) as a phone — so the Mac app hid DevTools and showed
"Download for Mac" instead.

→ One formatter (`lib/appError.ts`) unwraps Supabase's generic
"non-2xx" into the function name, status, and body `error`. Query/mutation
failures toast that line, write a local **Recent errors** ring, and send a
title-free exception to PostHog (D-114 still holds — no request bodies, no
task copy). Developer mode is on every shell. `isMobileTauri()` is UA-only.

*Status: shipped in code; DevTools in the installed Mac app needs the next
desktop build.*

**D-121 · 2026-08-27 · On the month, a day tap selects. Zoom is a second act.**

D-044 and D-119 both said a month tap drills in — last lens, or Day, either
way *away* from the month. That made `MonthDayPreview` (D-119's leftover
space) unreachable for any date but today: the list sat under a grid whose
every tap left the surface. The list was correct. The tap was the lie.

So each altitude keeps one tap meaning (P8):

- **Year** — tap a month → Month.
- **Month** — first tap a day → select it (the list is that day). Second tap
  on the selected day, or the list header → **Day** (they pointed at a day,
  not a week). An upward flick expands into the last drill-in lens (List /
  Day / Week) and does not overwrite that memory. A row opens that
  commitment. Paging a month keeps the list alive (same date-of-month,
  clamped). Grey cells select and follow the date into that month; they do
  not zoom.
- **Week** — a day header opens that Day; a block opens its sheet.
- **Day / List** — the pill switches; back returns to the month.

The grid cells drop `aspect-square` so a six-week month still leaves room
for the list on a 375px phone; the list fills leftover space and scrolls
instead of capping and pushing the FAB off the paper.

Closes the month half of "what's on this day / am I free?" (D3-adjacent).
W2 stays on the week-scoped lenses. Does not add a pool or a name. Does
not reopen N-16. Strains P8 only in the sense that we almost gave a day
tap two meanings — select vs zoom — and resolved it by making zoom the
already-selected day, or the list header, never the first tap.

*Status: standing — supersedes the "month tap drills in" clause of D-044
and D-119. Does not replace either read model.*

**D-122 · 2026-08-28 · The phone Calendar has one chrome and two axes. Changing
horizon must not move a single fixed point.**

Reported: *"going between week and month is jarring — it happens instantly, and
the week's priorities are on the week and absent from the month, so it takes me
a while to orient myself. The day and week views also have a lot going on."*
Ledger row **W2** ("if I only get three real hours, where do they go?"), which
D-110 answered on the week-scoped lenses and D-119 confirmed. Nothing in the
ledger asks for a zoom; the finding is that the *cost of moving between
horizons* was eating the answer.

Three causes, all of them ours:

1. **Every lens built its own header.** Month wore a Fraunces masthead with ‹ ›
   and a ⋯; Agenda, Day and Week each wore a `‹ Aug 2026` back button plus a
   28-chip date scroller plus their own day/week header; Year wore a `‹ Month`.
   Five header shapes, four second bands, and four different ways to change
   horizon. So the act that changes the most on screen was also the one where
   every fixed point moved at once.
2. **It was an instant swap.** The one transition that is genuinely an altitude
   change had no motion at all.
3. **The slate vanished on the way out.** Standing back from Week to Month cost
   you the week's projects — the thing you were orienting by.

→ **One chrome, mounted once** (`CalendarChrome`, composed by
`CalendarSurface`): the hero (the span, in Fraunces, and its one mono fact), the
**horizon ladder**, travel at that rung, and seven columns that are either the
month's weekday letters or the **week row**. Nothing in it unmounts on a horizon
change. The five lenses render only their bodies.

→ **Two axes, two motions, no overlap.** `TimePager` travels (same horizon, next
date — D-119's grammar, unchanged). `LensZoom` zooms (same date, next horizon):
both bodies cross-dissolve through the **column of the day you are standing on**,
the outgoing one rushing past while the new one rises from under it. The fade is
linear and the scale is eased — run both on `--ease-out` and the horizon you left
is at 15% before the eye finds it, which is the hard swap wearing 220ms. Reduced
motion just changes.

→ **ONE seven-column geometry** for the month grid, the letters and the week row.
This is the load-bearing detail: a Friday that sits at a different x on the month
than on the week is the jump the zoom was supposed to remove. The month grid
therefore pays the hour gutter it has no time axis for — and gets a real door
back for it: each row's gutter cell **opens that week**, with a chevron marking
the row the band above is showing. Leaning into a specific week used to cost
selecting one of its days and then tapping W.

→ **The shut crown is the anchor, at every horizon.** Shut it is already one line
of pips; it now rides sticky under the chrome on all five lenses, which makes it
the phone's fixed point across a rung change. **D-119 still holds**: on Month and
Year the week is not the subject, so the slate cannot *open* there — a tap goes
to the Week rung, where it is.

Simplifications that only became possible once the chrome was shared: the globe
appears only while you are actually travelling (it sat on four of five lenses
saying "you are where you live"); all-day events and anytime work share one chip
row (two bands for a distinction the chip's own colour already carries); leaning
in from Month or Year lands on a day that is *in* the span you were reading; and
a horizon change resets the scroller, so standing back from a day scrolled to
6pm no longer drops you into a month grid at an offset it doesn't have.

**D-121's tap meanings survive this intact**, and are the thing this must not
quietly undo — a rewrite of the chrome is exactly how a rule that lives in a
surface gets lost. So they don't live in a surface: `monthDayIntent` and
`clampDayToMonth` (`mobile/monthTap.ts`, with `tests/month-tap.test.ts`) are
imported by `CalendarSurface`, the month's *open* still lands on **Day** without
overwriting the flick's memory, paging a month still carries the selection
clamped, and the peeking months either side of the finger are inert.

→ **A time is spelled one way, and each line says what its neighbour cannot.**
The Day canvas printed `9:00 AM–9:30 AM` inside a block sitting one hour rule
away from a gutter labelled `9am` — two spellings of the same nine o'clock on one
screen, on a canvas whose entire premise is that a block's top edge is its start
and its height is its length. The agenda was worse: the start time in the rail,
then the same start time again at the head of the row's second line, on every row
of a two-week list. So: one clock vocabulary (`at` / `span`, which `hourLabel`
now *is*, built from `formatToParts` so a 24-hour locale gets `09:30` and never a
stray meridiem), and one rule for what a second line is for — the Day block
carries the **place** (the one fact a to-scale canvas cannot draw), the agenda row
carries the **length**. Exact minutes remain one tap away in the record sheet,
which had its own private copy of the format and now imports the shared one. The
generalisation worth keeping: *on a surface that draws a fact, do not also write
it.*

Renames: the phone's **List** lens is now **Agenda**, which is what the hero and
the ladder call it — one name. Does not reopen **N-16** (still no desktop
Agenda). Adds no pool, no overlapping name, needs no clean data, and holds in an
empty account (every lens draws its real working window with zero data).

Verify at **?horizon** (`CalendarHarness`) — all five faces at 375px over one set
of fixtures, each live — and at **?weekcrown**, which now renders the Calendar
tab in situ at *two* horizons so "the strip survives the stand-back" is a thing
you can look at.

The zoom is also the one piece of this that **no screenshot can check**: it is
over in 220ms, and two earlier versions looked right, typechecked, and animated
nothing (a CSS transition on a just-inserted node never gets its painted starting
frame; and a second zoom the same way would not restart a CSS animation). It is
driven by `Element.animate`, which is *observable* — so `tests/lens-zoom.test.tsx`
asserts the keyframes handed to WAAPI and `tests/calendar-zoom-wiring.test.tsx`
asserts that a tap on the ladder produces them, on every rung of a chain. **A
motion this surface depends on gets a test, not a look.**

*Status: standing — refines D-119's chrome and D-044's lens set; the read models
(`buildDayPlan`, `useWeekCrown`) are untouched.*

**D-123 · 2026-08-28 · The chrome states a fact once, and never rearranges
itself under your thumb.**

D-122 gave the phone Calendar one chrome. Used on a real phone for an hour, that
chrome was still congested — and every cause was a rule we had already written
down and then broken in the act of building the thing that enforces it.

**The date was printed three times inside 100px.** The global top bar said
`Thu Aug 27`; the hero said `Today`; the hero's fact said `Aug 27 · done for
today`; the week row drew 27 as the lit cell. Four statements, one fact. Worse,
the top bar's copy is *wrong* the moment you page to September — it says today
while the screen is describing a different month, which is the one thing a
persistent chrome must never do. So:

- the top bar's date is gone **on the Calendar tab only** — the Calendar says it
 better one row down, and says it about what you are actually looking at. Other
 tabs keep it; they have nothing else that does the job.
- the hero **is** the identification and the fact is purely the read.
 `Today` / `Tomorrow` / `Yesterday` pin a day absolutely and stand alone; any
 other day names its date (`September 14`) rather than saying `Monday` and
 leaving the fact to disambiguate. Neither spells the weekday, because the row
 underneath draws it as the lit column.

This is D-122's own rule — *on a surface that draws a fact, don't also write
it* — applied to the surface that established it.

**Recurring upkeep was renting the busiest row in the app.** It is a management
act performed a few times a year, and it held a permanent 44px beside the hero.
On the desktop it correctly lives inside the calendar's `⋯` overflow, so the
phone had promoted it *above its own desktop rank* — a good sign that a phone
surface is carrying something because it was easy to put there. It moves to
**Settings → Schedule**, which costs nothing and is still a real path: a hidden
gesture would not have been (P-«a hidden gesture is never the only path»).

**Today appeared and disappeared.** It rendered only while you were off the
current span, so crossing today's edge mid-swipe made a control materialise and
shove the travel arrows sideways under a thumb still moving, then vanish on the
way back. The logic was defensible — never a dead control — and the result was
worse than the thing it avoided. It is now permanent **and** still not dead: on
the current span it re-centres on now, so a day canvas scrolled to 9pm comes
back to the signal line, which is what people reach for it to do anyway. Both
states wear a border (one transparent) so the box is pixel-identical.

**Travel waited on the network for data it already had.** Reported as "swiping
left and right lags fetching the events". It was not render cost: each range
change minted a new query key, so `useExternalEvents` and `useScheduledTasks`
returned nothing for the whole round trip and every block blanked and refilled —
while `useSlots`, which had diagnosed and fixed exactly this in a comment long
before, kept its slots on screen throughout. The fix is that comment, applied to
the two queries that draw almost everything, plus:

- **keep the previous range** while the next one fetches. The fetched window is
 deliberately wider than the visible span, so the previous result usually
 already *contains* the day you swiped to — keeping it makes the swipe correct
 immediately, not merely non-empty.
- **warm both neighbours** after a beat, through the same `stepCalendarWindow`
 the surface moves by, so what we warm is exactly what the next gesture asks
 for. A prefetch keyed a day off is worse than none: it pays, misses, and pays
 again.
- **a stale window**, so swiping to September and back doesn't re-fetch an
 August that is already correct in the cache. Realtime invalidation is what
 keeps that honest — a write refetches regardless.

Travel is now defined **once** (`stepCalendarWindow`), because the mover and the
prefetcher disagreeing is invisible in the network tab and indistinguishable
from a cold swipe.

Closes nothing new in the ledger; it is the cost of **W2** and **D3** dropping
on the surface that answers them. Adds no pool, no name, no clean-data
assumption. Strains P8 (one meaning per control) in exactly one place — Today
now means "come back" *or* "re-centre" depending on where you stand — and that
is the resolution, not the violation: both are the same intent, "put me where
now is."

Guarded by `tests/calendar-chrome.test.tsx` (the date is said once, Today is the
same DOM node before and after travel, no upkeep at any horizon),
`tests/calendar-range-keep.test.tsx` (a range change never hands back an empty
list, and a swipe back doesn't re-fetch) and `tests/calendar-prefetch.test.ts`
(what we warm is what the swipe asks for). All three fail without their fix,
which is the only reason to write them.

*Status: standing — refines D-122's chrome. Read models untouched.*

**D-124 · 2026-08-28 · The Mac download is a desktop-browser act, never a
phone Settings row.**

Settings → About showed **Download for Mac** on every shell that was not the
installed Tauri app — including the iPhone. A DMG cannot run on the phone, and
the marketing site (`nuvo.day`) is already the public install door (D-018).
The phone's About pane keeps version, changelog, developer mode, and
Install / Add to Home Screen. The Mac app keeps its updater. A desktop
*browser* still sees the download, because that is the one place the operator
can actually use a DMG without leaving the product.

Closes no ledger row — "where do I get the Mac app" is not a question someone
asks while standing in Settings on their phone. Adds no pool, no name, no
clean-data assumption. Same principle as D-123: check the desktop rank before
promoting an act onto the phone. Logged as **N-18** so it does not come back
as "should we also let them download desktop from Settings".

*Status: standing.*

---

**D-125 · 2026-08-28 · One capture, one title bar, one column geometry.**

Three reports from the same phone screenshot, and they turn out to be the same
mistake three times: *the surface says something twice.*

**Two ＋s, forty pixels apart.** The floating ＋ made a **task**; a second ＋ in
the Calendar's header made an **event**. Same glyph, same accent, different
object — so the app asked you to classify a thought *before* you were allowed to
type it, which is the exact tax capture exists to remove (**D6** — *I just
thought of something, where does it go so I stop holding it?*). Worse, the event
half was a **form**: a title box and three pickers, no parser. **P5** says free
text is the front door and forms are the fallback, and one whole kind of object
could only be made through the fallback.

→ **One door.** `MobileCapture` — one free-text line through `parseCapture` (the
same grammar the desktop command bar speaks), and one **Task / Event** switch
under it. The sentence survives the switch; the times it gave seed the event, so
`lunch with sam friday 12pm 1h` arrives already filled in. `EventComposer` keeps
what only an event has (repeat · guests · Meet · which calendar) folded behind
one disclosure, because the common event is a name and a time.

The switch is **not** "where does this go" — it is **who else needs to see it**.
A scheduled task IS a time block (**P1**), so a capture with a time lands on the
calendar either way; **Event** is the answer when the thing must exist on your
*external* calendar. That is why Task is the default, and why the branch that
carries guests is the other one. With no writable calendar connected, Event is
disabled and *says why* rather than sitting dead (**P7**).

**The hero said "This week" directly above a crown strip saying "This week".**
Two rows, one at the top of the other, restating each other, on the phone's most
contested screen — and the top row cost 40px of a calendar, which is a surface
where vertical space *is* the product.

→ **The hero moves to the app's top bar**, in the slot every other tab already
reserves for a date, and the Calendar's chrome drops the row entirely. `D-123`
banned a second date up there because the bar's "today" stopped describing the
screen the moment you paged to September; this is that objection's *resolution*
rather than a relapse — the bar now says exactly what is on screen, and the
calendar says it exactly once. The wordmark yields on that one tab (a calendar's
title bar says the date on every phone ever made; the bottom bar still says which
screen you are on). Chrome went from **145px to 112px** with nothing lost: the
hero is still Fraunces, still the jump-anywhere date picker, and now never
scrolls away. The surface hands it up (`onHero`) instead of drawing it, so
`CalendarSurface` still owns what the hero *says*.

**Two seven-column geometries wearing the same 8px.** The band measured its
inset from 0 (`pl-38 pr-2`); the canvases measured theirs from inside `mx-2`.
Seven columns divided across two different widths don't just start in different
places, they **diverge** — Sunday's header sat ~7px left of Sunday's column and
the error shrank across the row. That is the fixed point D-122 built the whole
chrome around, quietly not being fixed, and it is what "the dates row doesn't
span the full width, weird gap on the left" actually was.

→ **`CAL_EDGE`, and `ColumnBand`.** The edge is a number (12), the gutter is a
number (38), and the columns are a *component* — because classnames are exactly
what failed to guarantee it. Band, month grid, day canvas and week canvas now
begin at `CAL_EDGE + CAL_GUTTER` and end at `CAL_EDGE`, by construction. Verified
to the sub-pixel in a browser at 375px: cells at 50 · 94.4 · 138.8 · 183.3 ·
227.7 · 271.8 · 316.6, separators at 94.4 · 138.8 · 183.3 · 227.7 · 272.1 ·
316.6.

And the 38px the band cannot give back (the canvas needs it for `9am`) stops
being a void: **it names the month.** Seven numerals roll 30 · 31 · 1 · 2 across
a week's end and could never say which month they were in; the hero used to be
asked for that, two rows up.

**The rest of the spacing pass**, since "everything looks a little bit off" is
usually a stack of 4px staggers: every list inside the Calendar (agenda sections,
the month's day preview, the day's all-day chips, the year's grid) and the week
crown's strip now sit on the same left edge as the band and the canvas — one line
straight down the surface instead of four. Travel became one object — `‹ Today ›`
— so the control that puts you back is physically on the axis it acts on. The
event composer's when-row was two rows that cannot wrap, replacing one
`flex-wrap` row that broke after the dash and orphaned the end time.

Closes nothing new in the ledger; it is **D6** and **W2** costing less on the
shell where they are asked most. Adds no pool and no altitude. Adds one
user-facing name — **Capture** (the sheet) — logged in
[`glossary.md`](./glossary.md); it replaces "Quick task", which was never true of
the ＋ that also made events. Strains **P8** (one surface, one question) in one
place: the capture sheet now answers "what is it" *and* "who sees it". The
resolution is that those were always one act performed at two doors, and the
second door is what made it two questions.

Guarded by `tests/mobile-capture.test.tsx` (one sentence, either kind; the words
survive the switch; the event is seeded from the parse; Event says why when it
can't be used) and `tests/calendar-chrome.test.tsx` (the hero is handed up and
nothing in the chrome draws a heading, no ＋ at any horizon, and the band and the
canvas share one edge and one gutter). Every one fails without its fix.

*Status: standing — refines D-122 / D-123's chrome. Read models untouched.*
---

**D-126 · 2026-08-28 · Google is always asked WHICH Google.**

On TestFlight 0.1.558, "Continue with Google" on a signed-out iPhone landed
instantly in the last Google user's account. No chooser, no consent, no pause —
so a second Google account was not merely awkward to reach, it was **unreachable
from the phone at all**.

Nothing in the app was picking that account. The authorize request carried no
`prompt`, so Google re-used the session already in the cookie jar and redirected
back without drawing anything.

**The device also reported that it never left Nuvo — no Safari.** That is true,
and it is not evidence of a second auth path; it is the only path there is.
Verified in the shell: no `ASWebAuthenticationSession`, no
`SFSafariViewController`, no native Google Sign-In, no Capacitor. Exactly one
provider has a native leg, and it is Apple's — `nuvo-siwa` presents
`ASAuthorizationController` ([`apple-sign-in.md`](../apple-sign-in.md)), a system
sheet rather than a browser session, and it never touches Google. The rest of the
iOS Swift is
WatchConnectivity and StoreKit; `tauri-plugin-deep-link` exists for the `nuvo://`
widget links; `src-tauri/src/lib.rs` installs no navigation handler that would
hand a URL to the system browser. And
`signInWithOAuth` without `skipBrowserRedirect` does exactly one thing —
`window.location.assign(url)`. So **the app's own WKWebView walks to Google and
back to `tauri://localhost`**, `detectSessionInUrl` picks the session out of the
return, and the whole round trip is two invisible redirects.

That is also why the phone shows this so much harder than a browser tab: the
cookie jar belongs to the app, nothing in Nuvo can clear it, and there is no
address bar to go and log out of Google in.

**`prompt=select_account`, on every attempt** — sign-in and identity-linking
both, since they already share one options object in `src/lib/googleAuth.ts`.
Two alternatives rejected:

- **Only when it would be ambiguous.** The app cannot read Google's cookies, so
 "is more than one Google signed in here" is not a state it can ask about. The
 condition doesn't exist; only the wish for it does.
- **`prompt=consent`** (what the calendar-connect function has always sent). That
 draws the consent screen for the account Google *already chose*, which is the
 same trap wearing a screen.
- **Hand the flow to `ASWebAuthenticationSession`** instead of the app's own
 webview. Tempting, and it would buy a real thing: `prefersEphemeralWebBrowserSession`
 gives a *clean* jar every time, so "sign out of Google" would exist. It needs
 Swift, a custom-scheme return leg, and it moves where the session is held — a
 native plugin's worth of risk to reach a chooser one query parameter already
 draws. Worth revisiting only if `select_account` proves insufficient on device.

The cost is one extra tap at a door most people pass through once per device. The
thing it buys is not convenience, it's **Principle 16 being enforceable at all**:
"make a fresh account and find out" was, on an iPhone, impossible. A defect that
hides the act of checking for defects earns its extra tap.

Closes nothing new in the ledger — it restores the front door that **O1**/**O6**
are scored through. Adds no pool, no name, no clean-data assumption.

Guarded by `tests/google-account-chooser.test.ts`: both entry points ask for the
chooser; the in-app iOS leg keeps it while returning to `tauri://localhost` and
never sets `skipBrowserRedirect` (on iOS there is no browser to hand the URL to,
so skipping the redirect would strand sign-in outright); and — because passing an
option the SDK silently drops looks exactly like the bug — the authorize URL is
built through the real supabase-js client and checked for Google's own `prompt`.
Four of its five assertions fail without the fix.

**Left open, deliberately:** the calendar-connect flow
(`supabase/functions/google-oauth`) still sends `prompt=consent` alone, so the
Google account whose calendar you connect is also whichever Google the webview
last saw. It is the same shape of bug at a different door, and it is *not* fixed
here because Reconnect uses that same leg: adding a chooser without passing
`login_hint` for the account being repaired invites picking the wrong one, which
would upsert a second `calendar_accounts` row and leave the broken one broken.

*Status: standing. Sign-in only; the connect leg is named above as open.*

---

**D-127 · 2026-08-31 · The Year's dates are the index, not a second question.**

D-106 paid for the Year as a view of **load**: twelve month grids that answer
*where is this heavy, and where is there nothing*. That thesis holds. What it
over-corrected was the next sentence — "so the Year does not draw dates."

A heatmap you cannot name is a picture. "That dark patch in the third row of
March" is not an answer to "when could this go?"; "Thursday the 19th" is. The
numeral is not a competing question ("what day is the 14th" — a phone's status
bar already answers that). It is the **coordinate** of the question the Year
already owns, the same way a map's grid does not compete with the terrain.

Phil asked for dates on the Schedule's Year, "even if small." Three treatments
were weighed:

1. **Every day, small tabular numeral** — the year-calendar convention (Apple,
   Google, Fantastical). Shade stays the read; the number indexes it.
2. **First-of-week only** (1, 8, 15, 22, 29). Cleaner. Makes you count for the
   day you actually need, which is the failure mode of "beautiful but I can't
   see the year."
3. **Hover / focus reveal.** A hover-only path is forbidden, and as the *only*
   path it is the same as no dates.

(1) is the one. Both shells wear it — the phone had turned numerals off on the
theory that a ~22px cell would smudge, which is the size Apple's year view
already holds a micro number in. Weekday initials travel with the numbers: a
column of 1–31 with no S M T W T F S is texture, not a date. Ink on clear and
light days steps up from `--muted` (those are the days you hunt, and they had
the faintest coordinates) to a mix of `--ink`, still quieter than the busy/full
step-up. `over` still flips to `--on-danger`.

What this is not: a date browser. The Year is still not "what day is the 14th."
A day tap on the desk still opens that day; a month tap on the phone still
opens the month. The shade is still the picture. The numeral just lets you
point at it.

Closes nothing new in the ledger — it makes the Year's existing question
(D-106, the day-altitude twin of On Deck) *usable*. Strains P8 only if you
read the numeral as a second answer; it is not. Adds no pool, no name, and
works on an empty year (clear cells *are* the empty-data answer, and they
are now the ones you can index).

Guarded by `tests/year-marks.test.tsx`: both shells draw 1–31; the opt-out
still exists for a mute sketch. Verify the marks at `?year`.

*Status: standing — amends D-106's "does not draw dates" clause only. Density
on the wall was later cut by D-128; the numeral stays.*

---

**D-128 · 2026-08-31 · The Year draws no density. Dates are enough.**

D-106 paid for the Year as a heatmap of load. D-127 put day numerals on that
heatmap so you could name a square. Phil then looked at the result and said
density was not helpful — it added visual disclarity and competed with the
dates that were the reason to open the Year at all.

So the shade ramp, the legend, the over ring, and the year-wide calendar fetch
come off. What stays: twelve month grids of day numerals, today marked with
the signal ring, a tap to drill in. The Year is a **map** of the year — how
you stand back and pick a place to lean into.

The load question does not disappear. It moves to where prose is the medium:
the chat's `read_calendar_load`, which still reads `dayLoad` / `spanLoad` /
`longestClearRun` from the shared kernel. On Deck still answers the same
question at project altitude. A Year wall that re-asks it in colour was the
duplicate that earned its cut.

Closes nothing new in the ledger. Relieves the P8 strain D-127 named (numeral
vs shade as two answers on one surface). Adds no pool, no name. Works on an
empty year by construction — there is nothing to fetch.

Guarded by `tests/year-marks.test.tsx` (no legend copy) and the planning-kernel
conformance flip (Year files must not re-grow `LOAD_FILL` / `buildYearLoads`).
Verify at `?year`.

*Status: standing — cuts the Year-wall half of D-106; kernel + chat untouched.*

---

**D-129 · 2026-08-31 · The Year fills the pane. The year is said once.**

After D-128 stripped density, the desktop Year was twelve content-sized month
grids floating at the top of a tall pane — a map with a dead sea of paper under
December. Phil looked at it and named the waste.

Two layout failures, one chrome failure:

1. **Months sized to content.** Day cells were `aspect-square` off column
   width, so height was whatever the width happened to imply. On a landscape
   Schedule pane that left most of the paper unused.
2. **Months in one row did not share a floor.** A five-week May sat next to a
   six-week August; the year grid's baseline stuttered.
3. **The year was said twice.** An in-pane `2026` masthead restated what the
   Schedule toolbar already had a seat for (Month's title). D-123: the chrome
   says a thing once.

What shipped: the desktop Year's grid claims the pane (explicit row templates
per column count — `4×3` / `3×4` / `2×6` — so `1fr` gets a definite block
size); month *boxes* share that floor; every month pads to six weeks so a row
shares one footprint; the **number grid stays dense** — week rows cap at
roughly square off the month's width (`max-height: 6/7 · cqw`), and leftover
pane height falls under the grid rather than between the numerals (stretching
weeks was how dates floated in tall empty cells); hierarchy is month name →
ink numerals → today as a filled `--signal` disc → weekday whisper; the year
numeral moves into the toolbar's center seat and leaves the pane. The phone
stays content-sized and scrollable — fill-the-pane would fight a thumb swipe —
and still makes the whole month the target.

Closes nothing new in the ledger. Relieves the P8 strain of an empty-looking
altitude that had paid for its place (D-106) and then looked unfinished. Adds
no pool, no name, no data. Works on an empty year by construction.

Guarded by `tests/year-marks.test.tsx` (six-week pad; no in-pane year
numeral). Verify fill + density at `?year` (desktop panes are 720px tall on
purpose).

*Status: standing — layout + chrome + hierarchy of the Year wall. D-132
briefly put the numeral back on the map and was reversed the next day —
two seats said the year at once.*

---

**D-130 · 2026-09-02 · A tap on empty Day-canvas time opens capture, already told when.**

On the phone Day lens, tapping a gap did nothing. Apple Calendar, Google
Calendar and Akiflow all treat that tap as *claim this time*: snap to the
15-minute slot the finger is in, default length, create. The desktop Schedule
already does this (`dateClick` → `DraftComposer`). The phone had only the
floating ＋, which knows a thought exists and not when.

Closes the last inch of **D6** on the Day canvas — *I just thought of
something, where does it go* — for the case where the thought is already a
time. The inverse of **D3** (*I have 40 minutes, what fits*): the gap is
visible; the tap is how you take it.

**Not a second ＋.** D-125 retired the Calendar-header event ＋ so capture
stayed one door. The tap opens that same `MobileCapture` sheet, seeded with
the snapped start and the account's default duration. Task remains the face
(P1 — a scheduled task is already a time block; Event is "who else needs to
see it"). The sentence can still override the clock. Anytime drops it.

Strains **P2** the same way desktop click-to-create does: a timed capture
lands on a day without passing the week gate. That is the documented
same-day reactive exception, and it is visible (the block appears on the
canvas). Strains **P5** only if we had opened a form; we didn't.

A wander past `AXIS_SLOP_PX` is a scroll or a page-swipe, never a create.
Long-press-then-drag to size (Apple) is the increment if a default length
feels short — duration chips are on the sheet. The Week lens is not this
decision; its columns are a scan, and a 47px miss is a different problem.
*(Superseded for the Week lens by D-175.)*

Adds no pool, no name, no data. Works on an empty day by construction (the
working window still draws). Guarded by `tests/canvas-tap.test.ts`,
`tests/mobile-day-tap.test.tsx`, and the seeded cases in
`tests/mobile-capture.test.tsx`. Verify at `?horizon` (day frame) and in the
running app.

*Status: standing — phone Day canvas tap-to-capture.*

---

**D-131 · 2026-09-02 · Task capture When includes a clock, not only day chips.**

D-130 opened capture from a Day-canvas tap, already told when — but the Task
face of that same sheet still had no way to *set* a time. Day chips covered
Inbox / Today / Tomorrow; a clock only appeared when the canvas had seeded
one, or when you knew to type `2pm 45m`. Opening the ＋ from anywhere else
could not time-block without the grammar. That is the form half of capture
(P5): free text is the front door; the fallback still has to exist.

→ The Task When row now has **Pick date…** (native date), **Add time**
(native start–end, same inputs the Event face and the task sheet use),
duration chips, and Anytime. A canvas seed lands in those same controls,
editable. The sentence still wins when it names a clock. The primary button
says **Add block** when timed, **Add task** when not — Block is already the
glossary name for a scheduled task.

Strains nothing new. Closes the gap D-130 left between "tap a gap" and
"＋ from the Tasks tab". Guarded by the Add time / Pick date cases in
`tests/mobile-capture.test.tsx`. Verify at `?capture`.

*Status: standing — Task capture time-blocking controls.*

---

**D-132 · 2026-09-02 · The Year writes the year on the map, because travel
is not self-identifying.**

D-129 moved the year numeral out of the pane and into the chrome so the
date would be said once. A follow-up put it *back* on the map as well —
hero/toolbar *and* an in-pane `YearMark` — on the theory that year grids
are not self-identifying when you page. That was the date spoken twice
inside one screenful, which is exactly what D-123 forbids. Phil saw the
duplicate the next day.

→ Reversed. The year stays in chrome only (Schedule toolbar on the desk,
top-bar hero on the phone). The map does not restate it. Travel still
updates the hero. Guarded by `tests/year-marks.test.tsx` (no in-pane
numeral) and `tests/calendar-chrome.test.tsx` (hero moves when you page).

*Status: superseded — reversed 2026-09-03; D-129's "year leaves the pane"
stands.*

---

**D-133 · 2026-09-03 · What's new answers "what do I get?" Unclear changes stay quiet.**

The desktop update prompt and Settings → What's new were translating every
commit into a friendly sentence. Plumbing came out as "prevented empty date
bounds from being sent during sync" and "streamlined the calendar
reconciliation." A person about to restart does not get anything from that.

The toast's question is whether to restart. The notes under it answer what
they get: a new thing they can do, a bug they would have hit, or a change
they would spot. If that isn't clear from the commits, the notes are the
quiet line and Settings folds the version into "+ N smaller updates" — we
do not invent a user-facing story from an internal commit.

Strains **P8** (the notes were answering "what did we ship in git") and
obeys **P9** (quiet by default). Closes no ledger row. Adds no pool, no
name, no data. Generator: `scripts/release-notes.mjs`. Display filter:
`src/lib/releaseNotesVoice.ts`. Guarded by `tests/release-notes.test.ts`
and `tests/update-toast.test.tsx`.

*Status: standing — in-app changelog voice.*

---

**D-134 · 2026-09-04 · Forward a mail to a private address; the subject is the task.**

The schema (`inbound_token`, `inbound_emails`) has been live since migration 43.
A webhook was deployed off-repo and asked a model to rewrite the subject into an
"imperative action." That is P3, billed on every forward, and it contradicted
what you actually sent.

**The address is the door, the subject is the title, the body is notes, the
inbox is the place.** Re:/Fwd: prefixes are stripped because they are not the
work. A time of day in the subject stays in the title — this is not capture
grammar, and parsing it would date a row that never passed the week (P2).
Passive grooming already guesses a home; we do not duplicate that engine.

Settings → **Inbox address** shows the address (Copy) and can mint a new one
(`rotate_inbound_token`). The empty inbox offers the same copy (not rotate).
It is not under Apps & devices: that pane is HTTP tokens, and nobody looks
for a forwarding address under a heading about keys — the same reason Apps
isn't under Calendars. Direct writes to `inbound_token` are reverted. No
push that mail arrived (P9 / N-07). No attachments stored. No second ＋.
D-094 still holds for the marketing walk — the site does not sell this until
a real forward has been driven.

Closes a slice of **A3** (promises made in mail) and thickens **D6** / **A1**.
Does not add a pool or a second inbox (P10, P11). Works on day one (P7, P16)
once Resend's receiving MX for `inbox.nuvo.day` answers. Guarded by
`tests/inbound-email.test.ts` and `tests/inbox-address.test.tsx`. Spec:
[`inbound-email.md`](../inbound-email.md).

*Status: standing — receiving domain, webhook, and secret are live. The SPA
shows the address in Settings → Inbox address and on an empty inbox.*

---

**D-135 · 2026-09-04 · A domain has one mark: its chosen center, elaborated by
presence when space allows.**

Origin ⓞ: native iOS/macOS emoji on the domain picker looked “really tacky” and
the glossy plus-cross in particular did not match a professional app. The cause
was structural, not the choice of emoji: `domains.icon` held Unicode text, so the
operating system supplied a different skeuomorphic picture on each platform.

→ A domain now has one **mark**. Its center is one of a curated, searchable
Lucide vocabulary, drawn in Nuvo's hairline hand and colored by the domain's
light. In compact rows, that center is the whole mark. On the wall and open
domain, thirteen weeks of presence form a generated halo around the same center.
The picture still answers Q7 without asking the operator to invent a second
visual identity.

The first pass kept the old Orbit · Bloom · Strata · Thread chooser beside the
new vector symbol. That was immediately rejected: two customizable graphics for
one domain is exactly the P11 overlap this change was meant to remove. The four
forms and their localStorage preference are retired. The domain page has one
**Mark** door containing symbol + color. Presence chooses the halo; the operator
does not style the evidence.

Existing curated emoji map to their closest center; free-form values fall back
to a neutral diamond. `domains.icon` remains for compatibility but stores stable
symbol keys. No pool is added (P10), the neutral default works without clean
data (P7), and the catalog covers domain kinds rather than persona-zero names
(P16). Altitude **glyphs** still say what kind of object something is; the domain
**mark** says which domain; the week **emblem** remains week-scoped.

*Status: standing — typecheck and desktop/PWA build green; 1,590 tests green;
all measured interactions within performance budget. Driven at `?domains` on
desktop and at 375px: both shells show one center + presence halo, one Mark door
containing Symbol + Color, no old form names, no native emoji identity, and no
phone overflow. The phone control is 44px high and symbol hits bloom to 62px.*

---

**D-136 · 2026-09-04 · Trash is an icon on the strip, not a third peer of Today and Inbox.**

Origin ⓞ: *"I don't feel trash deserves such a large space. can we put this to
an icon or something so major features are today and inbox."* D-111 left Trash
as a labelled third face because demoting it was Phil's to re-open. This is that
call, without making Trash a sixth destination (P10 still holds): it stays on
the same strip, appears only when it holds something, and is still not a drop
target (D-104). What changes is rank. Today and Inbox are the day's two faces;
Trash is recovery, so it wears the same compact icon grammar as Filter rather
than splitting the strip three ways. The count ("Trash 52") was D-111 finding 5 —
a retention log wearing a navigation face — and leaves the chrome; the list is
the count. `3` still opens it.

Phone: the same demotion. Today · Week · Inbox stay the three segments; Trash is
a 44px icon at the end of the strip.

Closes no new ledger row — this is rank, not a new answer. No pool, no overlapping
name (P10, P11). Empty trash still hides the icon, so a stranger's account is
quiet (P7, P16).

*Status: standing — rail and phone Tasks strip.*

---

**D-137 · 2026-09-08 · App Review signs in with email + password, not an OTP.**

Guideline 2.1 needs a demo account a reviewer can type. An email code waits on
mail (and an untracked `review_account_otp` migration once collided with
`plan_source`). Native iOS — and `?review` / `VITE_REVIEW_LOGIN` — offer
**Sign in with email** through `signInWithPassword`. Apple and Google stay
(Guideline 4.8). The code path stays as a secondary. The password is never
baked in, never in git; it lives in App Store Connect Review Information.

iPad taps on that screen fire on pointerdown (`useTapAction`) so a hover
setState cannot eat the first tap (Dayspring ASC 2.1(a)). The iOS Vite build
stamps `__TAURI_IOS__` so an iPad Macintosh UA still gets the phone login.

Account deletion is unchanged (D-117). StoreKit product IDs are untouched.
Paid Apps Agreement status is ASC-side — this decision does not claim it.

Ledger: not a planning question. Closest is O4 (who can see my work) — this
is the door in, not visibility. Principle strained: **P8** (Account now holds
identity *and* a password door). Mitigation: same screen, Apple first, no
second pool. Four no's: no pool, "Sign in with email" is the method not a
place, works on an empty review account, Vera sees the same door on iOS.

Spec: [`app-store-review.md`](../app-store-review.md).

*Status: standing — code in Login; operator still creates the Supabase user
and pastes credentials into Connect.*

---

**D-138 · 2026-09-04 · A reminder is still a commitment. The lead may be a day or a week.**

D-102 framed the escape clause as "the next few minutes." That was caution, not
the clause. N-07 refuses a *nudge about your planning*; it does not refuse telling
you about a named meeting tomorrow morning the way every calendar app does. The
audit gap that put Apple/Google Reminders back in the loop was never "Nuvo won't
nudge" — it was "Nuvo won't speak in time."

**So the subject stands and the horizon moves.** A reminder may still only name a
commitment that is about to happen (a meeting, a block you scheduled, a deadline).
What changes is how far ahead "about to" may be: several leads per item (cap 5),
all-day events at the shared wall-clock rather than ten minutes before midnight,
custom minutes up to 14 days. Untimed `do_date` stays silent by default — twelve
tasks parked on today are a plan, not twelve 9am banners. Empty override = this
one is silenced; no row = follow Settings.

Does not reopen nudges, badges, counts, email, or "you have 4 overdue." Strains
**P9** the same way D-102 did, and for the same reason it is worth it: still
opt-in, still one named commitment, still the word **Reminder**. Closes more of
the calendar half of **A2**; the project-going-critical half stays unanswered on
purpose.

*Status: standing — kernel, schema, both shells, agent `set_reminder`.*

---

**D-139 · 2026-09-06 · A recurring event's edit asks this vs series, wherever it happens.**

Drag and resize already asked. The inspector's All day chip, date, time, title,
location, notes, RSVP, guests, and Meet did not — they wrote THIS, so flipping a
repeating event to all-day (or renaming it, or answering the invite) became a
silent one-off exception. Same hole on the phone sheet, whose delete was THIS
only.

The prompt is one dialog (`RecurrenceScopeDialog`) for every write on a repeating
event. ALL-scope timed↔all-day converts the series master rather than shifting
it to midnight; title / place / notes patch the master without inventing a time
delta. Repeat-rule edits stay silent ALL (changing the rule *is* the series).
Reminders stay Nuvo-local. Calendar move already warns that a series may not
carry. Chat `reschedule_event` is still THIS until the agent asks.

No new name, no new pool.

Closes no new ledger row — this is the existing this-vs-series promise holding
on every door, not a new question. Strains nothing new.

*Status: standing — inspector, phone event sheet, Google/iCloud write-back.*

---

**D-140 · 2026-09-08 · A missed block keeps its hour.**

Rollover already moved unfinished day-work to today. It also stripped
`start_time`, so the calendar told a lie: Sunday's 2pm vanished, Tuesday's
grid did not grow it, and seventy untimed chips in the anytime row is how
"it didn't carry over" felt even though the date had moved. A scheduled task
**is** a time block (P1 / D-001). Clearing the clock on roll broke that.

The hour you chose is kept. The block lands on today at the same clock. Overlap
with whatever is already there is honest — both things exist — and is not
auto-scheduling (N-01): we are not finding a gap, we are not inventing a time.
Untimed work still just changes day. Recurring occurrences still never roll
(D-009). Projects and initiatives still do not bump to a day (wrong altitude;
they carry on the week's slate).

The mirror moves with the block instead of being torn down. Slot children leave
the passed slot and inherit its clock so they stay visible.

Closes more of **D4** ("what did I say I'd do and haven't") by keeping the
answer on the calendar, not only on the Today list. Strains **P3** only in the
thin sense that the block appears on today's grid without a re-place; the
mitigation is that the hour was already chosen. No pool, no new name, does
not need clean data, holds in a stranger's account.

*Status: **superseded by D-141** — keeping the hour stacked carryovers on top
of today's real schedule. The hour was for a day that has passed.*

---

**D-141 · 2026-09-08 · A rolled task goes to anytime, not yesterday's hour.**

D-140 kept the clock so a missed 2pm would still be a 2pm block on the next
day. On a lived-in Tuesday that hour is already someone else's meeting, and
seven carryovers landed as a stack of chips on the grid. The new day's
schedule does not fit the old day's clock.

Rollover moves the work to today and **clears `start_time`**. It shows in the
all-day **anytime** row (desktop) / anytime chips (phone) until you place it.
Duration and the ↻ count stay. Recurring still never rolls (D-009). Drag it
onto an hour when you mean it.

The Nuvo mirror is torn down with the hour — a block on the phone at Sunday's
2pm is a lie. Slot children leave the passed slot and join anytime; they do
not inherit the slot's clock.

Closes **D4** without pretending the old hour is still the plan. Strains
nothing D-140 didn't already; the mitigation is the anytime row is a real
place on both shells, not a junk drawer. No pool, no new name.

*Status: standing — `rollover_tasks`, rollover edge function.*

---

**D-142 · 2026-09-08 · Every countable event says which domain receives its time.**

Origin ⓞ: *“events don't have the dropdown — or at least a symbol of where this
is being logged… all my SCE meetings are going into my SCE domain.”* Nuvo was
already attributing attended meetings through a calendar default or the event
router, but both event inspectors hid the answer. The Domain wall could move
without the event itself saying why.

→ Timed, busy events that can become actuals now show one **Counts toward**
control in the desktop inspector and phone sheet. It wears the existing domain
mark, names the resolved domain, and opens the same domain choices. A correction
is stored separately from the AI verdict and outranks both that verdict and the
calendar default; the AI can never overwrite a person's answer.

This closes the hidden/correction part of **W8** (“Where did my time actually
go?”) but leaves the row ◐ for its existing non-calendar and concurrent-time
gaps. It strains **P11**: “calendar,” “domain,” and “counts toward” could read as
three filing systems. The boundary is explicit: Calendar says where the event
lives; Counts toward says which long-lived area receives the time. One shared
control and `eventDomainAttribution` are the only vocabulary and resolver.

No pool is added (P10), unattributed events remain honest rather than guessed
(P7), and the same control works with any account's domains (P16).

*Status: standing — desktop and 375px phone verified; typecheck, tests, build,
and performance budgets green.*

---

**D-143 · 2026-09-15 · An all-day event moves and resizes on the Schedule like any other block.**

The anytime row was built as a landing strip for untimed tasks, and the
implementation treated that as "events cannot live here as objects you
touch." Writable all-day events (Google / iCloud) sat in that row and
could not be dragged to another day or grown from either edge — you had
to open the inspector and type dates. That is not how Google Calendar,
Fantastical, Apple Calendar, or Outlook treat a vacation, a birthday, or
an offsite.

The chip is now first-class: drag it to another day (duration kept), pull
the left or right handle to expand or contract the span, or drop it onto
the timed grid to give it a clock. A timed meeting still cannot become
all-day by slipping onto the row — that remains the easy accident those
apps all have, and the one we refuse.

Closes more of **D2** ("what's already decided so I don't have to
re-decide it") for commitments that are days, not hours. Strains **P8**
only in the thin sense that anytime now holds two kinds of object (a
planned task and an all-day event); the mitigation is they already
shared the strip, and the gestures now match the kind. No pool, no new
name, works on a messy calendar, holds in a stranger's account.

Phone stays sheet-to-edit: a 375px chip has no honest left/right handle.

*Status: standing — Schedule week/month; Google + iCloud write-back.*

---

**D-144 · 2026-09-16 · Opening a calendar or task sheet is a read. The keyboard
waits for an edit.**

D-115 taught `useDialogFocus` to land on the first `input` / `textarea` so
the lock-screen ＋ could type. Every inspect sheet also starts with a title
field, so tapping a calendar item (or a task) raised the keyboard over the
thing you opened to see. The keys cover most of a phone.

→ A sheet focuses the panel, unless a field is marked `data-raise-keyboard`.
That mark is what `useRaiseKeyboard` stamps — capture, chat, and search
still raise the keys. An inspect title stays tappable; the keyboard comes
up when you tap it, not when the sheet does.

Keeps **D2** readable on the phone: you opened the item to see what was
already decided. Strains **P13** only in that an extra tap now starts a
rename, which is the cost of not covering the sheet. D-115's widget path
is unchanged. No pool, no new name.

*Status: standing — raise-keyboard tests hold the split.*

---

**D-146 · 2026-09-17 · A task list is one module: one row, one set of keys, one add box, one
save path.**

Origin ⓟ: *"there's an inconsistency in the experience across all of them … the keyboard
navigation is not great. Drag and drop, and the performance, how fast it responds, are not
very fast."* Todoist was the named reference; its task popover was the one part to keep as
Nuvo's own. An audit found ten add boxes, seven row designs and two write paths, and the
differences were not taste — they were behaviour:

- **Typed words were thrown away.** The record, the create sheet and the phone's detail
  screens parsed a line and kept only its title and length; the date, `#label`, `!priority`
  and `//note` were cut from the title and dropped. The slot popover and the checklist parsed
  nothing (`30m` stayed in the title). ⌘K showed a repeat chip and created a plain task.
  `@home` only resolved in ⌘K. That is **P5** broken quietly and **D6** answered dishonestly:
  the box looked like it understood you.
- **One key meant different things.** Complete was `e` (Today), `f` (Inbox) or Space (record,
  slot). `⌫` trashed in one list and un-slotted in another. Only the rail had j/k, and it
  never drew its cursor. Escape did five different things.
- **Every tick reloaded every list.** A completion refetched nine task queries three times
  over (27 requests, the whole account among them) and rebuilt the vertical after each. A
  reorder wrote every row one at a time and snapped back while they landed. A write queued
  behind another waited for the next focus before it left the device at all.

→ **One module, four parts, mounted everywhere** (`src/components/tasks/`):
`TaskComposer` (the box — highlights what it understood, chips with keep-as-text, `#`/`@`
suggestions, ↵ add-and-stay, ⌘↵ add-and-leave, esc clear-then-leave, multi-line paste),
`useTaskListKeys` (the grammar), `TaskListView` (record · slot · groom wall · the phone's
detail screens: the real `TaskRow`, the shared drag, the shared menus) and the rail, which
keeps its sections but uses the same row, keys and box. Behind them, one meaning
(`lib/captureDraft` — typed tokens > the host's context > defaults) and one create path
(`useTaskCapture`), shared with ⌘K and the phone's capture sheet.

→ **The grammar:** j/k · ↵ open · e done · t when (type a day or a time) · v move to ·
1–4 priority · x select · ⌫ trash · ⌘E rename · ⌥↑↓ reorder · a/⇧A add below/above ·
esc. Bare s/w/d/m stay the Schedule's and ⌘↑/⌘↓ stay the ladder's (D-051), which is why
reorder is on ⌥. The rail keeps n · i · r · # · b · u · / · c. **`e` now completes in the
Inbox too**; planning an inbox row for today is `t`. Every key the list spends is marked, so
the app-wide P/I and 1–3 stand aside — `i` on a selected row used to send it to the inbox
*and* open the new-initiative sheet.

→ **Writes settle from their own echo.** A table whose Realtime channel is joined skips the
post-write refetch (the echo carries the server's row); the echo of our own write is a no-op
when it says what the cache says; a reorder writes only the rows that moved (fractional
`sort_order`, one undo); a drain re-runs for ops queued while it was sending. Channel down →
the old refetch, once per list. Measured in the dev app: one tick went from 27 requests to 0.

→ **What deliberately didn't come across from Todoist:** the task view (Nuvo's popover
stays — on a record it opens *above* the record as a sub-overlay, and Escape closes popover →
cursor → record); nested sub-tasks (a task keeps its flat checklist of steps — nesting is a
place work hides, **P10**); the staged multi-line groom composer (lines land on ↵ now, so the
readiness meter moves as you type).

Ledger: **D6** — the words you type are kept, on every surface. Strains **P15** only in
that the sync layer learned about Realtime health; no new state library, no router. No new
pool, no new user-facing noun. Phone: the same row (swipe right done, left tomorrow), hold the
grip to reorder, tap for the task sheet, the same box in the capture sheet and on every
detail screen. Corrects **D-050**'s reorder rejection.

*Status: standing — driven in the dev app (writes intercepted) at desktop and 375px;
`tests/task-list-keys`, `capture-parse`, `capture-draft`, `task-order`, `sync/live-settle`.*

---

**D-145 · 2026-09-17 · A missed recurring occurrence carries until the next one is due.**

D-009 kept every recurring occurrence out of rollover because "tomorrow already has its
own." That holds for a daily habit and nothing else. A weekly *Write* missed on Tuesday had
no stand-in until the following Monday, so it sat unticked on Tuesday's grid and never
reached Today — the "incomplete work carries until it's done" promise, broken silently for
every non-daily series.

→ Rollover carries an open occurrence to today **unless the same series already has a later
occurrence (by `recurrence_date`) that has come due.** A daily series still never piles up;
a weekly one carries each day until next week's arrives, then the missed one stays where it
was, superseded. At most one occurrence per series is carried. The carried row is pinned
(`recurrence_overridden`) so an edit-all regeneration leaves it on today. Identity is
`(recurrence_id, recurrence_date)`, so the materialiser doesn't re-create it. Migration 84.

Closes more of **D4** for repeating work. Strains **P6** slightly: a missed occurrence reads
as a normal carry rather than "missed". No pool, no new name, doesn't need clean data, holds
in a stranger's account. Completion-anchored repeat, when built, must still be excluded.

*Status: standing — `tests/rollover.test.ts` holds the rule against the latest SQL.*

---

**D-147 · 2026-09-17 · The carry mark says how long, in days.**

`roll_count` added 1 per rollover run, but one run can move work several days (a skipped
night, or D-145 carrying an occurrence for the first time). A weekly task missed Tuesday and
carried Thursday read **↻1** while two days late, and next to the repeat glyph it read as
nothing at all.

→ `roll_count` counts **days carried** (rollover adds the gap; migration 85), and every
surface writes it with its unit: **↻2d**, titled "Carried over 2 days" (`TaskRow`,
`RollBadge`, the Plan-the-week badge, the task sheet). Counts from before today were
per-run and are left as they are.

Answers **D4**'s "and for how long". Strains **P11** only in keeping ↻ for both *carried*
(with a number) and *repeats* (the sheet's "↻ Weekly") — the unit is what tells them apart.
No pool, no new name.

*Status: standing.*

**D-148 · 2026-09-25 · Today says which work has a time.**

The Schedule's Today list was one flat run: timed and untimed rows mixed, and because
`TaskRow` renders no clock (D-054) the two were pixel-identical. The argument for the flat
list was that the calendar beside it shows the blocks. That only works if the calendar is on
today, scrolled to the right hour and wide enough to read, and even then you have to match
titles across the gap to find the rows that *aren't* on it. Raised from the running app: *"I
can't tell which of these are scheduled, so I don't know if something is at risk."* LeftRail's
own comment had flagged this as an open question after its original reason turned out to be
false.

→ The desktop Today list splits into **No time yet** (first, in hand order) and **On the
clock** (in clock order), under Overdue. These are the same groups the phone already had.
The phone's untimed group was called *Planned*, which sounds safe and hides the risk, so it
now says **No time yet** too. One name on both screens. Rows are unchanged: still no clock.

Answers **D4** (*what did I say I'd do and haven't?*) for the day that's still open, and
sharpens **D2**. Strains **P8** a little: a list header partly restates the calendar. The
headers say only *has a time or not*, never *when*, so the calendar stays the place that
says when. No pool: the groups are the `unblocked`/`scheduled` split that `buildTodaySections`
already made. The name reuses the glossary's own *has a time / no time* wording.

→ **Not taken:** a clock on the row (that reverses D-054, and the header already answers the
question at a glance); an amber count on the header (Overdue is the only zone that needs a
decision, and adding a second signal colour would compete with it).

*Status: standing. Checked in the running dev app on real data: Overdue 1, then On the clock 4,
and those four match the day's calendar blocks. The No time yet group wasn't on screen because
nothing that day was unplaced.*

---

**D-149 · 2026-09-25 · Capture is one door on every shell, and it makes three kinds: Task ·
Event · Slot.**

Origin ⓟ: *"completely redo our quick add — it's super buggy and unreliable. Searching might be
removed just so that adding tasks, events, slots is super reliable. Should be themed."*

What was actually wrong with ⌘K / ⌥Space, found by reading and driving it:

- **Enter didn't always add.** The palette searched every record as you typed and put the
  cursor on one whose title *started with* your words, so Enter opened that record instead of
  adding yours (**D6** answered with a different object). ⌘↵ was the escape hatch nobody knew.
- **A failed write vanished.** The add was fire-and-forget with `.catch(() => {})`, and the
  panel closed 650ms later regardless.
- **It closed twice.** That 650ms timer called `history.back()` even when Escape had already
  closed it — the second back walked the app off whatever you were on.
- **A space bar was a mode switch.** Space on an empty line flipped into the chat.
- **The ⌥Space window never grew.** It called JS `setSize`, which its capability never
  granted, so it stayed 480pt and anything taller was clipped.
- **It greeted every account as "Phil."** A hardcoded name, in a multi-tenant app (**P16**).
- **It only made tasks.** Events existed only on the phone's sheet and the grid's draw card;
  slots only on the grid.
- **"gym every monday" made one task called "gym every"** — the kernel's cadence parser
  knew *every week* but not a day's name or *weekday*, on every surface and in the agent.

→ **One body, three frames.** `components/capture/CaptureDoor` is the door: the one add box
(`TaskComposer`, D-146), a **Task · Event · Slot** switch under it, and each face's *when*.
The phone's sheet (`MobileCapture`), ⌘K (`QuickAdd`, in the responsive `Modal`) and ⌥Space
(`SpotlightWindow`) are frames around it and nothing else — the same sentence means the same
thing in all three, and none of them builds a write. ⌘K is **only** the door now (N-19).

→ **Slot joins the switch** (D-125's Task / Event, extended). The switch still answers a
question the words can't: Task = a to-do (timed or not — P1), Event = it must exist on your
*external* calendar, **Slot = a block of time that will hold several things**. A slot always
shows a clock; `@domain` / `@project` in the sentence is its affinity (typed > picked, the same
precedence as `captureDraft`), and a cadence makes it a standing slot series. The mapping is
`slotFromCapture` beside `draftFromCapture`; the write is `useSlotCapture` beside
`useTaskCapture`.

→ **The keyboard contract.** ↵ adds whichever face is showing; ⌘1 · 2 · 3 switch face without
losing the sentence; Escape clears the line, then leaves (D-051 — the Modal learned
`closeOnEscape={false}` so content can own it). "Added" is announced only after the write is
queued (a toast in the app; a held beat in the ⌥Space panel, cancelled by the next summon);
a failure stays in the door with your words.

→ **The kernel reads cadences the way people say them** — *every monday*, *every mon & thu*,
*every weekday* / *weekdays*, *every weekend*, *every other week / day / month / wednesday* —
for the app and the agent at once (`parseRecurrencePhrase`).

→ **The ⌥Space panel is fitted to its card** by a native command (`fit_spotlight`, top edge
anchored, 18% down the screen), and inside that 680pt window the phone's 44px thumb floors
are switched off — it only ever runs under a mouse.

Ledger: **D6** — a thought typed at ⌘K lands as what you typed, every time; events and slots
no longer need a second door. Strains **P5** a little: the Slot face shows a time form as well
as the sentence (a slot without a clock isn't a slot) — the words still win over it. No new
pool; **Slot** is an existing noun (glossary), not a new one. Doesn't need clean data; holds in
a stranger's account (the name greeting is gone). **Cost:** the desktop has no search surface
now — the phone keeps Search; a desktop one would be its own door (N-19).

*Status: standing — driven in the dev app at desktop, at the ⌥Space window's 680px, in dark
mode and the Terminal skin, and at 375px through the capture harness (writes intercepted);
`tests/capture-door`, `capture-slot`, `mobile-capture`, `recurrence`. `fit_spotlight`
cargo-checked on macOS; the native panel itself still wants a run in `tauri:dev`.*


---

**D-150 · 2026-10-08 · Deferring a project clears the calendar it leaves behind — and the
block itself is a door to it.**

Origin ⓟ: *"I have a project in a slot, and I'm realizing on Thursday I don't have time to
work on this project… I'm guessing on the calendar it doesn't actually get the stuff off the
calendar. I need you to think through how to make this all connected tissue."*

The guess was right, and it was worse than a gap. Three things were true at once:

- **Taking a project off the week wrote its span and stopped.** `takeOffWeekPatch` clears
  two dates. The sitting stayed on the grid with every task inside, so the slate forgot the
  project while Thursday still promised it. And because the tasks kept their `do_date`, the
  nightly rollover carried them into Today each morning — for a project on no week at all.
- **The exact case had no door.** D-060 put the deferrals on each Week's Plan row, but as
  the *remedy to loose work*. A project whose work was all placed had no problem to name, so
  it had no panel. The better you had planned it, the less you could do about it.
- **Five surfaces took a project off a week with their own bare span write** — the Week's
  Plan, Plan the week on both shells, the deck's drag, the phone's Projects tab and the
  record's shelve — and none touched the calendar. Three of them also set `backlog`; the
  kernel's own patch does not.

So leaving a week is now **two writes, decided once**:

- **The kernel decides what comes off** (`clearProjectTime` / `clearSlotTime` /
  `deferralClearRange` / `releasedTaskPatch`, `planningRules.ts`). Always **from today
  forward**: what already happened this week is the record of the week. *Take off* clears
  everything ahead; *next week* clears the rest of the week it leaves. Released work loses
  its **day** as well as its time and rests in the project (`backlog`), never the inbox.
  Done work never moves (P6). A **recurring** slot is emptied, never deleted — one week's
  deferral is no reason to cut a hole in a standing dedication.
- **One hook applies it** (`useDeferProject`) with **one undo** that restores the span, the
  block and each piece. All five surfaces above go through it; `tests/project-time.test.ts`
  fails on a sixth bare write. The chat's `delete_priority` applies the same kernel plan with
  the service role and reports what it cleared.
- **The cost is said before the press**, in one spelling (`costPhrase`): *"Still on the
  calendar this week: Thu 2–4pm and 3 tasks."* Stated, not warned — inline on the panel with
  undo behind it, not a blocking dialog on an act you should feel free to take.
- **"Can't get to this…" is on the thing you're looking at.** The Schedule's project block
  (right-click, and the slot panel's footer), the phone's slot sheet, and — for a project with
  no block — the record menu on the week crown's row and the phone's ⋯. From a block it adds
  the one act that only makes sense there: **Free just this block** (the project stays on
  the week, the work goes loose) — the honest answer to "not Thursday, maybe Friday". The
  Week's Plan row shows the same door on a fully placed project.

Ledger: **W3** — *what should I drop, and what breaks if I do?* It was scored ✅ while only
answering the first half. Strains **P4/P3** (the app moving your work as a side effect),
which is why the clearing is stated, pressed and undoable rather than silent. No new pool,
no new noun (*Slot*, *sitting* and *loose* are existing words). Works on a project with
nothing placed — the panel says so and the acts are plain span writes (P7); nothing in it is
specific to one account (P16).

**Deliberately not done, so it doesn't read as an oversight:**

- **Park and Delete are untouched.** Parking doesn't take a project off its week, so
  clearing its calendar would be a second meaning for one act. Deleting a project already
  detaches its tasks; releasing them to `backlog` first would leave them parentless *and*
  undated, which nothing renders.
- **No trace in the week's Review.** A project taken off mid-week still vanishes from that
  week's slate, because the slate is derived from spans. Keeping a "taken off" mark is a new
  stored fact and its own decision.
- **Raw date edits stay silent** (Portfolio cells, the record's date fields, the deck's
  resize). They change a span without saying "this week, no".
- **The `backlog` disagreement is preserved, not settled**: each surface still writes the
  status it always wrote alongside the span.
- **`sprint_id` is not cleared** on released work.

*Status: standing — typecheck, the full suite and both builds green. New:
`tests/project-time.test.ts` (the kernel plan, the cost's wording, the drift guard) and
`tests/defer-project.test.tsx` (the real hook: span, block, work, one undo, restore).
**Driven in the dev app only through the `?sitting` harness** — the block's menu item and
the card, with fixture data. This checkout has no `.env.local`, so nothing was pressed
against a real account, and the phone's slot sheet and both record menus are unverified by
eye. The chat half is **not deployed** and `npm run eval` was not run; the tool's
description changed, the system prompt did not.*

---

**D-151 · 2026-10-10 · Completion time is `completed_at`, never `updated_at`. MCP
asks when they finished, not when they were dated.**

Ledger: **D7** (*did I actually finish*) and **W8** (*where did my time actually go*).
The MCP `list_tasks(status=done)` read filtered by `do_date` (or not at all, then
lost finished work behind a 400-row window of open tasks) and returned no finish
time, so a task dated last month and ticked on Tuesday was invisible as "done this
week".

The column has existed since migration 1. Every complete path already stamped it
(UI `complete` / `toggleTask` / `toggleStep`, `complete_task`, capture sync). This
decision locks three things that were not true of the MCP surface:

1. **The stamp is the finish time.** `updated_at` moves on any later edit of a
   done row (`tasks_set_updated_at`). We do not backfill null stamps from it.
   Unstamped older rows stay null and are omitted from a completion window
   (P7 — don't invent a day they finished). Same gap D-090 already named.
2. **`list_tasks.completed`** is when they finished, in the user's zone.
   `this_week` / `last_week` are calendar Monday–Sunday, not the planning week
   (which jumps to next Monday on Sat/Sun — a Saturday finish is still this
   week). `{from, to}` is a one-shot absolute range, not a saved-view field,
   and each bound must round-trip as a real calendar date (Feb 30 / month 13
   are rejected, not rolled by `Date.UTC`).
3. **`list_completed`** is the grouped read: project, then the domain hours
   count toward (D-088), with planned minutes and totals. A missing or zero
   duration defaults to 30 and is marked `planned_minutes_defaulted` (counted
   in the totals) so a group sum is not silently padded. The snapshot does not
   grow a second "the week" list.

Strains **P7** (only as honest as the stamp; older rows may be null) and **P11**
if `when` and `completed` are allowed to mean the same word — they are named
apart on purpose. No new pool. No new user-facing noun. Not account-specific.

Reopen paths (UI uncomplete, `move_to_inbox`, `plan_task` / `schedule_task` of a
done row, `bulk_update_tasks` to inbox or a new day, unticking a step) clear the
stamp. `completionStamp` is the one write helper.

Migration `86` restates the column, documents the no-backfill, and adds the
index. **Do not apply it from CI.** MCP deploy does not depend on it — the
column and the writes already exist; 86 is the index plus the paper trail.

*Status: standing — kernel tests in `tests/task-query.test.ts` and
`tests/completed-work.test.ts`. Battery scenario
`completed-this-week-is-not-dated-this-week`. `npm run eval` not run.*

**D-152 · 2026-10-14 · A new event is put on a calendar, not an account — and the default
is a calendar too.**

Origin ⓟ: *"When I'm creating an event… I can select Apple Calendar or Google, but within
those, I have multiple calendars. It doesn't allow me to actually select which calendar it
belongs to."*

Both event composers — the grid's drag-to-create card and the capture door's Event face
(⌘K, ⌥Space, the phone's ＋) — offered one chip **per account**, then quietly wrote to that
account's own calendar. Work, Family and a church calendar under one Google login were
unreachable from either; with a single account there was no choice at all. And the chip
started on the *first* account in DB order, so the Settings default (D-047) was ignored by
every composer — honoured only by the chat and the server's no-account fallback.

- **One picker, one list** — `calendar/EventCalendarPicker` over `createTargetGroups`
  (`lib/calendarWrite.ts`): every writable, non-hidden calendar, headed by its account only
  when there's more than one. It opens in place rather than as a popover, so it reads the
  same inside the desktop card and the phone's Sheet (no nested scroller there; it would
  fight the Sheet's drag-to-dismiss). Shown only when there are two or more calendars.
- **Untouched, it lands where any unnamed create does** — `pickCreateTarget`, which now also
  takes a picked `calendarId`: the Settings default account's own calendar, never a hidden
  one. A pick of a calendar that's since been hidden falls back within its account.
- **Guests and Meet follow the calendar.** Apple's CalDAV create carries neither, so on an
  Apple calendar Meet isn't offered and guests aren't sent — the grid card used to show a
  guest field that iCloud silently dropped.
- **Task → Event asks too** — follow-up ⓟ: *"create picker for task event."* Both doors
  (the Schedule's right-click menu and the task card's footer) read **→ Event…** when there
  is more than one calendar and open the same list in place — the menu turns into it the
  way it turns into the occurrence choice for a recurring trash; the card opens it above
  its footer. With one calendar it stays one tap. It used to call the Google function with
  no account at all, so an Apple-default user couldn't convert; it now goes through
  `pickCreateTarget` like everything else, and the toast names the calendar.
  Duplicate keeps the original's calendar; the chat already resolves `calendar_name`.
- **The default is a calendar** — follow-up ⓟ: *"allow default calendar as well."*
  `user_settings.default_calendar_id` (migration 87) names which of the default account's
  calendars; null keeps meaning the account's own, so every existing row reads as before.
  **One control** — Settings → Calendars → *Default calendar for new events* — replaces
  the per-Google-account **Set as default** button, which could only ever mean that
  account's own calendar and couldn't name an Apple one at all. The chosen calendar wears
  **default** on its Settings row and in every picker.
- **One rule, both runtimes.** Which calendar is the default lives once,
  `_shared/defaultCalendar.ts` (`accountDefaultCalendarId`): the chosen calendar if it's
  still there and not hidden, else the account's own, else its first. The app's
  `pickCreateTarget` and the agent's `buildWritableCalendars` both call it, and
  `tests/default-calendar.test.tsx` asserts they land an unnamed event in the same place
  across five settings shapes. A calendar id only counts inside the account it was chosen
  under — the same shared calendar can sit under two.
- **Safe before the migration runs.** A settings write naming a missing column would park
  the whole settings op, so Settings only offers per-calendar defaults once the row carries
  the `default_calendar_id` key — until then it offers one choice per account (its own
  calendar), which is exactly what the old button wrote. The agent's two settings reads
  moved to `select("*")`: naming a column that isn't there fails the read, and that read
  also carries `hidden_calendar_ids` — losing it would reopen D-047.

Ledger: **D6** (where does it go) — the "where" now reaches the calendar. Strains **P5**
lightly — Task → Event grew a second step when there's a choice to make — which is why the
step only appears with two or more calendars and the default is marked in it. The composer
picker is folded behind "Repeat, guests, calendar…" on the capture door and starts on the
default, so most creates never open it. No new pool. One new name, **Default calendar**
(glossary), which retires *Set as default* rather than sitting beside it (P11). Works with
one account or many, Google or Apple (P16).

*Status: standing — typecheck, the full suite (1,767; 22 new across
`tests/default-calendar.test.tsx` and `tests/icloud-series.test.ts`), the edge-function
parse and the desktop build green. Driven with fixture accounts in the `?meet` (grid card:
opens on a non-primary default, marked) and `?capture` (phone Sheet, 375px: 44px rows, no
horizontal overflow) harnesses, which seed a hidden calendar, a holiday feed and a
read-only subscription — none offered. **Not driven:** the Settings control and both Task →
Event doors (wiring is pinned by source tests; the list itself is rendered in jsdom) —
this checkout has no `.env.local`, so nothing ran against a real account. **Migration 87
applied to production 2026-10-14** (after D-153 unblocked `db push`). The `agent` function
was deployed 2026-10-15 (v112), so the chat reads the calendar half of the default too.
**`mcp` was not redeployed:** it bundles the same `agent/context.ts` and `agent/tools.ts`,
so until `supabase functions deploy mcp` runs, an event created over MCP lands on the
default account's own calendar.*

**D-153 · 2026-10-14 · The repo's migrations match what production recorded — including the
versions that were never committed.**

`supabase db push` refused to run: production's history listed **71–74**, which no file in
the repo had. Reading production's history (`supabase migration fetch` into a scratch
folder, `supabase migration list`, read-only catalog queries) found three drifts, all the
same trap — a version applied from an uncommitted file:

| Version | Production ran | Repo had | Consequence |
|---|---|---|---|
| 70 | `apple_billing` (never committed) | `delete_secret` | **delete_secret never ran.** `delete-account` swallows the failure, so every account deletion since D-129 removed the user but left their stored calendar credentials in the vault. |
| 71–74 | App Review sign-in code work (D-137) | nothing | `db push` blocked outright. |
| 38 | `inbound_email` | `domain_seed` | None — 38 was already marked superseded by 42, and production matches 42. |

**What changed:** `apple_billing` is committed as 70, recovered verbatim, so the repo builds
the database production has. `delete_secret` moves to **88** (idempotent) so the next push
finally applies it. 71–74 are committed as **empty placeholders**: their SQL holds a
credential and stays out of git, and an empty file is all `db push` needs to know the
version. A fresh or local database therefore never gets that code path. The production
history table was **not** rewritten (`migration repair` was the CLI's suggestion); the repo
was brought to production, not the other way round.

**Open, and the user's call:** the 71–74 code path is **still live in production**. D-137
moved App Review to email + password, so it may no longer be needed; removing it is a
one-line migration but changes how that account signs in.

`tests/migrations-unique.test.ts` can only see collisions inside the folder. Collisions
against production are what `supabase migration list --linked` is for — run it before a
push whenever a migration was written on another machine.

*Status: standing — tests green; `db push --dry-run` lists 86, 87, 88 only.*

---

**D-154 · 2026-10-15 · A block on the calendar wears the same task menu as every list —
and a day you pick by hand keeps the hour.**

Origin ⓟ: *"calendar view is where i spend most of my time … every interaction … desktop
grade fast, easy, obvious … right click … all key actions to be correctly available."*
Audit: [`schedule-ux-audit-2026-10-15.md`](../schedule-ux-audit-2026-10-15.md).

- **One menu.** Right-click on a task's block opened a five-item copy built inside
  `CalendarPane` (Open · Mark done · Duplicate · → Event · Trash). The rail's
  `TaskActionsMenu` had the day moves, *When…*, *Move to…*, *Return to inbox*, *Commit to
  this week* and the recurring-trash scope — so a block could be ticked but not sent to
  tomorrow. The D-111 drift, one surface over. Blocks now get `TaskActionsMenu`; the acts
  only a block has (Duplicate, → Event…) ride in as props; the block's own completion (paint
  this frame, the right occurrence of a series) rides in as `onToggleDone`. The menu walks
  with ↑↓/↵, and every letter it prints runs its item (it used to print hints that did
  nothing while it was open).
- **A day picked by hand keeps the hour.** Today / Tomorrow / Next week (menu), the `t`
  presets, and the popover's date chip all wrote `planFor`, which clears `start_time` — the
  2pm block became an untimed chip on Friday. Now a timed task keeps its clock
  (`sameClockOn`, `lib/dates.ts`) and the label says so — *Tomorrow · 11:30am* — so the
  difference from an untimed row's *Tomorrow* is read, not discovered. **Rollover is
  unchanged (D-141):** an hour the user didn't re-choose still clears. *Anytime that day*
  (menu) / *Anytime* (popover, was "Unblock") is the explicit "keep the day, drop the time".
- **Keys act on what you can see.** The rail's click selects without drawing its cursor
  (the lift means "its popover is open"), but every key still targeted that unlit row:
  click a row, close its popover, click the calendar, ⌫ — and a task nobody was looking at
  was trashed, its neighbour lit for the next ⌫. Reproduced on a live account. An unlit
  click is now only where `j`/`k` start (`homeId`). A press in the calendar puts the rail's
  cursor down, and list keys stand down while any `[data-nested-surface]` is open — ⌫ in a
  block's menu used to trash the block *and* the rail's row.
- **A rail drop names where it went** (D-063a, finally for the calendar → rail direction):
  *↩ Back to Inbox* / *↩ Back to its project* on the cursor, then a toast with Undo.

Ledger: **D4** (what did I say I'd do and haven't) and **W2** (where do my real hours go) —
both are answered on the grid now, not only in the rail. Strains **P3** in the thin sense
that a menu item now moves a block's clock to another day; the mitigation is that the clock
was already the user's choice and the item says it out loud. No new pool. Names: *Anytime*
/ *Anytime that day* retire *Unblock* rather than sitting beside it (P11, glossary). Holds
in any account (P16).

*Status: standing — typecheck and the suite green (1,800). Driven on the local dummy
account: the block menu, ↓↓↓↵ moving a block to Friday 11:30am with the time kept and an
undo toast, the rail drop toast, and the hidden-cursor ⌫ reproduced before / gone after.*

---

**D-155 · 2026-10-15 · Below 1280px the chrome yields whether or not the chat is open, and
the toolbar names the span for every view.**

- The squeeze (spine to its 64px rail, the rail to its 240px floor — render-only, saved
  widths untouched) only applied when the chat was open. Below 1280 the chat auto-closes, so
  the narrowest windows were the one place nothing yielded: at 1024px the week got 412px,
  ~52px a day, titles worn to "De…". It now applies below 1280 regardless — measured 656px,
  83px a day. The crown sizes off the rail (`@container`): its date and pips give way before
  the door.
- Week and Day had no title; the rail's *THIS WEEK · Oct 12 – 18* names the week you
  *planned* (the sprint), not the one on screen, so paging forward left nothing saying which
  week this was — and focus mode had no label at all. The toolbar's centre seat now carries
  the span for every view in the phone's words: *Oct 12 – 18* · *Thu, Oct 15* · *October
  2026* · the year.

Ledger: **D1** — the screen you plan from says where you are in it. Strains nothing; the
spine-as-icons below 1280 is the same rail the chat squeeze already used. No new name.

*Status: standing — driven at 1024 and 1440 on the dummy account.*

**D-156 · 2026-10-15 · A write is ordered against its own echoes, refetches and
write-backs — not just against the network.**

Origin: the 2026-10-15 Schedule audit (`docs/schedule-ux-audit-2026-10-15.md`, P0 #5–7),
four races found by reading the code. Each is now reproduced by a test that failed before
its fix; none was driven live (the local stack serves no edge functions, so the Google half
runs against a stubbed transport).

| Race | Fix |
|---|---|
| A late echo of op1 after op2 was **acked** repainted op1 (only pending ops were merged) | The outbox keeps acked ops for 10s (`recentlyAcked`); live apply folds them through field-LWW. They never decide a DELETE. |
| A refetch in flight when the user dragged landed on the drag — and put a task dragged out of the inbox back into it | `holdFetchesBehindWrite` cancels in-flight task/slot fetches that hold data before every optimistic patch and re-runs them behind the drain; `withholdOwedRows` keeps the local body of a row with a queued op and doesn't admit one the list lacks |
| Two drags of a Google event inside a second: the first PATCH's row rewrite landed over the second drag, and Google kept whichever PATCH arrived last | One write-back lane per event (`lib/eventWriteback`): row write + PATCH one at a time, in order, waiting edits coalesced; echoes ignored while an event is written. The functions' rewrite is conditional on `rowAt`, the times the client's write left. |
| A created event drew hatched/read-only until refetch, with its Realtime INSERT beside it; Task → Event held three blocks | The temp row carries its account + calendar, is held still, and is swapped for the real row (answer or INSERT, whichever first) — no all-range refetch. Task → Event trashes first, restores on failure. |
| `task-mirror` read the task before the edit reached Postgres | `mirrorTask` waits for the row's newest queued write to be acked (`whenRowDelivered`); a refused write is never mirrored |

**Decided, with the alternative named:**

- **The guard on the function's row rewrite is the row's own times, not a version column.**
  A `client_seq` column would mean a migration, and a client writing a column the database
  doesn't have yet fails every drag until it lands. The times are exactly what the rewrite
  is about; a client that sends no `rowAt` gets the old unconditional rewrite. The lane
  makes this device's own writes sequential anyway — the guard is for every other writer
  (a second window, a phone, an older build).
- **Cancel, don't merge, an in-flight refetch.** The alternative — fold pending ops onto
  every refetched row — is the overlay `coordinator.ts`'s header already rejected (it would
  re-derive membership per fragment). Cancelling costs one deferred refetch; the echo or the
  drain's refresh brings everything else.
- **A create is held still until its real row arrives** (~a round trip) rather than letting
  a drag on the temporary id queue against an id that doesn't exist yet.
- **Task → Event's trash is silent.** ⌘Z still brings the task back; a "Trashed" toast before
  the event exists would announce the wrong half of the act. The success toast stays.

Ledger: none — a correctness fix, not a product change. It protects **P1** (a dragged block
is the task, and it stays where it was put) and keeps **P15**: no new state library, the
lane is one ~300-line module over TanStack. No new pool, no new user-facing name, works the same on
any account (P16). Coordinates with `claude/gifted-shaw-033c61` / `claude/bold-payne-37991a`
(per-row owing mirror; a stale refetch can't re-admit a moved row) — the pending-row mirror
here is written to match theirs.

*Status: standing — typecheck and the full suite green (1,816; 25 new across
`tests/sync/write-races.test.ts`, `tests/event-writeback.test.tsx`,
`tests/event-writeback-row.test.ts`); edge-function parse green. **Not deployed:**
`google-events` and `icloud-events` need `supabase functions deploy` for the server guard
(the client half works without it). **Not driven** in the running app; `npm run perf` not
run (the cancel walks the query cache once per patch).*

---

**D-157 · 2026-10-15 · On the Schedule, signal means now, fill means committed, and a
menu is one object.**

The visual half of the Schedule audit
([`schedule-ux-audit-2026-10-15.md`](../schedule-ux-audit-2026-10-15.md) #45–50).

- **Signal diet.** The now-line was one of about a dozen `--signal` marks on screen —
  today's cell spent it four times (header wash, underline, weekday, disc), an overdue block
  was a full ember slab, the crown's five "with no time" marks were ember, and a late
  high-priority row printed `!` beside "4h late". `--signal` keeps the temporal roles
  (D-054): **the disc is today's mark** (the column keeps a faint 5% wash; Day view none);
  an overdue block keeps its fill and turns its **bar** ember; "no time yet" is `--warn`
  (waiting on you, not late); priority `!` is ink (priority isn't time); *This week* is
  `--accent` (intent).
- **Fill means committed.** RSVP states were opacity and dashes, so a pending invite (0.5)
  read exactly like a finished task (0.5) and a dash meant five things. An invite you
  haven't accepted is now **hollow** — full ink when it still wants an answer, a `?` when
  tentative, struck and half ink when declined. Dashed is for containers only (slots, the
  draft ghost); M365 keeps its hatch, solid. A project's **sitting** wears its domain hue
  rather than `--slot` — that token means open, unclaimed time (design-language colour
  table), and a sitting is the opposite.
- **One menu.** Calendar menus and the task menu now share one row (`min-h-7`, lit/hover
  `bg-bg`), one width, one elevation and entrance, and a title header. Destructive items
  sit in ink and turn `--danger` when lit; confirms are `--danger` / `--on-danger` — the
  menu-side extension of D-101's quiet Trash. `--on-signal` joins the ink-on-fill tokens.
- **Kept:** the sticky day header stays opaque `--bg`. It must occlude the grid scrolling
  under it; this is a deliberate exception to "no opaque fill over the atmosphere", not an
  oversight.

Ledger: **D1** — what's now and next wins the eye again. Strains **P10/P11** not at all;
no new pool or name. Holds in any palette: `tests/token-contrast.test.ts` gates
`--on-signal` both ways.

*Status: standing — driven at 1440 and 1024 on the dummy account (seeded with every RSVP
state).*

---

**D-158 · 2026-10-15 · The calendar grid has a selection, and it speaks the rail's keys —
one grammar, owned by the last pane you pressed in.**

Origin ⓟ: *"calendar view is where i spend most of my time … not as fast as my brain."*
Audit [`schedule-ux-audit-2026-10-15.md`](../schedule-ux-audit-2026-10-15.md) #31–33.

- **A block can be selected, by id.** A click used to `classList.add("evt-focused")` on the
  element it hit. FullCalendar re-renders a block whenever the reconcile patches it, so the
  lift fell off the moment the block's own write landed, and there was no "selected block"
  for a key to act on. The selection is now state (cursor + set), painted two ways off one
  ref: a class toggle on change (the lift still lands the frame you click) and
  `eventClassNames`, so any render FullCalendar does keeps it. The `<FullCalendar>` memo is
  untouched — selection is never a dependency. ⇧/⌘-click adds a block (and opens nothing);
  Esc peels one layer at a time — the popover, then the set, then the cursor.
- **One keymap, not a second.** The grid runs the *same* `useTaskListKeys` the rail and
  records run, over its blocks in time order (`calendar/blockKeys.ts`): `j`/`k` walk by time
  (across a week edge, paging with you), `e` `t` `v` `↵` `⌘E` and priority mean what they
  mean in a list, and the hook gained the two acts both surfaces were missing — `.` (the
  row's own menu, which the menu's own doc already promised) and `⌘D` (the copy, selected).
  What only a grid has rides in through `extra`: ⌥↑/⌥↓ a quarter hour (snapped to the grid
  you drag on), ⌥←/⌥→ a day keeping the clock, ⌥⇧↑/⌥⇧↓ the length. Every move records the
  same silent, coalesced undo a drag does — a run of nudges is one ⌘Z. `e`/`t`/`v` on an
  event or slot say so instead of stepping past it.
- **⌫ asks what the menu asks.** A series opens `TaskActionsMenu` on its scope question
  (Esc closes it — there's no menu behind it you came from); an event opens its delete step
  — the confirm that says who gets told, or the series' scope — unless we *know* it has no
  guests; a slot with work in it opens its detail, whose picker says where the work goes. In
  a mixed selection the unquestioned go now and the rest stay lit, one question each —
  never a scope or a guest notice decided in bulk.
- **Whose ⌫ is it — `keyOwner`.** Both panes listen on window in the capture phase, so which
  hears a key first is an accident of mount order. The keyboard now belongs to the last pane
  pressed in: a press in the grid claims it (the rail already put its cursor down, D-154), a
  press in the rail takes it back and clears the grid's selection. A plain variable asked at
  keystroke time, not state, so neither pane re-renders inside the pointerdown that may
  start a drag. The rail's add box keeps `a`/`c` from either pane — it's a place, not a row.
- **Esc mid-drag cancels (#32).** FullCalendar has no cancel, so Esc marks the gesture, the
  cursor says *Release to cancel*, and every drop handler asks before it writes (reverting or
  removing FullCalendar's copy). It used to clear our feedback while the release still
  committed — and null the rail's group on the way, so a four-row drag landed as one task.
  The group is now decided at pickup and dropped only by the drop that used it. While a drag
  is live a hidden `[data-nested-surface]` holds the keyboard, so nothing else hears that Esc.
- **A drawn draft can be adjusted (#33).** Its ghost drags and resizes like a block (the
  composer's time follows; nothing is written until Create), and ↑/↓ — ⇧ for its end — nudge
  it from the card. The full-viewport backdrop is gone: a press outside closes the card and
  *still lands* (on a block, it selects and opens it), a double-click keeps its draft, and a
  tap on empty grid that closes it no longer opens a new one under it — the dismiss guard
  had always expired one task before FullCalendar's deferred `dateClick` (it fires from a
  timeout after mouseup), so this was quietly broken for the popovers too.

Ledger: **D4** (what did I say I'd do and haven't) and **D3** (I have 40 minutes — what
fits) — the day can be finished and re-shaped on the grid at the speed of keys, without a
menu per block. Strains **P13** in the honest sense: this is a desktop grammar with no phone
equivalent. Mitigation: every key has a pointer path (the block's menu, the popover, a
drag), and the phone's calendar is its own tap surface. No new pool, no new name (*Release to
cancel* is an instruction, not a noun), holds in any account (P16). Not done: the event and
slot menus are still mouse-first except the delete step ⌫ lands on (*One menu primitive*);
dragging several blocks at once.

*Status: standing — typecheck, `npm test` and `npm run build` green. Driven on the local
dummy account: click → Esc keeps the selection; j/k by time; ⌥↓ ×2 + ⌥⇧↓ then one ⌘Z back;
`.`; ⇧-click → `t` on two tasks; ⌘D selects the copy, ⌫ trashes it to the next block; `e`
done/reopen and refused on an event; ⌘E's field (Esc leaves the title as it was); ⌫ on a series and on an invite; rail ↔ grid
ownership; the draft's ghost dragged and resized, ↓/⇧↓, a press through to a block, a
double-click kept, a dismiss that no longer re-drafts; Esc mid-drag on a block and on a
two-row rail group (both wrote nothing). The mid-drag Esc was injected from the page between
real CDP pointer events — a hardware key mid-drag wasn't possible from the harness.*

**D-159 · 2026-10-20 · A loose capture is filed by a classifier that says how sure it is —
written at 0.8, proposed at 0.5, and always undoable.**

The Inbox's passive grooming already guessed a home with a chat model grading *its own*
confidence. A real account (193 distinct tasks, 7 domains, titles only) showed that guess is
only as good as the domain descriptions and — worse — that a catch-all domain
(*"anything that doesn't fall elsewhere"*) became a sink: the model sent 83 of 193 tasks to
Personal and was right on 5. Removing the sink and quoting five recent tasks per domain took
the top tier from 19% filed at 81% right to 23% at 88%, and 0.8 to 36% at 83%.

**What changed:** the placement half of `enrichInbox` moved onto OpenAI's Decisions API
(a classifier returning a probability distribution; `gpt-6-luna`; billed on input only). The
thresholds live once, in `_shared/domainRouting.ts`. At ≥ 0.8 the **domain only** is written
onto the capture, which stays in the Inbox, with an **Undo**; 0.5–0.8 is the existing
Accept / ✕; below that, nothing. Verdicts (`accepted`, `rejected`, `undone`, `corrected`,
`confirmed`) are stamped on the task's existing `suggestion` JSON — **no table, no
migration** — and feed back as live examples, as boundary corrections for `enrichDomain`, and
as a plain-English *"this domain keeps absorbing work that gets moved"* note. The Groom wall's
project → domain chip uses the same router. No key, a 4xx or a timeout falls back to the old
chat-model path.

**Principle strained: P3 (Nuvo proposes; you promote).** A write at ≥ 0.8 removes an Accept
step. Worth it because (1) it fills only the *domain* — never a date, a block, or the Inbox
itself; (2) it is marked, one tap from undone, and an undo is recorded as the router being
wrong; (3) 0.8 was chosen against a history that is itself mis-filed (D-088), so it is the
conservative reading. Strains P7 only in that a stranger's *name-only* domains give the
classifier nothing to read — which is why it then abstains rather than guesses. P16: reads the
person's own charters, never the builder's.

**Rejected:** a second chip/toast of its own — it would be a name overlapping the Inbox's
Accept/✕ and the Groom wall's chip (P11); a *None* choice in the classifier (it swallowed
obvious tasks; a threshold abstains better); learning from unreviewed automatic filings
(self-reinforcing); running it on tasks created inside a project (they inherit — no model).

Ledger: **D6** (follow-through — a captured thought now arrives *filed*), and it keeps
**W8 / W5 / Q7** honest, which all answer wrongly over mis-filed work. Holds each at its
current score — nothing has been driven against production. No pool, no new name (*Undo* is a
verb). Spec: [`../domain-routing.md`](../domain-routing.md).

*Status: built — typecheck, `npm test` (1931) green; the Inbox row's auto / proposed / undo /
accept states driven in the dev app on the local dummy account at 375px and desktop, outcomes
read back from the database. **Deployed** in `agent` (first live in v113, 2026-10-22; v114 on
2026-10-26). Edge path parse-checked only, production's OpenAI key not checked (without it the
router falls back to the chat-model path), and the case that started this (gym + lunch) not
yet seen on real captures.*

**D-160 · 2026-10-22 · The chat can make, convert, edit and end a repeating slot — the
same series the app has always made.**

Asked for *"a repeating SLOT vs event so I can put tasks in there"*, the chat answered that
Nuvo *"only lets me repeat tasks, not slots"* and offered to hand-lay eight one-off slots
and top them up by hand. Nuvo has had slot series since the recurrence engine shipped
(`recurrences.kind = 'slot'`, the Repeat picker, the capture door's Slot face); the chat's
vocabulary simply stopped at `create_recurring_task`, and its snapshot never showed a slot
series at all. The conformance map had carried the gap as an open ○ row. The chat was
confidently wrong about the product, which is the failure `agent-conformance.md` exists for.

**What changed:**
- **Three tools, the task trio's twins** — `create_recurring_slot`, `update_recurring_slot`,
  `end_recurring_slot`. MCP gets them for free (same tool list). Create has three doors:
  fresh (title + first occurrence + cadence), `slot_id` (make a one-off slot repeat, keeping
  what's inside), and **`from_series_id` — turn a repeating task into a repeating slot in one
  call.** Cadence, clock, length and filing carry over; the slot series is written first and
  the task series is then truncated from today (`truncateSeries`, the same act as the panel's
  *this and following*), so a failure in between leaves both visible rather than neither.
- **A slot-series edit keeps the work you already placed.** The panel regenerates every
  future occurrence on a rule edit, which is harmless for a task series and wrong for a
  series that *holds* tasks — it would spill next Thursday's agenda back onto the day. The
  chat edits in place any occurrence the new rule still lands on and removes only the dates
  it gave up (their tasks stay on the day, and the reply says so). *This is a deliberate,
  more conservative divergence from `useRecurrence.updateSeries`; bringing the panel to the
  same behaviour is the follow-up, not a second rule.*
- **One occurrence behaves as it does on the grid.** `reschedule_slot` on an occurrence pins
  it (`recurrence_overridden`), and `delete_slot` records an exdate — without that, the next
  top-up saw the date missing and put the slot straight back. `add_to_slot` /
  `reschedule_slot` / `delete_slot` take a `date`, because every occurrence shares a title.
- **The snapshot shows the series** — `recurringSlots` (cadence, clock, next date) and a
  `seriesId` on each `todaySlots` entry.
- Two parity fixes on the task side that fell out of it: `create_recurring_task` kept only
  freq + interval from a parsed cadence (*"every Mon & Thu"* lost its days) — it now takes
  the whole rule — and both task tools accept a `time`, so a repeating task can be created
  or moved to a clock time from chat.

**Anchor.** Closes the chat's half of **D2** (*what's already decided so I don't have to
re-decide it*) for the *discipline* kind of commitment — time, not tasks (personas §1, the domain kinds).
Strains **P3** (Nuvo proposes; you promote): conversion ends a task series, so the prompt
reserves it for an explicit ask, and an external meeting is never cancelled without a yes.
The four no's: no new pool (a slot series already existed), no new name (**Repeating slot**
is glossed as *a Slot with a cadence*, distinct from **Block**), works on an untimed task
series by asking for a time, nothing account-specific.

*Status: built — `npm test` (1931) and typecheck green, edge functions parse-checked; four
new `slots` scenarios (`slot-series-*`) and a `standing` world. **Deployed** — first live on
2026-10-22 from an uncommitted tree, then from the merged commit as `agent` v114 and `mcp`
v11 on 2026-10-26. The behavioural battery has still not been run against a live model for
these scenarios (`npm run eval -- --group slots --repeat 5` is the gate).*

**D-161 · 2026-10-26 · Repeating calendar events behave like a mature calendar's —
the right weekday in your zone, and "this and following events" on both providers.**

Reported as a P1 from the phone: *"every Wednesday 6–7p soccer for kids"* on an Apple
calendar. The chat said it was added; the calendar disagreed, and turning the event weekly by
hand failed with *"icloud-events isn't deployed on the server."* Three defects stacked:

- **Wrong weekday.** CalDAV writes were UTC (`DTSTART:20261029T010000Z`) with `BYDAY=WE`, and
  RFC 5545 expands BYDAY in DTSTART's zone — the series landed on **Tuesdays at 5pm**, and
  slid an hour at DST. Google rejected a zoneless recurring create outright.
- **A dead id.** A recurring create stored one bare-UID row; the next sync replaced it with
  per-occurrence rows and swept it, so the chat card and the open sheet pointed at nothing.
  Their next edit got `event not found` (404), which the client misreported as "not deployed".
- **A blind picker.** `useEventSeriesRule` was called without its provider on both shells,
  so every series read *Does not repeat* — and removing a rule was impossible.

**What is now true (first commit, `e32023c`):** a series is anchored to the zone it was made
in (`DTSTART;TZID=…` + an exact VTIMEZONE, `_shared/icalTz.ts`; Google gets `timeZone`). An
occurrence is named by its own RECURRENCE-ID in the master's form, so "just this one" hits
the real occurrence on native Apple series. Every write that reshapes a series stores the
provider's new occurrences itself and **re-keys the open row** instead of letting a sweep
delete it (`_shared/seriesRows.ts`); Google masters are never stored. UNTIL is the last
instant of the event's local day. Moving a whole series to another day moves BYDAY with it.

**This and following events (second commit).** The scope question now offers **Just this
event · This and following events · All events in series** for edits, moves and deletes, on
both shells. It is the split every mature calendar does: the old series ends one tick before
the occurrence (UNTIL; COUNT hands the remainder over), a new series starts at it carrying
the edit, and later per-occurrence edits move with it. `icalwrite.splitSeries` and
`googleSplit.planGoogleSplit` are pure and held to the same cases. From a series' first
occurrence it is *all*. Two places deliberately don't offer it: **answering** (RSVP, guests,
Meet) — splitting someone's series to answer it is wrong — and the **repeat picker**, which
asks *from here or the whole series* (one occurrence can't repeat differently from itself).
A series you don't organise refuses a split by name rather than making you organiser of a copy.

**Anchor.** No Question Ledger row asks this directly, and that is the honest reading: it is
**P15 (protect the boring core)** — a calendar the user lives in has to get the weekday right
and survive editing, or none of the rows that read the calendar can be trusted. Strains **P10**
lightly (a third scope choice on a dialog) — paid for because it already existed for task
series (`truncateSeries`, D-160) and was missing only for events. The four no's: no pool, no
new name (*this and following* was already the task panel's phrase), works on any account's
data including native Apple and Google series, nothing builder-specific.

*Status: built and merged — typecheck, the suite (new: `icloud-recurrence`, `series-split`,
`event-rrule-zone`, `recurrence-scope-dialog`), a Deno type check of every function touched,
and both builds green. **Not driven against a real account** — this container has no
`.env.local`, so no dev auto-login. **Deployed 2026-10-26:** `icloud-events` v23,
`google-events` v49, `icloud-sync` v21, `google-sync` v38, `agent` v114, `mcp` v11 — each
compared byte-for-byte against the live source. A series Nuvo already wrote in
UTC is repaired when its repeat or the whole series is next edited. Moving a repeating event
*between* Apple and Google is refused by the chat rather than half-done.*

**D-162 · 2026-10-26 · The phone's detail sheets are one kit, one order, and one Task sheet —
and the Repeat picker is a bottom sheet on a phone.**

A UX review of what opens when you tap an event, a task or a standing block on the phone
(driven in the running app at 375 and 320px, then against fixtures for every state). The sheets
had been built three times over, and each copy had drifted:

- **Repeat was a desktop popover on a phone.** `RepeatControl` — in both the event and the task
  sheet — opened a 288px cursor-anchored card with 28px rows, 28px weekday dots and a
  Day/Week/Month/Year control wider than its own card. That is the exact thing the phone's golden
  rule 3 bans. A loose task's **Domain** was the same (`FloatingMenu`), and a task's **Project**
  was a chip for every project in the account — fine at five (the builder's), a screen of chips at
  thirty (**P16**).
- **A task on the calendar opened a second, thinner Task sheet** ("Task block": no notes, no
  steps, no domain, no done mark) with an *Edit task* door into the real one. Two sheets for one
  noun, and a name — **"Task block"** — that overlapped *Task* (**P11**); D-111's "one grammar per
  noun" says it is one component.
- **Hierarchy.** Every control was the same weight: the event's name was one input among six,
  the task's domain pill outshouted its title, RSVP was three 60px blocks (one solid accent —
  the loudest thing on the sheet), Join sat *below* Remind, and the body — Steps, Notes — started
  two screens down under eight duration chips and a chip per project. The generic title row
  ("Event") was a second headline over the real one, and the identity scrolled away so a
  destructive button was ever left holding nobody's name.
- **Spacing and form.** Hand-rolled 39px inputs (the field primitives retired that recipe), three
  radii, an emoji 🗑, a 15px checkbox glyph, `green-600`/`yellow-600` guest marks (colour is a
  token, always), chips wrapping to an orphan ("Pick time…" alone on a line, "2h 3h 4h" on a
  ragged third), and Delete 8px under "Copy details" at equal weight (**P14**).
- **Correctness found on the way.** Renaming an event "A"→"B"→"A" dropped the second write
  (compared against the *open-time snapshot*); a Block's Reschedule left the sheet saying the old
  day beside a block that had moved; a Block's title field painted the calendar's name as a
  *placeholder* so the hero looked disabled; and on iOS an edit typed but never blurred (tap ✕,
  the scrim, swipe down) was lost, because Safari doesn't focus a button.

**What is now true.** `mobile/sheetKit.tsx` is the one set of parts: the **mast** (the name IS
the hero, with ONE muted line — when, and whether it repeats), the **strip** (Join · Going?, at
most two acts), sections on one rhythm, hairline **rows** with a glyph gutter (every row that
opens something wears a chevron), and a **footer** where the destructive act stands alone as
text and goes `--signal` only when it asks. It is D-101's popover grammar in a single column, and
it takes the desktop's words ("Going? Yes · Maybe · No", verdict tokens as *marks*). The title row
says what *kind* of thing it is at rest and takes the item's name once the hero scrolls away.
The scroller is the Sheet's own body (`min-h-0 flex-1`), not a `78vh` guess that disagreed with
the Sheet's `88dvh` cap and ignored the keyboard.

- **One Task sheet.** A task block opens `MobileTaskSheet` (routed in `MobileShell.openTap`).
  What the old block sheet had and this lacked — *Remove from calendar*, *Ask Nuvo* — are rows
  here. Order is the first five seconds: mast → Mark done → Plan → Duration → Steps → Notes, then
  properties as rows (Project · Domain · Repeat · Remind), Priority, Labels. 2.16 screens → 1.94,
  and the words are on the first one.
- **Choosing one of many is a Sheet** (`PickSheet`): Project, a loose task's Domain, an event's
  *Counts toward*. A task under an initiative with no project is *parented* — its Domain is a
  read, never a control (a write would silently do nothing).
- **Repeat is a bottom sheet on a phone** (`RecurrencePicker` → `RepeatSheet`, behind
  `useIsMobile`): 44px rows, a four-up Day/Week/Month/Year, seven 44px weekday circles. Desktop
  keeps its anchored popover, byte-for-byte; both wear one `useRepeatDraft`, so "what is a custom
  repeat" is defined once.
- **A Block's work is the same `TaskRow`** as every list (D-111) — it had a reduced one.
- **Steps are thumb-sized on a phone** (`TaskSteps`, touch mode only — desktop is untouched): the
  checkbox was a bare 14px box, the title field 27px inside a 44px row, and each row ended in an
  *invisible* 44px remove button, so a stray tap near the right edge deleted a step. The box now
  blooms to 44px, the field fills the row, and ✕ is inert until the step is focused.
- **Edits survive leaving**: every way out of the sheet flushes the field first, and a repeating
  event finishes its this-or-all question before the sheet goes. Writes compare against *what was
  last sent*, not the open-time snapshot.

**Anchor.** No Question Ledger row asks this — it is **P13 (mobile-ready by default)** and
**P14 (dissolve, don't frame)** applied to the two surfaces a thumb reaches most, plus
**P11** (one name per thing). It *removes* a surface (the Task-block sheet) rather than adding
one. The four no's: no pool, no new name (it deletes one), works with
thirty projects and a three-line title (the fixtures are exactly those), nothing builder-specific.

**Verify** at `?sheets` (`mobile/SheetsHarness.tsx`) — fourteen fixtures: event (basic · Meet +
pending invite + 8 guests · all-day · read-only · offline · repeating · three-line title), task
(loose · in a project with steps/notes/labels/deadline · done · timed · three-line title), block
(project · empty). `?sheets=<state>` opens one; resize the preview for 320 / 375 / 430.
`tests/mobile-sheet-kit.test.tsx` pins the phone/desktop branch of the picker, the destructive
row's confirm contract, the RSVP control and the picker sheet; `sheet-scroll`, `domain-picker`
and `event-domain-control` now assert the same invariants against the kit.

*Status: built — typecheck of every file this touches (the tree also holds another session's
in-flight `compose.ts` errors, not part of this), the full suite (`mobile-sheet-kit` new; three
convention tests re-pointed at the kit; the new picker guard was replayed against the old
behaviour and fails), the web bundle, **all fourteen fixtures at 320px** (no horizontal overflow,
no off-screen element), and the live app at 375px and desktop (the desktop event card and its
anchored Repeat popover are unchanged). Targets under 44px that remain are the Sheet's ✕ (a 32px
mark with its own 44px bloom), `TaskRow`'s checkbox (shared, bloomed) and the `TaskComposer`'s
field (shared; its line is 44px). **Not driven on iOS WebKit** — native `date`/`time` inputs, the
home-indicator inset and the keyboard inset are unseen on a real engine; the Simulator was booted
but its access prompt was not granted. **Open question:** the date/time inputs commit on every
`change`, which on an iOS wheel may fire per tick (and ask the this-or-all question per tick on a
repeating event) — check on a device before leaving it.*

---

**D-163 · 2026-10-25 · Plan the week places in the hours you'd keep — projects take the
morning, the week is spread, loose work is gathered by domain, and a missed block is placed
fresh.** *(Review: [`plan-the-week-ux-review-2026-10-25.md`](../plan-the-week-ux-review-2026-10-25.md).)*

Origin ⓟ: *"it automatically bunches up times, and it's not intelligent in terms of what times
it picks."* Driven on an open demo week: four projects landed Mon–Tue 1–4:30pm, every morning
and all of Wed–Fri empty. The composer's windows were keyed on energy, and a project sitting is
`deep` only when one of its tasks is tagged so — almost none are — so the week's intent went to
the afternoon; and days were tried Monday-first, first fit wins.

- **Trust order for placement: declared > proven > default.** Standing slots (declared) already
  route first; learned rhythm (proven) is proposed, not built; this entry fixes the defaults —
  which are the whole product for a stranger with no history (P7, P16).
- **Project work takes the morning, whatever its energy tag.** Loose quick work keeps the
  afternoon.
- **The week is spread.** A piece tries the day with the most open time first; a project gets one
  *sitting* (`atomicIds`) a day and each sitting leaves a later day for the ones after it — both
  given up before anything is refused. Overdue work stays chronological; a project's loose steps
  (Find Time's shape) try their previous step's day first.
- **Loose work is batched by domain by default** (`batchLooseWork`); the AI's themed runs re-theme
  what they cover. A failed `clusterInbox` call no longer scatters the week into single errands.
- **A missed one-off block from a past week has lost its hour** (consistent with D-141): kept in
  the plan, it is placed fresh; committed but unplaced, it joins the week untimed. Repeating
  occurrences never carry (D-009) and the pull stops offering them as presence work — re-placing
  one duplicated a block the series already had.
- **The flow says each thing once** (design pass, both shells): one hero per step (the question),
  the week named once as an eyebrow, no "Step N of M", no "next ·" caption, no serif "Week of",
  no `wordmark` face outside the Nuvo mark, no per-day bar chart restating the grid, no look-back
  chips on the phone's Projects step, no glyphs (`▸ ✦ ⛶`) in front of a block's name, one time
  spelling (`at` / `span`), `--on-accent` instead of `#fff`, no per-block `backdrop-filter`, one
  set of forward verbs (`STEP_DONE`) on both shells, one-line task rows on the phone.

Closes more of **W2** (the best hours now go to the week's projects); keeps **D2** honest. Strains
**P3** only as far as any draft does — nothing leaves it without the commit. Not **N-01**: it
proposes a week you accept. No pool, no new name, holds with an empty account.

*Status: built — fixtures in `tests/plan-week-defaults.test.ts` (each new rule replayed against
the old code and fails), full suite, typecheck, build; driven on both shells against a demo
account, light and dark. The commit-side clearing of a stale block was **not** driven live (it
writes); it has no unit harness. Open: non-work domains still share the work window; per-day
hours and learned proposals are bets 2–3 in the review.*

**D-164 · 2026-10-26 · The Cloudflare Workers + Neon + Better Auth path is a
rehearsal. Production stays on Vercel + Supabase until a signed-off cutover.**

A dual backend is in the repo (`worker/`, `VITE_API_BASE_URL`) so we can prove
owner isolation without RLS and rehearse a workers.dev preview. The shipped web
and iOS app keep talking to Supabase when the flag is empty. Billing webhooks,
calendar OAuth/sync, capture/MCP, inbound email, push cron, Realtime, and
Google/Apple as GoTrue providers stay on Supabase. No DNS change, no prod
deploy, no App Store submission from this work.

**Anchor.** No Question Ledger row — this is infrastructure, not a question in
the operator's head. Strains nothing in the product grammar. The four no's:
no pool, no new user-facing name, no clean-data requirement, nothing that only
holds in the builder's account.

*Status: standing — rehearsal only. Inventory:
[`cloudflare-migration/inventory.md`](../cloudflare-migration/inventory.md).
Cutover / rollback: [`cloudflare-cutover.md`](../cloudflare-cutover.md).*

**D-165 · 2026-10-26 · A phone number, an email or a link in a task's notes is tappable —
recognised when read, never stored. The notes stay plain text.**

"Call Frontier Loyalty" had the number and the script in the task's notes, and the only way to
dial it was to select it, copy it and switch apps. Notes were a bare `<textarea>` on both shells,
which cannot hold a link — while an event's description had drawn URLs as links for months
(`DescriptionHtml`), URLs only. One idea, two surfaces, drifted.

**What shipped.** `lib/recognize.ts` is the one answer to "what in this text can you act on?" —
URL, email, phone — and `DescriptionHtml` and the new `TaskNotes` field (both shells) draw it
through one renderer, `renderRecognized`. `TaskNotes` has two faces. Notes that hold something
actionable read as text with links: a tap on a link acts, a tap anywhere else swaps the textarea in
under the finger, caret at the end, inside the same gesture so iOS raises the keyboard. Notes with
nothing to tap — and empty notes — are the textarea they always were, so a fresh account pays
nothing. Focus holds the editor in place: typing a number into plain notes never swaps it out from
under the caret; it turns into a link when you leave the field.

**Recognition, not formatting.** Phil asked for notes to "support formatting". We built the part
that pays — act on what is already there — and not the part that doesn't. Bold, headings and
markdown need an editor (a contenteditable or a toolbar breaks iOS dictation, P5); `notes` is a
plain string that travels to the agent's prompt, the inbound-email body and the calendar record,
none of which render markup; and a formatted notes field is the "notes app" `overview.md` §2
refuses. Also deliberately **not** built: `- [ ]` checklists inside notes (a second subtask list
beside Steps — P11, P10); addresses parsed out of prose (the least reliable shape of the lot, and
a wrong guess is a wrong tap — P7, P16); a date in a note becoming "put it on the calendar" (a path
to a day that skips the Week — P2). *These are candidates for §2 and are not entered there yet.*

**The rule behind every pattern: a missed link costs nothing, a wrong one dials a stranger.** So
phones are narrow on purpose — `+<country> …` anywhere in the world, and the North-American
shapes — and a bare run of digits is never a phone, nor is a date, an IP address, a price or a
card number. A national number from elsewhere with no `+` ("020 7946 0958") stays plain text
rather than being guessed at: the honest P16 limit of doing this without a phone-number library
or a known region. A number is dialled as typed; no country code is invented.

**Anchor.** No Question Ledger row closes this cleanly — the nearest is D2, and the question a
human asks is "I'm at the block; is what I need one tap away?" (proposed as a row, ◐; **not added
to the ledger**). Altitude: Day. Story step: land (`brandscript.md` §7, "the prep is already
written"). Failure prevented: none of §6's five — a convenience in the sense of §9.1, and ranked as
one. Strains: P5 (mitigated — read-first only when there is something to tap), P13 (links get a
44px hit area on touch), P16 (above). The four no's: no pool, no new name, degrades to plain text
on empty or messy notes, and P16 is the live one.

*Status: built — `tests/recognize.test.ts` (what it must link and, mostly, what it must never; each
guard replayed by breaking it), `tests/task-notes.test.tsx` (both faces and the handoff), full
suite, typecheck, build. Driven at `?sheets=task-block` at 375 and 320 with touch emulation: a tap
on the words opens the textarea focused with the caret at the end, a tap away restores the read
face, no horizontal overflow, link targets 44px, and the two faces break lines at the same points
(0.2px apart in height). **Not driven:** a real tap-to-call on an iPhone, in the PWA or the Tauri
shell — links are `<a target="_blank">`, which the opener plugin intercepts for http, https, mailto
and tel (read from the pinned 2.5.5 source), but no device was in the loop; and the desktop task
popover (`SlideOver`), which needs a signed-in app, so it has unit tests and a typecheck only.
Open: the first number as a 44px **Call** act in the sheet's strip beside Mark done (the Join
pattern); the same recognition for Nuvo's pre-work, which renders as markdown.*

**D-166 · 2026-10-26 · The SPA's paid gate reads Worker `GET /api/entitlement`
when the cutover flag is on; today's PostgREST path stays until then.**

Phil approved the follow-up to D-164 / the entitlement Worker read: after
Better Auth there is no GoTrue JWT for RLS on `subscriptions`, so the SPA
cannot keep selecting that table once `VITE_API_BASE_URL` is set. The same
flag that moves auth and planner CRUD now moves the **read** of entitlement
to `/api/entitlement` (Better Auth session, Bearer + cookies). Stripe,
StoreKit, Checkout, portal, IAP purchase / restore, and webhooks are
untouched — they still write the Supabase row the Worker SELECTs. A Worker
error is verify-error, never an unlock; `isEntitled` stays the one function.
The read also returns `current_period_end`, `cancel_at_period_end`, and
referral display fields so Billing can say Ends / Resume. Friend-code
minting stays on today's path — the share block is disabled when the flag
is on.

**Anchor.** No Question Ledger row — infrastructure, same as D-164. Strains
nothing in the product grammar. The four no's: no pool, no new user-facing
name, no clean-data requirement, nothing that only holds in the builder's
account. Pre-flip live check:
[`cloudflare-migration/billing-live-check.md`](../cloudflare-migration/billing-live-check.md).

*Status: standing — flag-off is a no-op. Tests: `tests/entitlement-read.test.ts`, `tests/billing-share-worker.test.tsx`.*

**D-167 · 2026-10-26 · slot-mirror, task-mirror and push-dispatch run on the
Worker against Neon. The VAPID pair does not change. A foreign id is 404.**

The three functions that write a person's blocks onto their phone calendar, or
nudge a closed app, now have a Worker + Neon path. Supabase copies stay until
flip. The Worker is the tenant wall (no RLS): every user-data query is scoped
by the verified session `user_id`, or by an explicit per-user loop on cron.

**Mirrors.** Google-with-a-mirror-calendar still wins, then the first writable
iCloud account (D-085 / the 2026-08-12 rank-3 audit). The device zone rides the
request and falls back to UTC, never a home zone (D-082). A missing or foreign
`slotId` / `taskId` is 404 — the same body as a random id — so a POST is not an
existence oracle. Tokens open through PR A's `openToken` / `parseTokenKeyring`
(length-prefixed AAD `calendar_accounts:row_id:user_id`). Writes refuse when
the freeze is on (`requireWritableStore` / `refuseFrozenWrite`).

**Push.** The dispatcher still decides nothing: anchors and fire instants come
from the shared kernel (`reminderRules.ts` / `reminderAnchors.ts`), so an open
app and the cron still race for the same claim key. `DISPATCH_LAG_MS` is 30s.
Fan-out is a per-user SQL loop — no Queue. 404/410 deletes that device's
subscription only. `push_subscriptions` writes match A's cutover resync:
delete-missing, then a full-row `ON CONFLICT (id)` upsert, never another
user's row. **The VAPID pair is the same pair as today's Supabase function.**
*(Superseded by D-173 — that pair can't be read back, so it rotates at cutover.)*
Every Worker cron — push-dispatch included — is gated on fail-closed
`CUTOVER_FLIPPED` (`gateCron` / `gateCronBearerRoute` in
`worker/src/cutoverFlip.ts`). Unset / unknown → HTTP 200
`{ skipped: true, reason: "cutover_not_flipped" }`, nothing sent even
with Neon reminder prefs on. Freeze 503s writes only; it is not the cron
skip. The push-dispatch HTTP route ignores a caller `nowMs` (test-only
on `runPushDispatch`).

**Anchor.** No Question Ledger row — infrastructure, like D-164 / D-166.
Strains nothing in the product grammar. The four no's: no pool, no new
user-facing name, no clean-data requirement, nothing that only holds in the
builder's account.

*Status: standing — rehearsal. Worker routes `/api` + `/functions/v1`. Cron
Trigger `* * * * *` plus `/api/cron/push-dispatch`. Tests:
`worker/src/accessHttp.check.ts` (A/B + oracle + freeze),
`worker/src/pushDispatch.check.ts` (mocked endpoint, claim, gone),
`worker/src/access.check.ts` (delete-missing then upsert). Inventory:
[`cloudflare-migration/inventory.md`](../cloudflare-migration/inventory.md).*

**D-168 · 2026-10-27 · Delete-account on the Worker does not cancel Stripe; it blocks a charging Stripe row and names Apple.**

D-117 said "Stripe we cancel; Apple we name." The Worker has no Stripe secret and must not call the Stripe API (port rule). So the wipe **refuses** while the session user's `subscriptions` row is a Stripe subscription (`plan_source = stripe`, or leftover `stripe_subscription_id`) **and** status is `active` / `past_due` / `unpaid` / `trialing` — even if `plan_source` is now `apple`. Period end and customer-id-alone are not a gate. An unknown stripe status fails closed. A no-card trial (no Stripe subscription) and a StoreKit-only row can delete. Apple copy is Settings → your name → Subscriptions — never a Stripe sentence. (#105 on master took D-167 for the mirrors.)

**Anchor.** Same leave path as D-117 (O4 stays ○). Strains **P8** (Account still holds identity *and* leave). Four no's: no pool, no new name, works with a missing or empty billing row, not builder-only.

*Status: built — `tests/delete-account-worker.test.ts`, `tests/delete-account-ui.test.tsx`.*

---

**D-169 · 2026-10-27 · Plan the week pulls only work somebody owns — the quiet-domain top-up
is gone.** *(Supersedes the quiet-domain clause of D-034's "Leftovers" lane.)*

Origin ⓟ: *"plan the week brought in a task that was from God knows where — review metrics wr
expectancy — where tf did that come from. it should only be from projects slated and inbox right?"*

The pull (`suggestPull`, `lib/pull.ts`) had five sources, and the fifth — **presence** — took
one task from each domain that had gone quiet: the *shortest* open task in it, of any age, that
wasn't a recurring occurrence. It was the only pick with no owner. The other four each have one: a
project you slated (On Deck), a bet you starred (lead), work you already owe (it slipped, `↻Nd`),
and work with a date inside the week. Presence had nothing but "this domain is quiet" and "this is
small", so an old loose backlog task in a quiet domain walked into the week unannounced and read, on
the row, only as a `quiet` badge. *(Inferred: the live task's source was not observed — the dev app
could not reach the account's data — but it is the one pick that fits.)*

- **Removed:** source 5 and the `quiet` `PullKind`/badge. **Kept, on purpose:** carried work and
  deadlines. They are debt and dates you already have; dropping them would let a deadline fall off
  the week silently, which is a worse silent failure than a stray task.
- **"The rest" now holds three things, not four** — *Carried over · Due this week · New captures*.
  The group *Due, or going quiet* is renamed **Due this week**, on both shells (it was half false).
- **A quiet domain is still named**, by the Week's Plan conscience read (W5, D-061) — that was
  always the honest answer; the top-up was a second, silent one. The read still hands nothing
  forward (D-062); the rejected shape is logged as **N-20**.
- **The rule going forward:** nothing enters the pull that the person cannot account for in one
  clause — *"you slated it · you starred it · you owe it · it's due."* A new source has to be
  able to say which clause it is.

Closes the trust half of **W1** (the load the funnel measures is work the operator recognises) and
keeps **A4** honest. Strains **P3** in the right direction — it was a proposal in form but not in
spirit, with nobody's decision behind it — and **P4**, which it restores. Not **P7**/**P16**: the
rule holds with an empty account and a stranger's backlog. No pool, no new name.

Stale and left alone: `docs/execution-flows.md` (§ Sunday step 4) and `docs/commitment-model.md` are
June design proposals that still say the pull is "showing up-balanced". Not the live mechanism.

*Status: built — `tests/plan-week-defaults.test.ts` (4 tests; all four fail against the old
`pull.ts`), full suite (156 files, 2096 tests), typecheck, `npm run build`. Driven: the phone's
The rest step at `?planweek`, 375px — reads Slots · Carried over · Due this week, no quiet row.
**Not driven:** the desktop `SundayRitual` (same one-line label change; it needs the account's
data) and a real account's pull — Plan the week on the real data is the check that matters.*

---

**D-170 · 2026-10-27 · Work dropped on a block goes INTO it or BESIDE it — the middle
gathers, the edges place beside, and a task's middle waits a beat before it makes a slot.**

Origin ⓟ: *"when dragging inbox items etc onto another task on the calendar we create a slot of
those items. have intelligence draft what to call the slot … right and left edges for side by
side and most of middle with hover interaction for slot combination."* D-098 made several
things dropped on **open time** one slot, but only from work not yet on the grid: if one of the
pieces was already placed, the only route was to drag it back to the rail first. And dropping on
a task did one thing — stand beside it — with no way to say *these belong together*.

- **One target grammar for every block that holds work.** A task block and a slot both have
  two edge bands (≤28px, 22% of the width; a block under 64px is all middle) and a middle.
  **Edges place beside** — the ordinary drop, at the pointer's time. **The middle gathers.**
  There are no top or bottom bands: open time above or below a block already means before or
  after. Which *side* a block lands on is FullCalendar's ordering, not the edge you used, so
  both edges mean the same thing and say so (`Beside "…"`, a caret on that side).
- **This replaces the slot edges `241b1e0` added (Aug 18, never logged).** Those bands meant
  *before / after in time* — a sideways gesture with an up-or-down result, which needed a
  stacked dashed preview to explain itself. Logged here so it doesn't come back.
- **The block you drop on doesn't move; what you carry comes to it.** `gatherActFor`
  (`lib/slots`) decides the middle, once, for the tracker (what it shows) and the handlers
  (what they write): work on a slot **joins** (D-098, unchanged); work on a task **combines**
  into a new slot at the task's hour; a slot on a task **absorbs** it (the slot moves to that
  hour); a slot on a slot **merges** (the target keeps its name, project and series, grows,
  and the other goes). Each is one undo. Sizes come from the kernel (`sizeSlotToContents`)
  via `slotMinutesFor` — cut at midnight, never shrinking a block sized by hand.
- **A task's middle waits ~300ms before it arms** (`COMBINE_DWELL_MS`; its bar widens across
  the wait). Joining a slot makes nothing, so a slot arms at once; combining *makes* a slot,
  and a drag swept across a busy day must not offer that on every block it passes. Let go
  mid-pause and the drop is the ordinary one. Armed, the target lifts and a dashed preview
  draws the slot it becomes, at its real size — so one that will now run over your 10:00
  says so first (D-109's rule: the ghost is the block you'll get).
- **What never gathers, and why** — each a thing that would be lost: a finished task (a
  record, not a container), an event (never anyone's child — dragging one is a move and stays
  quiet), a project dragged whole (its sitting lands beside; D-109's offer already asks about
  its placed work), an empty slot (merging it is deleting it by drop), a repeating slot's
  occurrence as the one merged away (that's a this-or-series question), and another project's
  sitting (the project would be left with no time this week).
- **No super-slot.** A slot inside a slot is a second container and a new noun (P10); a slot
  mirrors to the calendar as one busy block, and the busy and week rules would all need to
  learn nesting. Slot on slot merges, flat.
- **Nuvo drafts the name; you take it.** A slot is named the moment it exists
  (`deriveSlotTitle`, P7). A drop-made slot's popover opens on the name with Nuvo's draft
  already asked for (`nameSlot`, the shared rubric) — it waits *under* the field as
  `✦ Launch prep ⇥`, and only Tab or a tap puts it on the block. Typing first wins; closing
  keeps the derived name. The manual "suggest a name" now lands there too: it used to fill the
  field itself, where blurring away quietly saved it. A slot its project names asks nothing.
- **⌘G is the drag's twin** (`planMakeSlot`): lit tasks become one slot at the earliest of
  their times; tasks and one slot go into it; two slots merge by the same guards. A block's
  menu offers **Make one slot** when it opens on a lit selection — so the right-click on a
  selected block no longer collapses the selection.

**Principles strained, named.** **P3** — the AI name is a proposal with a one-key promote,
never a write. **Golden rule 4** (no hidden-only affordance) — the pause is discoverable only
by doing it, which is why ⌘G and the menu exist. **P10** held: no new noun; *slot* already
named all four outcomes. Not built: the **phone** has no drag on its calendar and no slot act
on its task sheet, so it shows these slots but can't make one this way — a "Put in a slot…"
picker on `MobileTaskSheet` is the follow-up (*built the same day as D-172*). **Join** still doesn't grow its slot (D-098's
behaviour, left alone); merge and absorb do.

Ledger: **D3** ("I have 40 minutes — what fits?") — claiming a window with several pieces,
some already placed, is now one gesture. Not re-scored: same reason as D-098.

*Status: built — `tests/block-drop.test.ts` (36: zones, every guard, sizing, the resolver,
⌘G's plan), full suite (157 files, 2132 tests), typecheck, `npm run build`. Driven with a
pointer at `?gather` (`GatherHarness` — the real `CalendarPane` and `SlotPopover` over
fixtures): edge → beside at the pointer's time; middle released mid-pause → beside; middle
held → pending, armed, preview, `Make a slot with "Email Sam"`, a 45m slot, popover on the
name, the draft under it, Tab took it; Esc kept the derived name; typing first dropped the
draft; a two-row group → one 75m slot; a block onto a block → 60m; a slot onto a task →
absorbed at 9:00; slot onto slot → merged; the repeating, empty and other-project slots and a
finished task → quiet; an event → quiet; Esc mid-drag → nothing written; ⌘G and the menu.
**And on the local dummy account, against a real database:** a rail row onto a block → one
slot, one ⌘Z restoring both; a slot onto a slot → merged in Postgres, and ⌘Z brought the
removed slot back under its own id with its tasks. That run found a real bug, fixed before
this landed: the combine marked a repeating occurrence `recurrence_overridden` BEFORE making
the slot, the outbox folded the later `slot_id` into that earlier op at its place in line, and
Postgres refused it (`tasks_slot_id_fkey`) — the occurrence never joined. The mark now comes
after the act. **The fold itself is a latent hazard** (an update can carry a new reference
backward past the insert it needs — read from `fold` in `sync/ops.ts`, not reproduced: D-098's multi-drop should hit it offline on a task with an
unsent edit) — logged as a follow-up, not fixed here. Not driven: the name draft against a
live `nameSlot` (the local stack has no edge runtime; the harness stubs it), and the Mac app
(WKWebView). **`npm run perf`** on the dummy account: both drags (`drag a block +1h`, `drop a
rail task on the grid`) and 14 more within budget; **`draw-create a task ↵` is over (139 > 100
renders) on `HEAD` too**, identical numbers before and after this change on two runs each —
a standing miss, not this one's. **From the all-day row** (driven at `?gather`, 2026-10-27): a
chip onto a slot's middle joins it, held on a task's middle makes the slot (preview, 60m, the
name opens), and onto a slot's edge lands beside it as a timed block. ⌘G with a chip selected
takes the slot's hour from a timed block in the selection, and with only chips selected it says
a slot needs a time. Those last two are unit-tested, not driven (3 more tests, 39).*

**D-171 · 2026-10-27 · The offline queue never folds a reference ahead of the insert it points
at — it declines the merge instead of moving it.**

`fold` (`src/lib/sync/ops.ts`) merged a row's later update into its earlier op and replayed the
result at the *earlier* seq. A later member that added a reference took it back in time: rename a
task, then drop it with another onto open time, and the assign (`slot_id` → the new block) folded
into the rename and reached Postgres ahead of the block's insert — `23503 tasks_slot_id_fkey`,
parked. Seen on the dummy account via a D-170 combine; that caller was reordered, the queue was
not. So an update is **not folded** when any string in its patch is the id of a row inserted after
the op it would join; it goes out on its own, at its own seq.

Rejected: **fold at the later seq** (unless folding into an insert). It drags the *earlier*
member's fields forward past whatever happened in between. Assign a task to a block, delete the
block (`removeSlot` leans on `on delete set null`), then rename the task, and the slid merge
re-asserts `slot_id` after the block is gone. Same 23503, from the other side. It also can't apply
to an insert at all, and that was the second case. Declining reorders nothing, so it is right by
construction. It costs one extra request, and only when a row was re-pointed at something just
made. The match is deliberately schema-blind (no foreign-key map to drift from the migrations), so
the only way it can be wrong is by sending one request more than it needed to.

Consequence: one row can now fold into several ops. So each folded op carries the exact span of
stored seqs it stands for (`fromSeq`..`throughSeq`), and `ack`, `recordFailure` and the
annihilation sweep stay inside that span. Without the floor, three things went wrong. A later op
landing retired a *parked* earlier one, a write silently gone. A later op failing told an earlier,
delivered one's waiters it never landed. And sweeping delete → recreate → delete dropped the first
delete while it was still owed, so offline the row survived on the server.

**Anchor.** No Question Ledger row; this is infrastructure, like D-164 / D-166. Strains nothing in
the product grammar. It serves the outbox's own promise that a queued write is safe. The four no's:
no pool, no new user-facing name, no clean-data requirement, nothing builder-only.

*Status: built. `tests/sync/fold-references.test.ts` (10 tests) drives the real outbox and drain
against a fake server that enforces `tasks.slot_id` / `tasks.project_id` with `on delete set null`.
9 of the 10 fail on the old code, and the 3 bookkeeping tests fail on the old outbox alone. Driven
on the local dummy account (2026-10-27), offline. Rename "Call the plumber", then drop it and
"Order printer ink" onto 4pm: the fold sends the rename (106), the block's insert (107), then
both assigns (108, 109). Back online, the queue drained with nothing parked, and Postgres had both
tasks in the new slot. Then restored to the seed.*

---

**D-172 · 2026-10-27 · The phone puts a task in a slot by tap: one row on the task sheet, a
list of that day's blocks, and the Schedule's own acts behind it.**

D-170 gave the Schedule drop-on-a-block and ⌘G, and left the phone able to see the slots they
make but not make one. Its calendar has no drag, and `MobileTaskSheet` had no slot act at all.
Golden rule 4 says a gesture is never the only path to an act, and on a phone the gesture
didn't even exist.

- **One row, `Put in a slot`**, in the task sheet's act list beside Ask Nuvo and Remove from
  calendar. It wears a chevron because it opens something (the kit's rule), and its value
  names the slot the task is in now, which nothing else on the sheet said. **It appears only
  when there is something to put the task with**, because a row that opens an empty list is a
  dead end.
- **It opens a `PickSheet`** (golden rule 3, never a popover): that day's slots and timed
  tasks, earliest first, each with the calendar's designation and its span (`Slot · 2 tasks ·
  1–3pm`, `Task · 11–11:30am`). Picking a slot puts the task in it (`gatherIntoSlot`).
  Picking a task makes one slot of the two at **that task's** time (`createSlotWith([that,
  this], that.start_time)`): the block you pick doesn't move, the same rule as the drop. Each
  is one undo, through the toast.
- **What's listed is `slotPicksFor` (`lib/slots`), built on `gatherActFor`.** Every row is one
  the drop would also gather, with the same act, and `tests/put-in-slot.test.ts` pins that
  the two agree. Left out: a finished task (it gets no list at all, as `planMakeSlot` filters
  it), a finished or untimed target, events, the slot it's already in, and other days. A
  repeating slot and another project's sitting **are** offered to join. D-170's guards on
  those are about merging a slot away, which a single task can't do.
- **The day** is the one the task sits on (`slotPickDay`), or today for work with no day yet,
  where a drag from the rail would land it.
- **The whole day, not a window "near" the task's time.** A window would hide the evening slot
  you meant. A day's blocks are a short list, and time order already puts the neighbours next
  to each other.
- **Join grows the slot here, where the Schedule's drop-join doesn't** (D-098's behaviour,
  left alone by D-170). The phone takes ⌘G's act, `gatherIntoSlot`, which grows the slot to
  cover what it holds and never shrinks it. The phone has no way to make a slot longer
  afterwards: no edge to drag, and no length on the block sheet. A slot that kept its 30
  minutes while holding two hours would stay wrong (D-084).
- **A repeating occurrence keeps its new place** (`recurrence_overridden`), marked *after*
  the act. That is the order D-170 found the hard way (the outbox folds a later patch into
  the earliest queued op).
- **Not built: Nuvo's name draft.** On the desktop a drop-made slot opens its popover with
  Nuvo's draft waiting under the name. On the phone the slot is named by `deriveSlotTitle` the
  moment it exists (P7), and it can be renamed from its block sheet. Opening a second sheet
  after every pick to ask about a name would put a step between the tap and being done.

**Anchor.** Ledger **D3** ("I have 40 minutes — what fits?"): the phone half of D-170's
claim. Not re-scored, for the same reason as D-098. Altitude: Day. Story step: land. Failure
prevented: none of `brandscript.md` §6's five directly. It is parity, a block the phone could
see but not make, and ranked as such. Strains **P8** a little: one more row on the task
sheet. The mitigation is that it shows only when the act has somewhere to go, and sits with
the acts, not the properties. **P10** held: no new noun, since *Put in a slot* is a verb over
*slot*. The four no's: no pool, no new noun, an empty day simply has no row (P7), and nothing
depends on the builder's account.

*Status: built. `tests/put-in-slot.test.ts` (11 tests: the list, its agreement with
`gatherActFor`, every exclusion, the day). Driven at `?sheets` at 375 and 320 (new fixture
`task-in-slot`, plus a seeded day behind every Task fixture): `task-block` lists Studio block
· Call the bank · Marketing site v2 · Admin hour, without the finished Stand-up or the task
itself. A pick wrote `createSlotWith [t-call, t-block] at 11:00`, and the sheets closed.
`task-in-slot` names Studio block on the row, leaves it out of the list, and wrote
`gatherIntoSlot s-proj [t-inslot] [c1, c2]`. done / tomorrow → no row; inbox / untimed today →
row. No overflow at 320, rows ≥44px. **On the local dummy account, against Postgres:** "Write
case study: Fernwood" (9am) picked onto "Review billing cutover plan" (11:30) gave one
135-minute slot at 11:30 with a derived name, both tasks inside it with their own times
cleared, and the "Blocked 2 tasks together" toast. **Not driven:** the toast's Undo (it had
closed by the time I reached it, so the rows were restored by SQL), a join on real data (the
dummy account has no slot today; harness only), a repeating occurrence's override mark
(follows `CalendarPane`'s order, no test), and an iPhone, in the PWA or the Tauri shell.*

---

**D-173 · 2026-10-28 · The VAPID pair and the Google client secret rotate at the Cloudflare
cutover — neither value can be read back.** *(Supersedes D-167's "the VAPID pair does not change".)*

D-167 kept the VAPID pair because a new one breaks every subscription. That assumed the private key
could be copied, and it can't. It only ever lived as a Supabase edge secret, Supabase returns a
sha256 and never the value, and no other copy was kept in August. The Google client secret has the
same problem twice over. Supabase hashes it, and Google stopped showing secrets after creation. The
client already holds two secrets, and nobody knows which one each Supabase path uses.

- **VAPID:** a new pair, generated and verified 2026-10-27, is on Worker `nuvo`. The operator's
  Keychain holds a copy (`nuvo-worker/VAPID_*`) — the copy that was missing last time. Its public
  key ships only in the switch build. A Supabase-backed build carrying it would silence any phone
  that re-subscribed early.
- **Healing:** `subscribeToPush` now replaces a subscription made with another key
  (`subscribedWithOtherKey`) and deletes its row. It runs on every launch, so an installed phone
  heals on its first open after the switch. Until then it does nothing, because the keys match.
- **Google:** rotated inside the freeze window. Delete the older secret, add a new one, and set it
  on the Worker *and* on both Supabase paths, so whichever one used the deleted secret moves over.
  Delete the remaining old secret after a day.

**Anchor.** No Question Ledger row — infrastructure, like D-166 / D-167. Strains nothing in the
product grammar. The cost: a phone that never reopens gets no background reminders until it does.
The four no's: no pool, no new user-facing name, works with any number of stale subscriptions,
nothing that only holds in the builder's account.

*Status: built, not yet shipped in a build. `src/lib/push.ts` +
`tests/push-key-rotation.test.ts` (the rotation case fails on the old reuse path). The new pair is
on the Worker. Runbook: [`cloudflare-cutover.md`](../cloudflare-cutover.md) § Key rotation at
cutover.*

---

**D-174 · 2026-10-29 · On the Worker path the SPA keeps its own supabase-js queries; the Worker
speaks the slice of PostgREST they use, scoped by the session.**

With `VITE_API_BASE_URL` set, every `supabase.from()` / `.rpc()` still went to PostgREST as
`anon` — the Worker's `/api/data` existed and nothing called it (cutover blocker 1). Two ways to
close it. A client shim over `/api/data/:table` (PR #117) lists the whole table and filters in
the browser: every task on every query, a request per task for `task_labels(label_id)`, and no
`.or()`. Or keep the stock query builder and change only the wire. **We took the wire.** The
client's own `fetch` re-points `/rest/v1/*` and `/functions/v1/*` at the Worker with the Better
Auth bearer (`src/lib/workerRoute.ts`), and `supabase.auth.getSession/getUser` answer from Better
Auth, so ~60 call sites, the outbox and the hooks are unchanged. The Worker (`worker/src/rest.ts`)
parses that PostgREST subset into SQL: identifiers checked against the live catalog, values bound
as text and cast by Postgres, every statement ANDed with the owner clause. Because the cutover
restore carries no functions or triggers, it also re-says `apply_patch`, `claim_reminder`,
`contacts` and `rotate_inbound_token`, and the trigger rules the SPA's writes relied on
(`updated_at`, `field_ts` stamping, steps one level deep, `inbound_token` guarded).

**Consequence.** The flag stays build-time (`vars.VITE_API_BASE_URL`, now passed by `release.yml`
as `ios-release.yml` already did); the launch-time flip in #117/#118 is a separate call. Realtime is
off on the flag until the Worker has its own channel (design in the cutover doc, not built).

**Anchor.** No Question Ledger row — infrastructure, like D-164. Strains nothing in the product
grammar. The four no's: no pool, no new user-facing name, no clean-data requirement, nothing that
only holds in the builder's account.

*Status: built — `worker/src/rest.check.ts` (the real builder through the route map, A/B, LWW,
freeze), the isolation mutation proof over `rest.ts`, `tests/worker-seam.test.ts`; driven in the
dev app against a local `wrangler dev` on a prod-shaped restore, desktop and 375px, flag on and
off. **Not driven:** the `nuvo-preview` Worker (the #90-era build — no `/api/rest/v1` until it is
redeployed). Open items: [`cloudflare-cutover.md`](../cloudflare-cutover.md) § Not ready to flip.*

---

**D-175 · 2026-11-03 · A tap on empty Week-canvas time claims it too — the column is the day.**

D-130 gave the Day lens tap-to-claim and left the Week out: "its columns are a scan, and a 47px
miss is a different problem." In use, that read as a broken calendar: on the Week, tapping a gap
did nothing at all, where Apple and Google both create. A person who just saw Thursday 2pm open
should not have to zoom to a Day to take it.

→ The Week canvas takes the same gesture through the same code. The press state machine moved
out of `MobileDayView` into `useCanvasPress` (press → ghost; a wander past `AXIS_SLOP_PX` is a
scroll or a page-swipe; release in place claims), so the two lenses cannot drift on what a tap
is. The Week resolves a point as **column → day** (`columnFromCanvasX`) and **height → half-hour**
(`WEEK_TAP_SNAP_MINS`: at 52px an hour a 15-minute band is 13px, finer than the finger choosing
it). It opens the same one capture door (`MobileCapture`), seeded, Task face — no second ＋.

**The 47px miss.** Columns tile the canvas, so every point is exactly one day; the ghost draws in
that column under the finger *before* release, and the capture sheet names the date and lets it
change. A miss is visible and one tap to fix, which is the bar a 375px week can honestly meet.

Also fixed on the way: the Week's "open on today's hours" scroll held a ref that was never
attached to the canvas, so it never ran. It now parks the now line like the Day lens.

**Anchor.** Closes the same inch of **D6** D-130 did, on the Week. Strains **P2** exactly as
D-130 does (a timed capture lands without passing the week gate — the documented same-day
reactive exception, and visible). The four no's: no pool, no new name, no clean-data
requirement (an empty week still draws its working window), nothing builder-only.

*Status: built — phone Week canvas tap-to-capture. Guarded by `tests/mobile-week-tap.test.tsx`
(column + half-hour, ghost before release, wander, gutter, block) and the unchanged
`tests/mobile-day-tap.test.tsx`. Driven with touch at 375px at `?horizon` (week and day frames).*

---

**D-176 · 2026-11-05 · The phone's event sheet carries every act the desktop's right-click
does — and Hide has a way back.**

A phone has no right-click. Every act the desktop reached through the event's context menu or
its popover footer — **Hide**, **→ Task**, **Duplicate**, **Move to…**, **Open in Google
Calendar**, **Add Google Meet** — had no path on the phone at all; "I can't hide an event on
mobile" was the report. Worse, the phone's **Delete** on a meeting you host cancelled it for
every guest by email without saying so (the desktop asks *Cancel for 6 guests?* and offers
*Cancel quietly*).

→ Each act is now a visible row on the event sheet (`MobileEventSheet`). Choosing between
this-occurrence and the-series, or among calendars, is a `PickSheet` — never a hidden
gesture, never a cursor menu. Delete says what it does: on an event you host with guests it
reads **Cancel event**, and arms to *Cancel & notify guests* · *Cancel without emailing* ·
*Keep it*. What each act **means** moved out of the desktop components into
`lib/eventActs.ts` (`taskFromEvent`, `duplicateEventInput`, `cancelNotifiesGuests`); they
were inline in `Planner` / `CalendarPane` / `SlideOver`, which is exactly why the phone had
none — there was nothing to import.

**The way back.** Hidden events are filtered off every calendar Nuvo draws, and the desktop's
*Show N hidden* lives in the calendar's ⋯, which the phone doesn't have (D-123 sends such
management to Settings). So **Settings → Schedule → Hidden events** names each one with a
**Show**, on both shells. Without it, Hide on a phone was a door that only opened inward.

**Overflow** (same sheet, same report): at 320px the start/end time fields clipped "PM"; a long
location was a one-line input showing its first ~25 characters; an invite's body (a Zoom
paste) was either an unfolded wall or — on an editable event — a textarea whose links could
not be opened, pushing every act below the fold. Times now fit; the location wraps; notes
read first (links live, folded past eight lines, unbreakable URLs wrap) and **Edit** turns
them into the field — the desktop popover's rule.

**Anchor.** No new Question Ledger row — this is parity on an existing surface (the phone's
event sheet already answers D2/D4 for an event; it now answers them without sending you to
the desktop). Strains **P5** slightly (the sheet grows a row-list of acts), held by the sheet
kit's grammar: acts are quiet rows, the destructive one stands alone. The four no's: no pool,
one new user-facing name (**Hidden event**, glossary), no clean-data requirement, nothing
builder-only.

*Status: built — event sheet acts + overflow, Settings → Schedule hidden list. Guarded by
`tests/event-acts.test.ts`, `tests/settings-hidden-events.test.tsx`. Driven at
`?sheets=event-host` / `event-recurring` / `event-long` at 320 and 375 (new fixture
`event-host`: you host, six guests, a Zoom-paste body).*

---

**D-177 · 2026-11-05 · A task and a block on the phone carry the desktop's right-click acts —
one meaning each, in `lib/taskActs.ts`.**

A parity audit after D-176 (desktop right-click / popover vs. the phone's sheets) found the
same hole on tasks and blocks, plus two bugs in paths that did exist:

| Gap on the phone | Now |
|---|---|
| Trash on a repeating task deleted one row — the series stamped it straight back, and a series couldn't be ended | **Trash…** asks *This occurrence · This and following · The whole series* (`trashTaskScoped`, the desktop menu's own act) |
| Delete on a block: one row only, no series question, tasks always kept | **Delete block…** asks the scope on a series and whether its tasks go too (`deleteSlotScoped`, the popover's act) |
| No way to change a block's length | **Length** chips, 30m–6h |
| No Duplicate (task or block) | **Duplicate** row on both (`duplicateTaskInput` / `duplicateSlotInput`) |
| No Task → Event | **Make it an event** on a timed task (`useTaskToEvent`, lifted out of `Planner`) |
| No Commit to / take off this week | A row on the task sheet — the shell's `useWeekCommitAct` |
| A deadline could be read, not set | **Deadline** row (native date) with clear |
| A block's Repeat and Remind were desktop-only | Rows on the block sheet (`applySlotRepeat`) |
| No way to add work inside a block | The shared `TaskComposer`, told it's in this slot (D-146) |
| **Bug:** Today / Tomorrow / Next week on a timed task cleared its time | They call the desktop's `moveToDay` — the clock is kept |
| **Bug:** three time pickers prefilled the **UTC** clock (`iso.slice(11,16)`) | `clockInputValue` reads the wall clock — phone task + block sheets and the desktop rail |

**Why a lib, again.** Every one of these acts was written inline in a desktop component
(`CalendarPane`, `Planner`, `SlideOver`, `TaskActionsMenu`), which is the whole reason the
phone had none: there was nothing to import, so the phone either went without or would have
grown a second copy. They now live once and the desktop calls the same functions.

**Left desktop-only, on purpose or for later:** multi-select acts (*Make one slot* ⌘G, merge),
keyboard nudges, ✦ name suggestion and domain guess, delegate pre-work, a block's project/
domain (*For*), and taking one task out of a block in place (the phone does it by moving the
task). None is reachable by a single tap on the desktop either, except *For* and *take out*,
which are the next candidates.

**Anchor.** No new ledger row — parity on existing surfaces. Strains **P5** (the sheets grow
rows) within the sheet kit's grammar. Four no's: no pool, no new name, no clean-data
requirement, nothing builder-only.

*Status: built. Guarded by `tests/block-acts.test.ts`, `tests/clock-input-value.test.ts`.
Driven at `?sheets=task-block` / `block-project` at 320.*


---

**D-178 · 2026-11-05 · A selection owns the screen, and a slot is one thing in a list.**

Two things reported from the Schedule's rail, one root: the list said less than the app knew.

**1 · The first task's popover stayed open over a multi-select.** Click a row (its popover
opens), ⌘-click another: both rows were *meant* to be held, but only the second was — the first
was never in the set (a plain click only opens a popover) — so the bar didn't appear until a
third pick, and the popover sat over the whole thing. The popover never closed because the row's
⌘/⇧ `mousedown` `stopPropagation`s (so a modifier-press can't also open), which also kept the
popover's own click-away from ever hearing it. Related and quieter: a selection kept ids that had
left the list (switch to Inbox, complete a selected row), so the bar counted "4 selected" while
its acts reached two.

→ **One rule: holding several rows and having one open are incompatible.** Growing a selection
closes the task / slot popover (`selectionClosesOverlay`); the ⌘-click folds in the row you're
already on (the open popover's, or the keyboard's lit one); the selection is pruned to rows that
exist **and are drawn** (`pruneTo` — also stops a ⇧-range sweeping a collapsed Done tail). New
ways in and out, on the one shared keys hook so every task list gets them: **⌘A** · **⇧↑/⇧↓**
(grow, and walk back to shrink) · **Esc** · a click on empty paper · **Select all N** and a
tappable ✕ on the bar, which now appears from the first pick. The moves live in
`lib/selection.ts`, pure, and are tested.

**2 · Slotted work read as loose rows.** A slot's tasks carry the slot's start time, so five
tasks in one block rendered as five unrelated commitments under "On the clock". On the **phone it
was worse**: the day query leaves slot children out ("they show inside their slot") and the Tasks
screen had no slot to show them inside — a task you'd put in this morning's block was not on
Today, and the segment's count was short by that many.

→ **A slot is the head of its tasks** (`lib/slotRuns.ts` — the one read both shells draw): its
name, its span (`span()`, the one way a time is spelled), what it holds as a fact (`3 left · 1h of
2h` / `open · 1h` / `all done`), a spine in its hue, and a ring that picks everything inside it —
the tap path for "this whole block", since a phone has no ⌘-click or drag. An empty slot is
listed (held time with nothing in it); a slot whose work is all done reads done rather than
vanishing; a filter drops a slot with nothing matching rather than let it claim a gap it only
hid. The phone now assembles today the way the rail does (`todayWithSlotChildren`, extracted from
`Planner`).

**Anchor.** Closes **D2** (*what's already decided so I don't have to re-decide it?* — a slot is
decided time; the list now says so) and the triage half of **D4** (bulk-moving what rolled over).
Strains **P8** lightly (the rail's one question is "what's on today", and a slot header is a
second kind of line in it — held to one line of fact, no card) and **P10**: no new pool, and **no
new name** — "slot" is the existing noun, the header is not a thing. The four no's: no pool; no
overlapping name; it degrades to the old flat list on an account with no slots (P7); nothing
that holds only in the builder's account (P16).

**Amends the phone's earlier call.** The phone's earlier "Declined for now: multi-select + bulk delete on
the phone (long-press is spent twice already)" was already overtaken by the hold-to-select bar;
this adds no new gesture (the ring is a visible button, never a hidden hold).

**Not done, on purpose.** Dragging a *group* to reorder inside the rail (the calendar takes a
group; the rail's reorder moves one row — the keyboard's ⌥↑/⌥↓ is the path). A phone "put these
in a slot" bulk act (the task sheet's *Put in a slot* is the per-task path, D-172) — worth its own
anchor pass. Section-level "select this section".

*Status: built — `lib/selection.ts`, `lib/slotRuns.ts`, `tasks/SlotRunHeader.tsx`, the rail and
the phone's Today. Guarded by `tests/selection.test.ts` and `tests/slot-runs.test.ts`. Driven at
`?rail` (desktop) and `?rail=phone` (375px, 44px targets, no horizontal scroll) — fixtures, not
a live account: the local dev database was empty and writing to it was refused, so the
open-then-⌘-click flow was driven against a navigation-state stand-in for the popover, not the
real `TaskPopover`. **Not run:** `npm run perf` (the rail is a shared surface; `perf-budget` in
`npm test` passes). `guard-public-ci` fails on a clean tree too (a case-insensitive filesystem
can't tell `checks.yml` from `checks.YML`) — not from this change.*

**D-209 · 2026-11-14 · The readiness ladder: three marks at every altitude, a day that closes
at 3pm, rewards that grow with what they mean, and the deck first in the rail.** *(Asked by the
operator: "a readiness graph or some multi indicator… I want it to feel like a game… really cool
animations that feel haptically rewarding, esp if it was done by agentic recommendation"; then "I
want to change these rules — the shape is changing since redesigning to be more ambitious.
Ambitious people like gamesmanship. I'm an Enneagram 3"; "ready, fits, shipped are increasingly
important… shipped should have a larger celebration. We reward significance properly measured";
"daily rewards… I finished at 3:00 p.m. and I feel freaking great"; "let's go deck first"; "make sure
our agent works well like this for the cards". Spec: [`readiness-ladder.md`](../readiness-ladder.md).
Prototype: [Nuvo Readiness](https://claude.ai/artifact/VrHP29PAmat3gQCrrPbs11).)*

→ **The rules change, on purpose.** D-203 refused glow, bursts and count-ups, and P9 read every
celebration as engagement. This decision keeps the economy refused but lets the **juice** be loud.
Allowed now:
- the piece pop, the sweep and the ring;
- the ember stop dropping with sparks;
- the Seal.

Still refused: streaks, levels, XP, badges, a running tally, a combined score, history on a surface,
sound, and any motion on load, on a refetch or for a write Nuvo made on its own. N-04 and P9 are
re-worded to say exactly that.

→ **Three marks at every altitude, one drawing.** Shaped · given time · the run:
- **Week:** Ready · Placed · Done.
- **Projects:** Ready · **Fits** (70–100% of capacity) · Shipped.
- **Initiatives:** Ready · **On a week** · **Moving**.

When the first two close, the title earns the ember stop. **Amends D-206's one track**: the operator
had asked for one drawing because 3–5 metrics "all looked different". These are three marks in one
drawing, which is that answer.

→ **The day sits above them.** Today's own tasks close the moment the last is done ("Done at 3:04pm.
1h 56m of your day back"), and the grid draws the rest of the working day as **Yours**. A repeating
task that rolled in doesn't block the day (settled by Phil: "today's tasks only").

→ **Rewards grow with what they mean:**
- Ready clicks.
- Fits / Placed lock.
- The day stops.
- Shipped is **the Seal** (settled by Phil over the Ascent and the Statement), sized by
  significance.

→ **Significance, properly measured:** only work toward an initiative whose number **moved this
quarter** (settled by Phil). It applies to the crown's Done mark, the week track and the Seal.

→ **Deck first** (settled by Phil). The rail shows the Get ready stack's top card at rest, under
the crown, in place of the line. Not now sends a card to the back. Today and Inbox fold into a tray
above Capture. **Amends D-207**: the line still speaks when there's no card (Handle's Review).

→ **One rule, two runtimes.** `dayReadiness`, `movingInitiativeIds` and `fitsCapacity` live in the
kernel. The agent's context carries the day and the moving bets, and its prompt names them. So the
cards the agent drafts land through the same stack and Reach.

→ **Anchor.**
- **Ledger:** **D1 · D7** (the day you can finish), **W1** (Fits), **W2** (Placed), **W6** (Significant,
  during the week), **Q3 · Q4** (Ready).
- **Strains P9 and P4:** rewritten here, not worked around. A breathing hatch was prototyped and not
  built.
- **Four no's:** no pool. New names: *Fits*, *On a week*, *Moving*, *Yours*, *the Seal*, *the stop*
  (glossary). P7: an empty day never closes, and an empty week draws no marks. P16: an account with
  no initiatives sees no significance line.
- **The objection, led with:** "moving" is a stand-in until key results keep a changed-at stamp.

*Status: built and shipped 2026-11-14 (`claude/readiness`); see the spec's §7 for deviations.
Typecheck and build clean; `npm test` at the 18 known failures; the `readiness-ladder` suite, `rail-offers`
and the re-recorded agent prompt baseline pass. **Driven on a signed-in account** (a local stack: production's
schema restored structure-only into local Postgres, the Worker under `wrangler dev`, a seeded week with a
114-day recurring pile-up, a slot, one moving and one stalled bet), desktop and 375px: the day closed at
9:07am with "7h 53m of your day back" and the Yours band; the significance line counted only the moving
bet. **`npm run perf`** against `origin/master` on the same account: it caught two regressions, both fixed
(the Yours band re-measured the grid on every page switch, 170 forced layouts; the week marks blocked week
travel 51ms). Every interaction now matches master on blocked time and dropped frames. Renders run 5–15%
higher (the crown's marks), and completing a block reads layout more (785 vs 187) for the celebration's
Reach and ring, with no blocked time or dropped frame.*

**D-208 · 2026-11-14 · One bar across the panel, and the tabs stand still: a page's views sit at
one x on every page, on ⌥⌘1–N.** *(Asked by the operator: "instead of right-aligning day, month,
and week… on the other pages the subnav is left-aligned", "restore keyboard shortcuts for the
subpages", then "the awkward part of left aligning… when i go through them the sidebar/lack of
left sidebar suddenly moves the navigation… what is the best ux for consistency between ALL the
pages", and, after the prototype, "yes build it".)*

The tabs jumped because the bar's left edge did: on a planner face (the Schedule, On Deck) the
rail owned the top corner and the bar started at the grid; on a document face (Groom, Table,
Shipped) the bar started at the panel's edge. Right-aligning moves the jump to the other side
(the acts differ per page, and the chat moves the right edge); centring halves it.

→ **The bar spans the whole panel on every page**, rail or none; the rail starts under it.
**Amends D-207's frame bullet** ("the decks' PageBar starts at the grid… the rail owns its
corner") — the crown now starts one bar lower, on the Schedule and both decks.

→ **The breadcrumb holds the rail's width** (`--rail-w`, `lib/railWidth`, painted by the
Schedule's rail and worn by the decks' rails), so a page's views start 16px into the grid — as
the crumb sits 16px into the rail — at the same x on every page, and they don't move as you page
(the Schedule's span changes length; the slot doesn't). A bar too tight for it (≤760px of bar)
sheds the slot as before.

→ **The Schedule's views are the bar's tabs** (Spread · Day · Week · Month · Year), in the same
slot as On Deck · Groom · Table · Shipped, not a Segmented among the acts; a tight bar says the
phone ladder's letters.

→ **⌥⌘1–N switch the page's views on every page** — one chord below the sidebar's ⌘1–4
(`kit/pageTabKeys`). Not plain digits: on the Schedule 1–4 set a selected block's priority. Plain
1–4 stay on the Build rungs; the Schedule's letters stay.

→ **Anchor.** No ledger row: this is the frame, not a feature — navigation that moves under the
hand. Strengthens **P14** (exact chrome). Strains **D-207**'s "the crown starts at the top of the
panel", held by: the crown is still the rail's first thing, one bar lower on every page alike.
Four no's: no pool, no name, works on an empty account, nothing one account's.

*Status: decided by Phil 2026-11-14, after the prototype; built the same day on
`claude/page-bar-frame`. The Schedule's bar is CalendarPane's, portalled into Planner's slot over
the rail and the grid; `FloorBarContext` is gone. Driven at `?rail=frame` (tabs at the same x on
Schedule · Projects · Initiatives · Domains, following a rail resize) and `?decks` (both decks: the
bar spans, tabs 16px past the rail). **Not driven:** the signed-in app (no dev login on this
machine) and `npm run perf` (needs it). The Schedule's mode rails (Plan the week, Repair, Get
ready) stay 340px, so while one is open the tabs keep their x but sit 20px off the grid's edge.*

**D-207 · 2026-11-13 · One crown, one line: the door to Get ready is a sentence, on every
planner page.** *(Asked by the operator: "a system that proactively tells me when something is
not aligned… a task scheduled earlier for today that I didn't finish… I think we built it
recently, but I don't know if I see it… intelligence in a fixed place so that we know where to
look… schedule, projects, and domains have their own versions… some haptic animation to show how
life has improved… help without being annoying"; then "plan the week is not repair", "this will
work for initiatives too?", and, choosing between this and D-206's button, "line replaces Get
ready". Spec: [`rail-line.md`](../rail-line.md).)*

→ **Finding first.** D-206 built the remedy, but its door is a button that says nothing ("Get
ready ›"), and the fact that should make you press it lives elsewhere. The repair line shows only
when something broke; the decks keep their own gap line; the Spine's cues say a third thing. The
code also keeps two clocks for one fact: Repair calls a block missed at its end, Overdue an hour
after (`OVERDUE_GRACE_MS`). And `lib/haptics` is a silent no-op on iOS.

→ **The line replaces the Get ready button.** Every planner page opens its rail with one kit
part, `RailCrown`: eyebrow · one number · one track (D-206's) · **the line**. The line is the
stack's first card in words, with where it goes: "◌ 2 blocks today didn't happen · Get ready ›".
`readyCards` ranks both the line and the stack, so they can't disagree. Press it, and the rail
becomes the stack. Nothing to say → no line, and nothing to press. `RepairLine` and the decks' gap
line fold into it.

→ **Repair is not Plan.** The stack orders the kinds, worst first, and each card opens its own full
mode, but they never merge into one walk:
- **Repair** looks back (`--warn`).
- **Plan the week** looks forward and starts by your choice.
- **Groom** looks further, on the decks.
- **Row offer** is a D-205 chip.
- **Read** reports and moves nothing (Domains).

→ **Every planner page, initiatives included.** The project deck's stack is no outcome · thin path
· a crowded week. The initiative deck's is at risk (`--warn`) · no OKRs · needs shaping. Domains
gets a Read line only; whether it gets a rail is open (a new place, P10).

→ **The landing is D-202's Reach on every card on every page.** On the phone add a success haptic,
**which needs a native iOS path first.** No tally (N-04).

→ **Also:**
- **The frame:** the decks' `PageBar` starts at the grid, like the Schedule's, so the rail owns its
  corner.
- **One missed rule in the kernel** (`isMissed`): shown 15 minutes after the end, or at the next
  block, whichever comes first (feel-tested).
- **"Leave it where it is"** moves from `localStorage` to the account.

→ **Anchor.** **A2 · D4 · W2 · W3 · Q3 · Q4**, with **W5 · Q7** for the Read. Story step: land.
Strains **P9** (a line always present), held by: only while true, a fact and a destination, never
counts up, nothing opens but your press. Strains **P8** until the Spine's cue words go (open). Four
no's: no pool, no new noun (*Get ready*, *Repair*, *Groom*, *Nuvo's read* exist), nothing on an
empty account, nothing one account's. The objection, led with: a Domains rail is a new place, left
open.

*Status: decided by Phil 2026-11-13, after the prototype; **built the same day** ("build
everything"). **Amends D-206**: its door, not its stack. **Amends D-204**: the repair line folds
into the line (Handle's "Nuvo moved N · Review" stays as a line of its own). Built: kit `Crown` /
`CrownLine` on the Schedule, both decks and the phone's open crown; `scheduleLine` over the same
compose as the stack (`useReady`), so the line is always the first card; deck stacks
(`lib/deckReady`: overdue · thin · gap · won't fit; at risk → Draft the projects · OKRs); `isMissed`
in the kernel, read by Repair and Overdue (Overdue's grace drops from 1h to 15m); the decks' page
bar over the grid; a Read line on the domain wall, both shells; a success haptic on writing acts.
**Finished the same day** (Phil: "finishing everything else"): per-account "Leave it"
(`repairs_left`, migration 95 and `neon.sql` — apply both; the client falls back to the device until
the column exists); *Set as outcome* (✦ `draftOutcome`) and *Move to <week>* on the project deck; the
Spine's cue words became dots. **Dropped:** the native iOS haptic (Phil: "dont need ios haptics").
**Not built, on purpose:** a Domains rail (the lighter line was built instead). Tests: `missed-rule`, `crown-line`, `deck-ready`; `rail-offers` and `get-ready-rail` updated.
**Not driven on a signed-in account**; `npm run perf` not run (no dev login in the build checkout).*

**D-206 · 2026-11-13 · The week is one track, and Get ready turns the rail into a stack of cards
that take this screen to ready.** *(Asked by the operator on the preview: "intelligence should
proactively help me get everything on this screen to health", "the metrics are hard to read… 3–5
different metrics all looking differently", "I like the idea of showing multiple cards… to help
drive one readiness". Prototype: [Nuvo Crown Header](https://claude.ai/artifact/PLqpHWnkLkQcv5BGNSYLD6).)*

→ **"Health" is Readiness** (`readiness-model.md`), given an act. No new name (P11).

→ **One track for the week.** The crown header draws the week the way each project row draws a
project: one piece per task on the slate, *done toward an initiative* (accent) · *done, other*
(grey) · *placed* (tint) · *no time* (amber outline), with the pace tick, and **one number**
("13/17 done"). It replaces "N of M done", "N with no time" and the Significant bar. **Amends
D-203:** in the crown, Significant is the split of the done pieces, counted in tasks; hours stay
for the Review. Meetings no longer enter it (they can't point at a project).

→ **One door: Get ready ›** replaces the Plan the week button and the crown's line. It opens the
**Get ready** rail mode: a stack of cards for this screen, worst first — a broken block (*Move to
Wed 9am*), today's work with no time (*Hold 3:30pm*, or the next opening when today is full),
the week's loose work (*Hold Tue 10am* / *Back to <project>*), inbox captures (*→ <place>*), thin
projects (*Draft the path*), one sure Memory observation (*Keep: …*), and *Plan the whole week* as
a card when there's more loose work than cards. Each card names its destination, writes nothing
until pressed (P3), lands and Reaches (D-202), and leaves; the track advances under it. At most 5
cards show; as one leaves the next arrives; never a count of what's left (P4). When nothing is
left the rail says "Ready" once and hands itself back. Plan and Repair stay as modes the cards
can open.

→ **Also:** Hold falls back to the next open time this week when today is full; an inbox chip
shows only its destination ("→ Frontier Church"); the Schedule's **Rhythm** button is removed
(Memory in the sidebar is the door; it keeps a "Show on the Schedule" act).

→ **Anchor.** W2 · W3 · A1 · A2 · Q4, one walk. Strains **P4** (a screen of fixes can read as a
debt list: no total, no red, a cap of 5 with refill) and **P9** (held by Momentum's laws). The
rest state keeps D-205's budget.

*Its door is amended by D-207: the crown's line, not a button, opens the stack.*

*Status: built 2026-11-13 on `worktree-intelligence-readings`. The week track (`lib/weekTrack.ts`,
`WeekTrack`; the kernel's `ladderedProjectIds` / `doneTaskSignificance`; with no initiatives done is
one plain state), the Get ready door, the card mode (`lib/readyCards.ts`, `GetReadyRail`, kit
`OfferCard`, phone `MobileGetReady`), Hold's fallback to later this week, the "→ <place>" chip,
and Rhythm moved behind Memory's **Show on the Schedule** (a pressed Rhythm button shows only while
it's on, to turn it off). **Deviations:** no repair cards on the phone (its repair card already
owns that state); loose work with no fit goes to the *Plan the week* card, not *Back to
<project>*; up to 2 breaks are fixed from cards, more open Repair. Typecheck and build clean;
`npm test` 2595 pass, the 18 known failures. Driven at `?weekcrown`, `?rail=offers`,
`?rail=ready` (desktop) and `?rail=ready-phone` (375px). **Not driven** on a signed-in account;
`npm run perf` not run (Planner, CalendarPane and the crown changed).*

**D-205 · 2026-11-13 · Nuvo's offers live on the left, on the rows they change. The right panel
retires.** *(Resolves Q-16. The operator's call: "Left, on the rows.")*

→ **Supersedes D-198's home** (the offers in the right-hand panel) and D-201's "the panel stays".
The panel's two kinds already had a place on the left: a thin path is marked on its row in Plan
the week, the phone's Projects and the deck (D-196), and Memory's sure observations appear in Plan
the week's What I noticed and the Schedule's Rhythm view (D-194). The panel was a second place to
be told the same thing (P8).

→ **What moves.** The thin-path offer gains the one row it lacked: the week crown's project row
(desktop and phone), as a **Draft the path** chip naming its evidence. D-204's chips arrive: a
today task with no time carries **Hold <time>** (Find time, `useFindTime`); an inbox item the
router has a guess for carries **File in <project>**. One chip per row, written as the
destination, nothing written until pressed (P3); Not now snoozes it for two weeks, as the panel
did (`nuvoOffers.isSnoozed`).

→ **What goes.** The desktop panel (`AgentSidebar`) and ⌘J. **Connect an assistant** stays where
it already lives, Settings → Apps & devices. Memory keeps its sidebar row and dot. On the phone the
✦ launcher stays as the door to Memory and Connect an assistant (it carries Memory's dot, D-194);
the offers leave it. The `chat` shortcut keeps opening that door (installed phones carry it).

→ **Anchor.** Mends P8. No pool, no new name, no new place (one retired). The suggestion log
(D-197) keeps grading each act through the paths it already takes.

→ **Built with the balance budget** (the operator: "it has to be elegant and balance all that is
going on in the left"): `budgetOffers` (`lib/railOffers.ts`) ranks crown row → Today → Inbox and
shows at most 3 in the desktop rail, 2 per phone screen, nothing past the cap and no count, none
in Plan or Repair. A chip (`OfferChip`, kit) replaces the row's trailing meta, so no row grows.
Not now has no visible button: right-click, ⌫, or a long press on the chip.

→ **Consequences.** The Inbox's Accept / ✕ pair on every guessed row is gone; **File in <place>**
replaces it, inside the budget, so a guess past the cap shows nothing until the rows above it are
handled. The orientation's Nuvo step now lights the day list ("Nuvo speaks on the row it would
change"), and Getting Started loses *Open Nuvo* (four steps). `TaskRow` gained one prop, `offer`.
Hold computes with Find time's own compose, today only, capped at 6 tasks.

*Status: built 2026-11-13 on `worktree-intelligence-readings`. Typecheck and build clean; `npm
test` 2558 pass, the 18 failures `maintenance` / `guard-public-ci`. Checked at `?rail=offers`,
`?rail=offers-phone`, `?weekcrown` (desktop and 375px). **Not driven** on a signed-in account;
`npm run perf` not run (Hold adds a calendar-week query and a compose per minute while Today
shows); long-press on a real iPhone unchecked.*

**D-204 · 2026-11-13 · The rail has three modes, not four sections — and every act says where
the thing goes.** *(Asked by the operator: "the left bar would be doing a lot… projects, current
schedule, tasks, then recommendations would need a way to elegantly do this… how to integrate plan
the week… the mid-week corrector… did we decide passive or actively shown?… looks good, inbox,
later means nothing to me. I want to feel confident that it's going somewhere." Spec:
[`rail-modes.md`](../rail-modes.md).)*

→ **Rest · Plan · Repair, one at a time.** At rest the rail is your day under a pinned crown, and
Nuvo's offers ride the rows they'd change as one chip each ("Hold 2–2:30pm", "File in Garage
studio"). Plan already takes the rail over (`PlanRail`). Repair moves from the bar floating over
the Schedule (`RepairBar`) into the rail as the same walk. Nothing starts a mode but your press.

→ **Passive or active: always present, never pushed.** The crown's one line says "4 with no time ·
Plan the week" or "Tue 10am broke: a meeting landed · Repair" only while it's true. No badge, no
modal, no push (N-07), `--warn` not `--signal`.

→ **An act's label is its destination**: a time, a named place, or a state. *Looks good* →
**Hold Tue 10–11am**; *Later* → **Look at it last**; *Off this week* → **Back to <project>**;
*Take it* → **Move to Wed 9–10am**; *Leave it* → **Leave it where it is**. Same acts, same keys,
new words. Generalizes D-194's "every answer says what it changes".

→ **Anchor.** W2 · W3 · A2. Strains P9 at the crown's line (fact-only, appears only when true). No
pool, no new place (one floating bar retired). "Ask me Thursday" and a project deck walk are left
out on purpose, each needing its own anchor pass.

→ **Settled by Phil the same day:** the repair dial lives in Settings → Schedule, not in the
walk; inline offer chips at rest, yes.

*Status: built 2026-11-13 on `worktree-intelligence-readings`, except §3's inline chips (waiting on **Q-16**): the destination labels on both shells (`plan/destinations.ts`, kit `Dest`), repair as a rail mode (`RepairRail`, `RepairLine` on the crown; `RepairBar` deleted), the dial in Settings → Schedule only, the crown's "N with no time · Plan the week" line. Deviations: Split reads "Split in two" (the halves aren't known before the press); repair keeps only Move / Leave (no Back to <project>); a block with no project reads "Out of the week"; the phone's shut strip carries no sentence (D-110/D-123). Not driven against a live account (no `.env.local`); checked in harnesses (`?weekcrown`, `?planweek`) and unit tests. Typecheck clean; `npm test` 2545 pass, the 18 failures are `maintenance` / `guard-public-ci`, reported as pre-existing; `npm run build` green. **Not run:** `npm run perf`; the feel test on the tinted *placed* piece and pip.*


**D-203 · 2026-11-13 · Four readings, one chain: Ready → Placed → Done → Significant.
Persistent where their question is asked, moving only when you act.** *(Asked by the operator:
"the right amount of statistics and outcomes to track… number of loose items that have a time,
because those are the only guarantees… completions… what would someone ambitious love and feel
good about? Significance, completion, readiness." Spec:
[`outcome-readings.md`](../outcome-readings.md).)*

→ **Three already existed** under names we use: Ready (the checklist), placed (`useWeekCrown`),
done (`PaceTrack`, calibration). **Significant is new**: finished minutes on work whose project
**belongs to an initiative** ÷ all finished minutes, shown in hours ("6.5h of 9h toward an
initiative"), never a percentage. *Settled by Phil the same day:* "significant is measured by
initiative and whether there's a project attached to it — that's the discipline we need." First
drafted as "on this week's slate"; changed because scheduling something doesn't make it matter,
and laddering to a bet does. One rule at every altitude; an account with no initiatives shows
none (P7, P16).
It's W6's question ("or was I just busy?") answered during the week instead of only in the
Review.

→ **Per altitude, on surfaces that already exist** (the week crown, the deck card and record,
the initiative card, the domain tile). No stats page (P10). No history, target, streak or
combined number on any surface: that is where a reading becomes a score (N-04).

→ **Each act moves one reading, and the Reach climbs exactly one altitude** to the bar it moved:
a completed checklist reaches the deck card, a placement or a tick reaches the crown row, a ship
reaches the initiative. Nothing extra when a chain completes.

→ **Anchor.** Strains **P9** (held by Momentum's laws), **P4** (Significant can read as a
verdict; hours not percent, *other* in `--muted`, no target line) and **P6** (estimates stand in
for minutes on unblocked work, and it says so). One new name, *Significant* (glossary,
proposed). Q-03 is its blind spot: calendar-less work is invisible.

*Status: Significant built 2026-11-13 on `worktree-intelligence-readings`: `weekSignificance` in the planning kernel, `SignificanceLine` under both crowns, hidden under 2h and with no initiatives. **Deviation:** an event's *Counts toward* resolves to a domain, never a project, so meetings always count as *other* for now. Ready / Placed / Done stay as the crown already shows them; the project, initiative and domain slices are not built. Not driven against a live account (no `.env.local`); checked in harnesses (`?weekcrown`, `?planweek`) and unit tests. Typecheck clean; `npm test` 2545 pass, the 18 failures are `maintenance` / `guard-public-ci`, reported as pre-existing; `npm run build` green. **Not run:** `npm run perf`; the feel test on the tinted *placed* piece and pip.*

**D-202 · 2026-11-13 · The Reach: keeping an offer lands the block *and* advances the
project it serves, in one beat. The game is the hit and the bar, never the score.** *(Asked by
the operator: "for ambitious people… feel like a video game… when Nuvo suggests and I accept,
something animates which tells me I'm moving closer towards my outcome… number of tasks groomed
kind of lights up". Spec: [`intelligence-home.md`](../intelligence-home.md) §5.)*

→ **Split the request in two.** A game has *juice* (the hit, the bar that jumps when you land a
blow) and an *economy* (points, streaks, tallies). Juice is a yes, and D-187 already built its
grammar. The economy is N-04, and a running "tasks groomed" counter is a score. It is refused,
and N-04 now names it so it doesn't come back.

→ **What was missing is the link, not the motion.** A placed block already lands (D-187); the
project's crown row changed out of sight. The Reach sends one mark from the landed block to its
project's row in the week crown (desktop `WeekPanel`, the phone's crown strip), and the row's
placed piece on its `PaceTrack` advances and its `placedLabel` swaps ("2 of 5 placed" → "3 of
5"). Every number is one `useWeekCrown` already measures (P6). **This amends D-187's track**:
it drew only *done*, and placing isn't doing, so the track gains a *placed* state (tinted hue
between done and loose). The pace tick still reads done alone. Prototype:
[Nuvo Reach](https://claude.ai/artifact/Y7ZB6hQWShuuaZ35eBXJFP).

→ **Anchor.** Ledger **Q1** (on pace?) and **W6** (did anything move?), answered at the moment of
the act rather than in the Review. **Strains P9**, held the D-093 / D-187 way: only your own tap,
drag or key, once; never on load, a refetch or a chat-made write (Momentum law 2); undo snaps;
one mark per project, never per task; reduced motion changes the facts at once. Four no's: no
pool; no user-facing name (*Reach* is a motion's name in the design language, like *Land*); a
task with no project, or an empty week, reaches nothing (P7); nothing about one account (P16).

*Status: built 2026-11-13 on `worktree-intelligence-readings`: `PaceTrack`'s placed state, `reachMark` / `reachToCrown` (`lib/motion.ts`), the Reach on a loose piece dropped on the grid, on the phone's Put in a slot, and on Plan the week's Hold (the crown is now pinned in the plan and repair rails). Not on the phone's Plan the week (no per-block accept, no crown on screen). Not driven against a live account (no `.env.local`); checked in harnesses (`?weekcrown`, `?planweek`) and unit tests. Typecheck clean; `npm test` 2545 pass, the 18 failures are `maintenance` / `guard-public-ci`, reported as pre-existing; `npm run build` green. **Not run:** `npm run perf`; the feel test on the tinted *placed* piece and pip. Other altitudes stay separate decisions.*

**D-201 · 2026-11-13 · The in-app chat is removed. Nuvo offers; to talk to it, connect your own assistant.** *(The operator's call, overturning N-22 the same day: "lets remove the chat. offer MCP connection" and "our engine suggesting things for schedule tasks, projects etc is more valuable than open ended chat".)*

→ **The panel stays, the conversation goes.** The ✦ rail and ⌘J, the phone's ✦ and its dot are unchanged; behind them is D-198's panel without a transcript or a message box: the offers for the page beside it, a quiet line when there's nothing sure to say ("Nuvo speaks when it's sure"), and a card, **Connect an assistant**, that opens Settings → Apps & devices, where the Full account token for Nuvo's MCP server (D-112) is minted.

→ **Why, in the product's terms.** The chat was the one surface that failed quietly (fluent whether right or not, held up only by a ~$4 battery) and a blank box the person had to think of a question for. The offers answer the question the page raises before it's asked (the ledger's ◐ is "answer exists but is hidden"), are graded by what you do with them (D-197), and cost no model at all except Draft the path's.

→ **What it costs, said rather than buried (N-22's objections).** **P16:** bring-your-own-assistant is easy for the operator and a technical act for most strangers, so most accounts now have no way to *talk* to Nuvo. **D8** loses its one-tap invite (the chat's invite card), leaving the Event face's guest picker; re-scored. **O6:** the walkthrough's Nuvo step is now *opening the panel*. The **marketing site** still describes the chat (D-195's Memory line quotes it) and is now wrong until updated.

→ **What didn't change.** The `agent` edge function stays: Shortcuts and the watch (N-08) and the MCP server use it, and the drafts call it. The lock-screen widget and icon shortcut keep the word `chat` (installed phones carry it) and open Nuvo's offers. "Plan with Nuvo" on the phone opens Plan the week.

→ **What the model still decides, and how it's held (same day).** Which domain a calendar event counts toward moves onto the decision model too (`_shared/eventRouting.ts`, both runtimes: the `route-events` function and the Worker's twin), the same kernel and thresholds as the Inbox: attributed at ≥ 0.8, otherwise cached as no home; the old gpt-5.4-nano / gpt-4.1-nano prompts are only the fallback when the classifier can't be reached. **Behaviour change:** the old prompt's catch-all personal domain is gone on this path, so an ambiguous social event ("Lunch with Priya") now counts toward nothing rather than Personal. The Inbox now treats the classifier's refusal as an answer (no clear home), not an outage it falls back from (`routeDomainAnswer`) — it had been handing exactly the deliberately-unfiled captures to a weaker model. **`npm run eval` is now the routing eval** (`tests/eval/routing.ts`: a stranger's account, 40 labelled items; first runs 32/32 auto-filed right, 0 of 7 no-clear-home items filed, ~1.3s, ~$0.002); the chat battery is `npm run eval:agent`, kept for the `agent` endpoint.

*Status: built on `claude/remove-chat`. Deleted: the transcript, composer, suggestion chips, thinking row, invite card, drop overlay, `agentHints`, and the `?chat` / `?invite` harnesses. The panel is driven at `?docs=nuvo` (the real panel over the harness store) and the phone sheet at `?offers&sheet` (375px, 44px acts, no overflow). Not driven against a live account.*

**D-200 · 2026-11-13 · The orientation speaks Instrument and the ambitious voice: three
statements in one sentence, the ladder drawn twice, and your own words back as each act
lands.** *(Asked by the operator: "with the redesign… do the orientation tour. Bring it to life
emotionally, match the ambitious nature of my user." Mechanism in
[`orientation.md`](../orientation.md).)*

**Why.** D-192 gave the welcome the statement layout but kept its old line ("Your whole life,
actually moving" — *life* is a word the orientation spec keeps out, D-057) and its Warm Paper art
(loose motes gathering into a calm line: a picture of *calm*). The walkthrough card was still the
old coach dock: a small eyebrow, a 20px title, "Waiting for you…", "Done — nice.", a breathing
glow. It cheered; it didn't say anything moved. For a reader with more ambition than hours
(D-186) that's the wrong emotion twice over.

**What.**
- **Three statements, one sentence.** Sign-in "Ambition, down to the hour." → first run "Name what
  you're carrying." → welcome "**Now, down to the hour.**" Door: "Take one thing all the way down."
- **The ladder** (`orientation/Ladder.tsx`, `ladderRead.ts`) — Domain · Initiative · Project ·
  Task · Hour, each socket centred and narrower than the one above, so the rungs draw the funnel
  by themselves. The welcome's stage draws it with only the domains just named; the closing step
  ("That's the whole machine.") draws it again from what the account now holds. An empty rung is
  an open socket that says what it would earn (D-064's law) — **never a row the user didn't make
  (P7).** The filled hour wears `--landed`, not `--signal` (ember is *now* only, D-189).
- **The receipt.** "Your move." until the milestone ticks, then the user's words, landed:
  *“Call the bank” is in.* · *“Call the bank” · Thu 9am* · *“Launch the paid plan” is a
  project.* It never praises; it says what became true.
- **The card** (`TeachCard.tsx`): a piece track along its top edge that advances forward and
  snaps back (D-187), where-you-are with its keycap, a 22px statement ending on the ember full
  stop, the receipt, Skip · Back · Next ("Take it from here" at the end). The pointer is a crisp
  ember ring that lands once — the breathing glow is gone.
- **Every title rewritten** as a statement; the act each step asks for, its target and its order
  are unchanged.
- **Fixed on the way:** the walkthrough's step is now the provider's persisted `teachStep` — the
  spec said a reload resumed mid-walkthrough, but the panel kept a local index and never read it.

**Anchor.** Closes no new row; serves **O1** and **O6** (the five-minute win is the same acts —
it now ends with the reader's own line drawn). Strains **P9** (quiet by default) at the welcome's
ladder arriving and the receipt landing — held the D-187 way: once, on the user's own act or on
arrival, transform/opacity only, off for reduced motion. Four no's: no pool; no new user-facing
name (the ladder is a drawing, not an object — "How it works" is a kicker, not a place); degrades
on an empty account by construction; the receipts quote whatever the reader typed, so nothing is
one operator's.

**Revised the same day: Nuvo's step stops asking.** *(The operator: "we won't have chat
anymore, just engine recommendations.")* Step 7 was *Ask Nuvo something*, ticking on a sent
message. With the chat going, Nuvo is the panel's recommendations for the page beside it (D-198)
— and a day-one account has none (no held time means no thin path; Memory isn't sure of
anything yet). So the step is now **"Nuvo works the page beside it."**: it folds the panel shut,
lights the ✦ door that will wear the dot, says what Nuvo drafts and that nothing is yours until
you keep it, and asks for nothing — the Initiative step's shape. No first recommendation is
faked (P7). The `nuvo` milestone and the walkthrough's read of the agent thread are gone;
D-201 (which removed the chat) had already made this step *open the panel* and tick when it
was open — but the step's own arm opened the panel, so the milestone went not-done → done the
moment the step arrived and **the walkthrough skipped itself a second later**; it also ticked on
a UI state, not data. This revision supersedes D-201's O6 line for the walkthrough;
`GettingStarted`'s *Open Nuvo* item (D-201) is unchanged and still latches when the reader opens
the panel themselves.

**Replayed for everyone, once.** `ORIENTATION_VERSION` 4 → 5 *(decided by the operator)*: every
account that finished or skipped the old tour sees the new welcome on its next launch, and Skip /
Esc retires it again. A returning account walks it with data already in place, so most steps open
already ticked — the receipt quotes their newest real thing and the step waits rather than
skipping (the baseline rule), and the closing ladder is drawn from a lived-in account.

*Status: shipped 2026-11-13 to `master`. Verified: typecheck, the
suite (bar the 21 known `guard-public-ci` / `maintenance` failures), `npm run build`, and
`?orientation` (welcome · every step waiting and landed · the empty-account ladder) in Light and
Dark at 1440, 800 and 375 with no horizontal overflow. **Not run:** the live walkthrough against a
real account (no `.env.local` in this checkout), so the receipts and the closing ladder have been
seen over fixtures only; `npm run perf` (not a shared surface).*

**D-199 · 2026-11-13 · Plan the week has a way out, and Friday afternoon plans next week.**
*(Asked by the operator after opening the plan on a Friday morning.)*

**Why.** Three things went wrong. Esc never closed the plan: it only cleared the block under
review, and the walk selects block 1 when it opens, so pressing Esc did nothing visible. The
only way out was a small ✕ next to "Old walk". Opening the plan with the sidebar shut brought
the macOS traffic lights back, because any open flow counted as covering the window (#146).
The plan, though, is a rail inside the panel. And the default week depended on how full your
week was (it switched once less than 60 minutes of open time was left), not on how much of
the week was left.

**What.**
- **Esc leaves.** It cancels placing a block by hand (the one real mode), and otherwise
  closes. The block under review is the walk's cursor, not a mode, so Esc doesn't stop on it.
  With nothing touched, Esc and ✕ close at once. Nothing is written until Commit, so nothing is
  lost. With accepted blocks or your own edits, the footer asks "Discard N changes?" with
  *Keep planning* and *Discard* (Esc). A second Esc discards. The "Old walk" button is gone;
  the `sunday-walk` flow still renders but nothing links to it.
- **The lights stay hidden** while the plan is open with the sidebar shut. Only flows that
  cover the window (`sunday-walk`, Summit, Capacity) bring them back.
- **`planSessionWeekStart`** (kernel) chooses which week the plan opens on: this week, until
  less than `WEEK_HANDOVER_MINS` (2h) of your last working day is left, or that day has passed.
  Then it opens on next week. A Friday morning can still be filled. `planningWeekStart` keeps
  its date-only answer to "what is this week" for the crown, the sprint and the agent. The
  60-minute open-time handover remains for a booked-solid week. The default is decided once,
  when your hours load, so crossing the cutoff mid-plan never swaps the draft out.

**Anchor.** Closes no ledger row on its own; it keeps W1/W2's plan reachable and leaveable.
The cutoff is measured against **your** working day's end and working days, not "Friday 3pm",
which fits only the operator's 4:30 finish (P16). It adds no pool or name (P10/P11).
No agent tool drafts a week yet, so the rule has no agent caller; one that does must use it.

*Status: built 2026-11-13 on `claude/plan-exit-friday`. Covered by `tests/plan-walk.test.tsx`
(the way out) and `tests/planning-kernel.test.ts`. Not driven in the dev app: this
machine has no Supabase env. Not checked in the Tauri window (the lights).*

**D-198 · 2026-11-13 · The Nuvo panel offers what would help on the page beside it — inside the panel the chat already has.** *(Asked by the operator: "instead of chat… Nuvo side bar should be the intelligent recommendations UI area where it can automatically interact with the stuff to the left of it", then "work with the memory engine". Anchored the same day (Q-15); prototype [Nuvo panel](https://claude.ai/artifact/MJ1dQ8BFhRyWmsSmKpdtih).)*

→ **No new place (P10).** Suggestions are the panel's state before you type: open Nuvo (✦, ⌘J) on a page and that page's suggestions sit above the message box. The chat stays (N-22).

→ **It serves rows, not a feature.** The panel closes no ledger row by itself; it turns hidden answers into offered ones (the ledger's ◐ is "answer exists but is hidden"): **Q4** (a thin project offered Draft the path), **W7** and **W1** (Memory's sure questions), later **A2** and **W2**. Every card must name its row.

→ **Preview, never write (P3, N-01, D-005).** "Interact with the stuff to the left" is a preview laid over the real surface after you press it, the way Draft the path works (D-193). Nothing is yours until Keep. It never offers work because a domain has gone quiet (N-20), and is silent on a domain (D-061).

→ **One dot, never a count (P4, P9).** A count of waiting suggestions is the debt P4 forbids. The door wears Memory's dot, spent by looking.

→ **One word per kind (P11).** The panel has no heading word of its own (not "Suggestions", which overlaps Memory's "Noticed"); each card says its kind: *Draft the path*, *From Memory*.

→ **It retires, over time:** Memory's three asking places (the Schedule's Rhythm popover ask, Plan the week's What I noticed rows, the phone's noticed card) fold into the panel once its counts show cards are answered. Every outcome feeds the suggestion log (D-197).

*Status: built and on `master` 2026-11-13 (`62a002b9`, landed together with D-196). Acts are graded by Memory's log (D-197) through the paths they already take: Draft the path grades inside `usePathDraft`, Keep and Not true inside `useMemory`. `lib/nuvoOffers` (pure: compose, snooze, the dot), `components/nuvo/useNuvoOffers` + `NuvoOffers`, wired into `AgentSidebar` (desktop: the empty state, the rail's dot) and `ChatPane` via `MobileShell` (the phone: the chat's empty state, the ✦'s dot). On a project the panel offers only that project's thin path; elsewhere up to two thin paths and Memory's sure questions, three in all. Draft the path reaches a list already on screen (`onPathDraftRequest` in `lib/draftIntent`). **The one motion is Collect** (`collectInto` in `lib/motion`): on Keep or Draft the path the card's ghost lifts, arcs home (Memory's row, or the page) and the home lands with the material's spring. One ghost per act, transform and opacity only, `--d-advance` on `--ease-momentum`, off under reduced motion; a success haptic on the phone. Guarded by `tests/nuvo-offers.test.ts`; driven at `?offers` (desktop) and `?offers&phone` (375px, 44px acts, no overflow), which run the real cards and motion over a fixture teacher. **Not driven against a live account** (no `.env` in the worktree), and `npm run perf` not run: the panel adds a third `useMemory` on desktop (Spine and Planner hold the others). **Not built:** in-place previews for Memory offers, retiring Memory's other asking places.*

**D-197 · 2026-11-13 · Memory gets better by grading its own guesses: four sources, three tiers,
a written portrait, and five outcomes.** *(Asked by the operator: "in domains we have things about
the domain to inform intelligence… should that be consolidated into memory", "how to really build a
system that is truly better and 'knows me more' over time", "what's a visual that denotes 'I know
you'", "how much should be passively picked up vs actively decided", and "if we're outcome-based,
what outcomes show we know you and we're getting better at predicting what you need in the right
places". Spec: [`memory.md`](../memory.md) §13. D-196 is taken by Draft the projects, on its own
branch.)*

→ **Four sources, trusted differently:** Said (you wrote it) · Seen (a pattern) · Corrected (you
changed Nuvo's output — the strongest signal) · Told (said in the chat, quoted, with an expiry).

→ **The domain splits.** Charter, intention and kind are Said and stay on the domain; Memory shows
them read-only under *You told Nuvo*. The generated `domains.context` moves into the Words chapter,
with evidence and a way to refuse it. Domain judgments stay the Review's (D-061).

→ **Three tiers.** Silent for defaults you'd see and undo in a tap (listed under *Used quietly*,
marked *from Memory* where used); Ask once for anything standing or anything Nuvo says about you;
Never inferred for what matters to you. Questions ride Plan the week, one or two a week at most
(N-07, P9).

→ **The hero becomes a written portrait**, with the predicted week beneath it; the heat map
becomes evidence. Rejected: node graphs, a "brain", a completeness meter.

→ **Every proposal is a prediction, graded against what you did** (`plan_signals`, widened). Five
outcomes: *Kept as drafted*, *Would have drawn it*, *Never twice* (shown to you) · *Answered*,
*Sure means sure* (ours). Read in pairs, by account age across accounts (P16), as counts in the
evidence voice — they grade Nuvo, never you, so N-04 holds.

→ **Open, before any of it is built:** the two "ours" outcomes need counts read across accounts,
which Memory's "never leaves your account" line forbids today. They leave as counts only, and
the line changes to say so, or they don't ship.

*Status: partly built (2026-11-13) — [`memory.md`](../memory.md) §13.6. **Reworked as it was built**,
on the operator's read of the long prototype ("actions I need to take, confirmation that it's
learning me, less reading"): Memory's page is two tabs, **Now** (headline, the portrait as pills,
To answer, three counts and Learned lately, the predicted week) and **Everything** (every memory,
You told Nuvo, the evidence, the trust controls); on a phone the questions follow the headline.
**Storage deviates from the spec, on purpose:** the log is a 200-entry ring in
`user_settings.memory.graded`, not a widened `plan_signals` table — it rides the outbox and the
Cloudflare copy with no migration; a table comes with the cross-account counts. Graded: Draft the
path's steps (kept / edited / dropped / ignored) and Memory's questions. *Kept as drafted* and *Would
have drawn it* are live behind honest gates; *Never twice* shows a dash until a correction chapter
exists. The two-a-week budget holds on the page, Plan the week's rail and the phone card. Pure
rules `lib/memoryGrade.ts`, the read `lib/memoryRead.ts`, tests `tests/memory-grade.test.ts`. Driven
at `?memory` (lived-in and `&account=fresh`) on desktop and at 375px — not on a live account.
**Not run:** `npm run perf` (no signed-in dev account in the worktree). **Not built:** source chips,
Used quietly, Your words, From the chat, from-Memory marks, the "ours" outcomes.*

**D-196 · 2026-11-13 · Draft, then correct, at the moment it matters: a thin path is marked where
you're about to plan, and an initiative's missing projects are drafted across its quarter.**
*(Asked by the operator: intelligence across the app "in non-annoying, genuinely helpful ways", and
something that recommends when projects and initiatives need refining — every earlier try asked him
to groom everything, in a separate place. Anchored and prototyped first: the "Draft, then correct"
artifact; Phil chose "Build #1 and #2".)*

→ **The thin path (idea 1).** One rule, `lib/thinPath`: a project with time *held* for it (its
slots — sittings, standing or one-off) and open steps that come to under half of that time, at least
45m short, on an hour or more held. Two facts, no score. It speaks in three places, and only where
you are already planning: a row in Plan the week's stack (◔ · "Tue 1–4pm is held for it, and its
steps come to 20m" · **✦ Draft the path** / Leave it), a section of the phone's week step, and the
status word on a deck card whose time is held in the next two weeks ("20m of 3h held", with the act
in the card's foot). At most two marks at once; never a count, never a notification. The act opens
the project's record (desktop) or sheet (phone) with **Draft the path already running** — the mark
owns no copy of the draft (`lib/draftIntent`: a note the list reads on mount and clears only once a
draft lands, because the record's list can remount while it settles). The row leaves by itself once
the block holds enough work.

→ **The far-out caution word goes quiet.** A project card more than two weeks out no longer says "no
steps" / "no outcome" on the deck (`NEAR_WEEKS`, `projectCardStatus`) — "won't fit" still shows, as
a fact about time. Groom still lists every gap; that's where you go to look on purpose. This is what
the thin path *replaces*: the groom-everything wall, in miniature, on every card.

→ **Draft the projects (idea 2).** On an initiative card in this quarter or next, with an outcome
and no open project, the card's foot offers **✦ Draft the projects** (`canDraftProjects`). On the
desktop the quarter opens over the whole initiative deck into its weeks: your projects as bars,
Nuvo's 2–5 drafted ones as dashed ghost bars, walked like Plan the week's draft (D-183) — ↵ hold, ⌫
drop, ⇥ / 1–3 versions, ←/→ move a week, [ ] length, drag a bar or its edge, ⇧↵ hold all, esc put
the rest away, a free-text steer ("fewer projects", "start later"). A row counts how many run each
week. On the phone it is a sheet: a strip of the quarter's weeks, then the drafted projects as cards
whose acts are 44px buttons. Holding writes one project under the initiative, `backlog`, with the
span it stood on through the kernel's `weekSpanFor` — so it lands on the project deck exactly where
it stood, with an Undo. No steps are drafted with it: Draft the path does that when the project is
about to land.

→ **Blueprint's proposer gets a home; the word goes.** The Blueprint flow (KRs + projects + tasks
from a bet) lost its screen in the Warm Paper rework with no decision logged; its `blueprint`
endpoint stayed deployed with nothing calling it. `draftProjects` is a second entry beside it in
`agent/blueprint.ts` — projects only, with spans and alternatives, shaped by one pure module both
runtimes import (`_shared/projectDraft.ts`). Key results stay out: a different act. "Blueprint"
leaves the glossary as a user-facing name.

→ **Ideas 3–5, decided not now.** *This keeps slipping* (split a task rolled 3+ times) waits: its
signal is wrong — `roll_count` counts days carried (D-147, migration 85), so one skipped weekend reads
3 — and its copy is a debt word (N-04); when built it is one act in the task's sheet, gated on weeks
crossed. *On ship, draft what's next* is **folded into this entry**: shipping is Momentum's moment
(D-187) and an offer there turns a reward into a prompt; when an initiative's last project ships its
card reads as having no open project and the ✦ door returns. *Memory's Projects and Initiatives
chapters* wait for evidence: nothing records draft keeps and drops yet, and "you finish two of
three" needs Q-12 (`initiatives.shipped_at`).

**Anchor.** Closes toward **Q4** at both altitudes (what are the actual steps / projects?) and touches
**A4** (a 3h block with 20m in it is a week that looks carried and isn't). Strains **P3** — held by
ghosts that write nothing until held/kept, one key per act, and steering that only reshapes the
unheld. Strains **P9** — one mark, only on planning surfaces you opened, never a count; the stream-in
and the quarter's zoom are motion that answers your press (transform/opacity, off under reduced
motion). Strains **P10** — the quarter is a zoom over the initiative deck, not a page. Strains **P2**
knowingly: holding a bar two months out commits those weeks' spans, exactly as placing it on the
project deck does; that's why each is held by you, one at a time. Already decided in part:
plan-the-week-v2 §4 specced "a project with no next step" under Needs you and it was never built;
this is that row, with the act behind it. Clear of N-07 (no notification), N-14 (a mark, not a
gate), N-20 (it drafts inside a project or bet you chose; it never picks which). Four no's: no pool;
one new act name (*Draft the projects*) and one mark name (*thin path*), both in the glossary — the
mark's act is *Draft the path*, not a new verb; works on a fresh account (no slots → no mark; an
outcome is all Draft the projects needs); nothing in it is one operator's life (P16 — the harness
fixtures are a ceramicist's studio).

*Status: built 2026-11-13 on `claude/draft-then-correct` (off master + D-193); on `master` the
same day (`62a002b9`, landed with D-198, its Plan the week row merged with D-199's way out). typecheck clean, `npm run build` green, vitest: only the 18 known failures (17 `maintenance`,
1 `guard-public-ci`); new `tests/thin-path.test.ts`, `tests/project-draft.test.ts`, and a thin-row
case in `tests/plan-walk.test.tsx`. Driven at `?drafts` (new harness: a stranger's fixtures, the
agent stubbed in the page) on desktop, light and dark, and at 375px: the door, the zoom, the
stream-in, hold / version / move / drag / steer / hold all / esc, the deck's thin mark opening the
record with Draft the path running, the phone's sheet (no sideways scroll, every act 44px). **Not
driven against a real account**: no `.env.local` here. **Deployed 2026-11-13**: the `agent` function with
`draftProjects` (Supabase, project `ebibzojtkzkphykznomv`; unauthenticated calls refused, 401). Plan the week's rail row is
covered by the test, not seen in a browser. `npm run perf` not run (the deck reads one more slots
query; `perf-budget` in `npm test` passes).*


**D-195 · 2026-11-13 · The site follows Instrument, keeps Fraunces for its headlines, and sells
Memory.** *(Asked by the operator: "make those same updates to the marketing website… I do really
like the font in the web marketing website… include the learning engine.")*

→ **Instrument on nuvo.day**, closing D-189's and D-191's "Open" lines: the app's Light tokens
(ground, panel, raised, alpha hairlines, mulberry `#8e2fa3`, ember), Inter for every word that
isn't a headline, kit radii (4/6/8/12) and shadows, flat ground (the cream gradient and the film
grain are gone), nothing blurs, no "magnetic" buttons. The day chapter carries
`data-theme="dark"` the way the statement stage does. The nav, footer and every page header wear
`NuvoMark`, imported from the app (`@nuvo/mark`), never redrawn. Hero and close end on the ember
full stop (D-192). `--signal` now marks only *now* on the site too: the 112% over-commitment reads
`--warn`, "1 wk behind" reads `--warn`.

→ **One deliberate difference: headlines stay in Fraunces** (incl. its italic emphasis), chosen
by the operator over all-Inter. Every product visual on the page is drawn as the app draws it, in
Inter — so the site is the app's material with an editorial voice on top, not a second brand.

→ **The scenes are redrawn, not captured.** The hero Schedule is now the D-190 frame (sidebar on
the ground — Schedule, Build, This week — and the work in one inset panel under a PageBar); blocks
are the app's tint + 2px edge. `public/og.jpg` regenerated from it (`og/render.cjs`).

→ **A Memory section (#memory), presented as shipped — the operator's call.** The Inspector
with Noticed rows (statement, pips, a confidence word, source, the line Keep would write), and the
chat planning into a kept Deep work slot. Examples are limited to the built Rhythm chapter (a
habit, working hours, an open window). **Ahead of the code:** the chat citing Memory ("In Deep work
· from Memory") — D-194 says the chat doesn't read Memory yet. **Kept and shipped (operator,
2026-11-13): the line goes live now, ahead of the chat; it becomes true when the chat reads Memory.**

**Anchor.** Marketing; closes no ledger row by itself (Memory's rows are D-194's). Strains
**P14** knowingly at the headline face only. Four no's: no pool, no new name (Memory is D-194's),
example data in persona kinds (P16).

*Status: built 2026-11-13 in `marketing/`. Verified: typecheck, `npm run build` (incl. prerender —
the Memory section is in the static HTML), driven at 1440 and 375 (no horizontal scroll, no
console errors). Pushed to `master` 2026-11-13 (marketing and this entry only), which deploys nuvo.day.*

**D-194 · 2026-11-13 · Memory: what Nuvo learns about you lives in one place, says where it
came from, and says where it's used. Rhythm (time) is the first chapter.** *(Asked by the
operator: a learning engine that "quietly learns about you over time", with "observations about
my schedule, when I usually do things", an indicator "because otherwise I'm never going to go
there", and "behind the hood… memory and things I've learned about you". Spec:
[`memory.md`](../memory.md); prototypes linked from it.)*

→ **One store, not a feature per surface.** The week planner already kept corrections (in one
device's storage), the router learns from re-files, and Draft the path will see your drops.
Memory is where all of that becomes something you can see and edit. A memory is a fact *you*
confirmed, with its evidence; everything else is visibly a hypothesis.

→ **It strains P10 hard, knowingly.** Memory is a new place. Justified by P10's own test: one
memory feeds five altitudes (§6 of the spec), so it can't live inside any one. Mitigated: it is
a panel (the kit `Dialog`, a bottom `Sheet` on the phone) over the page you're on, reached from
one row at the foot of the sidebar, not a sixth navigation destination.

→ **The indicator is one dot, never a count, never a notification (N-07, P9).** It appears only
when a Sure or Fairly sure observation is new to you, and opening Memory clears it whether or not
you answer. On the phone the dot rides the ✦ launcher and Memory opens from the chat's header
(settled by Phil the same day; replaced by a chat row if it reads as "Nuvo replied").

→ **Confidence decides where, not how loudly.** Sure / Fairly sure / Not sure yet — three words,
no score (N-04). Only Sure reaches Plan the week, the Schedule or first run; Not sure yet is
visible only inside Memory, under **Still watching**.

→ **Every answer says what it changes before you press it**, and every Keep writes something
that already exists — working hours, a standing slot, a repeating task — so Forget can take
exactly that back. A habit that is already a repeating calendar event is remembered, not
slotted: a slot would double-book what the calendar already holds.

→ **"Suggest tasks" stops at repeating what you already keep writing (N-20).** The app never
invents work.

→ **The chat may read memories but not keep, refuse or forget one.** That is a writing
capability deliberately without an agent twin: an answer about yourself should be given where
its consequence is printed, not inferred from a sentence. (Not built yet — the chat doesn't
read Memory in this pass.)

→ **Settled calls (Phil, 2026-11-13):** the calendar sync window widens from 30 to 56 days ·
only calendars you own count (a shared family calendar is someone else's rhythm) · domains store
their kind (`domains.kind`) · the phone dot as above.

→ **Storage deviates from the spec's first draft, on purpose.** Answers live in one column,
`user_settings.memory` (migration 94), not a `memories` table: `user_settings` already rides the
offline outbox (`apply_patch` allows it) and the Cloudflare copy, where a new table would need
both. Observations are never stored.

*Status: partly built — the store (migration 94, not applied to any project yet), the pure
detectors (`_shared/memory/rhythm.ts`, imports only the kernel's date math), `useMemory`, the
panel, the sidebar row with its dot, and the phone's dot + chat entry. Keep writes working
hours, standing slots (recurring slot series) and repeating tasks; hours also write the planner's
existing per-day end rule. Guarded by `tests/memory-rhythm.test.ts` (17 fixture accounts unlike
persona zero's). Driven at `?memory` (a teacher's eight weeks, the real detectors and panel) on
desktop and at 375px — **not** against a live account: this checkout has no `.env`, and the
migration isn't applied. **Also built, same day:** Plan the week's What I noticed takes Memory's
Sure observations (desktop rail rows, and a card on the phone's first step), three noticed at most
in all; the Schedule's **Rhythm** button draws your hours and noticed habits/windows as
background events under the real week, answered from a popover beside it (pointing at a row
lights its band); and "Your week, as your calendar tells it" appears once, the first time there
are two or more Sure time observations. Memory reaches the Schedule and the rail as a prop from
`Planner`, not a hook inside them, so the harnesses and tests that mount them without the app's
data layer are untouched. **Changed the same day, after the first run on a real account:** Memory is its **own page** (a
Flow surface, `MemoryPage`, overlay `"memory"` — Esc / Back leave it), not a dialog: it was
cramped, more will live there, and a list in a box can't *show* what Nuvo learned. The page's hero
is your eight weeks drawn as one week. Hours are now read **only** from domains you mark as paid
work (several can be) — read from the whole weekday calendar they came out as nonsense on a real
account; until you pick, Memory doesn't guess them. Days are said the way a person would ("every
day", "weekdays", "Tuesdays and Thursdays"). The Schedule draws only hours you **kept** (no hatch
for a default) and no band over a habit that is already a repeating event. The Rhythm popover
shows three at most and hands the rest to the page — no scroll. This strains P10 harder than the
dialog did, knowingly; the second-instance argument above is the defence. **Not built:** dragging a ghost's edges to adjust it (§5.2), `planMemory` moving into the database, the other chapters (Work,
Projects, Initiatives, Domains, Words), the chat reading Memory, and setting `domains.kind` from
the first-run picker. "Owned calendars" is approximated: Google calendars don't say who owns
them in what we sync, so only the primary counts there. **Not run:** `npm run perf` (the hook
loads eight weeks of events on app start). Wider sync window needs the sync functions deployed.
**Neon / Cloudflare:** the cutover pg_dumps Supabase's `public` schema, so migration 94 carries
across by itself once applied; `worker/schema/neon.sql` (the rehearsal schema) got the same two
columns by hand, and the Worker keeps its own copy of the window (`worker/src/lib/syncWindow.ts`, read by its
iCloud sync), now also 56 days. Its ICS sync keeps 30: an ICS feed is never your own calendar.*

**D-193 · 2026-11-13 · Draft the path: Nuvo drafts a project's missing steps into its own list,
and you correct the draft.** *(Asked by the operator: "helping draft the tasks in a meaningful way… see it
animate and the things get populated… a really great editing experience where easy add remove reorder
suggest". Prototyped first as the "Draft the Path" artifact.)*

**What.** The project record's Tasks header (desktop) and the phone's project screen carry **✦ Draft the
path**. Nuvo reads the outcome, the initiative, the domain and the steps already there, and the drafted
steps land **among yours, where they belong** (`after` names the step each follows), one at a time. A
drafted step is the same `TaskRow`, not yet yours: a faint accent wash and a dashed check. The step the
keys are on says why it's there and where its size came from, and offers **Keep ↵ · Drop ⌫ · Version ⇥ ·
Edit E**; ⌥↑↓ or a drag moves it; **/** steers what you haven't kept ("smaller steps", "skip the
research" — free text, three chips); **⇧↵ Keep all**, **esc Discard rest**, both with Undo. On a phone the
same acts are taps, swipe right keeps and left drops, and a hold moves. A kept step is written the way
the add box writes one: a `backlog` row on the project at the sort order between its neighbours. It
never reaches a week (P2).

**Anchor.** Closes toward **Q4** ("what are the actual steps?"), whose own note said an empty project
leans on AI for its first list — and that list existed only in the create moment (D-055); a saved,
thin project had no way to ask. Strains **P3** (Nuvo proposes; you promote) — held by ghosts that
write nothing until kept, one key per act, and steering that only reshapes the unkept. Strains **P9**
— the stream-in and the rows making room are motion, allowed because it is the synchronous answer to
your press, transform/opacity only, off under reduced motion. **P6**: a size is the median of two or
more of *your* finished tasks that look alike (`lib/pathDraft.sizeFromHistory`, deliberately strict),
said as such; otherwise the line reads "An estimate", which is all of a new account (**P7, P16**). Four
no's: no pool, no place. New names: *Draft the path*, *drafted step*, *steer* (glossary).

**Relation to what exists.** D-055's create-moment ✦ *Draft the first steps* is unchanged (a project
that doesn't exist yet has no list to draft into). **Groom the steps** (`TaskRefine`) stays: it only
proofreads titles and proposes a home, and never invents a step; Draft the path only invents. Both
sit on the same `scaffold` proposer as the Refine run's reshape loop.

**Mechanism.** `lib/pathDraft.ts` (pure: placement, sizing, sort order, layout), `tasks/usePathDraft.ts`
(state, the write, the keys — registered once so it hears esc before the record does),
`tasks/PathDraftBar.tsx`, a `draft` prop on `TaskRow` and `TaskListView`. The agent's `scaffold`
gained `after`, `alternatives` and `redraft`; the client degrades without them (drafts chain at the
end, no Version).

*Status: built 2026-11-13, uncommitted. The `agent` edge function with the new fields was **deployed
2026-11-13** (Supabase, project `ebibzojtkzkphykznomv`; the live endpoint answers, unauthenticated calls
refused). Driven in the `?docs` record harness (desktop) and the `?domains` sheet at 375px with the agent
response stubbed in the page — streaming, placement, version, move, keep, drop + Undo, steer, esc +
Undo, keep all; 44px acts and no sideways scroll on the phone. **Not driven against a real account**:
this checkout has no `.env.local`, so the kept row's landing in the live list and the real model's
`after` / `alternatives` are unobserved, and the client half is not yet in any shipped build. `npm run perf` not run (the rows' CSS is shared;
`perf-budget` in `npm test` passes).*

**D-192 · 2026-11-13 · The small pages say the ambition out loud: statement pages.** *(Asked by
the operator: "redesign the login page… every little page to highlight this ambition.")*

**What.** Sign-in, first run, the welcome and the paywall (web and App Store, incl. past-due) share
one layout: an always-ink stage with the mark, a statement set huge and ending on the ember full
stop — the mark's dot, now a typographic device — and a landing week; and a door in the theme's
panel. Statements: "Ambition, down to the hour." (sign-in, the site's line), "Name what you're
carrying." (first run), "Your whole life, actually moving." (welcome — now "Now, down to the
hour.", D-200), "Keep the momentum." /
"Pick up where you stopped." (paywall). The error screen's title takes the full stop. Every
handler, door order (Apple first, App Store 4.8) and test hook is unchanged; sign-in gains the
Terms / Privacy line.

**Anchor.** Visual; closes no ledger row. Strains P9 (quiet by default) at the landing week — held
the D-187 way: it plays once, on arrival, transform/opacity only, and stops for reduced motion.
The door never animates its opacity.

*Status: built 2026-11-13 on `claude/statement-pages`.*

**D-191 · 2026-11-13 · The mark is "Statement": an N with an ember full stop.** *(Chosen by the
operator from four directions — Statement, Blocks, Now-line, Week — drawn in the "Nuvo Marks"
artifact.)*

**Why.** The icon was a Fraunces N on a mulberry-to-ember gradient: the two things D-189 retired.
The app had three marks at once (that icon, a flattened copy on the login, a placeholder square in
the sidebar).

**What.** A geometric N with an ember full stop on flat mulberry — every hero in the app ends on a
full stop, and the dot is the signal colour, *now*. One component (`NuvoMark`) for the sidebar,
login, first run, orientation, Settings → About and the cold-start loading screen; masters
`app-icon.svg` / `app-icon-ios.svg` / `public/favicon.svg` (a heavier small optical size). The icon
pipeline now rasterizes with the Tauri CLI instead of cairosvg (no system Cairo), the maskable icon
is the full-bleed master, and a new `scripts/gen-splash.sh` regenerates the iOS launch screens on
the new ground. Manifest and browser-chrome colours follow the D-190 panel.

**Rejected:** *Blocks* (the most ownable, but busier at 16px), *Now-line* (on ink, the least
mulberry), *Week* (reads as a chart small).

**Open.** The App Store listing's icon is uploaded by hand in App Store Connect. The marketing
site's nav still sets "Nuvo" as a wordmark without the mark, and its social image is unchanged.

*Status: built 2026-11-13 on `claude/statement-mark`.*

**D-190 · 2026-11-12 · The kit: every page is built from one set of parts.** *(Follows D-189.
Decided by the operator after the reskin: "When I said full redesign, I meant every single
element… every layout every page every popover.")*

**Why.** D-189 changed the colours and type over the same 181 components — 631 hand-rolled
buttons, seven radii, 867 inline styles — so the app still felt the same. A full redesign that
holds has to replace the parts, not repaint them, and it has to be impossible to drift back.

**What.** `src/components/kit/` (controls, fields, choices, marks, structure, popover / menu /
picker / select, date grid, dialog) drawn by `styles/kit.css` on new kit tokens (four radii, five
heights, surfaces by role, alpha hairlines, three shadows). `?kit` shows every part in every
state in both themes. The rest of the redesign (the frame, the six popover kinds, the six page
layouts, the phone) is built on these parts, in that order; the spec is the "Nuvo Instrument"
artifact.

**Anchor.** Visual; closes no ledger row. Strains nothing beyond D-189's P14 rewrite. Four
no's: no pool, no user-facing name, nothing data-dependent, nothing account-specific.

*Status: kit built 2026-11-12 on `claude/instrument-design-language`. **The frame** followed the same day: the sidebar replaces the Spine (incl. the week's projects on every page), the work sits in one inset panel on a darker ground, and the Schedule and every floor wear one PageBar (the Schedule's ⋯ is a kit Menu). Verified at `?rail=frame` in Light and Dark, expanded and railed; not yet against live data. Verified:
typecheck, build, `tests/kit.test.tsx` (placement, month grid, keycaps, keyboard, menu dismissal,
CSS guards), `?kit` at 1440 and 375 in Light and Dark, the live menu (↑/↓, Esc returns focus),
the dialog (scrim, focus).*

*Then every layout, page and popover (2026-11-13, overnight, eight parallel groups merged onto
the branch): Planner (Schedule grid, rail and the one TaskRow, both decks), List and Board
(Table, Groom, Shipped, Domains), Document and Dialog (the record with a property panel,
Settings, the chat), Flow (Plan the week, rituals, onboarding, login), the six popover kinds and
capture, and the phone. Calls made on the way: `--signal` marks only *now* (overdue, at-risk and
late read `--danger` / `--warn`); board heroes state a fact ("N to shape", "N shipped"); the
all-day row keeps its name *anytime* (P11); phone Calendar rows can tick a task; the phone's top
bar carries each tab's name as its hero. Verified: typecheck, build, the suite (bar the 18 known),
every harness in Light and Dark at desktop and 375. Not verified: live data, `npm run perf`, e2e.*

**D-189 · 2026-11-12 · Instrument replaces Warm Paper. One material, Light and Dark, Inter,
a bold hero, fewer words, faster motion.** *(Decided by the operator after the D-186 site: "the
perfectionism of Linear app, but with our ambitious boldness"; voice chosen from a mockup:
Engineered, i.e. the hero in Inter, not Fraunces.)*

**Why.** The app read as generic: warm cream paper with a serif hero is a stock look, and five
materials × 27 schemes meant Nuvo had no single face. The site now sells ambition (D-186); the
app has to look like a precise tool, not a calm notebook.

**What.** The old Flat material (already the Linear-register one) is promoted to the base and
re-tokened; everything else goes. `src/skins/*`, `useSkin`, the material and scheme pickers,
Terminal's status bar, the hand-drawn icon set (Lucide only), Fraunces in the app, the atmosphere
gradient, every backdrop blur, and italics (only Inter's upright axis ships). Tokens:
`index.css` (Light/Dark); chrome and motion: `styles/instrument.css`. Accent = saturated mulberry
(intent, landed); `--signal` = ember, now only. Motion: 110/180/260/380ms ladder, quint-out for
arrivals, a settle spring for moments, a ~9% land spring for what you did; popovers scale from
their origin; hover instant-in / fade-out; a pointer press on every control. ~25 explanatory
lines cut from floors, decks, the rail and Settings (subtitles, keyboard-hint rows, long empty
states); the Table's create key moved onto the "+ new" button as a keycap.

**Anchor.** Visual; closes no ledger row. **Strains P14**, which is rewritten to Instrument.
**Strains P9** (quiet by default) at the springs, held the D-187 way: motion only on the user's
own act. Four no's: no pool; one internal name (glossary); degrades on an empty account; nothing
account-specific. Device-local skin choices simply stop applying; nobody loses data.

**Rejected on the way:** keeping a theme picker "for fun" (no single face); keeping Fraunces as
the hero (offered as the Editorial voice, not chosen); glass on floating surfaces (a blur per
popover is the perf law's multiplier, and it reads as web).

**Open.** The marketing site is still Warm Paper turned up; app and site now look like two
brands until it follows. The deeper label cuts (the Groom readiness strip vs its legend, the
Spine's second line, the ShippedStrip pills) are structural and wait for a decision.

*Status: built 2026-11-12 on branch `claude/instrument-design-language`, not merged. Verified:
typecheck, build, the suite (bar 18 maintenance/CI-guard failures that fail on master too), the
`?rail` `?build` `?year` `?weekcrown` `?sheets` harnesses in Light and Dark at 1440 and 375. Not
verified: the live Schedule with real data (no Supabase env in this checkout), `npm run perf`.*

**D-188 · 2026-11-12 · An empty slot does not stand in the Today list.** *(Amends D-178 part 2.)*
D-178 listed a slot with nothing in it ("held time with nothing in it is a fact the list should be
able to say"). In the running app it was a permanent row: *Leadership strategy · open · 1h*, alone
under **On the clock** — a label that claims *commitments with a time* — on a day it held nothing.
It offered no act the calendar beside it didn't, and there was nothing to do to make it go away
short of deleting the block. A list that answers "what's on today" was carrying time rather than
work, and the *same* mark on the same day on the calendar was already saying it.

→ `clockEntries` (the one read both shells draw) leaves out a slot that holds no open work and has
none done today. A slot with open work still heads its tasks; a slot whose work is all done still
reads **all done** (a fact about what landed). The "On the clock" section no longer opens over
nothing. The phone follows, because it is the same read — its Calendar tab is one tap from the
block, and a Tasks list that claims open time is the same distraction there.

**Anchor.** Closes no new ledger row; it **walks back** a claim D-178 made under **D2** (*what's
already decided so I don't have to re-decide it?*) — the answer to D2 is a slot's *tasks*, which
the list still keeps whole; the empty block was never what answered it. Relieves the **P8** strain
D-178 named (a slot header is a second kind of line in a list asking one question). Four no's: no
pool, no name; it only removes a row, so an empty account is unchanged (P7); and the objection
that this is one operator's irritation (P16) is answered by the reasoning above, which doesn't
depend on whose account it is — an empty block has no act on this surface for *anyone*.

**Not done.** Offering an empty slot as somewhere to drop or capture a task from the rail — the
calendar and the task sheet's *Put in a slot* (D-172) are already those paths.

*Status: built — `lib/slotRuns.ts`; `tests/slot-runs.test.ts` updated (an empty slot is absent; a
slot with any open work is not). Rail and phone both read it. D-178's "empty slot is listed" line
above is superseded by this entry.*

**D-185 · 2026-11-09 · App Store data is trusted only when Apple signed it, and a sandbox
purchase is entitled only until its verified period end.** *(Extends D-118; mechanism in
[`billing-setup.md`](../billing-setup.md) — "The `apple-iap` confirm", "Sandbox entitlement",
"Known limits", "The `apple-webhook`". QA2's notes: `/workspace/qa/nuvo136.md`.)*
QA2 found that the Supabase `apple-webhook` base64-decoded notifications with no signature
check: with the URL, anyone could renew any known lineage until 2100. And `apple-iap`
trusted the client's ids (#129). In order:
**Interim step.** Prod Supabase `apple-webhook` has been **fail-closed** since
`APPLE_NOTIFICATION_SECRET` was set at **10:38 AM PT, 2026-11-09**. A request without the
secret gets 401. The secret stays as an extra layer, checked first, on top of the
verification below.
**JWS verification.** `apple-iap` (#136) and `apple-webhook` (this PR, on Supabase and the
Worker) verify every App Store JWS against Apple Root CA - G3 (`_shared/appleJws.ts`). The
cert extensions are parsed, the marker OIDs are matched as extnIDs, and basicConstraints is
checked: a CA intermediate and a non-CA leaf. Plan, expiry, product, environment and lineage
come from the signed payload only. Both webhooks run one decision,
`decideAppleNotification`. A confirm on an account paying on Stripe is refused 409
`active_on_other_rail`. It never flips the rail.
**Tech Lead rulings.** **(b)** A row with `plan_source = 'apple'` and
`apple_environment = 'sandbox'` is entitled only while `current_period_end > now()`, and for
an Apple row that column comes only from Apple-verified data. This is enforced in `isEntitled`
(SPA + Worker) and `public.entitled` (migration 93). **Production rows, and rows with no
recorded environment, are not held to the period end yet**: notifications don't reliably
reach us, and a real payer must never be cut off by a renewal we didn't hear about.
**(a)** No sandbox allowlist. Sandbox is accepted for any account, because App Review and
TestFlight buy with sandbox receipts against prod. (b) is what stops that from becoming a free
permanent plan.
**Known limits, documented, not fixed.** **S3:** a tokenless (iOS 1.1) lineage goes to whoever
confirms it first. **S6:** Family Sharing members get 403 on restore, because the
`appAccountToken` is the purchaser's.
**Consequence:** a TestFlight tester's sandbox purchase lapses at its period end. A
production subscriber whose renewal we never hear about keeps access, which is the open risk,
and it is the payer's side of it. *Revisit (b) for production* once App Store Server
Notifications are verified as reaching prod reliably.

*Status: built on branches `security/apple-iap-verify-jws` (#136) and
`security/apple-webhook-verify-jws`, not merged, not deployed. Migrations 92 and 93 have not
been applied. typecheck, vitest, `check:worker`, `deno check` and `cf:preview:dry-run` pass.
**Not run:** a live sandbox purchase end to end, or a real Apple-signed leaf (only the real G3
root and WWDR G6 were parsed).*

**D-186 · 2026-11-13 · The site stops selling calm and sells ambition. Nuvo is task
management for ambitious people — unashamed about Initiatives, Projects and Tasks — and the
page is rebuilt around that, with scroll-driven motion.** *(Supersedes the hero and order of
D-094; amends [`brandscript.md`](./brandscript.md) §1, §8 and §10. Decided by the operator.)*

**Why.** The previous page sold *certainty* to someone overwhelmed ("Your life won't get
simpler. Your week can."). It was honest and aimed at the wrong emotion. The person who pays
for this is not looking for calm; they're running big things and want them finished, and they
are tired of tools that are embarrassed by the word *project*. So the page leads with the
hierarchy instead of apologising for it: **Ambition, down to the hour.**

**What the page now argues, in order:** the hero (an initiative's outcome carried to a block on
the Schedule) → who it's for ("more ambition than hours") → the system (one initiative →
projects → tasks → a time, pinned and scrubbed) → *unashamedly* all three altitudes → capture →
**Plan the week** (pull · place · walk · commit, as shipped in D-183) → **the day** (morning
brief, the next block, Ask Nuvo re-fitting an afternoon with an undo, the evening close) → the
arithmetic ("Ambition without arithmetic is a wish list") and the Friday read → the stance →
price → "Go build the thing."

**What did NOT change.** The honesty: Commitment over 100% is still shown, and it still lets
you carry the week. The agreement plan (you stay in charge, no streaks, single-player). The
banned words: ambitious is not *hustle* — nothing says crush, 10x, grind, supercharge or
AI-powered. "Planning partner" is a descriptor in copy, not a product name (the assistant is
still "Ask Nuvo"), so the glossary does not change.

**Rejected on the way:** keeping "steward" as the aspirational identity on the site. It stays
true of how the product behaves (it reports, never nags), but as a *promise* it spoke to the
burdened reader, not the ambitious one.

**Consequence:** every scene is a faithful recreation of a shipped surface with example data in
the domain kinds (P16); the mid-week repair dial (trial, D-180/181) is deliberately *not*
claimed. Motion is GSAP + ScrollTrigger + Lenis, lazy-loaded after first paint; the prerendered
HTML holds every scene's final state, so no-JS readers (Google's OAuth review) and
reduced-motion users get the whole page.

*Status: built in `marketing/` (`Home.tsx`, `home/`, `home.css`). Typecheck + build +
prerender green; driven in the marketing dev server at 1440px and 375px, no horizontal
overflow, no console errors. **Not run:** a real iPhone (pinned scenes under iOS Safari's
toolbar resize).*

**D-187 · 2026-11-13 · Ambition becomes an axis of the design language: Momentum. What you
do lands, progress advances with its pace drawn beside it, the week locks in when you commit
it, and the hero says its name with weight — in every material, in its own idiom.**
*(Follows D-186; the grammar is [`design-language.md`](../design-language.md) § Momentum.
Decided by the operator: "Ambition should inform the design language… It is the blood
pulsing through the veins.")*

**Why.** D-186 moved the site from *calm* to *ambition*. The app it sells still only knew how
to be calm: a ticked task faded out in 270ms, the week's projects were 5px dots on the rail and
a different 40px bar on the phone, committing a week ended on a sentence, and every hero was
Fraunces 500 at 22px. Ambition was in the copy and nowhere in the grammar.

**What it is.** A named motion vocabulary — **Press · Land · Let go · Advance · Commit ·
Arrive · Now** — each with its token, its meaning and where it is forbidden; a hero step
(`text-display` 28/25px at `--hero-weight`); one progress drawing on both shells
(`PaceTrack`: a track of pieces with a **pace tick** where the project's span stands today);
and one commit moment on both shells (`WeekSetMoment`). Applied to: the task tick (TaskRow —
the box stamps, the strike draws, then the row lets go), the week crown (`WeekPanel` +
`MobileWeekCrown` over `useWeekCrown`, which now carries `elapsed`), the Schedule (a dropped
block lands; the now-line gets a static wake, desktop and the phone's Day canvas), Plan the
week's close (`PlanRail` + `MobilePlanWeek`), and every `text-display masthead` hero.

**Every material speaks it.** The vocabulary is roles; each skin restates every role token in
its own `MOMENTUM` block (`tests/momentum.test.tsx` fails otherwise): Paper settles on a
spring, Flat snaps, Blueprint drafts at plotter speed, Terminal fills cell by cell with the
pace tick as its cursor, and E-ink does not move at all — it carries ambition as size (a 26px
hero) and contrast (an ink track). Durations derive from each material's own ladder, so
D-096 holds by construction.

**Anchor.** Ledger: **Q1** (*is this project on pace, or quietly dying?*) was ✅ at On Deck;
the pace tick now answers it where the week is read, on both shells, without a word. **W6**
(*did anything move this week?*) gains a picture of motion at the moment it happens. No
re-score. **Strains P9** (*quiet by default — violated when something animates for
engagement*) and is held to it the D-093 way: every motion is the synchronous consequence of
the user's own act, plays once, has no glow-burst or count-up, never plays on load, a
refetch, or a write the assistant made, and the now-line's wake is static. **Strains P4** at
the pace tick — "behind" becomes *visible* — and is held to it by drawing a position, never a
verdict word or a red; the deck card's ban on printing the pace read stands. **Strains P14**
(Warm Paper): it amends the grammar, deliberately, and keeps the atmosphere, dissolve-don't-
frame and focus-lifts untouched. The four no's: no pool; no new user-facing name (no glossary
change — "pace" and "landed" already exist); it degrades on an empty account (no project, no
track; no span, no tick — P7); nothing in it is about one account (P16). N-04 (streaks,
scores) is untouched and cited in the doc as the line.

**Also changed, because the grammar required it.** The phone crown's "no time yet" light was
`--signal` and is now `--warn`, as on the rail — signal is spent on *now*. The rail's
`ProgressRing` lost a raw `#fff`. The slate pips were two copies (rail + phone) and are one.
TaskRow's completion now waits `--d-task-complete` (440ms on Paper, ~2ms on E-ink), not a
fixed 270ms.

**Rejected on the way:** a pulsing / breathing now-line (ambient motion for attention — P9);
colouring a behind track (P4); a celebration on ship or on a full week (D-092/D-093 already
drew that line); animating progress on mount so the crown "feels alive" (data arriving is not
progress); a new momentum *colour* (every role resolves to an existing per-scheme token, so no
scheme can fall back to Paper's value).

*Status: built on local branch `claude/ambition-design-language`, not pushed, not merged.
typecheck clean · `npm test` green (209 files, 2769 tests, incl. the new
`tests/momentum.test.tsx`) · `npm run build` green · `npm run e2e` desktop-chromium 8/8.
WebKit cannot launch in this container (missing system libraries), so the iPhone specs ran
on Chromium emulating an iPhone 13: 6 of 7 — the failure ("no tap flash…" reads a `button`
before the harness has mounted) fails the same way on the unmodified tree. Driven in the fixture harnesses, not a
live account (no dev login in the cloud session): `?weekcrown` (a real tick in the rail crown
→ land, let go, the project's track advances; frames captured), `?rail` (land + let go),
`?planweek` (the commit, phone + rail frames, with Replay), `?gather` (the now-line wake at a
fixed 10:20; a pointer drop from the fake rail), `?build` (heroes), `?horizon` (phone). Every
changed surface screenshotted before/after in 11 skin × scheme × mode combinations (all five
materials, light and dark where the material has both) at desktop and 375; contrast of the
new colour roles measured in all 42 combinations. **Not run:** `npm run perf` (no visible
Chrome in this session; `perf-budget` in `npm test` passes), a real iPhone, WKWebView (the
desktop app — `linear()` easing needs Safari 17.2+; older WebKit falls back to the cubic in
`--ease-land`), and the deck drops (On Deck / initiative cards don't land yet).*

**D-184 · 2026-11-09 · Microsoft 365 is removed as a calendar provider; its data stays.**
ⓟ: *"were skipping azure let's just remove m365"*. The Azure app was the one secret the
Cloudflare flip would have had to carry for a provider with zero connected accounts in prod.
Nothing offers to connect or reconnect M365 any more (Settings, the reconnect banner,
marketing, the agent prompt). Missing `MS_CLIENT_ID` / `MS_CLIENT_SECRET` now means *feature
off*: `m365-oauth` answers 503 `m365_disabled` (Worker and edge), and `m365-sync`, the
dispatcher, the queue and the manual refresh skip m365 accounts without touching or logging
them. Kept on purpose: the `m365` provider enum, existing `calendar_accounts` /
`external_events` rows and how they render (a leftover account can still be disconnected),
the Graph code, the old migrations and the edge-function folders, so this reverses by setting
the two secrets and restoring the buttons. *Status: standing.*

**D-183 · 2026-11-09 · Plan the week walks its draft one block at a time, over a faded
calendar.** *(Extends D-180; spec [`plan-the-week-v2.md`](../plan-the-week-v2.md) §4, "The walk".)*
ⓟ, driving a real week: on a full calendar he couldn't tell where a suggestion landed or what was
new, and "Admin batch" never said which tasks it held. He asked to go through one grouping at a
time, and to accept each or drag it to another open slot. So, three changes on the same overlay.
**(1)** While planning, every event that is already on the calendar fades to 28% opacity
(`data-plan-dim` on the pane), and hovering one brings it back. Only the draft reads at full
strength, which is the old walk's "set aside" view on the real grid. **(2)** A group shows its
tasks, both on the calendar block and in the rail. **(3)** The rail opens on the earliest block.
The calendar scrolls to it and that block lifts, while the others go quieter. The rail lists its
tasks with their minutes and offers **Looks good ↵** (holds the block and moves to the next) or
**Later J**. It also shows the block's other open times, numbered on the grid. Dragging the block
anywhere holds it there. A row of pips, one per block in time order, shows what's accepted and
jumps to any block. The whole-week view still exists: Esc leaves the walk.
**Consequence:** accepting a block **holds** it, so a later reflow won't move it. This reuses
an existing state and adds no new one. **Not changed:** what is grouped, or how (that stays
`batch.ts`). The phone has no draft mode yet (D-181), so this change is desktop only.

*Status: built for the trial. typecheck clean, vitest green, including the new
`tests/plan-walk.test.tsx`. The calendar half (fade, task lists, quiet vs current) was checked in
a browser on the `?gather` fixtures with a stand-in overlay. **Not driven** against a live
account: the cloud session has no dev login, so the rail was exercised through the test, not the
running app. **Not run:** `npm run perf`. The fade is opacity only, with no blur or filter.*

*Fix, same day (ⓟ: "look how it's suggesting a time that's already taken"):* the draft put a
project sitting on Tue 2pm, on top of a project slot that was already there. The composer only
counted events and timed tasks as busy, never **slots**. Slot children carry `start_time: null`,
so a sitting's hour looked free. `slotsAsBusy` (`lib/compose.ts`) now feeds every slot on the week
into the draft, its alternatives and **Find time**. That includes standing slots: work that
belongs in one is routed in first, and nothing else lands on top. Mid-week repair already did
this. Guarded in `tests/plan-v2.test.ts`.

*Follow-up, same day (ⓟ: "allow me to change the slot time … I can imagine showing all the
different slots available so we can quickly put it in and automatically fit"):* three acts on the
walk. **(1) How long.** Length chips on the block under review (15m to 2h). Picking one sends the
block back to the engine at that length, with the rest of the draft frozen in place
(`setBlockLength`). Your estimate beats the sum of its tasks. Dragging a draft block's edge on the
calendar does the same and keeps it where it is. **(2) Open time.** While a block is selected (or
being placed), every open gap on the week is shaded in `--slot`, labelled with its length, and
numbered when it holds one of Nuvo's picks. Gaps come from the one busy rule (`toBusyBlocks` →
`readDay`) over events, slots, kept-clear time and the rest of the draft (`openGaps`). Clicking a gap
puts the block there: at Nuvo's pick inside it if it has one, otherwise at the gap's start. A gap
shorter than the block **cuts the block to fit** (`placeInGap`). **(3) A block that didn't fit** gets
**Pick a time**, which opens the same gaps, and **Shorten to <the longest gap>**, both beside
Split and Skip. The numbered alternative outlines are no longer drawn: the gaps say the same and more.
**Also fixed:** the overlay was handed up to Planner as state and rebuilt on every render, a loop
that kept the Schedule reconciling the draft for as long as the plan was open. The overlay now
changes only when what it draws changes. Guarded in `tests/plan-walk.test.tsx`.


**D-182 · 2026-11-07 · The browser's defaults are switched off at the system level, by input
capability, in one file.** *(Spec: [`native-feel/`](../native-feel/00-summary.md).)*
Nuvo already looked native and mostly behaved native. What read as "website" was the browser's
own defaults leaking through: the hand cursor on every button, the iOS tap flash and copy
callout, WebKit's Reload/Inspect menu on right-click, hover stuck after a tap, slow unstyled
tooltips. These are fixed **once**, in `src/styles/native.css` plus `lib/nativeFeel.ts`, keyed on
`(hover)`/`(pointer)` media rather than the user agent or the width. The defaults sit at zero
specificity (`:where`), so a component's own choice always wins. **Consequences:** a new
hand-written `:hover` must sit inside `@media (hover: hover)` (`tests/native-feel.test.ts`
fails otherwise). Content that should stay selectable or keep the browser menu inside chrome
says so with `data-selectable`. A new menu uses `useMenuFocus` and carries
`data-nested-surface`. A new pointer drag arms `armDragCancel`. Haptics go through
`lib/haptics.haptic()`, which is honestly a no-op on iOS until a native bridge exists.
**Not done, on purpose:** anything that changes what an act does or how it is reached. That
covers menus acting on a selection, long-press → context menu, undo for hard deletes, and sheet
detents. They are listed for a decision in `native-feel/04-out-of-scope.md`.

*Status: built. typecheck + build green; vitest green apart from the known `guard-public-ci`
case-insensitive-filesystem failure; 23 Playwright specs green (`npm run e2e`: desktop Chromium,
desktop WebKit, iPhone 13). Driven in the dev app at 1440 and 375. **Not run:** `npm run perf`
(the rig aborted because the dev backend was 503-ing and the account looked unloaded), and a
real iPhone (see `native-feel/05-verification.md`).*

*Follow-up, same day (ⓟ: "Yes, add drag undo"):* project and initiative deck drops (move, edge
resize, back to the pool) are now one **silent** ⌘Z / ⇧⌘Z entry each, through
`lib/deckUndo.writeWithUndo`, which is the same tier a calendar drag uses. Undo restores only the
fields the drop wrote, and for a project the *stored* status, never the derived `complete`. The
deck's "off the deck" drop already went through `useDeferProject`, which records its own undo, and
the week board's drops go through task mutations that already did. This changes what ⌘Z does
after a drag, which is why it waited for a yes (`native-feel/04-out-of-scope.md` #6).

**D-181 · 2026-11-06 · The rest of Plan the week v2 is built for a trial — memory, keep-clear, day
acts, split, and the planner staying with the week.** *(Extends D-180; spec
[`plan-the-week-v2.md`](../plan-the-week-v2.md) §4–§8.)*

ⓟ: *"can we build the whole thing — I want to try it out."*

- **Memory** (`lib/planMemory.ts`): moves, clears, splits, removals and holds are recorded; a
  proposal needs evidence in three of the last four weeks and shows it as pips; Keep becomes a rule
  (kept-clear hours, a day's early end, a run cap) the composer reads as immovable time; Forget
  silences it for eight weeks. **Trial storage is this device's localStorage** — the `plan_signals`
  table waits until the trial shows the proposals are worth keeping. A fresh install proposes nothing
  for three weeks, by design (P16).
- **Keep clear** is a drag across empty time while planning (CalendarPane routes `select` to the
  plan), then *this day* or *every working day*. A planning rule, **not** a calendar event yet — the
  spec's "private event" is deferred until the trial says the rule is right.
- **Day acts** set the day's context (light / off) or clear its afternoon, draft-only until Commit.
  **Split** cuts a run or sitting at its middle task.
- **Repairs** (`hooks/useWeekRepair.ts`): a block a timed, busy, not-declined meeting landed on, or a
  one-off block that was missed, gets the composer's options with every other block held still;
  repeating occurrences are never re-placed (D-009). Desktop: `RepairBar` over the Schedule with the
  focused target as a ghost. Phone: `MobileRepairCard` above the Calendar. Writes are the app's own
  (`block`, `updateSlot`).
- **The dial** (`lib/planDial.ts`) — Ask · Suggest (default) · Handle. **Handle is built on trial
  only; Q-14 is not decided** — it applies each break once and keeps an Undo per move.

Strains **N-01** under Handle (that is Q-14's question, not this entry's answer) and **P9** if repairs
ever speak about a week that didn't break — they don't: only a landed meeting or a passed block
triggers one.

*Status: built, uncommitted. Typecheck, full suite (the one pre-existing `guard-public-ci`
case-sensitivity failure), build. Driven on the dev demo account at 1440 and 375: keep-clear by
drag, Every day, Day off, split + undo, the dial in the rail, the phone shell renders clean.
Repairs and proposals are covered by tests (`tests/week-repair.test.tsx`, `tests/plan-v2.test.ts`),
**not driven live** — the demo week has nothing broken and three weeks of evidence can't be driven.
Commit, the real account and `npm run perf` (no Chrome here) were not run.*

---

**D-180 · 2026-11-06 · Plan the week is a draft drawn on the real Schedule, any day — and the
first slice is built for a trial.** *(Spec: [`plan-the-week-v2.md`](../plan-the-week-v2.md).)*

Origin ⓟ: trust broke when the groupings weren't good and the plan didn't seem to know the week;
the plan ran once on Sunday and was never seen again; and *"we've recreated the calendar view … there
are slight inconsistencies, and it doesn't perform the same."*

- **An overlay, not a second grid.** The draft is one more event source on `CalendarPane`
  (`plan` prop, `components/plan/planOverlay.ts`), drawn by the same `eventContent`, reconciled in the
  same batched sync. `PlanRail` replaces `LeftRail` while you plan. The desktop no longer mounts
  `SundayRitual` for `flow: "sunday"`; it stays reachable as `"sunday-walk"` (*Old walk*) for the
  trial. The phone's `MobilePlanWeek` is unchanged.
- **Any day.** The kernel's week is the default; *This week · Next week* names the other, and a week
  with under an hour left hands over to the next by itself once.
- **Moves are local.** Moving a block soft-freezes every other block where it stands; only blocks
  the move lands on go back to the composer (`moveLocally`). Driven: before this, one move
  reshuffled the whole demo week.
- **Alternatives are the composer asked again** (`alternativesFor` in `lib/compose.ts`) — never a
  second placement rule.
- **Runs are cut by kind of action** (`lib/actionKind.ts`), domain only as the fallback; the AI
  theming is not run on arrival in plan mode.

Ledger: **W2**, **D2**. Strains **P3/N-01** only as far as any draft — nothing is written before
Commit; Q-14 (the dial's top) is untouched. New names: *Held*, *To settle* (glossary).

*Status: built, uncommitted — typecheck, full suite (one pre-existing case-sensitivity failure in
`guard-public-ci`), build; driven on the dev demo account at 1440: open, next-week handover, select,
alternatives, move, drag, hold, off, inbox into runs, undo, close. **Not** driven: Commit (it writes),
the real account, `npm run perf` (no Chrome on this machine). Memory and the mid-week repair are not
built.*

---

**D-179 · 2026-11-05 · The project deck can be read By domain — one lane per domain, a gap shows
as an empty socket.**

Asked from the deck itself: *"instead of me reading what domain it is, I want to visually see what
rows and what domains things are in, so I can identify gaps without thinking — I need to make sure
I'm constantly doing Frontier things, because the other things carry over and take the focus."*
The deck packed every project into one field, so whether a domain had anything in a week was a
fact you assembled by reading eyebrows down four columns. The coverage strip already held the
answer, but as a second band you had to read *against* the cards — two reads for one question.

→ **A "By domain" toggle in the deck's toolbar** (`useDeckByDomain`, persisted like the other
planner prefs). On, the deck splits into **one lane per domain**, in the domains' own order — never
re-sorted by load, so a given domain's row is always in the same place and is found without
reading. Each lane runs the deck's own packing (most-ready first) inside itself. A week a domain has
nothing in shows a **socket**: a card-sized soft hollow in that lane's first row, so the gap reads as
a missing card before a word is read. The lane × week cell is the create control for *that domain
in that week* (the inline composer opens pre-bound, the recovery the coverage cell already offered);
a project dragged in from the rail lights its own lane in the week under the pointer, so the landing
is shown before the drop. The lane's name sits in the left gutter, which is blank in the packed deck.

**Anchor.** Closes **W5** (*which domain am I starving?*) at the project altitude, where it is
asked about the coming weeks rather than the past one. Strains **P8**, and that is why the lanes
**replace** the coverage strip rather than sit under it: in lane mode they *are* the coverage read,
with the count in words once ("3 of 4 domains with a project"). The cards stop naming their domain,
because the lane draws it (D-122: a surface that draws a fact doesn't also write it). **P10/P11:** no
new noun. It is a way of reading the deck, and the off state goes unnamed because every candidate
("All", "Mixed") collides with an existing name. The four no's: no pool; no overlapping name; it
degrades on an account with one domain to a single lane, the packed deck with a label (P7);
nothing in it is about one account's domains (P16). The Domains filter decides which **empty**
domains get a row. A hidden domain still gets one while it has a project placed, because hiding
quiets a domain and never hides work. Projects whose domain no longer resolves get a "No area" lane.

**Not done, on purpose.** Dropping a card into *another* lane does **not** re-home the project:
domain is a record-level change with consequences (D-088), and a drag that silently changes it is
the wrong place for that act. The bar slides only in time, inside its own lane. **The phone** pages one week at a time (`MobileDeck`). Its equivalent would group a week
page's cards by domain, with an empty domain as a socket, which needs its own pass.

*Status: built — `ondeck/OnDeckPlanner.tsx` (lanes, sockets, landing), `ondeck/CoverageControls.tsx`
(the toggle, the lane-mode read), `hooks/usePlannerPrefs.ts` (`useDeckByDomain`), `.lane-*` in
`index.css`. Both layouts resolve to the same total width, so the toggle can't push the horizon off
the pane (it did, by 6px, at 1680 before the week minimum absorbed the wider gutter). One frosted
gutter column for the whole deck, not one per lane (perf rule 2). Driven in the dev app on a test
account: toggle on/off and persistence, hover bloom, the composer from a socket (closed without
writing), the sticky gutter over a horizontal scroll, the Domains popover note, the phone at 375
(unaffected). **Not run:** the drag-landing highlight with a real pointer (synthetic events don't
arm the deck's drag), and `npm run perf`. Chrome isn't installed on this machine;
`perf-budget` in `npm test` passes. `guard-public-ci` fails on a clean tree (case-insensitive
filesystem), as noted in D-178.*

*Amended 2026-11-05: **the initiative deck reads By domain too**. It is the same surface at
quarters, so it gets the same toggle (remembered per deck). It is a kanban, not a Gantt, so each
lane is a row of quarter cells, and each cell stacks that domain's bets, most urgent first.
An empty cell is a socket with one card's height, so it doesn't stretch beside a stack of three.
Both decks read By domain through **one set of parts**, `ondeck/DomainLanes.tsx`: `domainLanes`
decides which domains get a lane, plus the label, the cell + socket and the gutter frost. Each deck
keeps only its own geometry. Never re-decide either in a deck: the coverage strip drifted the first
time it was copied between them. A bet dragged over a quarter lights its own lane there; dragging
never re-homes it. The toolbar's read names the deck's noun ("2 of 4 domains with an
initiative"). Driven on a test account: toggle, persistence independent of the project deck, a
card click doesn't start a create, a socket opens a domain-bound composer (closed without
writing), the project deck unchanged after the extraction, no horizontal overflow at 1680, and the
phone at 375 (unaffected).*

---

**D-210 · 2026-11-14 · Search comes back to the desktop as its own door — `/` — and both shells
rank through one read.**
*(Asked by the operator: "global search that's beautiful, on brand, using / … make it
intelligent.")* D-149 took search out of ⌘K because one line can't both *add what I typed* and
*find what I typed*; N-19 said a desktop search would return only as its own door with its own key.
This is that door. The phone kept its Search sheet, ranking inline.

→ **`/` opens it** from anywhere a typed character isn't spent (the same guard as `?`, `P`, `I`),
and the Spine carries a **Search** row above Settings, so it's never keyboard-only. The frame is
the Command popover (the kit's scrim, a 600px card whose line is the head) with kit `Row`s; it
grows with its answer and shows nothing but the line when there's nothing to say. ↑↓ move, ↵
opens, Esc clears then leaves (D-051). The active row carries its ↵ keycap — no hint row.

→ **One read, two layouts.** `lib/search.ts` decides what a result is and in what order;
`useSearch` adds the date, the recents and the calendar's async half (`useEventSearch`,
unchanged). The desktop door (`search/SearchDoor`) and the phone sheet (`MobileSearch`) only draw
it — the phone's inline ranking is gone. Never rank in a surface.

→ **What "intelligent" means here, and only this:**
- *Words in any order, at the start of words; initials on an item's own name* ("sce"). A word must
  land or it's no match. Notes and a task's project name can carry words the title lacks, at a
  discount.
- *Live work first.* A task due today or overdue, this week, freshly captured, a project in
  flight — those outrank the same words in the archive. Done and shipped are still found (D7:
  "did I actually finish that?") but sink below live work, including live work found only through
  its project.
- *A date is a place.* When the whole query is a day ("friday", "dec 3", "tomorrow"), the first
  row takes you there — read by `parseCapture`, so a date means the same in search as in ⌘K.
- *Where you went last.* The empty search lists the last few things opened from it, per device
  (localStorage — a convenience, never state). Deliberately not a dashboard of the week: the slate
  has one home (`useWeekCrown`).
- Sections are ordered by their best hit, so ↵ on the first row is the best answer of any kind.

→ **Every open replaces the search's history entry**, so Back from what you opened returns to
where you were, not to the search.

Ledger: no row asks *"where did I put that?"* outright; it is the recall half of **D6** / **A1** —
capture promises "nothing lost", and something you can't find again is lost in practice. Not
re-scored: neither row's answer changed, and adding a row is the operator's call. Strains **P11**
slightly — "Search" is a new name on the desktop, though not a new one in the product (the phone
has said it since D-086). Adds no pool, needs no clean data (an untitled task is found by its
project), and holds in a stranger's account — nothing in it knows the builder's domains.

*Status: built. Ranking pinned in `tests/search.test.ts` (18). Driven at `?search`
(`search/SearchHarness`, both shells over one stranger's fixtures): typing, ↑↓/↵, Esc twice,
recents, a date, an acronym, dark mode, and the phone at 375 (48px rows, no overflow). The Spine
row checked at `?rail=frame`. **Not yet driven in the signed-in app** — the only dev server
reachable from this session had no env — so the `/` key in `AppShell`, the `search` overlay in
`Planner`, and each target's navigation (`DesktopSearch`) are typechecked but unwalked.*

---

**D-211 · 2026-11-14 · Phone search docks its field at the bottom, and a screen-sized sheet is laid out
inside the visible viewport.**
*(Reported by the operator: phone search was "bunched up all the way to the top where I can't even
see the search bar" — and the suggestion to try the iOS bottom-search pattern.)* Search was the only
phone sheet that is both `tall` (92dvh, fixed) and raises the keyboard. `Sheet` handled the keyboard
by padding the panel up from the bottom (`useKeyboardInset`), which only works for a panel shorter
than what the keys leave; a screen-sized one has its body eaten, and it doesn't follow iOS when it
pans the page to the focused field — so the field, at the top, scrolled out of view.

→ **The field sits at the bottom, results above it** — Safari, Maps and Mail's pattern. The field is
what's under the thumb, and the keyboard rises straight into it.
→ **`Sheet` takes `fitViewport`**: while the keyboard is up the scrim becomes the visual viewport
(`useVisibleViewport`), so the sheet's bottom edge is the keyboard's top edge and its top follows the
pan. Opt-in; sheets that hug their content keep the padding path. Never size a screen-tall sheet
that takes text by padding it.

Ledger: no row moved — this repairs how the recall half of **D6** / **A1** is reached. Strains no
principle; adds no pool, name, or clean-data dependency.

*Status: built. Pinned in `tests/sheet-fit-viewport.test.tsx` (scrim follows the strip, follows a
pan, ignores a toolbar, other sheets untouched, search's field after its results). Driven at `?search`
in Chromium at 390×844 and 320×568 with `visualViewport` faked to a 340px keyboard and to an iOS pan:
field visible and above the keys in each, no horizontal overflow. **Not driven on a real iPhone** —
Chromium has no on-screen keyboard, so the keyboard height and the pan are simulated; check on a
device before calling the iOS behaviour confirmed.*

---

**D-212 · 2026-11-14 · `/` is search's, everywhere — reserved, and nothing below it can spend it first**

D-210 put search on `/`, but bound it in the same bubbling handler as `p` / `i`, after two other
claims on the key. The task rail's filter answered `/` whenever a row had focus (and called
`preventDefault`, which the shell honoured by standing down), a drafted path under review took it
to focus its steer field, and any record or composer on top switched it off. So the same key
opened search on one screen and the rail's filter popover on the next — the operator saw
"something else popping up" and stopped trusting it.

→ **One binding, in `AppShell`, in the capture phase, with `stopImmediatePropagation`.** It
stands down for only two things: typing (then `/` is a character) and a flow (which owns the
whole screen). A record or create composer on top is lifted and pushed to history, so Back
returns to it.
→ **The rail's filter moves to `F`; a path draft's steer moves to `S`.** Both were free.
→ **`tests/search-slash.test.ts` fails on a second bare-`/` binding** anywhere in `src`, and on
the shell's listener leaving the capture phase.

Ledger: no row moved — this is D-210's door made dependable. Strains nothing; retires a habit (`/`
to filter the rail), named in the shortcuts sheet as `F`.

*Status: built. Guard test passes, and fails against the pre-fix code. Driven at `?rail` (the real
`LeftRail`): with a row selected, `/` no longer opens the filter and `F` does. **The shell's `/`
not yet driven in the signed-in app** — no dev env in this checkout — so `/` over an open record
is typechecked and test-guarded, not walked.*

---

**D-213 · 2026-11-14 · The card acts say what they do: Schedule, Add to, Keep it there, Suggest
tasks, Suggest projects, Use this outcome.**
*(Operator, looking at Get ready: "I don't know what 'hold' means. Do you mean schedule?")* A card's
"Hold 4–4:15pm" gave a task with no time that time — scheduling, by another name — while Plan the
week's "Hold Tue 2pm" pins a block so the reflow can't move it. One word, two acts (P11), and neither
reader could guess the card's from the word.

→ **Schedule <time>** on a card and on the rail's today chip; **Hold** now means only the walk's pin.
→ **Add to <place>** for an inbox capture (was a bare "→"). **Keep it there** declines a repair
(was "Leave it where it is"); **Move to <time>** stays.
→ Nuvo's drafts say **Suggest tasks** (was Draft the path / Draft steps), **Suggest projects** (was
Draft the projects) and **Use this outcome** (was Set as outcome) — the button names what you get,
not the mechanism. "Draft the path" survives only in code and docs as the feature's name.
→ Kept: Repair, Keep:, Plan the week, Not now.

Ledger: no row moved. Strains nothing; removes an overlapping name.

*Status: shipped. Tests updated to the new words; checked at `?ready` / `?kit` and on the Schedule.*

---

**D-214 · 2026-11-14 · Rollover has one definition, in the Worker — and the guard drives it.**
*(Asked by the operator, from a screenshot: "multiple 'Get ready for Sunday service' entries… I'm
pretty sure I finished this Thursday.")* On Saturday the Today list showed three open copies of a
weekly Thursday task, one marked **↻114d**. The cause was the Cloudflare flip: the Worker's
rollover was ported from the August SQL, before D-145, so it carried **every** open recurring
occurrence to today — including ones a later occurrence had already superseded. Every missed week
in the account was swept onto Today at once. `tests/rollover.test.ts` had held D-145 the whole
time, against the legacy Supabase migration that nothing runs any more — a guard on a copy.

→ `worker/src/rollover.ts` is the only rollover; the cron and the client route both call it. It is
the D-145 / D-147 rule, pinned and counted in days, and it judges a task in a passed slot by the
slot's date. `worker/src/rollover.check.ts` runs the statement against Postgres (PGlite) with the
screenshot's weekly series as a fixture, and was proven by deleting the guard: it reproduces
`↻114d` on the July 23 occurrence. Rows already moved are put back by
`scripts/repair-rollover-recurrence.ts` (dry run by default; `--apply`, or `--apply --trash`).

Closes **D4** again for repeating work. Strains no principle — it restores D-145. **P7** is the
point: the fix is at the writer, not a read-time filter that hides duplicates, so a stranger's
account never shows a pile that the data shouldn't contain. Same lesson as the planning kernel:
a rule that exists in two runtimes drifts, and a battery has to drive the code that ships.

*Status: fixed in code — `worker/src/rollover.ts`, `rolloverRepair.ts`, `rollover.check.ts` (in
`check:worker`), `tests/rollover.test.ts`. **Not yet run against the real Neon database** (this
machine has no credentials): the repair is a dry run until someone with `NEON_DATABASE_URL` runs it
and the Worker is deployed. The recurrence columns on `tasks` were added to `neon.sql` so the
rehearsal DB matches prod.*

---

**D-215 · 2026-11-14 · The sidebar carries no projects.**
*(Asked by the operator: "I actually don't want the projects in the spine.")* D-190 put the week's
committed projects under the floors on every page, as "what am I carrying" for the pages that
aren't the Schedule. The footer was already crowded (Memory, Search, Theme, Settings, Collapse), and
the list made the sidebar a second surface for a thing the Schedule's rail crown (`WeekPanel`) already
says.

→ `SidebarWeek` is gone from `Spine.tsx` with its `.sb-week` / `.sb-count` styles. The sidebar is the
four floors, the footer, and nothing about the week. The week's slate is still `useWeekCrown`: the
Schedule's rail crown and the phone's Calendar crown read it, untouched. The same pass dropped the
`?` row (the list is Settings → Shortcuts; the `?` key still opens it) and added a Theme row (⇧⌘L).

Strains no principle. **Trade:** on Projects, Initiatives and Domains nothing in the chrome says what
the week is carrying; that answer now lives on the Schedule only, as it did before D-190. If the
operator misses it on the other pages, bring back one pip line, not a list.

*Status: built 2026-11-14. Verified at `?rail=frame`, expanded and railed.*

**D-217 · 2026-11-15 · Plan the week saves what you decide as you decide it; leaving never asks.**
*(Asked by the operator after leaving a plan halfway: "I committed some things which I thought were good decisions… it didn't commit those things… I got to do this all over again.")*

**Why.** "Accept" only marked a block in memory and Commit was the only write, so leaving
halfway threw every decision away. D-199 called that safe ("nothing is written until Commit, so
nothing is lost"), but only for someone who reads *accept* and *commit* as two steps, and the
rail showed "2/5 accepted" beside a button saying "Commit". The operator read accepting as
committing, as most people would. Decisions made without full clarity are exactly the ones you
come back to, so a plan that can't be left halfway can't be trusted.

**What.** *This reverses D-199's "nothing written until Commit" and its leave question; its Esc
and week cutover stand.*
- **Your acts write; Nuvo's proposals don't.** Holding a block (↵, a drag, another time, a gap
  you picked) writes it at once, through the same `planWeek` / `applySlots` the finish uses
  (`useWeekDraft`'s `saveAsYouGo`, desktop rail only). A saved block leaves the draft and the
  composer reads it as fixed time. Adding inbox captures to the week writes at once too. What
  Nuvo proposed and you didn't answer stays a proposal.
- **Leaving never asks.** Esc and ✕ close; if anything was saved, a toast says so. Draft-only
  edits (a split, a new length, a painted clear, a day's context) are re-proposals and are not
  kept. (Day contexts set in the plan were never written, even on Commit. That's a pre-existing
  gap, noted here, not fixed.)
- **On the week** lists what's on the calendar from today on, each with **Take it back**. A block
  this plan saved is restored exactly: the sitting it minted is removed, or the one it topped up
  goes back to its old length, and every task gets back its day, status and week. The record
  lives per week on this device (`nuvo-plan-placed:<week>`), so this holds across leaving and
  coming back. Without the record it falls back to "no time". ⌘Z after a save takes it back.
- **The foot** says how much is on the week and offers **Accept the rest (N)**, or **Finish the
  week**, which stamps the week reviewed and commits what's kept, as Commit did.
- **On the way:** the rail re-rendered in a loop for as long as the plan was open, because the
  draft's query defaults were fresh `[]`s. Every memo downstream changed every render, down to
  the overlay handed up to Planner. They are stable constants now. That was pre-existing on
  master (~1.5 warnings/s) and worse once writes landed.

**Anchor.** W1 (*can I actually carry this week?*): a plan you can't leave halfway isn't a plan
you have. It strains **P15** (protect the boring core): the week can now be half-planned, and the
crown, the decks and the agent read it as it is, which is honest. It also strains **P3** a little:
a hold is your act, so writing it promotes nothing Nuvo chose. The four no's: no new pool or
place (deliberately not a saved draft to return to, P10), no new name for a thing (*Take it back*
and *On the week* name acts and a list, P11), it works with messy data (P7), and it isn't built
on the operator's week (P16). The phone's plan (`MobilePlanWeek`) has no per-block accept and
still writes once at the end; it is unchanged.

*Status: built 2026-11-15 on `claude/plan-saves-as-you-go`. Driven in the dev app on the local
account: hold → written (slot + tasks), Esc → no question plus toast, reopen → "1 on the week" and
the draft placed around it, Take it back → slot gone and tasks back exactly as before (diffed
against a snapshot, also across a reload), ⌘Z after a hold → reversed. Covered by
`tests/plan-walk.test.tsx` (the way out, take back). Not driven on a production account; the
phone is untouched.*

**D-216 · 2026-11-14 · Offers keep thirteen rules: say where (with the day), show where, say why
and what it costs, ride their row, and always have a second answer. Plan mode reaches the decks as
Plan projects and Plan initiatives.** *(Asked by the operator: "if we put intelligence in and it's
not trustworthy, people are not going to use it… it's not immediately clear which day this is
happening on… a hover interaction where it shows exactly where on the calendar it goes… what if I
want an alternative to the suggestion, what recourse do we have?" Spec:
[`offer-rules.md`](../offer-rules.md). Prototype:
[Nuvo Offer Rules](https://claude.ai/artifact/7oumBYorD2Zk7bAbxZgetX).)*

→ **Amends D-209's "deck first" and D-213's labels.** At rest the Get ready card gives way to
chips on the rows; the stack stays behind the crown's line (D-207). D-213's verbs stay, and the
name gains the day: *Schedule Today 4:15–5pm*, never *Schedule 4:15–5pm*.

→ **Why the card goes at rest.** Its label had no day, it sat above the list in the loudest frame
on the screen, and it was about a project that was already a row below it. An offer is a chip on
the row it changes, its label the destination *with the day*, its why and cost one muted line.

→ **Hover shows the spot and dims the rest.** The grid's other blocks fall to ~20% while a
suggestion is pointed at; the target day takes the accent. The appearance alone was too subtle.

→ **Always a second answer (R13).** *Other times* is always shown beside the chip, not revealed
on hover, and alternatives are **not** drawn on hover (Phil, the same day). Opening it shows up to
two alternatives that each name why they differ and what they cost, numbered on the grid, plus
placing it yourself by clicking open time, checked for overlap and the past.

→ **Plan projects / Plan initiatives**, not "Plan the deck": the rail's Plan mode on each planner
surface, the same act at three clock speeds. Plan projects drafts a project's missing tasks with
you (edit, resize, remove, add, steer in plain language; a steer never rewrites what you touched,
R12), then turns their hours into a span with its collision named. No history: drafts from the
outcome at a named 30m default. The UI says *tasks*, since a **Step** is a checklist line (D-103).

→ **Anchor.** W2 · W3 · Q1 · Q2 · Q4 · A4. Strains **P9** (an offer is always present on its
row; held by R6 and R11) and **P10** (another walk; held by it being Plan mode on another
surface). New names: *Other times*, *Plan projects*, *Plan initiatives*. Closes rail-modes §8.2.

*Status: shipped 2026-11-14 (PR #159, master `d4d69fb8`; Worker deployed). Fit pass the same day on
`claude/offer-polish`: a project's offer — "Suggest tasks" or a time — rides a line of its own
under the crown's one-line row instead of a slot inside it (this retires D-205's "takes the
weight's place" for the path offer: in the row it squeezed the name to a few letters and spilled
past the rail); the time, its ⋯ and its cost share that line; a task row's offer wraps under the
title when the title would get under 64px; the crown's track is the 56px D-209 meant (an inline
120px had overridden it); Other times' menu gives each option a second line (kit `MenuItem
detail`); "pick a time yourself" says so in a float, not in the row. Swept for overflow at rail
widths 240–560 and at 320/375 on the phone.*

**D-218 · 2026-11-15 · An iPad wears the desktop shell when it has a desktop's room; a sideways
iPhone stays on the phone.** *(Asked by the operator: "if I'm in that mode on an 11-inch, I want it
to feel like I can have the desktop capabilities without feeling crammed.")* The native iOS app
forced `MobileShell` on every device (`useIsMobile` → `isMobileTauri()`), so an 11" iPad —
1180×820 landscape, 820 wide in portrait — got the phone layout, while the same iPad in Safari
already got the desktop. And the iOS project locked *both* idioms to portrait.

→ The native app now picks its shell by viewport like every other surface. The iPad may rotate
(`UISupportedInterfaceOrientations~ipad`, all four; the iPhone stays portrait), and a Split View or
Stage Manager window narrower than 768 falls back to the phone shell on its own. Three things make
the desktop shell honest under a finger: **(1)** a long-press dispatches `contextmenu` to the
element under it (`lib/touchContextMenu`, desktop shell only), so the ~40 existing right-click
menus answer a finger without a second menu; **(2)** controls that only appeared on hover show
under a coarse pointer; **(3)** the frame's ground pads by the safe-area insets (zero everywhere
else). The launch doors (`?shortcut=`, `nuvo://capture|chat`) moved out of `MobileShell` into
`useShortcutDoor` — one listener, one parser — and each shell supplies how it acts, so an iPad's
widget ＋ opens capture in either shell, and its ✦ link (`nuvo://chat`) opens Memory, as the
✦ does on the phone (D-205).

**Not** for a sideways iPhone. D-075 stands: at ~390pt tall, less the notch insets, the desktop's
chrome eats a quarter of the height and the time grid shows four hours — the opposite of "not
crammed". If the iPhone gets a landscape answer, it is a wide *lens* inside the phone shell (the
Week with a time column), not a third shell.

**Anchor.** Closes no new row; carries desktop-only answers to the iPad — **W5** (On Deck By
domain), **Q2** (the On Deck timeline), **Q6** (Summit). Strains **P13**: the desktop shell gains a
touch device it must work on; drag-to-place by finger is not yet proven (touch scrolls; FullCalendar's
own touch drag is untested on iPad). Four no's: no pool, no name, no data dependence; **P16** is
the risk — the operator owns an iPad, a stranger may not — which is why it is a gate removed, not
a layout added.

*Status: built 2026-11-15 — `useIsMobile`, `useShortcutDoor`, `lib/touchContextMenu`,
`scripts/ios-postinit.sh`, `styles/frame.css`; `tests/ipad-desktop-shell.test.tsx`. Verified:
typecheck, build, the frame at 1180×820, a synthetic touch long-press opening a task row's real
menu. **Not yet run on a physical iPad or an iPad simulator build**, and not yet released.*


---

**D-219 · 2026-11-15 · The marks are dials: one colour, fill means yes, and the words for what's
left under each.**
*(Operator, on the Schedule rail: "What do we mean by ready, placed and done? … nothing tells me
here are the ones that are not placed." Then, on the mockups: "I'm a little confused by the
colors.")* D-209 drew each mark as a bar of pieces in its project's hue, with *soft*, *other* and
*empty* states — four colours a reader had to learn, and a count that never said **which** things
were missing. Placed 15/18 and the line "3 with no time · Get ready" were the same fact twice, with
nothing joining them. The crown also wrote "Nov 16 – 22" under a calendar header reading
"Nov 15 – 21" (the crown counts Monday weeks and plans next week on a weekend; the calendar starts
on Sunday), and said "Nothing dated today" and "No initiative's number has moved this quarter" —
words nobody could act on.

→ **Each mark is a dial** (`Dial`, `MarkSet` in `kit/Readings.tsx`). One colour; empty is just
empty; a closed dial turns `--ok` with a ✓. Under it, **what's left, in words** — "3 to shape",
"3 need a time", "11 to go". On the Schedule the first two are buttons: *to shape* lists the
projects and what each lacks (no outcome, no finish date, no open tasks); *need a time* unfolds
the projects with homeless work and shows **only those tasks** (draggable onto the grid, with the
row's "Schedule …" offer when the composer found one). The run (Done) only says it.
→ **Fixed the same day:** *need a time* first opened Get ready, and on a Sunday that said "Ready."
over two homeless tasks — the crown reads next week, but the composer only looked for openings in
the current week, which ends that day, so no card could exist. The dial now opens the tasks (it can
never be empty: it is the count's own data), and the composer fits a later slate week's work into
**that** week (`useWeekComposer(now, weekISO)`; the cost and Other times read the offer's own week).
→ **Plain names:** Ready → **Shaped**, Placed → **Scheduled** (the verb the cards took in D-213).
→ **The crown names the week, it doesn't date it** — "This week" or "Next week". The calendar
header is the one place a span is written.
→ **Gone:** the day line on a day with nothing dated, the significance line under Done, the
"N with no time" crown line while the Scheduled dial is open (it says the same), the project row's
pace track and its amber "● 2" (the row says "1/4 · 2 need a time"), and the phone row's amber
count pill. The phone's shut strip is three small dials.
→ Kept: the stop, the day closing ("Done at 3:04pm"), every celebration, the Seal. Drawn for a
circle: every step a dial takes **swells** it with a light tap (the click a piece gave), a closing
dial swells harder and rings (`closeDial`; the run's close also sparks), and a finished task swells
its project's ring on the row.

Ledger: **W2** (what has no time this week) — now answered by naming the tasks behind the count,
one tap from the dial, rather than a count beside an unrelated line. No row re-scored. Strains **P4** a little less than
D-209 did (no colour to decode). Adds no pool and no name: Shaped and Scheduled replace two.

*Status: shipped. Mocked first with the operator (bar vs. dials vs. week map; then four
no-colour-key variants — dials chosen). Driven at `?rail=offers` (desktop), `?weekcrown` at 375px
and `?decks`; the signed-in Schedule at a weekend (reads "Next week", no Today line). Tests:
`rail-offers`, `readiness-ladder`, `kit`.*

---

**D-221 · 2026-11-15 · A bare digit means one thing: the page's Nth view. 1 is always home.**
*(Asked by the operator: "1, 2, 3, 4, 5 for the subnav… I don't even use priority… default should
always be week.")*

**Why.** Bare digits had three owners on the Schedule — the rail's Today · Inbox · Trash, a row's or
block's priority (1–4), and, on the Build rungs, the faces — so "press 1" meant whatever you last
touched, and the Schedule's five views couldn't have digits at all. D-208's ⌥⌘1–N worked but nobody
would learn a chord when the Build rungs already taught the plain key.

**What.** `usePageTabKeys` binds **1–N** to the PageBar's tabs in bar order, on every page that has
them, standing down while typing or under a floating surface; each tab's hover title carries its
digit. The Schedule's order is **Week · Day · Month · Year · Spread** — Week first, because Week is
the default and 1 is always the default; the app now *opens* on Week at any window width (it used to
open on Day under 1100px). Plain 1–4 priority is gone from task lists and calendar blocks (priority
is still set in the task's own panel), the rail's 1/2/3 tab keys are gone (the tabs click), and the
⌥⌘N chord is gone — one way, not two. Supersedes the key half of D-208.

**Anchor.** Closes no ledger row; a convention. Removes three meanings of one key (P11, overlapping
names, in reverse).

*Status: built 2026-11-15. Driven in the dev app: Schedule 3 → Month, 5 → Spread, 1 → Week; Projects
3 → Table, the hidden Schedule unmoved. Desktop keyboard only — the phone has no PageBar tabs. Not
driven: a digit under a modal.*

**D-220 · 2026-11-15 · The Table is the outline, and Groom folds into it.**

The Groom board shaped projects one card at a time, in columns of how shaped they were; the
Table was a filing cabinet that showed nothing below a project. The operator's ask: one place to
get the coming week ready — see every project *with its tasks*, sorted by when it next needs
you, and add or fix work there as fast as in Todoist.

→ **The Table is an outline at both altitudes:** a group (when) ▸ an initiative ▸ a project ▸
its tasks. `lib/outline.ts` (`readOutline`) decides the rows; `floors/OutlineFloor.tsx` draws
them on both shells. Three **fixed** views — **Upcoming** (open work, grouped by the date it next
needs you: the soonest open task, else the target; weeks from the kernel's `planningWeekStart`,
so a weekend reads the week ahead), **Completed** (finished *tasks*, by the week they were
finished), **Everything** (by status). Initiatives group by target quarter. Filters on fixed
fields only (domain, status, shape, task date, length, priority) plus three presets; a search
that reaches into tasks. No saved views, no custom fields — **N-05 stands**.

→ **Groom is gone as a face, on both shells** — On Deck · Table · Shipped. A saved "groom" view
opens the Table. The phone's *All* list is replaced by the same outline and renamed *Table*.
**Shipped stays** (Phil, 2026-11-15): Completed is the work that landed, task by task; Shipped is
the record of whole projects. Completed leaves a shipped project out unless it has finished
tasks, so the two never list the same thing.

→ **One keymap, extended — not a second one (D-146).** The tasks are `TaskListView`; its new
`outline` prop hands the keys back at the list's edges (↑ past the first row, ← or Esc → the
project; ↓ off the add box → the next heading) and lets the host hand them in. The headings walk
on `useTaskListKeys` too, with →/← to open and close, ↓ from an open project into its tasks, ↑
onto an open project's add box. `TaskComposer` gained `onArrowDown`; `TaskListView` gained
`composer={false}` for read-back lists. Faint keycap hints ride the lit heading until the keys
have been used twelve times (Display → Keyboard hints brings them back) — an exception to "no
keyboard-hint rows", held to one lit row and gone once learned.

→ **Delete is one key.** ⌫ on a task trashes it with undo (the list's own act). ⌫ on a project
or initiative opens the record menu already on its Delete step (`useRecordContextMenu().askDelete`)
— one key and one answer, from the same vocabulary as a right-click (`recordActions`). On the
phone, a heading's ⋯ opens the record-acts sheet.

**Anchor.** Closes toward **Q4** (*what are the actual steps?*) — every project's tasks are on
one page, addable inline — and **W2** (*where do my three hours go?*): the coming week's open
tasks and their estimate sit at the top. Strains **P8** (one question per surface): the Table now
answers both *what's coming* and *what's in the cabinet*; the views keep them apart. Four no's: no
pool, no new name beyond *Table* (now one name on both shells — *All* retired), works on an empty
account (an empty project opens straight into its add box), and nothing in it is tuned to one
account.

→ **Open and close are one pair of keys, at every depth (2026-11-15, after first use).** ↵
opens (a heading's record, a task's popover) and Esc closes it — the Table now stands down
while anything is open over it (`nav.overlay` / a floor modal / a flow); before, its
capture-phase Esc cleared a cursor and the record never heard it. Inside a project Esc steps
out to its heading, and Esc on an open heading folds it. **⇧→ / ⇧←** open and close everything
(also in Display). **One selection spans the whole Table**, Todoist-style: `x`, ⌘-click and
⇧-click in any project's list add to it, `e` · `t` · `v` · ⌫ · 1–4 act on all of it, and the
filter row says "N selected" with Complete and Delete for a mouse or a finger
(`TaskListView.selection`, `useTaskListKeys({ selectable })`). The lit task shows its keys —
⌘E rename · e done · x select — the same fading hint as a heading. On a heading `t` · `v` ·
1–4 now fall through (those acts became optional in the keymap), so 1–3 switch faces there.
A project closed or filtered away while its tasks held the keys hands them back to its
heading. **← closes at every depth** (2026-11-15): from a heading, or from inside a project's
tasks, ← folds the project and lands on its heading — Esc only steps out. On a row that is
already closed, ← closes the row it sits in (a project's initiative, a heading's date group)
and lands there — it used to only walk up, which read as ← not collapsing. So each ← is one
level out, closing as it goes. The hints say "←
close" on anything open, and stay for 40 uses (twelve went by in a minute of walking). **The
add box no longer names its project when focused** inside the Table: the heading above says
it, and the extra line appearing as ↓ passed through the box shoved every row below it down. **Initiatives add projects inline** (2026-11-15, parity): an open initiative ends in an
"Add a project…" row — the project twin of a list's add box. The keys walk onto it like any
row (its field takes over), `a` on an initiative jumps to it, ↵ files a project under the
initiative (in its domain) and stays for the next, ↑/↓ on an empty field walk on, Esc goes
back to the initiative. It replaces the dead "No projects yet" line, which offered no way in. **The key hints are every task list's now** (2026-11-17): the keys were one grammar
everywhere already, but only the Table *said* them, so `a` and ⌘E sat undiscovered in a
record's list and the Schedule's rail. `tasks/keyHints` (`KeyHint`, `useKeyHints`) is the one
hint and the one count: every `TaskListView` and the rail light "a add · ⌘E rename · e done ·
⌫ delete" on the lit row, the Table adds "← close", and learning a key anywhere fades them
everywhere (40 acts). On a row too narrow to carry it inline (the rail) the hint floats beside
the row like a tooltip — inline it wrapped and made the lit row 18px taller, the jump fixed
above.

**Not yet:** a task's **steps** (D-103) show in its popover (↵), not inline — no disclosure in
the outline, and Tab does not turn a task into a step. That needs a row disclosure in `TaskRow`
and a task↔step mutation that clears the fields migration 60 forbids; it is the next piece.

*Status: built 2026-11-15 on `claude/table-outline` — `lib/outline.ts` (+`tests/outline.test.ts`),
`floors/OutlineFloor.tsx`, `TaskListView` `outline` / `composer`, `TaskComposer.onArrowDown`,
`RecordContextMenu.askDelete`; removed `PortfolioFloor`, `InitiativesFloor`, `GroomFloor`,
`InitiativeGroomFloor`, both readiness strips, `MobileGroom`, `InitiativeGroomWall`. Verified:
typecheck, build, the outline tests; driven in the `?build=table` / `?build=itable` harness at
desktop width and 375px (open/close, keys in and out of a project's add box, ⌫ asking and
cancelling, the filter menu); then against the local Worker on a test account seeded from the
local database — j/k through a project's real tasks, `a` adding "… fri 30m" (Fri, 30m), ⌫
trashing it, Esc and ← back out, and the phone's Table at 375px with real rows. **Not yet run
against production data, and not released.***

---

**D-222 · 2026-11-15 · The rail is one walk: the week's projects, their tasks, then Today & Inbox.**
*(Operator: "I should be able to go up, down, left, right … the page should be context aware and
have full keyboard support, since that's a power user's way of navigating.")* The Table got the
outline's keys (D-220), and the rail's Today/Inbox list has always had the list grammar — but the
week's projects above it were mouse-only: no cursor could land on one, and its tasks could only be
reached by clicking a chevron.

→ **The Table's grammar, on the rail's projects** — `useTaskListKeys` again, never a second keymap
(D-146): ↑↓ walk the projects and any open project's tasks; **→** opens a project, then steps into
its first task; **←** closes it from anywhere inside and lands on its heading; **↵** opens the
project's record or the task; **e** finishes a task, or opens a project's ship assessment (the
ring's act); **⌫** deletes (a task with undo; a project through the record menu's Delete step);
**.** is the row's menu; **Esc** steps out of a project's tasks, then lets the cursor go. A task
row's acts are the rail's own (`rowActs`, shared with the Today list) — one rail, one set of hands.
→ **One walk, two halves.** ↓ off the last project lands on Today/Inbox's first row (opening the
tray if it was folded); ↑ off the tray's first row climbs back to the last project. A press in
either half gives it the keys, and while the tray is folded the projects hold them — keys never
walk rows you can't see. Which pane (rail or grid) is still `keyOwner`'s answer.
→ The lit project wears the same wash and ring as a lit task row. The shortcuts sheet (`?`) lists
the rail's project keys.
→ **One tooltip at a time** (same day, operator: "two things pop up … the default browser one and
then our own"). `lib/tooltips` lifted only the innermost `title` under the pointer, so a project's
name ("… — open") showed ours while the row around it ("Drag onto the calendar…") still showed the
browser's. While ours is up, every titled ancestor is muted and given back after — app-wide, not
just on the rail. Pinned in `tests/tooltips.test.ts`.

Ledger: no row moved — it makes the slate (**W2**) reachable without a mouse. Strains nothing; adds
no pool, no name.

*Status: shipped. Pinned in `rail-offers` (↓ lights a project, → opens then steps in, ↵ / e act on
the task, ← closes back, ↓ off the end hands on). Driven in the real `LeftRail` at `?rail=offers`:
the full walk down into Today and back up. Not driven in the signed-in app — the local backend's
database was rebuilt under another session's schema mid-way, so the dev login no longer exists.*

---

**D-223 · 2026-11-15 · A list's own tabs take [ and ]; a page's views keep 1–N.**
*(Operator: "how to toggle between Today and Inbox cleanly?" — then "make sure it's discoverable,
hoverable, consistent across the application.")* D-221 gave bare digits to the PageBar's views and
took the rail's 1/2/3 away to stop one key meaning three things — which left Today · Inbox · Trash
with no key at all, broke the rail's new keyboard walk (D-222) at the tray, and left the `?` sheet
still promising 1/2/3.

→ **Two kinds of tabs, two keys, one rule each.** 1–N switch the **page's** views (`pageTabKeys`,
D-221). **[ and ]** step through the tabs **inside a part of the page**, wrapping
(`kit/listTabKeys`): the rail's Today · Inbox (· Trash while it holds something), and the Table's
Upcoming · Completed · Everything. A digit never means a list's tab again.
→ **On the Schedule they reach the tray from anywhere** (the rail or the grid), the way `a` reaches
the add box: the tray opens, takes the keys, and the first row of the face you land on lights, so ↓
keeps walking.
→ **Discoverable:** every such tab says its keys on hover in the app's one shape — "Today ([ ])",
like "Week (1)"; the `?` sheet lists [ ] beside 1–N and under Today & Inbox, replacing the stale
1/2/3 line.

Ledger: no row; a convention. Removes the last place the tray needed a mouse. Adds no name.

*Status: shipped. Pinned in `tests/list-tab-keys.test.ts`. Driven at `?rail=offers` (] and [ walk
Today → Inbox → Today, the tray lights its first row, hover shows "Inbox ([ ])").*

**D-224 · 2026-11-15 · The phone deck's crown is two lines at most; the horizon's name goes,
the strip says it.** *(Asked by the operator after the mobile audit: "redesign it.")* Projects and
Initiatives → On Deck stacked four rows above the pager — the horizon name and readiness, the
gap line, *Block time* on its own row, and the Coverage summary — 222px on a 375×812 phone,
with 171px of shell chrome above that. On a 568px phone the Initiatives face left ~60px for the
initiatives themselves.

→ `MobileDeck`'s crown is now **line 1, the read** — "0/3 ready", the meter, and the Coverage
toggle (its count in words, "Coverage 2/2") — and **line 2, the debt**, only when there is one:
the gap line with *Block time* at its end, because both act on the same unshaped work. The
Coverage grid opens under the strip, aligned with its columns, as before. "Next 6 weeks" /
"Next 4 quarters" left the screen (kept for screen readers): the strip directly below names
every column, so the eyebrow restated a heading. The pager grew 361 → 438px at 375×812;
at 320×568 the first initiative is fully in view. Static on purpose: a header that collapses
as you scroll would be chrome that resizes under the thumb (D-123).

Found on the way: `weekName` / `weekTick` snapped every date to a Sunday week, so on a Sunday
a Monday-start person's current week was named "Last week" / "−1" and the next one "Now",
while the deck lit the current column as now. Callers that pass a board's own `weekStart`
now say so (`asWeekStart`) and are counted in that week's convention — the deck, the
placement band, the desktop On Deck titles. The rituals still use the Sunday snap.

**Anchor.** Closes no new row; it makes **W1** ("Can I actually carry this week?") and the On Deck rows
legible on a small phone. Strains **P11** slightly — "Coverage" is now a word on a line rather
than a row label; no new name. Four no's: no pool, no name, no data dependence, not
operator-specific.

*Status: built 2026-11-15 — `mobile/deck/MobileDeck.tsx`, `lib/week.ts`, `tests/week-names.test.ts`.
Verified in the dev app at 375×812 and 320×568 (dark and light), Coverage open/shut, Block time's
in-place panel; desktop On Deck unchanged. Not run on a device.*
**D-225 · 2026-11-16 · Other times takes the click it asks for, and its numbers are keys.**
*(Asked by the operator: "im trying to find alternative time for this task and wont let me do
anything i tried clicking slots pressing 2 nothing works".)*

→ **Three faults, one gesture.** (1) "Pick a time yourself…" bubbled its click through the React
tree to the row it was opened from, so the task's own popover opened over the grid you were about
to click. (2) While choosing, a click on a block opened that block — on a lived-in week nearly
every press lands on one. (3) With the menu open, a press on the grid read as a click *away* and
cancelled the chooser, so the click that followed answered nothing. Now the chooser stops its
clicks at its edge; under `data-plan-pick` the week's blocks let a click fall through to the time
beneath (it becomes "Your pick", its overlap named); and a press on the Schedule with the menu open
is a pick.

→ **1 · 2 · 3 choose.** The number the menu and the grid already share schedules that option,
whether the menu is open or you are picking on the grid — taken before the Schedule's own 1–5
(D-221) can read it. The toast says *Scheduled*, not *Held* (D-213's verbs had missed it).

Anchor: W2 (where do the hours go). Strains nothing new; it makes R13's second answer reachable.

*Status: built 2026-11-16 on `claude/readiness-dials`. Driven in the dev app on the local test
account: menu open → click a block → "Your pick · Overlaps …"; Pick a time yourself → no popover,
click a block → back to the menu with your pick; 2 → scheduled Tue 1–1:45pm, view unchanged.*

**D-226 · 2026-11-16 · Point at a row; its blocks ring on the Schedule.**
*(Asked by the operator: "when i am hilghting over a project/task it can highlight where it is on
the schedule? that helps me locate when this stuff will be/ won't be done". Mock:
[Hover to Locate](https://claude.ai/artifact/EcURPrUtCoZ7QHM5g4dsqd); chosen: ring only, then no delay.)*

→ **Ring only.** Pointing at a rail task rings its block (or the slot it sits in); a crown project
rings every block of its work and its own sittings. Nothing dims — this is a read aid, not a
mode, so the week stays as it is. The day takes the accent in the header, with ↑ / ↓ when the
block is scrolled out of sight; the grid never scrolls under a pointer that is on the rail.

→ **At once, and the keyboard too.** The grid answers the pointer immediately — tried with a
150ms rest, and the operator asked for none; ring-only is what keeps a sweep down the list calm. The rail's cursor (D-222, the tray's keyed row) rings the
same way when no pointer is on a row. What has no time rings nothing — the row's "needs a time"
already says so. Phone: unchanged (no hover, no grid beside the list).

→ **How.** `lib/locate` is a module store (the shape of `offerPreview`); the rail writes it from
one delegated `pointerover` on its root, CalendarPane toggles a class on blocks it already stamps
(`data-task-id` / `data-slot-id`) — no event reset; only lit blocks are measured, once per target.

Anchor: W2 · W3 (what's placed, what isn't — seen, not cross-read). Strains **P9** (the grid
changes as you move): held by ring-only. No new name.

*Status: built 2026-11-16 on `claude/readiness-dials`. Driven in the dev app: a 9am task rings its
block and lights Mon; a 9pm task lights Mon with ↓. Project rows not driven (the local schema has
no project week span); covered by `tests/locate.test.ts`.*

**D-227 · 2026-11-16 · On the decks, a dial's "what's left" opens its fixes, and the line says only
what no dial does.**
*(Asked by the operator: "for projects... can we do similar intelligent options as we did in
schedule it says 2 to shape but doesn't give me any resource … the labels are sloppy this week holds
8 buty 6 then weirdly line after is then 2 need shaping … all the suggestions are buried in get
ready but that's just an uxtra click … make sure initiatives works well too".)*

→ **The Schedule's grammar, one clock speed up (D-219).** On both decks, "N to shape", "Nh over"
and "N not moving" are buttons. Each unfolds, right under the dials, every project (or bet) behind
that number — the count and the list are the same set — with the act that fixes it on its row:
*Use this outcome* (✦, drafted when the list opens), *Suggest tasks*, *Move to Nov 30*, *Suggest
projects*; the name opens the record. The Shaped list ends in *Plan projects* / *Plan initiatives*.
Fits opens only while it reads *over*: "room for 39h" opening a list of moves would contradict
itself (a crowded week keeps its chip on the card).

→ **The line steps back.** The crown's line no longer repeats a dial ("This week holds 8, room for
6") and never adds a "then:". On the project deck it speaks only for an overdue project, which no
dial carries; on the initiative deck there is none left to say. Get ready is still one press away
from that line, and its cards are the same cards the lists show (`lib/deckReady`, no second rule).

→ **A bet with a gap offers Suggest projects** (when the deck can draft for it), the record
beside it — it had only offered that when the bet was already at risk.

Anchor: Q1 · Q4 (what does done mean, what are the steps — now one press from the number) · W3.
Strains **P9** a little less than before (one line fewer, nothing unasked). No new name.

*Status: built 2026-11-16 on `claude/readiness-dials`. Driven at `?decks`: 4 to shape lists all
four (overdue and crowded ones included), 1 to shape on the initiative deck offers Suggest projects,
1 not moving lists its bet; no "then:". ✦ outcome drafts not driven (the harness has no agent).
Pinned in `tests/deck-ready.test.ts`.*

**D-228 · 2026-11-16 · Every Get ready card that gives work a time carries Other times, a broken block included; a meeting is never offered as a standing slot.**
*(Asked by the operator, on two Get ready cards: "it only allows me one option here. We should provide optionality everywhere because I was going to put this somewhere else, but I have no recourse", and of a Memory card: "I don't know why it's suggesting a standing slot for this meeting… What do I gain from adding a slot in this exact time spot?")*

**Why.** R13 (D-216) says every time offer carries a second answer. The rail's chips and the crown
had one, but Get ready's cards never drew it, on any surface. Their model already carried `at`,
`taskId` and `placeAt`, and nothing read them. A repair card ("Move to …") had nothing either,
though the composer already holds its other fits (`r.options`). Separately, Memory's habit read
called something "already a repeating event" only when all eight weeks came from **one** series. A
meeting whose series was split by a "this and following" edit, or that sits on two of your
calendars, failed that test, and Keep offered a standing slot on top of the meeting itself. That
slot would double-book the time and gains nothing.

**What.**
- `OfferCard` (kit) gained an `other` slot beside its act. `CardOtherTimes` (`nuvo/OtherTimes.tsx`)
  fills it on all three Get ready surfaces: the rail (`GetReadyRail`), the phone sheet
  (`MobileGetReady`, a 44px target opening the PickSheet) and the rest deck (`RestDeck`). It shows
  only on a card that gives work a time. Its options say the card's own verb (**Move to …** on a
  repair, **Schedule …** on a hold).
- A repair card asks the composer about its block. A sitting stands in as a task of its length.
  A chosen time goes through the same `take` (new `moveAt` act, `take(r, auto, at)`), with the
  same Undo.
- `rhythm.ts` (the shared kernel, both runtimes): `fromSeries` is now true when every occurrence
  came from a series, any number of them, or when the latest one did, so the weeks ahead are
  already held. One-offs with no series still offer a slot.
- Get ready no longer offers a habit that's already a repeating event. Keeping it writes nothing,
  so it isn't a card. It stays on the Memory page.

**Anchor.** Closes no new row. It makes W2's offers honest where they're made: a first answer with
no second is the app deciding (**P4**). It strains **P9** a little, since one more control rides
every time card. The four no's: no new pool or name (*Other times* is D-216's), works with messy
data (split series are exactly the messy case, P7), and it isn't built on the operator's account
(P16). The fixtures are synthetic.

*Status: built 2026-11-16 on `claude/ready-other-times`. Driven at `?rail=ready` (desktop: the
repair's Other times lists Move to ×3 + Pick a time yourself, and choosing #2 moves it there) and
`?rail=ready-phone` at 375px (every time card has it, 44px, the sheet opens, no overflow). The live
account had nothing on this week to drive. Pinned in `tests/get-ready-rail.test.tsx` and
`tests/memory-rhythm.test.ts` (split series, a later series, one-offs). The rest deck is covered
by typecheck and its test, not driven.*

**D-229 · 2026-11-16 · A numbered time on the Schedule, clicked, is chosen.**
*(Asked by the operator, picking a time for "Decide on Defiant Law": "im clicking wed 4-445 over and over again and nothing happens..")*

**Why.** While Other times is open (R13, D-216), the Schedule draws every option numbered: the one
pointed at is solid, and the rest are dashed ghosts. A click on the **solid** one went to a no-op
(`onSelect: () => {}`). A click on a ghost only lit it and reopened the menu, so placing it took a
second act in a different place. The operator had pointed at option 2 in the menu (making it
solid), chose *Pick a time yourself…*, then clicked option 2 on the grid, repeatedly, and nothing
happened.

**What.** `OfferChoice.onPick` (light it, reopen the menu) became `onChoose`: a click on any
numbered option on the grid, solid or ghost, places the work there through the chip's own act
(`onHold`). That's the same write and toast-with-Undo as choosing it in the menu. A past option says
"That time has passed" and isn't placed. Clicking empty time while picking still adds **your
pick**, checked and drawn solid with its cost; clicking it then places it.

**Anchor.** No new row. It fixes R13 doing nothing on its main surface (**P4**: the app shouldn't
make you hunt for the act you just asked for). No new pool or name, and nothing account-specific.

*Status: built 2026-11-16 on `claude/pick-time-click`. Driven in the dev app on a local account:
Pick a time yourself → click the dashed 2 → placed Tue 8–8:45am; again → click the solid 1 → placed
Today 9–10am with Undo (both restored afterwards). Pinned in `tests/other-times-grid.test.tsx`.*

**D-230 · 2026-11-16 · Finishing is the moment: Today stays in sight, and an initiative ships with
the seal.**
*(Asked by the operator: "one of the things i liked which kind of breaks the design was having tasks
for today done because we want to have the satsifaction of 'Finishing today' which we dont have
here. finishing today finishing a week finishing a project finishing a intiaitvers those are key
events we want to celbrate".)*

→ **Today is held above the rail's scroll.** The day's crown ("Today · 2 of 5 done · Next: …",
and on its last task "Done at 3pm. 1h 30m of your day back." with the ring and the ember stop,
D-209) sat inside the scroll above the week, so working down the projects scrolled it away — the
screenshot that asked this had it out of sight. It now stands above the scroll (`RailDay`), the
rail's fixed hero, so the day closing is always seen. The week reads directly under it.

→ **The ladder, checked rung by rung.** Day: the stop, the ring, the hour back (unchanged, now
visible). Week: the Done dial's close at the largest tier — swell, ring, sparks (D-219). Project:
the Seal on ship (D-209). Initiative: **nothing** — the Ship button and "Mark complete" flipped a
status in silence. It now gets the Seal at full weight (`sealInitiative`: stamp, jolt, ring and
sparks on the bet's deck card, or on the control pressed), from the record, the right-click / ⋯
menu and Summit alike. Still refused (D-203): sound, streaks, levels, a running tally.

Anchor: W6 (did anything move) · A4. Strains **P14** (the day's hero now stands outside the
crown's frame) — held by it wearing the crown's own padding and hairline. No new name.

*Status: built 2026-11-16 on `claude/readiness-dials`. Driven at `?rail=offers`: the day's crown
renders above `.rail-scroll`, not inside it; the week heads the readings with no doubled hairline.
The initiative Seal not driven on a live account (the local database was reset under this
session).*

**D-231 · 2026-11-16 · Every rail leads with a finish ring: Today, This week, This quarter.**
*(Asked by the operator: "today could have its own rings of completed and scheduled but im not sure
if we're going to have 5 rings … mock it with great animation etc and feels rewarding for
ambitious people … and we'd consider projects and intiatives consistency". Mock:
[Today's Ring](https://claude.ai/artifact/3KhuEab77Qy35UCEAryeiU).)*

→ **One ring, two arcs, for the unit you can finish now.** The faint outer arc is what has its
time, the solid inner arc what is done. The Schedule's rail: **Today** — today's tasks, scheduled
outside, done inside, "N need a time" under it lighting the first one in Today's list. The project
deck: **This week** — the week's slate from `useWeekCrown` (never a second reading of it, D-110),
time held outside, landed inside. The initiative deck: **This quarter** — this quarter's bets,
moving outside, shipped inside. Each rail's horizon (This week · Next 4 weeks · Next 4 quarters)
keeps its three dials under the ring. Not five rings: one hero and its horizon.

→ **The reward grows with what it means** (`lib/celebrate`): a finish under the ring steps it
(swell, a few sparks, a light haptic); the unit closing swells it, opens one round outline for a
day and two for a week or a quarter, throws 16 / 24 / 32 sparks, draws a check in where the count
was, and the ember stop drops onto the title, with the success haptic. Only on the user's own act,
never on mount or undo; transform and opacity only; off under reduced motion. Still refused
(D-203): sound, streaks, levels, a running tally.

→ **`DayCrown` is now a `UnitCrown`** (kit): the same part at three clock speeds, so the
desktop's day, deck and bet heroes can't drift. Phone: unchanged (its crowns are their own layouts
and come next).

Anchor: W6 (did anything move) · A4 · W2 (the outer arc is what has a time). Strains **P9** (more
motion) — held by it firing only on your act — and **P14** (a second hero shape) — held by it
being one kit part on every rail. New name: **This week** as the project deck's hero.

*Status: built 2026-11-16 on `claude/readiness-dials`. Driven at `?rail=offers`: 1/6 → finishing
all six steps the ring and closes it (check drawn, "Today." with its stop, one outline and 16
sparks fired); "3 need a time" opened Today's list on the first loose task. At `?decks`: This week
1/4 and This quarter 0/1 over their horizons. Pinned in `tests/readiness-ladder.test.tsx`.*

**D-232 · 2026-11-16 · A block whose time passed with work in it is a repair; "Next" moves on.**
*(Asked by the operator at 9:40 on a Monday: "I didn't do this task at 8:30, and … it says your
next task is at 8:30. It's 9:40" — "how soon should we suggest repairs?")*

→ **The timing was right; the coverage wasn't.** D-207's rule stands: a block is missed 15 minutes
after it ends, or at the start of your next block if that comes first. But `useWeekRepair` skipped
every task inside a block *and* every block whose time had passed, so undone work inside a block
was never offered back at all. Now a passed block with undone work is a repair. **Nothing in it
done** → the whole block moves, like any missed block. **Some of it done, or a standing block** →
the block stays where it was as the record of what happened, and only the undone work moves: one
task as its own block, several as a new block of the same name. One repair per block, never one
per task.

→ **A missed block is offered today first.** The composer spreads work to the emptiest day, so
every missed block was offered tomorrow at 1pm, even with the afternoon free. A missed repair now
leads with up to two times still open today, then the rest of the week. With today full, it falls
straight to another day.

→ **"Next:" reads the clock.** The rail's day crown named the first unfinished task of the day,
so a missed 8:30 stayed "next" all morning. It now names the first task still ahead or under way,
by the same missed rule (`dayNextTask`, `lib/marks`). A task inside a block ends when its block
does. A missed task is a repair, never "next".

→ **One apply for both shells** (`useRepairApply`, `plan/repairActs`): the Schedule and the phone
each had a copy of the act that moves a repair. The phone's card now also reads the tasks inside
blocks (`useSlotTasks`), which its scheduled-tasks query leaves out.

Anchor: D4 (what did I say I'd do and haven't) · D1 ("Next" is the one thing now). Strains nothing new:
it's the existing repair, covering a case it skipped. No new name.

*Status: built 2026-11-16 on `claude/repair-timing`. Pinned in `tests/missed-blocks.test.tsx`
(whole block · leftover · one left · standing block · inside the grace · today first · today full ·
"Next" skips the missed one, names it while under way, falls to untimed work). Driven on a local
test account at 9:51am: an 8:30 block of two undone tasks read "didn't happen (8:30am)" on the rail
and offered Mon 1–1:30pm; "Next" named the 2pm task; with one ticked, its other task moved alone
to 1pm and Undo put it back in the block; with two left, they moved as a new block of the same
name. The phone's card read "Rest of … · missed" at 375px.*

**D-233 · 2026-11-16 · The rail folds one way: the section's chevron, right after the count.**
*(Asked by the operator: "i can imagine the way to collapse projects and today/inbox having the
same ui cause its inconsistent right now".)*

→ "Projects 9 ›", "Overdue 2 ⌄" and "On the clock 3 ⌄" fold with the chevron right after their
count, faint, down when open and right when folded. The Today · Inbox tray folded with its own
IconButton at the far end of the strip, between Trash and the filter, pointing **up** when folded.
It now wears the same chevron in the same place — right after "Inbox 0" — through a kit part
(`FoldChevron`, the glyph SectionHeader draws), so a fold can't be drawn a second way. Pressing the
open tab still folds it too.

Anchor: no ledger row; a consistency fix (P11 — one way to say one thing). No new name.

*Status: built 2026-11-16 on `claude/readiness-dials`. Driven at `?rail=offers` (open ⌄, folded ›)
and shown at `?kit`.*

**D-234 · 2026-11-16 · A missed block is never dropped for want of a perfect time.**
*(Reported by the operator at 10:15 the morning D-232 shipped: "still not seeing a repair coming
through for missed mathy work".)*

→ **D-232's repair was computed, then silently thrown away.** Read off the live account: the
8:30 Mathy block (untitled, a project's, two undone tasks) was found missed, but the composer
wanted what it always wants for project work: a 45-minute morning sitting with room around
meetings. The operator's week had no such hole left anywhere. `useWeekRepair` dropped any repair
with no options, so the block vanished without a word. P7 (only works with clean data), in the
exact case the repair exists for: a full week is when things slip.

→ **Now the composer's answer comes first, and if it has none, the plain gaps do**
(`plainGaps`): the first open stretch of the block's own length on each working day, today first,
never on a meeting or a block. On the operator's real week that offered Wed 1:30pm and Thu 8am.
The composer is unchanged; this only stops a repair from vanishing.

→ **An untitled block is named from what's in it** in every repair ("Create a candidate-name list
+ 1 more"), never "landed on Slot".

Anchor: D4. Strains nothing new. No new name.

*Status: built 2026-11-16 on `claude/repair-line`. Reproduced first by running `useWeekRepair` on
the operator's real week, exported read-only from the signed-in web app at 10:14: two repairs
came back, not Mathy; with the fix, three. Pinned in `tests/missed-blocks.test.tsx` ("a full week
never swallows a missed block"); the test fails without the fallback.*

**D-235 · 2026-11-16 · A meeting "lands on" a block only if it came after you placed the block.**
*(Operator, 10:44 on a Monday, looking at a Get ready card titled "Slot · OE Initiative Updates
landed… · Move to Fri 4–5pm": "its suggesting moving a read only calendar event… intelligence
needs to be more robust".)*

→ **What happened.** The card was moving the operator's own Gym + Shower block, not the meeting,
but it was titled "Slot" (fixed in D-234), so it read as moving the calendar event. And the
"break" wasn't one: the operator had dragged that block onto 11–12 at 10:30, on top of a
25-minute meeting that had sat there since 8:08. Repair treated a choice as an accident, and its
answer (Friday 4pm, for a gym block on a Monday) showed it.

→ **Landed now means arrived later.** A meeting breaks a block only if it was synced in, or
changed, after the block was last placed (`last_synced_at` against the block's `updated_at`).
Google and Microsoft 365 write a row only when it changes, so there it reads "when this meeting
arrived or last changed". iCloud rewrites every row each sync, so its meetings keep the old
behaviour (they always count), as does anything missing either timestamp. Never a false silence.

→ **A landed block stays on its own day first,** as a missed one stays on today (D-232): up to
two times on that day, then the rest of the week.

Anchor: D4 · A4 (am I lying to myself about this week: a repair that cries wolf teaches you to
ignore the line). Strains **P7** a little: the rule is sharpest on Google/M365 and falls back on
iCloud, and says so here. No new name.

*Status: built 2026-11-16 on `claude/repair-landed`. Checked against the live account read-only:
the Gym block was placed at 10:30 (`updated_at` 18:30Z); "OE Initiative Updates" last changed at
8:08 (16:08Z), so it isn't a break. Pinned in `tests/missed-blocks.test.tsx` (placed after → no
repair · arrived after → a repair on its own day, named "Gym + 1 more" · no timestamps → counts).
The events query now reads `last_synced_at`; the worker's REST layer has no read allowlist on
`external_events`, so the column is selectable.*
**D-236 · 2026-11-16 · The rail is one column: Today · Inbox folds in place like every section.**
*(Asked by the operator, after D-233: "well this is confusing because today inbox collapses to the
bottom" — chose A, a section like the rest, over keeping the drawer.)*

→ **One scroll.** The week, its projects and Today · Inbox now stack in a single scrolling column;
each folds in place under its header with the section chevron (D-233), and nothing drops to the
bottom. Today's ring stays pinned above the column (D-230); Capture stays pinned below it. The
Today · Inbox strip holds the top of the column while you read down a long list. This retires
D-209's tray, which folded the list to a strip above Capture and capped the week at 42% while open.

→ **The cost, accepted:** with Projects open and long, Today's list sits below it and you scroll
to reach it (or fold Projects). The day itself is never out of sight — the ring is pinned.

→ A reorder drag now auto-scrolls whatever actually scrolls under the list (`useListReorder`),
found once per drag.

Anchor: no ledger row; consistency (P11). No new name.

*Status: built 2026-11-16 on `claude/readiness-dials`. Driven at `?rail=offers`: folded, the strip
sits under Projects; open, the list flows below it in the one scroll; at 520px tall the column
scrolls with the ring pinned.*

---

**D-237 · 2026-11-16 · Above the day, a finish also gets a statement: Week landed · Shipped ·
Shipped (the stage). Amends D-230 / D-231.** *(Asked by the operator: "I finished all the tasks for
today and was a little underwhelmed… finishing all the tasks for today is kind of a big deal, but
we need to be commensurate with day, week, projects, and initiatives" — then, of a first build that
drew its own marks: "should we involve the rings since that's already in the UI".)*

→ **What was still flat.** D-230/D-231 made every finish land where it happens, sized by tier: the
day's ring closes on the rail, the week's ring on the project deck, the Seal stamps a shipped
project's crown row, an initiative's card. Each is right, and each is the size of the row it lands
on. A week's slate, a project carried for six weeks and an initiative carried for a quarter all
finished at the same physical size as a tick, and two of them land on a surface you may not have
open (the week's ring lives on the project deck).

→ **The upper three rungs also get a statement** (`lib/moments.ts` the rule,
`components/moment/MomentLayer.tsx` the drawing, `styles/moment.css`). An ink plate over the app,
on both shells: the thing finished set at 800 weight ending on the ember stop, louder by rung.
- **Week** — "Week landed." beside the week's `FinishRing` closing at 112px (its own `closeRing`,
  week tier), the week's projects under it, each one's crown `ProgressRing` closing. Fires when
  every project on `useWeekCrown` has a verdict.
- **Project** — a wider plate: its `FinishRing` closes from how much was done, then **the Seal**
  lands on it (`stampOn`); its name at 64px, "Shipped · started Oct 3 · 6 weeks". Fires on the
  *ship* — the stored status — not on the last task, which makes it ready to ship, not shipped.
- **Initiative** — the whole stage: its ring closes at the quarter's tier with the Seal, its name
  up to 104px, each of its projects' rings in turn; one it shipped without stays at its true fill
  (P7).
**The day keeps its own close** — the rail's `DayCrown` and the phone's "Done at 3pm" — and gets
no plate: it is the one finish that happens where you are already looking.

→ **Nothing new is drawn or moved.** The rings are `FinishRing` and `ProgressRing` (lifted out of
`WeekPanel` into `components/progress/` so the crown and the plates share one drawing), the full
stop is the kit's `Stop`, the stamp is the Seal, the motion is `lib/celebrate`. While a stage is
mounted, `seal` / `sealInitiative` leave the stamp to the plate — one Seal, not one under the scrim
and one on it. The plate sits under the celebration layer (z 85 < `.k-ring` 89 / `.k-spark` 90 /
`.k-seal` 91) so the sparks and the stamp land on it. One act that reaches several rungs plays only
the highest. Any key, tap or time lets it go; the key still reaches the app.

**Held to P3/P9 the D-093 way.** A plate plays only within a few seconds of the user's own write
(`noteOwnAct` in `useTasks.complete`, `toggleTask`, and `updateProject` / `updateInitiative` to
complete). An echo, the assistant, a reload: still. **Strains P9** — knowingly; it is the request.
**D-203's refusals stand:** no sound, streak, level or running tally. Four no's: no pool; one new
name (**Week landed**, glossary); it degrades on an empty account (no slate, no week rung); nothing
in it is about one account.

**Anchor.** **W6** ("Did anything move this week?") answered where the act happens; **D7** ("Did
I actually finish?") at the ship. No re-score: both were ✅ through the Review and Sundown.

*Status: built 2026-11-16 on `claude/finish-statements`, off master `c4b402b2`. Verified at
`?moments`: each plate's ring closes through `closeRing` (24 sparks and its outlines on a project,
the Seal stamped on the plate, the stop dropped), at 1735px and at 375px with no horizontal scroll.
Not driven on a live account (the dev server had no backend) and not run on a device. A first
build of this on a stale branch (`bf8c5312`, its own D-225) drew its own day statement and stamp;
it is superseded by this and was not merged.*
**D-238 · 2026-11-16 · The Worker path keeps up by asking what changed, not by re-downloading.**
*(Neon moved the account to Launch: one open Mac was ~1.5 GB/day of Neon data transfer against
Free's 5 GB/month. Asked: get well under Free without slowing the UI or weakening offline-first.)*

→ **A change feed, `sync_changes`** (`worker/src/syncFeed.ts`, client `src/lib/sync/feed.ts`). A
row trigger on every synced table logs `(user, table, key)` to `sync_changes`, so every writer is
covered (SPA, agent, MCP, capture, calendar sync, crons). The client asks "what moved since my
cursor?" on launch, on focus, once a minute while visible, and right after its own writes land, and
paints each row through `applyLiveChange`, the same field-LWW path Realtime echoes took. A hard
delete needs no tombstone column: the key moved and the row is gone, so it arrives as a DELETE. The
cursor lives in the query cache, so it is persisted in the same snapshot as the rows it describes.

→ **The lists it covers stop going stale on a clock** (`staleTime` Infinity while the feed answers).
Focus no longer refetches every list; a write no longer refetches every task list. A change that
can't be painted refetches only its table's keys, behind the outbox.

→ **Three fallbacks, all automatic.** No log on this Neon yet → per-table fingerprints, and only
moved tables refetch. Cursor unknown or older than the 14-day log → one full refetch. A Worker
without the RPC → the old clock (60s pull, refetch-on-focus) for the session.

→ **The biggest single cost wasn't rows at all.** Better Auth's runtime schema check introspected
every table and column on **every** authenticated request (a fresh auth instance per Worker
request): ~38 KB per call. Off for the session lookup behind every data call; kept on Better
Auth's own `/api/auth/*` routes (rare), where its first failed query is what makes a dead database
answer 503 fast instead of after several connect timeouts (`requestReuse.check.ts`).

→ **Cron, part one:** push-dispatch reads only accounts with a push device, and stops writing a
heartbeat row every minute. **Not done:** the minute tick still touches Neon, so compute never
sleeps. Holding a "next due" outside Postgres is the follow-up.

Measured locally (Worker + Postgres behind a byte-counting proxy; 1,509 tasks, 700 events), bytes
Postgres sent:

| | before | after |
|---|---|---|
| idle minute (one pull / one poll) | ~1.4 MB | 10.6 KB |
| idle hour | ~84 MB | ~0.64 MB |
| one focus after a minute away | 3.74 MB | 128 KB (feed + the uncovered queries) |
| one checkbox | apply_patch + every task list | apply_patch + one feed answer (~2 KB of rows) |
| phone edit → this window | ≤60s (by refetch) | 22s observed; ≤60s by the minute poll, at once on focus |

Anchor: no ledger row; this is cost, not product. Strains **P7** a little: an account on a Neon
without the log gets the fingerprint fallback, slower to settle a write. No new name.

*Status: built 2026-11-16 on `claude/epic-kalam-4e92f5`. **Manual migration pending:** the
`sync_changes` table, `log_sync_change()` and its triggers at the end of `worker/schema/neon.sql`
must be applied to Neon by hand; until then the feed answers with fingerprints. Pinned in
`tests/sync/change-feed.test.ts` and `worker/src/syncFeed.check.ts`. `npm run perf` on the same
local account: equal to or better than master on every interaction (the budgets themselves are
exceeded on master too there; they were set on the smaller dummy account). Left: postgres.js fetches
array types on every connection (~8 KB per Worker request; now the largest fixed cost), and the cron
gate above.*

**D-239 · 2026-11-16 · The minute cron asks a gate, not Neon: a quiet minute touches no database.**
*(Follow-up to D-238. Neon's compute autosuspends after five idle minutes, and the Worker's
`* * * * *` tick queried it every minute — so it never slept, and Free caps compute hours. Asked:
make a minute with nothing due perform zero Neon queries, without a reminder landing late.)*

→ **One Durable Object, `CronGate`** (`worker/src/cronGate.ts`), holds what used to be asked of
Postgres: per account, the next instant push-dispatch must look at it; the accounts a write has
touched since; when everyone is next re-planned; and the earliest calendar `next_sync_at`. The
minute tick asks it first (`runMinuteTick`, `cronJobs.ts`) and on a quiet minute returns without
creating a SQL client. Chosen over KV (decided with Phil): strongly consistent — a poke is seen by
the very next minute — and no namespace to create by hand; `wrangler deploy` makes it from the
`v1-cron-gate` migration. **Fail-open:** no binding or a DO error runs both jobs every minute, as
before.

→ **push-dispatch says when to come back.** It already plans every reminder in a 15-day window; it
now returns, per account, the earliest fire not yet due (plus the 30s dispatch lag), capped at one
day (the window minus the longest lead, so nothing can be planned past what was loaded), or next
minute when a send must be retried. A due minute re-plans only the accounts that are due or poked.
Reminders fire on the same minute they did.

→ **Writers poke.** One catch-all (`pokeGate` in `index.ts`, rules in `gatePoke.ts`): any non-GET
request that opened the database and wasn't refused (4xx) pokes the account it acted for — REST
writes and `apply_patch` from the app, the capture door, the agent and MCP, calendar connects and
the Google webhook. The change feed, client reminder claims, auth and cron routes are excluded.
Background writers poke explicitly: the calendar queue consumer (its accounts' reminders and the
next poll), inbound mail, and every daily cron (rollover moves `do_date`s). The rule leans to
over-poking: an extra poke costs one account's re-plan on a minute Neon is already awake for the
write. **Backstop:** everyone is re-planned at least hourly (Phil's pick over 15 min / 6 h), so a
writer that is missed costs at most an hour, not a silent reminder.

→ **Calendar polling is the other half, and it was the bigger one.** A poll every 5 min per Google
account would keep Neon awake by itself. Intervals (Phil chose "moderate"): **Google 30 min while
live watch channels cover every visible calendar** (the poll only catches a missed push), 10 min
when they don't; **iCloud 15 min; ICS 30 min**; failures back off as before. A wake also claims
accounts due within 5 minutes, so polls cluster on one wake instead of each account's own offset.
The in-app Refresh still syncs at once. Strains **P7** a little: an iCloud or unwatched-Google
change made outside Nuvo can now take up to 15 / 10 minutes to appear on a closed app (and an event
reminder for an event added in the last 15 minutes can be that late).

Anchor: no ledger row; this is cost, not product. No new user-facing name.

Not done: a reminder's own minute still wakes Neon (the claim and the device list live there), and
an account with iCloud still wakes it every 15 minutes. Neither was asked; both are the next lever if
compute hours stay high.

Measured locally (`wrangler dev` → byte-counting TCP proxy → a copy of the dev database; the cron
fired by hand through `/cdn-cgi/handler/scheduled`, one push device pointed at a local sink):

| | Postgres connections | bytes |
|---|---|---|
| a quiet tick | **0** | **0** |
| 17 ticks across the 5 minutes after three writes | 4 (the poke, then one per reminder) | ~3.5 KB up / ~11 KB down each |
| app edit (REST PATCH) → its reminder | fired 06:08:44, due 06:08:30 | |
| capture-door create (REST POST) → its reminder | fired 06:09:44, due 06:09:30 | |
| agent (MCP `create_slot`) → its reminder | fired 06:10:44, due 06:10:30 | |

(Ticks were every 20s, so "first tick after due" — the same rule the ungated minute used.) The
calendar half is proven on PGlite (`cronGate.check.ts`: one wake claims every account due in the
window, the next minute is quiet); the local copy had no calendar accounts.

*Status: built 2026-11-16 on `claude/quirky-bell-36b09c`, stacked on D-238's branch. No Neon schema
change. Deploy creates the Durable Object (migration `v1-cron-gate`); in Workers logs a quiet minute
leaves no `[cron]` line. Pinned in `worker/src/cronGate.check.ts` (65 checks: the state machine, the
poke rules, the intervals, the wiring, and 14 simulated quiet minutes running 0 SQL statements).
Found on the way, not fixed: the Worker's agent tools `create_task` / `schedule_task` drop
`start_time` (`agentExec.ts`), so the agent cannot put a task at a time through MCP today.*

**D-240 · 2026-11-17 · Fade past days: the week recedes behind today, except what's still owed.**
*(Asked by the operator, from a screenshot of a full week: "fade out days where it's been
completed … to increase locating immediately the user where they are", as an option in
Settings.)* A lived-in Schedule week is seven equally loud columns; finding today means finding
the orange date, then reading down a column that looks like the others.

→ **Settings → Schedule → *Fade past days*** (per device, off by default —
`hooks/useCalendarPrefs.ts`). When on, the desktop Schedule's **Week** and **Month** drop every
block on a day before today to 38% and dim those days' headers; hover lifts a block back. Faded
by **date**, not by completion — a past day is mostly meetings, which are never "done", so a
completion rule would fade almost nothing. The rule's other half is the point: **what's still
owed keeps full ink** — a late task (`evt-overdue`), an anytime task (`evt-open`), a slot whose
children aren't all ticked (`evt-open`), an all-day bar that runs into today. So the faded days
carry exactly one kind of bright thing: what slipped. The Day view is untouched (one column —
nothing to find today among). CSS over FullCalendar's own `fc-day-past` / `fc-event-past` plus a
`data-fade-past` attribute on the pane: no re-render, no element-memo dependency, opacity only.
Earlier today's blocks don't fade — the now-line already marks that edge, and an hourly fade would
mean re-rendering on the clock.

**Anchor.** Serves **D1** ("What's the one thing today that actually matters?") by making today
findable in one glance, and **W7** ("What's carrying over?") by leaving only the carried work lit
on the days behind you. Strains **P13** — the phone Calendar doesn't read it yet, so the switch is
hidden on the phone shell rather than shown dead; and **P16** — off by default means only people
who go looking get it; if it holds up, it should become the default and the switch go. Four no's:
no pool, no overlapping name, works on messy data (it reads only dates and done/open), not
operator-specific beyond being asked for by one.

*Status: built 2026-11-17 — `hooks/useCalendarPrefs.ts`, `CalendarPane.tsx` (the attribute, `evt-open`
on open anytime tasks and unfinished slots), `SettingsModal.tsx`, `index.css`. Verified in the dev app
on a staged week in light and dark: past blocks at 0.38, a late task and an 0/5 slot at full ink,
today and later unchanged, the switch toggling the grid live. Not yet on the phone Calendar.*

**D-241 · 2026-11-17 · `neon.sql` is generated from production, and a drift check runs before every migration.**
*(Asked: agent and MCP writes to `recurrences` and `event_domain_routing` fail in prod because
`worker/src/store.ts` writes `recurrences.rrule` and `event_domain_routing.id`, and prod has
neither. Fix the Worker, make `neon.sql` truthful, and add a guard.)*

→ **The cause was the schema file, not the two writes.** The cutover made production by copying
Supabase's tables. `neon.sql` was hand-written for the rehearsal, and every Worker check builds its
database from it. So the checks and every migration were tested against a shape prod doesn't have.
A `pg_dump --schema-only` of prod, diffed against `neon.sql` on an empty database, found that
`neon.sql` had only two columns prod lacks (`rrule`, routing `id`). Prod, in turn, had 92 columns,
four enums, a generated column, an identity column, ~45 constraints and ~25 indexes that
`neon.sql` lacked.

→ **One of those had already broken production.** `external_events.recurring_event_id` is
*generated* in prod (`raw ->> 'recurringEventId'`). The Google sync paths (`google/eventSync.ts`,
`events.ts`, `seriesRows.ts`) wrote it explicitly, so every changed Google event failed with
`cannot insert a non-DEFAULT value into column "recurring_event_id"`. Prod's `sync_log` shows it,
and the newest Google event in prod is from 2026-11-13 18:03Z. The writes no longer name the
column, and prod derives the same value from `raw`, which is the Google event.

→ **Worker writes now follow prod's shape, copied from the SPA.** Recurrences: the rule is
columns (`freq`, `interval`, `byweekday`, `anchor_date`…), the same fields `useRecurrence`
writes through `/api/data`. Invalid input returns null, never a 500, and `project_id` /
`domain_id` are now owner-checked. Routing: keyed `(user_id, event_key)`. `domain_id` (the
model's) and `manual_domain_id` (the person's) are written only when given, so setting one never
clears the other. `/api/data/event_domain_routing/:key` takes the event_key.

→ **`neon.sql`'s tables are generated** (`scripts/schema-drift.mjs --emit-tables`), so
`CREATE TABLE IF NOT EXISTS` matches prod column for column and constraint for constraint.
Applied on top of the prod copy it changes nothing. **`npm run check:schema-drift`** diffs it
against a live `pg_dump` of prod (read-only) and must be clean before and after any migration.
`--migration <file>` applies a migration to the dump copy in one transaction first.
Chosen over committing a prod snapshot for CI: a snapshot drifts too, and the repo is public. The
cost is that the check is manual and needs prod access. See [`schema-drift.md`](../schema-drift.md).

→ **The checks now run on prod's constraints.** Several fixtures prod would refuse had to change:
a step with a date, a start time with no `do_date`, a contact with no account, a task pointing at
a missing series. `pgliteSql.ts` now binds string arrays untyped, like postgres.js, so
`provider = ANY(…)` works against the enum. `worker/src/prodShape.check.ts` drives the agent/MCP
recurrence and routing writes and the Google sync write. It runs on PGlite in `check:worker`, and
on the pg_dump copy with `PROD_COPY_URL`.

Anchor: no ledger row; this is correctness of the backend. No new user-facing name.

*Status: built 2026-11-17 on `claude/busy-bose-dfc320`. **No prod schema change.** Proven on a
pg_dump of prod (`prodShape.check.ts`, 229 checks, against `nuvo_drift_prod`), and the old SQL
fails there as it does in prod. **Needs a Worker deploy** to bring Google sync back. Found, not
fixed: the agent's `create_recurring_*` / `update_recurring_*` tools are still stubbed
`{ ok: true, skipped }` in `agentExec.ts`, so no agent tool reaches the recurrence writes yet. A
local rehearsal DB made by an older `neon.sql` keeps its old shape (the upgrade ALTERs add missing
columns, not constraints). Rebuild it to match prod.*

**D-242 · 2026-11-17 · Focus: the rail narrows to the block you're in, and closes with the day's
ring. The old ⌘. "hide the panels" mode is retired.** *(Asked by the operator, from a real
Tuesday: "the number of tasks on left is overwhelming, I'm JUST focused on this block … a nice
little reward if we finish all tasks in focus mode … how to know what to focus on?" and "I really
just want to work on a few things. That focus mode previously is not good, we should get rid of
it.")*

→ **What it is.** ⌘. (or the Focus door beside the Today ring, or **Focus** in the bulk bar, or
**Focus** on a right-click — a task in the rail or on the calendar, a slot on the calendar) narrows
the rail to one sitting: a block on the calendar (a slot, or a lone timed task) or a few tasks you
picked. The hero is the kit's `UnitCrown` with the block's name; one line says the time left and
what comes after it ("37m left · then OE PermitHub stand-up at 9am", busy time read through
`toBusyBlocks`); the block's tasks render through the rail's own `TaskRow` wiring, and done rows
stay in place. The rest of the day folds to one line ("5 more today") that leaves focus.

→ **How it knows what to focus on.** In order: the rows you selected · the block on the clock now
(the one you stepped into last, if two overlap) · otherwise it **asks**: today's blocks still ahead,
then "Pick a few" from the day's open tasks. It never picks a block for you that isn't on the
clock (P4). The rule is `lib/focus.ts` (`dayBlocks` · `blockOnNow` · `readFocus` · `thenAfter`);
surfaces draw it.

→ **The reward is the day's, at the block's size.** The finish ring closes, the check draws, the
ember stop drops on the block's name, and the line says "Cleared at 8:48am. 12m to spare." Then
two acts: **Focus on the next** · **Back to the day**. Juice, not economy (D-199): it plays once,
only on your own tick, and counts nothing across blocks (N-04).

→ **What it replaces.** ⌘. used to slide the spine and the rail shut so the calendar went
full-bleed — a second way to do what railing the spine already does, under the name "Focus mode",
and it hid exactly the list you needed while working. Retired with its "Show panels" exit and the
toolbar week door that only existed while the rail was hidden. Two things called Focus would have
been P11's named failure; there is one now.

→ **Desktop only, on purpose.** The phone does not get Focus — the operator's call, 2026-11-17
("I don't think phone should have focus mode"). This is a deliberate exception to "every UI
change ships mobile-ready", not a gap to close: don't port it to `MobileShell`. An iPad wide
enough to wear the desktop shell (D-209) has it, because it has the rail.

→ **The pill — focus while you work somewhere else** (added the same day, asked by the operator after
a mock: "a very minimal version, maybe even overlay of the app"). Not a full-screen overlay: the work
in a block happens in other apps, so a Nuvo that covers the screen is either in the way or gone the
moment you switch. Instead one line — the ring, the task you're on, the block's line, its check —
in two places, ONE view (`focus/FocusPill.tsx`): inside the app, bottom-right on any page but the
Schedule (the rail already says it there); on the desktop, an always-on-top window over every app
while Nuvo isn't in front. That window (`focus.html`, its own entry) is a **mirror**: main reads the
focus, flattens it (`lib/focusPill.ts`), sends it over a Tauri event, and does what the pill's taps
ask with its own mutations — the pill never signs in, queries or writes, so the ⌥Space panel's
second session and its token-rotation hazard (lib/authSync) don't recur. It is a non-activating,
never-key NSPanel (`FocusPillPanel` in `src-tauri/src/lib.rs`): ticking it never takes the keyboard
from the app you're in. Not a list — the block's other tasks stay in the rail (one row, D-111); the
title takes you there.

→ **Anchor.** Ledger **D1** (*what's the one thing that matters?*), answered at the grain it is
asked inside a block. **Strains P9** (a reward), held the D-093 / D-231 way. Four no's: no pool (a
focus is a view, stored only in localStorage for the day it started); one name, and the old one
is gone; an empty account has no blocks and the picker says "Nothing open today" (P7); nothing
about one account (P16).

*Status: built, desktop rail (by decision — the phone doesn't get it). Typechecked; `tests/focus.test.ts` (the read model and the line);
driven at `?focus` (a block on the clock: ⌘. → the block, ticks, the close, Focus on the next →
the picker) and `?focus=idle` (the picker); the picker and "Focus on 2" driven on the local dev
account without completing anything. Right-click → Focus (added the same day, asked by the operator: "entry should be right clicking
task or slot") rides the one task menu (`TaskActionsMenu`, rail and calendar, `⌘.` inside it) and
the calendar's slot menu, offered only for today's work and never inside a focus; on a selection
it reads "Focus on N". Driven: the rail menu (one task, a selection of two, ⌘. in the menu) and a
calendar task's menu on the dev account; the slot item was not driven (no slot on that account
today). The pill: driven in the dev app on the dev account (Projects page, a picked focus of two, the title
back to the Schedule) and at `?focus` (ticked to the close from the pill, the rail closing with it);
the desktop window, run with `tauri dev` from this worktree on the dev account: with TextEdit in
front, main logged `show` and the window list had the pill on-screen at the floating level, 384×74,
bottom-right; hiding Nuvo (NSRunningApplication.hide, ⌘H's call) left it on-screen with the main
window gone — `canHide = false`, since ⌘H hides every window an app owns. The operator then ran
it on their own machine — switching apps and ⌘H — and confirmed it works. **Not done:** the pill can't be
dragged; its line is cut at 360px; a "Focus" act in the calendar block's own popover; the rail's slot header
has no right-click; the
focused block is not marked on the grid. Not driven on a real account's data.*

**D-243 · 2026-11-17 · A Google calendar syncs on its own: one broken calendar no longer freezes
the account, and a calendar Google no longer lists is dropped.** *(Asked: one production Google
account had failed every sync since at least 2026-10-16 with "refusing to sweep N stored events …
the provider returned no events at all", on two `@import.calendar.google.com` calendars. Because
one calendar failed, the account's other calendars stopped updating too.)*

→ **The empty answer was ours, not Google's.** Google listed both calendars' events fine (read
through the Calendar connector, 2026-11-17). The calendars' sync tokens dated from 2026-08-17 and
Google had expired them, so it answered `410`. The 410 branch in `syncCalendar` restarts the
listing with `continue`, but it sat inside `do { … } while (pageToken)`, and with `pageToken` just
cleared `continue` **left the loop having fetched nothing**. The window sweep then compared zero
events with 59 and 317 stored ones and the mass-delete guard (`sweepSafety.ts`) refused, correctly.
Under the guard's floor (25 rows) the same path **silently wiped** a calendar's window instead.
The dead token was never replaced, so every poll replayed it. The legacy Supabase `google-sync`
had the same loop, which is why the calendars stopped on 2026-08-17, before the Worker cutover.
The loop is now `for (;;)` with an explicit `break`, and a 410 also clears the stored token.

→ **Each calendar succeeds or fails alone** (`syncCalendars` in `google/sync.ts`, all four sync
modes). Before, the first failure threw out of the loop: the calendars after it never synced and
**no calendar's new sync token was saved**, because `saveCalendars` came after the loop. Now a
failure is written on that calendar (`sync_error`, `sync_error_at` in `calendar_accounts.calendars`,
cleared by its next good sync, exposed in the account status), logged once to `sync_log`, and the
rest carry on and save. The account counts as synced if any calendar synced. Only when every
calendar fails does it back off, as before. An auth failure (`GoogleAuthError`: no refresh token,
or the refresh refused) stays account-wide and is not smeared onto each calendar.

→ **A calendar that is really gone is dropped, with its events.** It needs two answers that agree:
the events list says `404`, **and** `GET /users/me/calendarList/{id}` says `404` (deleted,
unsubscribed, or access lost). Then Nuvo stops its push channel, removes it from the account and
deletes its stored events (`dropCalendar`, a locked read-modify-write so a concurrent save can't
bring it back), and logs `calendar-gone`. A 404 from the events list alone keeps the calendar and
its events and records the error. A blip must never delete. That's the guard's lesson, applied to
a whole calendar.

→ **A 401 refreshes once and retries** (`gFetch`). The sealed access token's expiry can say "alive"
while Google says otherwise (revoked, minted under a rotated client secret, clock skew). Before,
that answered 401 until the token aged out. A refresh that Google refuses with `invalid_grant`
still marks the account for reconnect.

→ **Rejected: loosening the guard, or skipping the sweep after a 410.** The guard did its job. It
was the only thing between this bug and 376 deleted events. And a 410 re-list is the one moment
a sweep must run, or deletions missed while the token was dead never land.

Anchor: no ledger row. This is backend correctness ("is my calendar true?", P7: it must hold on a
lived-in account with stale tokens). No new user-facing name. Nothing yet *shows* `sync_error`.

*Status: **shipped 2026-11-17** — PR #173, Worker version 7354bc44 (now 3dea2cd6). In production the
stuck account's next run re-listed both import calendars, all five of its
calendars synced clean, and its backoff reset to 0. Built on `claude/distracted-hermann-797ba7`. `worker/src/googleCalendarSync.check.ts`
(40 checks, in `check:worker`) replays the account: a lone 410 calendar (the old code wipes it to
`[]`), a mixed account with a 500, a gone calendar, a 404-but-listed one, two expired tokens across
pages and a stale access token, a recovery run, an all-fail run and a dead grant. 24 of its checks
fail on the old code. **No schema change. Needs a Worker deploy.** Read-only in prod: nothing written.
Once deployed, the next poll should re-list both import calendars in their window (sweeping events
deleted upstream since August) and save fresh tokens. The client shows a calendar's `sync_error`
since D-244.*

**D-244 · 2026-11-17 · A calendar Nuvo can't read says so in Settings, with how long, a Retry and
the switch to hide it.** *(Asked: D-243 records a failing calendar's `sync_error` on the calendar,
but nothing in the app read it, so a calendar that kept failing went stale without a word.)*

→ **Settings → Calendars, on the calendar's own row, both shells.** Under the calendar's row, in
`--danger`: **Not syncing for 3 days** (or *since Aug 17* past 60 days, or just *Not syncing* when
it never synced), then **Retry**. The other way out is the switch already on that row: hide it.
The phone mounts the same pane in its Settings sheet, so it's one component. The line wraps to its
own full-width line under the row so the words never truncate at 375px (the domain picker left
the name column about 90px). Retry is 44px under a finger.

→ **"For how long" counts from the last good sync (`last_synced_at`), not `sync_error_at`.** The
Worker rewrites `sync_error_at` on every failed attempt, so it would always read "a few minutes"
while the events were three months old. The rule is `calendarSyncFailure` (`lib/calendarSync.ts`).
The Worker's own message (`events list <id>: 500`) is only the line's tooltip, never its words.

→ **Retry runs the ordinary refresh** (`calendar-refresh`, every calendar), then reads the row the
Worker wrote back and says **Syncing again** or **Still not syncing**. It never guesses from the
HTTP answer, because a refresh that "succeeds" can still leave this calendar failing.

→ **Said once.** A hidden calendar doesn't show the line (you've taken it off the board), and
neither does any calendar of an account that **needs reconnecting**. Its Reconnect already says
it, and Retry can't help there (the refresh skips that account). Found in the dev app: the first
build showed "Not syncing · Retry" on every row under a red Reconnect.

→ **Not built: a mark anywhere outside Settings.** No banner, no badge, no dot on the Schedule. P9
(quiet by default) is the reason. A calendar failing is a fact about plumbing, and
`ReconnectBanner` already covers the account-wide case, where nothing syncs. Revisit if someone
misses a stale calendar because Settings was the only place it was said.

→ **Hiding doesn't stop the Worker trying.** Nuvo's hide is `user_settings.hidden_calendar_ids`.
The Worker syncs by Google's own `visible`, so a hidden failing calendar keeps failing quietly and
logging to `sync_log`. That costs little, and the moment it recovers, its events are already there
when you show it again.

Anchor: no ledger row names it. It protects **D3** ("I have 40 minutes — what fits?") and **W1**
("Can I actually carry this week?"), which both read busy time off the calendar and answer wrongly,
without saying so, when one calendar is frozen. **P7**: it must hold on a lived-in account with
stale tokens (the account that prompted D-243 was frozen since August). **P16**: any account can
lose access to a shared or imported calendar. Strains **P9** (a red line), mitigated by living only
in Settings. Four no's: no pool, no place. One new name, **Not syncing**, which is not
**Reconnect** (the account's act). Works on dirty data by definition. Not the builder's account
only.

*Status: **shipped 2026-11-17** — PR #174, live on the web app with master; D-243's Worker is deployed,
so `sync_error` is written in production. Built on `claude/intelligent-brahmagupta-66a235`, stacked on D-243 (PR #173).
Driven in the dev app against the local Worker with a seeded account (one calendar failing since
Aug 17, one for 3 days): desktop and 375px, Retry ("Still not syncing"), hide into the drawer and
back. `tests/calendar-sync-failure.test.ts`. Not driven against a real failing Google calendar. Its
words only appear once D-243's Worker is deployed and writes `sync_error`.*

**D-245 · 2026-11-17 · A quiet feed poll is answered at the edge: an open app no longer keeps Neon awake.**
*(Follow-up to D-238/D-239. Neon bills compute for every hour it is awake and suspends only after
five minutes without a query. After D-239 the cron was quiet, but every open window still asked
`sync_changes` once a minute, and each answer cost a session lookup, a planner-user lookup, a
postgres.js type fetch and two `sync_changes` reads. Asked: make a quiet poll cost zero Neon
queries, without making a phone edit take longer than about a minute to reach the Mac.)*

→ **One Durable Object, `SyncMarker`** (`worker/src/syncMarker.ts`, binding `SYNC_MARKER`). It holds
a clock that every write "poke" advances; per account, the clock of its last poke and a **proof**
("as of clock C, Postgres said nothing of this account's moved above cursor F"); and a hash of
each session credential Postgres has verified, mapped to its account. `rpc/sync_changes` asks it
first (`handleSyncChanges` in `rest.ts`): a known credential, a standing proof and a cursor inside
it → "nothing moved", answered **before any session lookup or SQL**. Anything else gets a ticket
(the clock now), the normal Postgres answer, and, if that answer is empty, a proof filed with the
ticket. A poke after the ticket voids it, so a write that commits while the feed query runs can
never be proven away.

→ **The rule it rests on: every write to a synced table pokes its account after it commits.** The
catch-all (`pokeGate`, rules in `feedPokeFor`) pokes, and awaits the poke, for every request that
opened the database except pure reads (REST GETs, the feed, contacts) and Better Auth's routes.
It runs after `closeIo` has closed the client, so the write has committed, and before the response,
so the writer's own next poll sees it. GETs count too, because an `app.all` route writes on any
method. Unlike the cron gate's rule, a refused request with a known account still pokes. Writers
off the request path poke for themselves: daily crons and inbound mail (everyone), the calendar
queue consumer and in-process calendar dispatch (every account they started on, success or not),
the first sync after connecting iCloud, ICS or M365 (it runs in `waitUntil`, after the response),
and the agent's streamed turn (its tool writes land after the response began). Sign-out forgets
its credential. `syncMarker.check.ts` scans `worker/src` for every place that opens a database
client, works past a response, or streams, and fails on one nobody classified.

→ **Persisted, not memory.** The first build kept the marker in memory. Locally it never once
answered at the edge: a Durable Object is evicted after a few idle seconds, and polls are a minute
apart. Every key is written before the object replies (output gate), proofs and pokes together,
so a restart changes nothing. Each record carries the incarnation that wrote it, and a record from
another incarnation is ignored.

→ **Where it can still be late, and what bounds it.** A poke that never reaches the object (a DO
outage after the write committed), or a writer outside the Worker (psql, a migration). Three
bounds: no proof or cached credential outlives **3 hours** (`PROOF_TTL_MS`); the poll after this
device's own write sends `p_fresh` and always asks Postgres; and **every app launch's first poll
asks Postgres**, so reopening the app always gets the truth. Fail-open everywhere else: no binding,
a DO error or timeout, lost storage → the feed asks Postgres as before. A signed-out session can
get an edge answer only until its credential is dropped or expires, and that answer is "nothing
moved", with no data in it.

→ **postgres.js `fetch_types` stays on** (the guard in `db.check.ts` stays). Measured: 8,137 bytes
down and 256 up per connection (a 331-row `pg_type` scan), against 529 bytes for the rest of a
`select 1` connection. Hyperdrive caching is off in production, so this does reach Neon. It can't
be turned off safely. Production's `calendar_accounts.provider` is the `calendar_provider` enum
(Supabase's core migration), and `calendar/store.ts` passes a JS array to `provider =
ANY(${providers})` on the calendar cron. postgres.js can serialize that enum array only through
the type list it fetches. PGlite runs `neon.sql`, which differs, so no check would catch the break.
With the marker an idle app opens no connection at all, so this cost now falls only on real work.

Measured locally: `wrangler dev` → a byte- and statement-counting TCP proxy → a copy of the D-238
account (1,517 tasks, 700 events). The real SPA was open in headless Chromium (visible), with master
and this branch side by side on twin database copies. (`wrangler dev` fires no cron by itself, so
this measures the app, not D-239's tick.) Idle numbers are the 11 minutes after launch, from a run
with nothing else touching either stack. Edit latency is from a 20-minute run where a second session
edited a task through the API at minute 10.

| | master | D-245 |
|---|---|---|
| statements, 11 idle minutes | 101 (9–10 every minute) | **9** (the first minute's poll, which files the proof) |
| Postgres connections | 22 | 2 |
| bytes Postgres sent / received | 117 KB / 24 KB | 10.6 KB / 2.1 KB |
| longest stretch with no query | 1 min | **10+ min** (to the end of the window) |
| idle hour, extrapolated | ~550 statements, ~120 connections | one poll's worth, then one per `PROOF_TTL_MS` |
| phone edit → Mac's feed | 30 s | 35 s (both bounded by the 60 s poll) |

In production (`wrangler tail`, 10 minutes, 2026-11-17 15:06 UTC) the D-239 cron was quiet 8 of 10
minutes, and the only thing reaching Neon every minute was the open Mac's `sync_changes` poll —
the one this change answers at the edge. Neon's endpoint never suspended during this session.

Seen once, not reproduced: in one 20-minute run the branch's page got a `reset` answer at minute 4
and refetched every list. That run overlapped six `wrangler dev` reloads, a build and the test suites.
A clean 12-minute rerun of both stacks held the same cursor throughout. A reset is the feed's safe
fallback, but it is the expensive one. If it shows up in production logs, look there first.

Anchor: no ledger row; this is cost, not product. Strains **P7** a little: a change written outside
the Worker can take up to 3 hours to appear on a device that stays open and never writes (a launch
or any write of its own catches it at once). No new user-facing name.

*Status: **shipped 2026-11-17** — PR #171, Worker version 3dea2cd6 (migration `v2-sync-marker` created
the Durable Object). First minutes in production: feed polls go `/check` → edge answer or one Postgres
read + `/prove`; no `[sync-marker] … failed` lines. Built on `claude/interesting-einstein-351ac2` (as
D-240; renumbered D-245 on rebase). No Neon schema change. **Measured after deploy: Neon still never
suspended** — its `last_active` moved every 5–6 min for 50 min. A 10-min `wrangler tail` showed no quiet
feed poll reaching Postgres; what did was calendar polls on staggered clocks. That is D-247. In Workers
logs, `[sync-marker] … failed` lines are the thing to watch. Pinned in `worker/src/syncMarker.check.ts`
(the state machine, storage round trip, poke rules, end to end on PGlite: an idle hour of polls is
0 SQL statements, a phone edit arrives on the next poll, every fail-open path; plus the writer scan)
and `tests/sync/change-feed.test.ts` (`p_fresh` on launch and after a write). `npm run perf` on the
same local account: identical to master, render for render (the same 17 budgets are exceeded on
both; they were set on the smaller dummy account). Scale note: one
object answers every account's polls; past a few hundred polls a second, shard it by account (the
credential map would move to KV or the Cache API).*

**D-246 · 2026-11-17 · The site gets its transitional CTA: `/method`, "How the ambitious get it
all done" — five habits, one system, a partner inside each. Answers
[Q-05](#3--open-questions-decide-these-deliberately).** *(Asked by the operator: explain the
methodology "in an interesting, compelling way"; then the frame, in his words — "4/5 habits of
ambitious people to get everything done… the story is how Nuvo does all of this in an integrated
way, and agentic connection to help along the way.")*

**The five habits, in the order work moves through them** (his list, reordered into the
pipeline): **01 Everything goes in one place** (capture) · **02 They plan in quarters, not just
days** (initiatives → projects → tasks) · **03 Everything has a time and a place** (a scheduled
task is the block; Sunday drafts the week into open hours) · **04 Every day is measured** (the
morning brief, the next block, the evening close) · **05 It all ties together** (pace,
Commitment, Friday's evidence). Each habit is stated as a practice anyone could keep, then *In
Nuvo* says how the app makes it the default, then a scene shows it.

**The story after the list.** *Five habits. Usually five apps* — notes, a board, a calendar,
memory, a spreadsheet — and the handoffs between them are where work gets lost: **Drift**
(brandscript §2, said on the site for the first time). Then the integration, shown rather than
claimed: **one task followed through all five habits** (typed Monday 8:02 → filed under Pricing
page → Tue 9–9:45 → done, with its prepared draft → the project reads 6 of 7, on pace). Then
**the partner**: one line per habit for what Nuvo drafts or prepares, under the rule *It drafts.
You keep.*

**Why a page, not a home section.** The home page shows *what* Nuvo does (D-186) and is already
long; this argues *why it has to be one system*, which is the job brandscript §5 gave the
transitional CTA.

**The home page wears the habits (same day, the operator's pick over folding `/method` in).** The
home page already showed all five, unnamed: Capture · The system · Plan the week · The day · the
honest part and Friday. So each of those sections now carries its habit as its label (`Habit 01 ·
One place` … `Habit 05 · Tied together`, read from `method/data.ts`'s `HABITS`, so the two pages
can't drift), Capture moved up ahead of the system so the numbers run in order, and a **five-habit
strip** after the manifesto links down to each section and over to `/method` ("Why they only work
as one system"). `/method` keeps what the home page doesn't have: five apps and Drift, one task
through all five, and the partner. Rejected: folding `/method` into home — a longer page, and
reordering the pinned scenes (the system, the week) is the most fragile motion on the site.
Also linked from the nav and the footer.

**Three objections, led with.**
- **"Habits" is near a refusal.** Overview §2 says Nuvo is *not* a habit or streak tracker. The
  page uses "habit" only for the reader's own practice; nothing on it tracks, scores or streaks
  the person, and the tracking in habit 05 is of projects against dates. If the word starts
  pulling the product toward streaks, the frame is wrong, not the refusal. **P11:** Memory's
  Rhythm also says "habits" (recurring calendar patterns); the site word is not an app name.
- **The partner is not a chat.** D-201 removed the chat; every partner line names an act inside
  the work (capture parsing, the new-project scaffold, Plan the week's draft and Memory's hours,
  Prepare ✦, the Review's narration and the Find). No "Ask Nuvo" on this page. *Fixed the same
  day on the home page too:* the Day chapter's 1:10pm "Ask Nuvo" chat became **Nuvo offers** —
  the app's own hold offer on the two tasks a long meeting knocked off the day ("Schedule 3:30pm ·
  the first time that fits" / "today is full; the next time that fits", Schedule · Not now) — and
  Memory's chat bubble became Plan the week's draft landing in the kept Deep work slot. `/method`'s
  partner section gains the one way left to *talk* to Nuvo: connect your own assistant (master's
  `NuvoConnect`). **Still stale:** `Support.tsx` documents Ask Nuvo in two places.
- **Strains [P7](./principles.md).** Habits 03 and 05 lean on a pace "you've proven"; a
  brand-new account has none, and the page's example week is a lived-in one.

**Honesty.** No statistic anywhere. Every number is one example world (`method/data.ts`): the four
projects' pace sums to 19h against 17 open hours for the 112%, and the thread's "6 of 7" is the
same project Friday reports.

*Status: built in `marketing/src/method/` (`Method.tsx`, `data.ts`, `method.css`, `motion.ts`),
routed and prerendered at `/method`. Typecheck + build + prerender green. The prerendered page (the
no-JS final state) was viewed at desktop width and at 375px: single column on the phone, no
horizontal overflow. **Not run:** the scroll motion in a live browser (no dev-server slot was
free), a real iPhone.*

**D-247 · 2026-11-17 · Background work lands on a shared clock, so an idle hour wakes Neon twice.**
*(Follow-up to D-239/D-245. With quiet feed polls answered at the edge, production Neon still never
suspended: its `last_active` advanced every 5–6 minutes. Eleven calendar accounts each polled on their
own phase — every one re-armed `now() + interval` after its own sync, so their next times were spread
over ~11 minutes and stayed spread forever — and the cron gate woke once per spread-out account, about
every five minutes, which is exactly Neon's suspend timeout. The hourly full run added a wake of its
own at whatever minute the last one had ended.)*

→ **Polls snap to a 30-minute clock (:00 and :30).** `nextSyncAt` (`worker/src/google/owned.ts`), used
by `markSyncResult` for every provider, rounds `now + interval` to the nearest point of
`WAKE_GRID_MS` (`cronGate.ts`). **D-268 retired the 10-min grid:** every provider now uses the 30-min
clock (Google watched or not, M365, iCloud, ICS). The gate already wakes `CAL_PULL_MS` early and claims everything due by then (D-239), so every
account on a grid point is polled in one wake. → **The full run joins it:** `nextFullRunAt` puts the
backstop on the minute the gate wakes for a grid point, inside the 60-min cap, instead of a cap after
the last one. Nothing else about the gate changes; pokes still wake it at once.

What it costs: a 30-min poll is now 15–45 min after the last (exactly 30 once aligned), and one
account's first poll after deploy may come early to join the clock. Google accounts with live push
channels hear about real changes by push, so the poll is their backstop; an ICS feed can be up to 15
min staler than before. Strains **P7** slightly for feed subscriptions. No ledger row (cost), no
user-facing name, no schema change.

*Status: **shipped 2026-11-17** — PR #176, Worker version 2748a30f. **And the real culprit:** with it
live Neon still never suspended, and `pg_stat_activity` showed a connection querying `user_settings` one
second after every minute. It was the **`nuvo-preview` Worker** (the cutover rehearsal, last deployed Nov
12, before D-239): `env.preview` had no `triggers`, so it inherited the minute cron and ran production's
reminder and calendar jobs a second time against production Neon (its `DATABASE_URL`) with no gate.
`env.preview.triggers.crons` is now `[]` (deployed as preview 6fdf2654; `wrangler triggers deploy` with an
empty list did not remove them, a full `wrangler deploy --env preview` did). A preview must never
inherit crons while it reads production. Built on `ship/status-lines`. Pinned in `worker/src/cronGate.check.ts` ("The shared
wake clock": every phase of a 30-min account lands on :00/:30 within 15–45 min; once aligned it stays
30 min even when pulled 5 min early or run 90 s late; the full run lands on a wake minute inside the cap).
**D-268** (2027-01-01) dropped the 10-min grid and the `*/10` Notion cron — see below.*

---

**D-248 · 2026-11-17 · Unschedule: clear a span of the calendar in two clicks and one act.**

Origin ⓟ: *"other priorities came up. i needed to 'clear my calendar' quickly — i didn't find
any good options within Nuvo."* Held against the code before a line changed: the grid already
had a selection (D-158), but **its right-click moved one block** — When and Move were handed
`[taskMenu.task]`, so only *Make one slot* and ⌫ reached the rest. Five blocks lit, one moved.

→ **The menu speaks for the selection.** Right-clicking a task inside a lit selection (grid or
rail) opens the same `TaskActionsMenu` in a group mode: titled *N tasks*, carrying Mark done ·
Today / Tomorrow / Next week · Anytime that day · When… · Move to… · **Unschedule** · Trash. What
only makes sense for one task (Open, Rename, Duplicate, → Event, Focus) steps aside. A day act is
one undo (one coalesce key per menu, whether a row moved by its clock or its day). Trash is left
out when a series is in the selection — one scope question each, never decided in bulk (D-158).

→ **⇧-click takes a span; ⌘-click takes one.** On the grid ⇧ used to mean the same as ⌘. It is
now the rail's rule: every block on screen between the anchor and the one you clicked, in time
order, and the anchor stays put so a second ⇧-click redraws the range. Clearing an afternoon is
click its first block · ⇧-click its last · `u`.

→ **One word: Unschedule.** Four controls did this act under four names — *Return to inbox* and
*Back to its project* (the menu), *Inbox* (the bulk bar), *Clear the date* (the bulk bar's When).
All four are now **Unschedule**, on `u` in every task list (`useTaskListKeys`) and on the grid,
through one hook (`useUnschedule`) and one set of words (`lib/unschedule.ts`). The write is
unchanged — `backToInbox`, D-063a's routing — and D-063a's lesson is kept by the toast, which
names the destination (*Unscheduled 4 — back to Inbox*, or *each back where it came from*).

→ **A slot unschedules too** (added the same day, after the operator right-clicked a slot and
found no way off). A slot is time on the calendar, so it answers the same word: its tasks go back,
each where it came from, and a **one-off** slot comes off — one undo brings the slot back as
itself (same id) and its tasks back into it. A **repeating** slot keeps its place: it is a
rhythm, not today's plan, so only its tasks come off and the toast says *1 repeating slot kept*
(skipping one day stays *Delete slot… → This occurrence*). On a slot's menu, on `u` over a slot,
and inside any selection that holds one.

→ **It says what it left alone.** A span over an afternoon catches meetings. Unschedule never
touches them and counts them: *Unscheduled 4 — back to Inbox · 1 slot cleared · 3 events left
alone*. Taking a meeting off your calendar is declining it, which carries a guest notice — never
in bulk.

**Language considered.** *Move back to inbox* (the operator's first word) is wrong for project
work, which never goes to the Inbox (D-063a). *Clear* reads as delete. *Off the calendar* is
accurate but is a phrase, not a verb. *Unschedule* is the literal inverse of the act that put it
there, and it pairs cleanly against *Anytime* (keeps the day) in the same menu.

**Anchor.** Opens and closes **D9** (new, Daily: *my day just changed — what comes off, and where
does it go?*), the day-scale twin of **W3**. Strains **P11**: *Unschedule* sits beside *Anytime*;
mitigated by retiring four names for one and by the two standing side by side in one menu, where
the difference (keeps the day / doesn't) is read. No new pool — the destinations are the Inbox and
the backlog, as before. Degrades on an empty account to the single-block menu (P7). Nothing that
holds only in the builder's account (P16) — though the operator's own screenshot was mostly
meetings, which is exactly why the toast counts them.

→ **Project time: one item, not two.** *Can't get to this…* (D-150) sat beside Unschedule on a
project block, and its first act — *Free just this block* — was the same write. Two names for one
act is the P11 failure this decision exists to fix. So a project block's menu has ONE item,
**Unschedule…**, which opens the same card: **Just this block** · *Move it to next week* · *Take it
off this week*. The ellipsis is the tell that it asks; a plain slot's **Unschedule** doesn't. Inside
a selection it is the plain act over the whole selection — moving a project to next week is one
project's decision, never a group's. The slot inspector and the phone's block sheet say
**Unschedule…** too, and the block's toast reads *Unscheduled Thu 2–4pm — 3 tasks back to the
project*. The Week's Plan row keeps its own two acts: it is a project, not a block.

**Not done, on purpose.** Events (above). A
selection on the **phone's calendar**: the phone reaches the act through Tasks → Today → hold →
**Unschedule**. A "clear from now" gesture that needs no selection — worth its own pass if the
span gesture proves too fiddly under a real afternoon.

*Status: built 2026-11-17 on `claude/unschedule` — `lib/unschedule.ts`, `hooks/useUnschedule.ts`,
`TaskActionsMenu`'s group mode, the grid's `rangeToBlock`, `u` in `useTaskListKeys`, the bulk bar.
Guarded by `tests/unschedule.test.tsx`. When the QA catalog lands, QA-TASK-12's bar list reads
**Unschedule** where it said **Inbox**.*

**D-249 · 2026-11-18 · Cut Neon transfer: cacheable REST, deltas, a session routing map, a quieter desktop pull.**
*(Follow-up to D-238 / D-239 / D-245. One lived-in desktop still moved 1–1.8 GB/day through Neon:
calendar ranges ~0.5 GB, the routing map ~0.37 GB, sprint tasks ~0.14 GB, push-dispatch ~82 MB.
Asked: cut that transfer and let compute suspend, without changing what a shipped iOS/desktop
client sees.)*

Not a Question Ledger row — this is the planner staying cheap enough to run. Strains nothing
user-facing; the four no's do not apply.

→ **REST reads no longer call `now()`, except for 90s after that user wrote.** Hyperdrive
skipped every `json_agg` body because `rest.ts` selected `now() AS read_at` to bust the
cache. Freshness is `X-Read-At` (Worker clock) and the change feed. Hyperdrive does not
invalidate on writes (max_age ~60s + SWR ~15s), so a GET for an account that wrote in the
last 90s appends `now() IS NOT NULL` and is uncacheable — otherwise a shipped client that
refetches after a mutation would paint the pre-write list over optimistic state. Live as
soon as the Worker deploys.

→ **Additive `Prefer: nuvo-delta` + `nuvo_since`.** Old clients never send either, so they keep
getting the PostgREST array. A new client gets `{ updated, ids, read_at }` (or `{ reset: true }`):
rows newer than the cursor plus every live identity, so a delete is a missing id without a
tombstone column. Events stamp `last_synced_at` on PATCH so a desktop retime appears. Unknown
Prefer on an old Worker is 400; the client falls back for the session.

→ **`event_domain_routing` is session-once.** `staleTime: Infinity`, painted by `applyLiveChange`
(the feed used to miss it because `oldFor` sent `{ id: key }` and the table has no `id`). Empty
verdicts stay in the map so the AI router does not re-ask, which retired the second paged
`select=event_key` (452 KB). Focus/poll skip the root. Local upserts patch the cache; they no
longer invalidate the whole table.

→ **Desktop pull is five minutes.** Focus still asks the feed immediately. The `* * * * *`
cron stays for calendar-dispatch (a due poll must be claimed that minute). CronGate answers
first: a quiet minute is zero Neon queries — calendar-dispatch, CronGate itself (a Durable
Object, not Postgres), and the push-dispatch EXISTS. Push-dispatch shares the trigger but
lists only `enabled` users with a `push_subscriptions` row, and loads `hidden_events` per
user rather than in the listing. Without a gate it runs at most every five minutes, and
not at all while a previous listing found nobody to notify.

*Status: standing. Client savings need a release; server savings (Hyperdrive with
write-epoch bypass, push listing, quiet-minute 0 SQL, delta endpoint) go live with the
Worker.*

**D-250 · 2026-11-17 · Hand a task to an agent you own: one act, one brief, two answers back.**

Origin ⓟ: *"some of these tasks i want to send to Grokbot to do… right click a task and send to
grokbot"*, then: *"it's like a connector you add in settings, and then it's agents you can
delegate tasks to… that whole bidirectional setup handles the completion, incompletion."*

**What the agents can actually take in (researched 2026-11-17, secondhand, no vendor docs).**
Grok Bot is the only one with an inbound trigger: a routine webhook
(`api2.cursor.sh/automations/webhook/<routine>`, `Authorization: Bearer crsr_…`). Its body is
reported as unreliable and a 200 can still mean nothing ran, so it is a **doorbell**, never the
payload. Muse, Claude Duet and dots have no webhook; all four can be MCP clients, and Muse and Duet
check their connectors on a schedule. No agent has a share-sheet or URL-scheme intake. So the one
shape that serves all of them is **pull over MCP, plus a doorbell where one exists** — and Nuvo
already speaks MCP to an agent the operator owns (D-112).

→ **The agent is a Full account token that takes hand-offs.** Settings → **Apps & devices**: a
Full account token gets a switch, **Takes hand-offs**, and an optional **doorbell** (URL + key; the
key is sealed like every other provider secret and never read back). No new settings section, no
"agents" or "connector" word (P11 — D-112 already chose *Apps & devices*). The token is the agent's
identity: each agent sees only the tasks handed to *it*.

→ **The act is *Hand to <name>*.** On a task's right-click menu and the phone's task sheet. It
asks for one optional line ("use the Q3 numbers"); ↵ hands off with or without it. The task is
marked **With <name>**, its clock time comes off (the day stays — it is no longer your hour), and
it stops counting toward the week's demand. **Take back** undoes it. *Delegate* was refused because
it is already an energy bucket (`lib/energy.ts`); *Send* already means "out to a person" (invites);
*Ask* is the old chat's verb and reads as a question, not a job.

→ **The brief is everything about the task, assembled once** (`buildHandoffBrief`, pure): the task
and its steps, your line, its project (outcome, the other open and done work), its domain, deadline,
how often it has rolled, earlier hand-offs and why they came back, and how to answer.

→ **Two answers back, over MCP.** `report_handoff(done)` completes the task — it reads **Done by
<name>** with the agent's note. `report_handoff(back)` returns it to you as it was, the note kept on
the hand-off. Nothing else about the task is the agent's to change through this door (it still has
the full tool list, as before).

**Anchor.** Opens **D10** (new, Daily: *can something else do this so I don't have to?*). Strains
**P12** (single-player): the agent updates state. Mitigated by what D-112 already established — the
agent is a tool the operator owns, holding the operator's own token; nothing is shared, assigned or
permissioned, and the task never stops being yours. Strains **P3**: an agent closing your task.
Mitigated by the visible *Done by* mark, the agent's note, and undo. **P16** — the act appears only
for agents the account has added; a fresh account sees nothing and loses nothing. No new pool: a
handed task stays where it was, with a mark. **N-22** holds: one generic mechanism, driven against
Grok Bot first; no agents wall on the site until a second one has been driven.

*Status: built 2026-11-17 on `claude/agent-handoff` — migration 96, `_shared/handoff.ts`,
`worker/src/handoffHttp.ts`, the MCP tools, the menu and sheet acts, Apps & devices. Not yet applied
to Neon or deployed; not yet driven against a live Grok Bot routine. Spec:
[`handoff.md`](../handoff.md).*

*2026-11-18 — driven locally end to end (hand → back with a note → hand → done). The drive found
that a handed task still counted as today's own and still asked for a time; it now leaves the day
(`dayReadiness`, both runtimes), the crown's loose work and Find time's holds. **Open (P11):** the
task popover already says *Hand the pre-work to Nuvo*; two "hand" acts now sit one section apart.*

*2026-11-18 — live: migration 96 applied to Neon after a clean drift check (backup branch
`pre-handoffs-20261118`); API Worker deployed from master `2f11fd02`. Waiting on the first live Grok
Bot round trip.*

---

**D-251 · 2026-11-18 · A slot's popover reads in two columns: the work inside it, then its facts.**

A slot is time that will hold several things — its tasks are why it exists — yet its popover was
the 352px inspector with the facts first: six rows of when, repeat, project, domain and reminder,
and the tasks squeezed into what was left at the bottom (where the key hint then ran out of room,
D-220).

→ **Where there is room beside the block (≥640px on one side), the popover is two columns**
(`SLOT_WIDE_W`): the masthead and footer span it; the tasks ("Inside" — the one task list, its keys,
its add box) take the wide left column; the facts become a property column on the right (252px),
their values wrapping under their icon. It is the record modal's own layout — tasks left,
properties right — at popover scale, so a slot reads as a small project for a block of time. The
choice is made once per opening from the block's place, so it never flips while you work in it.

→ **Without the room it stays the single column** it was. The phone keeps its sheet. The task
slide-out still unfolds beside the popover, and the key hint floats outside the popover's edge,
never over its columns.

**Anchor.** No new ledger row; it serves **D2** (*what's already decided?* — the slot's work is
what you open it to see) and the Schedule's own act. Strains **P14** a little: a 640px float covers
more of the week, which is why it only appears where it fits. Four no's: no pool, no name, no data
dependence, nothing tuned to one account.

*Status: built 2026-11-18 — `SlotPopover` (`SlideOver.tsx`), `.slot-pop-*` in `popovers.css`. Driven
on a local test account at 1600px (two columns, beside the block, the hint outside it) and at the
default ~1024px (single column). Not yet released.*


**D-252 · 2026-11-22 · The week's own door comes back to the rail: Plan the week · The plan · Review.**
*(Reported by the operator, on a Sunday: "I was trying to plan the week, but I don't even see the
option anymore.")*

→ **Finding first.** On the desktop rail there was no door to Plan the week. D-207 retired it ("the
Plan the week door it replaced", `rail-line.md` §9) and left the line as the only way in: Plan
reached you as a Get ready card, "starts by your choice; the line only invites when work has no
time". Then D-219 quieted the line while the Scheduled dial is open, and the dial stopped opening
Get ready. A Sunday with ten things still needing a time is exactly that state: no line, a dial
that scrolls to tasks, and no button. The same gate hid **Review** on Friday (only a toast
announced it). A choice that is "yours" cannot depend on Nuvo having something to offer.

→ **The door returns, beside the line and not instead of it.** `WeekPanel` draws the host's week
door (`Plan the week` · `The plan` · `Review`, the word following the week's lifecycle, as
`Planner` already computed it) at the end of the week's eyebrow whether or not the host also
gives a line. The line stays the one door into **Get ready** (D-207 holds there); this is the
door into **Plan**, which D-207's own table says is "your choice".

→ **Not changed.** The phone has its own door (the Plan the week card, `MobilePlanWeek`). D-219's
quiet line stays: the dial still says the count, and a Get ready card still opens from the line
when the dial is full.

**Anchor.** Serves **W2 · W3** (where do this week's hours go; what do I drop). Strains **P8**
(say it once): a button and a line share the eyebrow's row, held by the line speaking only about
facts and the button only about the week's one lifecycle act. Amends **D-207** ("the line replaces
the button") for Plan only. Four no's: no pool, no new name (*Plan the week*, *The plan*, *Review*
exist), nothing that needs clean data, nothing tuned to one account.

*Status: built 2026-11-22 — `WeekPanel` no longer hides the door when `onLine` is given;
`tests/rail-offers.test.tsx` pins it. Not yet driven in the running app.*

**D-253 · 2026-11-22 · A group Plan the week built is a proposal you can correct: tick it, open it, move it.**
*(Reported by the operator, on a Sunday, from the plan: "sometimes there's a task in the inbox I've
already completed… it's asking me to put things in weeks that have already been completed", and "the
inbox grouping… need a way to move things around, either in other slots or one by one… a little
constricting, a little too biased, too much reading".)*

→ **Finding first.** The v2 rail listed what a block held as plain text (`BlockItems`: a title and
minutes) and offered only whole-block acts. Two corrections the old Sunday walk had were gone: take
one task out of its group (`removeFromRun`, still in the hook, no longer reachable here) and, never
built, say a task is over. A proposal you can't correct is a decision made for you (P3), and "Admin
batch" is exactly that: grouped by the verb or the domain, a bias, with no way to disagree except
dropping the whole block.

→ **A block's tasks are now the one task row** (D-111; `TaskListView` with no add box), so a task that
is already done is ticked right there (undoable, and `draftableKept` already drops done work, so it
leaves the draft by itself), and opening it edits it. A block that is one task, or a lone task that
needs a time, carries **Already done** beside its other acts. Each row's **⋯ Move** offers: another
loose block of this draft, by name and time · **On its own** (places by itself) · **Off the week**
(stays in the inbox, never re-offered). A project's work can only leave the week: it belongs to its
sitting. The receiving block is frozen into a run under a fresh id; the block a task left simply
re-clusters without it.

→ **Not done, and said so.** The copy ("No time found — it needs 1h in one go…", the reason line) is
unchanged: the fix for "too much reading" here is that you no longer have to read your way to a
correction. Moving to a *specific time* one task at a time is the existing **Pick a time** on a
block that has none. The phone's Plan the week (`MobilePlanWeek`) has no per-task correction yet;
`moveToBlock` / `leaveOut` are in the shared hook for it.

**Anchor.** No new ledger row: **D7** (did I finish, or just move it) and **W3** (what should I drop,
as acts on each plan row). Strains **the rail's law** (*decide, don't read*): more controls per row,
held by one ⋯ and a tick, nothing per row but those. Four no's: no pool (a task moves inside the
draft), no new name (*Done*, *Move*, *Off the week* exist), helps messy data rather than needing
clean, nothing one account's.

*Status: built 2026-11-22 — `PlanRail`, `useWeekDraft` (`moveToBlock`, `leaveOut`),
`tests/plan-move-to-block.test.tsx`, `tests/plan-walk.test.tsx`. Driven in the `?rail=plan` harness
(a group, its Move menu, a move into Replies — the lengths followed); not driven against real data.
Not pushed.*

**D-254 · 2026-11-23 · A slot is a quiet label over its tasks, and it leaves when the work is done.**
*(Amends D-178 part 2; finishes what D-188 started.)*
The Today list's slot header was a bold row with a ring in the check column. The ring *picked*
the group; it never completed anything, so it read as a task you could tick and couldn't.
Bold names plus a note (`2 left · 1h of 1h`) also made the rail louder than the tasks it
organised, and a finished block kept an "all done" row long after there was anything to do.

→ The header is now a **label**, in the section header's voice: 11px, muted, name left and span
right (`Admin · 9–11am`), the slot's hue on a dot. The note moves to the tooltip. The pick
ring is a **rounded square** (so it can't pass for a task's circle), shown on hover, under a
finger (`pointer: coarse`), or once something inside is picked. The label exists only while the
slot holds **open** work (`clockEntries`) — empty (D-188) *and* all-done blocks stand nowhere,
as "On the clock" itself does when it empties. What landed stays in the Done tail.

**Anchor.** Closes no new row; it relieves **P8**'s strain, which D-178 admitted (a second kind
of line in a list asking one question), by making the second kind quieter than a task rather
than louder. Four no's: no pool, no name; it degrades to the flat list with no slots (P7);
the objection that this is one operator's irritation (P16) is answered by the mechanism —
a ring that looks like a check and isn't misleads anyone.

**Rejected.** *A checkable header* (ring completes the whole block): the only option that
answers "I can't tick it", but it makes a slot something you complete, a new act needing its
own undo — not asked for. *A hairline rule* with the name on it: quietest, but faint in Light.
*No header, spine only*: the name survives only as a tooltip, and a phone has neither hover
nor the spine.

*Status: built — `lib/slotRuns.ts`, `tasks/SlotRunHeader.tsx`, `styles/rail.css`;
`tests/slot-runs.test.ts` updated (an all-done slot is absent). Driven at `?rail` (hover reveals the
ring, picking selects the group, bulk bar up) and `?rail=phone` at 375px (44px label, no
horizontal overflow). Not run: `npm run perf`, the live Schedule with real data. D-178's
"a finished slot reads all done" line is superseded.*

**D-255 · 2026-11-24 · A Get ready card can say "Done", and a repair says where its block is.**
*(Reported by the operator on the Schedule: "Does it give me an option to mark as complete? A lot of
times I'm not up to date, and sometimes everybody actually finished this." and "I don't know which
date it's referring to — I have basketball Tuesday and Wednesday, so I'm not sure which one is
flagging.")*

→ **Finding first.** Every Get ready card assumed the work had *not* happened: Move to, Schedule,
Keep it there, Not now. For a person who is behind on ticking, a missed block is usually a finished
one, and the only honest answer ("it's done") had no button. Second: the evidence line read
*"<meeting> landed on it · was Wed 8–9am"*, and the line truncates from the right — a long meeting
name ate the day, so two same-named blocks on two days were indistinguishable.

→ **Done.** `ReadyCard.done`, present on every card that stands for tasks (a repair with undone work
inside it, a hold, a loose slate piece, an inbox capture) and absent on cards about shaping or
noticing (a thin path, a Memory read). It finishes exactly the tasks the card stands for
(`Repair.work`), with the ordinary `complete` and its Undo toast (one toast for a block's several).
`D` on the focused card; a text act, not an icon, so it is found rather than guessed. It is not a
fourth way to "get ready" — it is the first card verb about the past.

→ **Where.** The evidence line leads with where: *"Was Wed 8–9am · <meeting> landed on it"*. Pointing
at a card rings the block where it is **now** on the Schedule, on its own day (`LocateTarget.dayISO`,
`slotIds` — D-226's locate), and pointing at the card's act draws where it would **go** (R3, which
chips had and cards did not). Nothing is written by either (P3).

**Anchor.** Serves **W3** (what breaks) and **A2** (what's about to blow up), honestly: a break that
isn't one stops asking. Strains **P8** (say it once) lightly — a fourth control on a repair card —
held by Done being the only one that is new. Four no's: no pool, no new name (*Done* is the app's own
word), nothing that needs clean data (it is what you do *because* the data is behind), nothing tuned
to one account.

*Status: built 2026-11-24 on `claude/ready-card-done-and-locate` — `tests/ready-cards.test.ts`,
`get-ready-rail.test.tsx`, `locate.test.ts`. Driven in the Get ready harness (`?rail=ready`,
`?rail=ready-phone` at 375px: Done at 44px, no overflow). **Not driven on the live Schedule** — the
ring and the day filter in `CalendarPane` have no test and were not seen on a real grid.*

**D-256 · 2026-11-24 · A deck card says what you can do about it: Move · Ship · Park, in weeks and quarters.**
*(Operator, on the project deck's Get ready: the Schedule's cards each had one action I could take;
"for projects and initiatives the buttons here are just Open, which is way more nebulous." Then:
"use language, not specific dates — we're thinking in weeks for projects and quarters for
initiatives.")*

→ **Finding first.** The deck cards that matter most — an overdue project, a bet at risk — offered
only **Open**, the one act the card itself already does (R1; `rowOffers` already refuses to chip an
Open). An overdue project is late, finished, or no longer wanted, and the card could answer none of
the three.

→ **Overdue project:** **Move to next week / 2 weeks out** (the nearest later week with room, the
drag's own write, ⌘Z), **Ship it…** (the card's `done` slot — it opens the ship assessment and
writes nothing itself, so shipping stays a judgment and the card stays if you cancel), **Park it**.
**Overdue bet:** **Move to next quarter / 2 quarters out**, **Mark complete**, **Park it**. A bet that
is merely *at risk* keeps Suggest projects / Open as its answer (it's about what's under it, not the
calendar) plus Mark complete and Park it. Shaping cards (a gap, a thin path) get none of these:
nothing about them has happened.

→ **Language, not dates.** A destination is a count in the altitude's own unit — `weekDestination`
("next week", "2 weeks out"; "the week of Dec 28" only past 12 weeks) and `quarterDestination`
("next quarter", "2 quarters out"). It replaces the deck's "Nov 23"-style label, which also fixes
"Move to In 2 weeks" (the old `weekName` read badly after a verb). Crowded and won't-fit cards use the
same label.

→ **Correction to what I told you.** I said nothing ruled out these acts. `OnDeckPlanner` carries a
standing note that the deck has *no completion control* because shipping is a judgment (D-023's "the
timeline decides, the deck does", D-048 removed the card's check). Ship it… on a Get ready card is
consistent with that — it opens the same assessment the right-click menu does — but it is the first
completion act reachable from a deck *rail*, and that should be a conscious call. At rest the
overdue project's "Move to …" now also rides its row as a chip (R6), since it names a place.

**Anchor.** Serves **Q1** (on pace, or quietly dying?) and **W3** (what to drop). Strains **R1**
(only what's hard to do yourself) — held by naming the week with room, which the deck computes, and
by Ship/Park having no drag at all — and **P8** lightly (three acts on one card). Four no's: no pool,
no new name (Ship, Park, Move to exist), nothing that needs clean data (no later week with room →
Ship and Park only), nothing tuned to one account.

*Status: built 2026-11-24 — `lib/deckReady`, `lib/week`, both decks, `RecordContextMenu`'s `ship`.
`tests/deck-ready.test.ts`, `week-names.test.ts`, `get-ready-rail.test.tsx`. Driven in `?decks`: the
overdue card's Move to 2 weeks out, Ship it… (the assessment opened; Esc left the card), Park it (card
and bar left the deck). Not driven: the bet deck's new cards (the fixtures have no overdue bet), the
phone sheet, Mark complete's celebration, and any of it on a live account.*

**D-257 · 2026-11-24 · The first task source is Notion: one-way, "assigned to me and still open",
into the inbox.** *(Asked by the operator: "I do want a Notion connector… I would just identify
which databases trigger things that move into inbox… only those that are assigned to me.")*

→ Work that lives in someone else's tool reaches the week through the inbox, one source, one rule.
**The strain, named rather than buried:** the source was picked from the builder's own stack, not
from what paying users' work lives in (**P16**); Notion has no standard "assigned to me"; and every
source is a sync path with its own token upkeep and provider review. The operator decided anyway.
**Revisit** if, once there are a dozen paying accounts, fewer than two have connected it — that is
the P16 failure showing.

**The shape — simpler than Akiflow's on purpose (no rules engine, no direction to choose):**
- **Connect** through Notion's public OAuth (`owner=user`). Notion's own consent screen is where
  pages are picked; Nuvo never builds a page picker. The token response names the Notion user,
  which is what "me" means.
- **Switch databases on.** That is the only setting. A database's work arrives only when it is
  **assigned to you** (a *people* field — one named like Assignee/Owner, else the first; a Select
  appears only when there are several) **and still open** (not in the status's last group — Notion
  fixes the groups as To-do → In progress → Complete, so this survives renamed options; else an
  unticked Done checkbox; else nothing excluded). A database with no people field can't be switched
  on, and says why. The missing "assigned to me" standard is answered by reading the schema, not by
  asking the person to configure it.
- **Lands once, in the inbox, as yours.** Title from the page, notes `From Notion · <database>`
  plus the link (tappable via `recognize`). `task_source_items` remembers every page ever imported,
  keyed by user — so finishing, deleting or disconnecting never brings it back.
- **One-way, in both directions.** Ticking it in Nuvo doesn't touch Notion; closing it in Notion
  doesn't touch Nuvo (the copy is yours — the P12 mitigation). Writeback stays open.
- Polled on the 30-minute wake clock (D-268; was every 10 minutes). Switching a database on pulls at once.
  At most 50 new per source per run.

**Anchor.** Closes toward **W1** (the demand side of the week), **A3**, **A1**. Strains **P16**
(above) and **P12** (a shared object, mitigated by the copy-you-own rule). Four no's: no pool (the
inbox), no new name ("Notion" is the tool's; imports are *tasks*), clean data not required (a
database without a people field is skipped and says so), P16 — **yes, by decision**. The pattern
gets a general name only at a second source (P10).

*Status: built 2026-11-24, not deployed — `worker/src/notion/` (`feeds.ts` pure, `index.ts`
OAuth + sync + routes), `task_sources` / `task_source_items` in `worker/schema/neon.sql` (not yet
applied to Neon), Settings → **Notion** (`NotionPane.tsx`, `hooks/useNotion.ts`),
`tests/notion-feeds.test.ts`. Driven in the dev app on desktop and at 375px against a fake source
row. Needs a Notion public integration and `NOTION_CLIENT_ID` / `NOTION_CLIENT_SECRET` on the
Worker — see [`notion-source.md`](../notion-source.md). Not yet run against a real Notion workspace.*

**D-258 · 2026-11-27 · Apps & devices is everything connected, grouped by what it can do; each
thing opens its own page.** *(Operator, looking at Settings: "the apps and devices and Notion in
the settings should probably be redesigned. It feels confusing because Notion is an app, but the
other one, there's so much going on.")*

→ **Three sections became one.** Inbox address, Notion and Apps & devices all meant "something
outside Nuvo connected to it", so where a thing lived depended on how it was built, not on what it
does. Settings → **Apps & devices** now lists all of it except calendars, in two groups named by
the two key kinds that already existed — **Inbox** (can only add to your inbox: the Inbox address,
Notion, an Inbox key) and **Full account** (sees and acts as you, over MCP). No new name (P11):
"agents" stays refused (D-250).

→ **The list is an inventory; each row opens a page.** The old pane expanded every agent's
hand-off switch and doorbell inline (about 150px of form per agent) and kept the key form and the
wiring steps on the same page — three questions on one surface (P8). Now a row is one line
(name · what it is · when it was used) with a chevron; the agent's switch, doorbell and **Set up**
steps live on its page, with Revoke at the foot. **Add** replaces the key form and *Next steps*:
*An agent or app*, *A device or shortcut*, or Notion; a new key lands on its own page, shown once,
with its setup open. The Inbox address keeps **Copy** on its row.

→ **Overrides D-134's placement.** D-134 kept the address out of this pane because "nobody looks
for a forwarding address under a heading about keys". The pane is no longer about keys, so that
reason no longer holds; the address is the first row under Inbox. The old section ids (`inbound`,
`notion`) stay as deep links — the Marquee, the return from Notion's consent screen — and open the
pane on that page.

→ **The phone.** The Sheet's header is the page's back and name (one back, one title — the pane's
own back hides), stepping up a level rather than out to the section list.

**Anchor.** Closes toward **O6** (is the setup worth it — a newcomer can see what's connected and
add one thing in one place). Strains **P8** less than before; reverses D-134 (above). Four no's:
no pool, no new name, no clean data needed (empty groups don't draw), nothing that only holds for
the builder's account (every account has the Inbox address row).

*Status: built 2026-11-27 — `AppsDevicesPane.tsx` (list, Add, new key, key page), `LinkRow` in
`form.tsx`, `SettingsModal.tsx` (sections and deep-link aliases), `tests/inbox-address.test.tsx`.
Driven in the dev app on the local Worker: desktop list, Grok Bot's page (hand-offs and doorbell),
Add → device → a key created, shown once, revoked; `?notion=connected` on desktop and at 375px
(Sheet header reads Notion, back lands on the list, no horizontal overflow, 55px rows). A fake
Notion source row was used and deleted. The connected Inbox address row was not seen with a real
address (the local account has none); a test covers it.*

**D-259 · 2026-11-27 · Rows report, Get ready repairs: no offer chips at rest.** *(Asked by the
operator, looking at a lived-in rail: "inline makes the UI super inconsistent with so much busyness
vs a single place where I can tackle one by one… the left panel looking super jammed and busy now…
make sure for each card there's the highlight where it shows proposed and you can easily select
another time.")*

→ **Amends D-216 and D-204's "inline offer chips at rest, yes".** The rest chips are gone on both
shells: *Schedule <time>* on a project row and on a no-time today task, *File in <place>* (drawn
"→ Personal") on an inbox row, *Suggest tasks* on a thin project. Every one of them was already a
Get ready card, so no act is lost; it moves to the one door. The rail at rest shows only facts, and
"N need a time" on a project row drops from accent to muted. D-205's three-chip budget was respected
by the code, but alongside the dials, the line and the crown rows, three chips in accent still made
the rail read as a to-do list of fixes in four colours with no order.

→ **"N need a time" is the door.** On the Scheduled dial, under Today's ring, and on the phone's
dial, it opens Get ready whenever the stack has a card. With an empty stack it falls back to
D-219's unfold of the tasks themselves, so it can never open on "Ready." over homeless work.

→ **The card shows itself without a hover.** The focused card rings the thing where it is now and
draws where its act would put it; pointing at another card shows that one, and leaving returns to
the focused card. `j` / `k` move focus and the drawing follows. *Other times* (D-228/229) was
already on every time card: numbered alternatives on the grid, or click open time.

→ **Anchor.** W2 · W3 · D4 (and Q1 / Q6 when the deck stacks follow). Strains **P9** less than
before. The cost is **reach**: a fix is now one press further away (the door, then the card). It
also removes D-216's "an offer rides the row it changes", so pointing at the row no longer explains
what's wrong with it. The row keeps its fact, and its card is one press away. Four no's: no pool
(the stack is derived and stores nothing), no new name (Get ready is D-206's), no clean data needed,
and it holds in a stranger's account (an empty stack says nothing). Retires the rest-chip layer in
`LeftRail`, `WeekPanel`, `MobileTaskList` and `MobileWeekCrown`.

→ **Left open:** the deck surfaces (Projects, Initiatives) already work the same way (D-256: cards
in the stack, one status word per deck card) and need no change here. The now-unused chip
components (`HoldOffer`, `FileOffer`, `PathOffer`, `budgetOffers`) stay in `nuvo/RailOffers` and
`lib/railOffers` until this has been lived with; delete them if it holds.

*Status: built 2026-11-27 on `claude/one-repair-door`, uncommitted. Driven in the dev app against
the local Worker on desktop (dial → Get ready, focused-card drawing, `j` moves it, Other times
numbered on the grid, Esc clears it) and at 375px (no chips on Today or the crown, no horizontal
scroll, dial → the Get ready sheet). Typecheck and `npm run build` green; `npm test` passes except
the 18 that fail on master too (`maintenance`, `guard-public-ci`, agent workers, sync). Not run:
`npm run perf`.*

**D-260 · 2026-11-29 · A domain tag is not a home — an undated task with only a domain rests in the Inbox.**
*(Reverses the "parked on a domain = someday" reading of `restingStatus`.)*
A task with a domain and no project lost its date ("No date" in the popover) and went to
`status = backlog`. Nothing lists that: the Inbox is `status = inbox`, the day lists need a
date, the week needs a sprint, and the only place it surfaced was the Domain page's loose
tasks — where nobody looks for a task they just un-dated. A real one ("Submit PDP and Peer
Feedback", tagged SCE, carried 2d) vanished from the operator's view mid-week. The code had
already said this: `backToInbox` treated a domain as a tag ("an SCE-tagged capture is still
unsorted") while `restingStatus` treated it as a home, with a comment saying the two hadn't
been reconciled. A `#domain` capture with no date and a chat-created domain-only task took the
same path.

→ **One rule in the kernel**, `restingTaskStatus` (`_shared/planningRules.ts`), used by both
runtimes: dated → `planned`; under a project, an initiative, or the week → `backlog`; anything
else → `inbox`. A domain tag alone is not a home. Every un-date, un-complete, restore, route,
un-file and create goes through it (popover/phone sheet date clear and un-file, the Move-to
menu, `routeTask`, `unplanTask`, `fileToProject`, capture drafts, the agent's `create_task` and
`restore_task`). "File it" is offered only when there's a project or initiative to file to.
Existing domain-only, undated, off-week backlog rows were moved back to the Inbox once.

**Anchor.** Closes the regression in **A1** (*What am I forgetting?* — "inbox = one place,
nothing lost"), which was scored ✅ while it was answering wrongly. Strains **P10** in the
other direction from usual: it removes a pool (domain backlog as a parking place) rather than
adding one. What it gives up: a deliberate "park this on SCE, someday" now sits in the Inbox
until it gets a project or a week; a domain-only parking place would need a list that shows it
first. Four no's: no new pool or name; works on messy data (P7) — that's the point; not one
account's quirk (P16), any user who clears a date on a tagged task hits it.
*Status: built and tested (`tests/resting-status.test.ts`, capture and restore cases). Typecheck
green. Agent half changes `create_task` status for domain-only tasks — not yet run through
`npm run eval:gate`.*

**D-261 · 2026-12-02 · Times links: "Let them pick" is the Event face's other When, and a link never offers time the week's plan is holding.**
D8 (*"getting this on the calendar means three messages and a guess"*) was half answered: D-069
covered *I know the time*; nothing covered *they have to choose*. The ask arrived the Calendly way
("a link with my next availabilities") and was anchored before it was built. What we built is
smaller than Calendly on purpose:

- **The door is the capture door, not a new place.** ⌘K · ⌥Space · the phone's ＋ → **Event** →
  **When: At a time | Let them pick**. The same sentence that makes an event ("Sam 30m or 1h next
  two weeks") makes the ask; `readOfferAsk` (kernel) reads lengths and span out of it, the rest is
  the meeting's name. On desktop the Schedule's bar carries **Share times**, which opens that same
  door preset — ⌘K alone was too hidden for the way in, and the Schedule is where you stand when
  you wonder when you could meet. A labelled button, not a second ＋. ↵ copies the link (phone: a receipt with **Share link**). No spine item, no
  Settings section, no event types. The chat that the first spec assumed is gone (D-201); this is
  why the door moved.
- **Which times is one rule, server-side** — `offerTimes` over `busyIntervalsFor` (the same busy
  rule `/api/day` reads). Weekdays inside working hours, 15 min clear either side, ≥12h out, on the
  half hour, ≤2 a day, ≤8 total, spread round-robin across the span. **Slots are held back and
  counted** ("Kept 3h clear for the week's plan") — free is not spare.
- **Fresh at open and at book.** The guest page re-checks every time against the owner's busy and
  Slots; a time taken since simply isn't there. Booking claims the row first (one booking per
  link), then writes through the composer's own Google create path with the guest as attendee;
  if the write fails the claim is released.
- **Private by construction (O4).** The page shows the owner's first name, the lengths and the
  offered times — nothing else. The token is 128-bit and only its SHA-256 is stored.

**Anchor.** Closes the other half of **D8**; touches **W4**. Strains **P5** (it's a form for the
guest — two fields and an optional note) and **P12** in spirit (a stranger acts on your calendar;
mitigated: they can only pick from times you approved, once). Four no's: no pool (the link is
spent or expired, never a list to tend); one new name, defined (*times link*, not "slots" or
"availability"); works on messy data — an unset working day falls back to 8–4:30 and the face
says so; not one operator's habit — anyone with a Google calendar can use it.
**Personal, not a booking page.** Calendly-style links are impersonal; a times link isn't. The
page greets the guest by name (**For** — read from the sentence, or a picked contact), shows a
one-line **Message** beside the owner's photo (`"user".image`, no upload), and a picked contact
arrives with their name and email filled. Uploaded images/GIFs were considered and left out: no
file storage yet, whatever's uploaded is shown to anyone with the link, and each link would become
a small design job. A picked illustration is the next step only if the photo isn't enough.
**Not in v1:** holds on the Schedule for sent links, standing/reusable links, Apple/iCloud write,
rate limiting beyond the 128-bit token, an MCP tool. *Status: built on
`claude/times-links`; driven end to end against the local Worker; booking's Google write not yet
exercised (needs a real account). Table not yet in production.*

---

**D-262 · 2026-12-16 · A closed day says when it closed, and nothing else.** *(Asked by the operator
over a screenshot of a Wednesday: "i see this calendar event Yours… totally confused what it is can't
click it.")*

→ **The Yours band is removed**, and so is "1h 56m of your day back" on the rail and "· 1h 56m back"
on the phone. Both amend **D-209**; the ring, the stop and "Done at 3:04pm." stay.
- On the grid it was drawn as a titled box, so it read as an event that did nothing when clicked.
- Both ran from the last completion to the end of working hours and never looked at the calendar, so
  a day booked with meetings until 5 was called free.

→ **Rejected:** drawing the band only over gaps between meetings. It fixes the false claim and leaves
a scatter of boxes that still look like events; open time is already visible as open time.

**Anchor.** **D1 · D7** keep their answer (the day closes); strains **P9** less than before. Four
no's: no pool, one name retired (*Yours*), nothing new. *Status: built on `claude/remove-yours`.*


**D-263 · 2026-12-20 · A standing slot is a home: its work waits in a queue for a time, and counts only once it's in a week.**
*(Asked by the operator: "if I have a list of things… that deal with the slot overall… when this
slot comes I know exactly what I'm going to be working on"; then, choosing the sittings view: "it
can be like projects where tasks defined in projects are not treated as inbox because they're
waiting for a time… projects tasks really only count when they're in a week"; and "from a data
perspective, nothing ever gets lost.")*

→ **The rule.** `restingTaskStatus` gains one home: under a project, an initiative, the week **or a
standing slot** → `backlog`; else → `inbox`. Membership is explicit (`tasks.standing_id` → the
slot's **series**). It is never inferred from a domain match, so D-260 holds: a `#domain` capture
still lands in the Inbox, and putting it in the slot is sorting it.
→ **Only this week's sitting writes a date** (P2). Later sittings are a **forecast** computed from
queue order, never stored, because `updateSeries` deletes and re-stamps future occurrences and
would wipe a queue kept on them.
→ **Unfinished work goes back to the front of the queue**, not to tomorrow's anytime row. It goes
to the next occurrence if one exists in the same week. `roll_count` keeps counting, and the Review
still sees the miss.
→ **Nothing gets lost:** ten invariants in [`slot-queue.md`](../slot-queue.md) §6, among them a DB
check that no `backlog` row lacks a home, and a trigger that re-rests a deleted series' queue.
→ **All the slots live on the Domain** (a *Standing time* section on both shells), not a new page.

**Anchor.** Closes **D2** for a standing slot's next sitting; touches **W7**. Strains **P10**, paid
for: no fifth pool (the queue is backlog), and one new word, **queue**. It is not *inbox*,
*waiting* (D5's word) or *backlog* (the pool). **P3** holds (Sunday proposes the head of the queue,
you commit it). Four no's: no pool · one name · works empty and messy · any account with one
repeating block.
*Rejected in the same pass:* storing later sittings as pencilled dates (breaks P2, and dies on a
repeat edit). A **Slots** destination in the sidebar or a sixth phone tab (P10). A **Slots** tab on
the Schedule (its tabs are views of time). Using a project as the slot's list (a perpetual theme
never ships).
*Amended 2026-12-20:* **every repeating slot has a queue**, not only one with a domain or project.
Affinity narrows the pool and Sunday's pull; it is not what makes a slot a home. A slot without one
offers the whole Inbox. (The first cut hid the door on *Morning Focus*, a repeating slot with no
domain, and the user expected one.)
*Status: shipped 2026-12-20 (`ee8c816f`; schema on production Neon, Worker deployed). Agent twins and the I1 check still to come — [`slot-queue.md`](../slot-queue.md).*

**D-264 · 2026-11-25 · Reminders reach the native apps: real OS notifications on the Mac, APNs
on the iPhone.**

D-105 allowed push with consent and built it — but only as Web Push, which needs a service
worker, and the Mac and iOS apps have none by design. So in the two shells Phil actually uses,
a reminder could only ever be an in-app toast: WKWebView has no `window.Notification`, and the
"native notifications while running" that `push.ts` promised (`lib/notify.ts`) was never written.
A week-before reminder for an event fired only if the app happened to be open within its grace
window, and on the phone it effectively never was. Phil: *"I've never actually seen it work."*

**What changes — the transport, nothing else.** `reminderRules.ts` is untouched; what may be
said is exactly D-102's three anchors.

- **Mac app:** `tauri-plugin-notification` gives the webview a `window.Notification` that posts a
  real macOS notification. The app hides on ⌘W rather than quitting, so the existing foreground
  loop is alive most of the day; it now *speaks*. `lib/notify.ts` is the one place that posts.
- **iPhone app:** a `nuvo-push` plugin hands over the APNs device token, stored in
  `push_subscriptions` as `apns://<production|sandbox>/<token>` — the same table, the same
  dispatcher, the same per-person claim and prune path as Web Push. `worker/src/lib/apns.ts`
  signs an ES256 provider token and sends. No schema change.
- **A device the deployment can't reach is not an audience.** Without APNs secrets, an `apns://`
  row is skipped *before* the claim, so the dispatcher never claims a reminder it then can't
  deliver (which would silence the app that opens a minute later).
- Push registration now runs on every launch (`ShellEffects`), not only while Settings is open,
  and waits for settings to load so a launch never unsubscribes a device on the default `false`.

**Rejected: scheduling each reminder as a local notification on the device.** No server, works
offline, quit-state on both platforms — but every device would schedule its own copy, so a Mac
and a phone would both buzz (D-105's unit is the *person*), a device that hadn't opened since an
event moved would fire at the old time, and iOS caps pending notifications at 64. The dispatcher
already knows the current calendar and already claims once.

**Not done:** quit-state delivery on the Mac (it would need APNs for a Developer-ID app — more
signing setup than the gap is worth while the app hides instead of quitting), and tapping a
native notification landing on the named item (the plugin gives no click handle; it opens the
app).

**Anchor.** Closes toward **A2** (the delivery half). Strains **P9** — transport only, behind the
same opt-in. Already decided in spirit by **D-105**; this is its unbuilt half (push-notifications
§6). Four no's: no pool, no new name, works on any event/task/slot, and works for any account
that turns reminders on.

*Status: built 2026-11-25, not deployed. Mac notifications ship with the next desktop release.
iPhone background delivery needs, in order: the Push Notifications capability on App ID
`day.nuvo.app`; an APNs auth key (.p8) set on the API Worker as `APNS_KEY_P8` / `APNS_KEY_ID` /
`APNS_TEAM_ID`; the repo variable `NUVO_IOS_PUSH=production` so the release build carries the
entitlement; then a Worker deploy and an iOS release. Not yet delivered to a real device —
whether a Worker's `fetch` reaches APNs (HTTP/2 only) is proven only by the first live send; the
self-test at `push-dispatch {selfTest:true}` checks the key signs. See
[`push-notifications.md`](../push-notifications.md).*

**D-265 · 2026-12-21 · A phone held open is two pages, not a small desktop.**
*(Asked by the operator: "lets get the app iphone duo ready. think of what that means and the best UI
for it. i think we already have somewhat desktop view.")* Opened, an iPhone Duo is about 951×669: past
the 768 breakpoint, so it got the desktop shell. That was wrong three ways. It was cramped (project
names worn to "G..", a day 84px wide); it is built on dragging, unproven under a finger (D-218); and
opening the phone swapped the whole shell, so the sheet you were in and what you had typed were gone.

→ **The phone shell, on two pages.** The place you're in is the left page. The right page is what you
opened from it, or your day when nothing is open: the planner grammar (pool left, time right) at phone
size. Folding only changes layout; every sheet is the same element on both sides of it.
→ **The pages meet at the middle of the screen**, which is the crease. No row, button, sheet or toast
straddles it, so half-open needs no layout of its own (and the web is told nothing about the hinge).
→ **A record sits beside its list, live**; tapping another row replaces it. A question (capture,
search, settings) still dims the other page.
→ **The Calendar's lenses take what they need:** Month and Agenda choose a day, so that day faces them
and paging either moves both. Week, Day and Year take both pages, until you open something.
→ **Plan the week, Memory and a slot's page take the right page**, so the calendar stays in reach.
→ **By room and by finger, never by device name:** landscape, touch, under 1024 wide and 744 tall. An
iPad mini is the first screen past it, so every iPad keeps the desktop shell (D-218 stands).

**Anchor.** Closes no new row; **D3** and **D1** get their list and their day on one screen. Strains
**P16** (few people own one), which is why it is one layout over the same parts and not a third shell,
as D-218 asked. Four no's: no pool, no name, no data dependence.
*Rejected:* tuning the desktop shell for this size (it still swaps shells on every fold). A layout per
pose. *(Left undone here, done in D-266: dragging a task onto the day, and two pages upright.)*
*Status: built 2026-12-21 on `claude/iphone-duo`, checked in touch-emulated Chromium at 951×669,
890×626, 669×951, 475×669 and 466×678. The point sizes are third-party measurements; Apple publishes
none. Seen in the iOS 27.3 Duo simulator, web and native, 2026-12-21; **not on a real Duo.** The web app
gets it on deploy; the App Store app with the iOS 27.1 SDK move on `claude/ios27-native` —
[`ios-releases.md`](../ios-releases.md), "iPhone Duo".*

**D-266 · 2026-12-24 · Open, work moves between the two pages by hand; upright, the pages stack.**
*(Asked by the operator, with the phone in hand: "i feel like it should have a really great unfolded UI
experience.")* D-265 put the list and the day face to face, then left both of these undone.

→ **Hold a task and it lifts; let go where you want it.** On a time, it gets that time. On a day, it
files there, and a pause opens that day so you can reach an hour on it. On a slot, it joins. On another
task, after the Schedule's own pause, the two share a slot. A block already on the day moves the same
way. What a block does with it is `gatherActFor`'s answer, as on the desktop (D-170), and the writes
are the desktop's, each undone from its toast.
→ **What the hold already meant, it still means:** let go without moving and the row is selected. A
scroll, a swipe and a tap are untouched, and the tap path (Reschedule, Put in a slot) stays the one
that is always visible.
→ **Only on two pages.** Folded, there is nothing to carry a task to: D-172's "the phone has no drag"
stands there.
→ **Turned upright (669×951) the fold runs across, so the pages stack:** the place above it, your day
or what you opened below. While the keyboard is up a sheet takes the room above the fold too. A flow
(Plan the week, Memory) takes the whole page beside the bar; half the height can't hold its steps.

**Anchor.** **D3** and **D1**, as D-265. Strains **P16** the same way, with the same answer: one layout,
no third shell. Four no's: no pool, no name, no data dependence.
*Rejected:* dragging on a folded phone. A drag handle on every row (a mark for one device).
*Not done:* carrying several selected tasks at once; moving a slot by hand.
*Status: built 2026-12-24 on `claude/duo-unfolded`, checked in touch-emulated Chromium at 951×669,
669×951, 626×890, 466×678 and 393×852. **Not yet felt on a Duo or in WebKit**, which is where a held
finger behaves most differently. The App Store app shows none of it until the iOS 27 build ships.*

**D-267 · 2026-12-31 · An undo expires after ten minutes, or at midnight.**
*(Asked by the operator, who found cleared tasks back in Today and was "concerned about the inbox
rules".)* D-067's stack had no age limit and the desktop app stays open for days. On Dec 30 an undo
reversed a ten-task Inbox move made on Dec 25: the rows got their Dec 25 date back, showed in neither
Inbox nor Today, and the next rollover carried them into Today.

→ **⌘Z, ⇧⌘Z and the toast's Undo all refuse an act older than ten minutes or made on an earlier
day**, and say so ("Too old to undo"). One rule, `undoExpired` in `lib/undoTiers.ts`. A redo's
ten minutes start when the act was undone.
→ **The Inbox rule didn't change:** an Inbox task has no date, so rollover never touches it.

**Anchor.** Protects **P3** (nothing moves behind your back). No pool, no name, no data dependence.
*Rejected:* keeping the stack and warning before an old undo (a question nobody can answer about an
act they've forgotten).
*Status: shipped 2026-12-31.*

**D-268 · 2027-01-01 · Background work shares one 30-minute wake, so Neon can suspend.**
*(Follow-up to D-239 / D-247. Production `ep-noisy-tooth-ar6i2wxm` never suspended after 25 Nov;
December was 193.5 CU-h, ~6.0–7.1 CU-h/day at 0.25 CU. Eight hours of Worker logs: the longest
gap between DB-touching events was 4.89 minutes — just under Neon's 5-minute suspend. Four
causes, repeating every 10 minutes: (1) the Notion `*/10` cron queried `task_sources` even with
no sources connected; (2) every non-minute cron poked CronGate `{ all, calendar }`, so the next
minute always re-planned; (3) unwatched Google/M365 polled every 600 s and iCloud every 900 s,
on a 10-minute grid; (4) the queue consumer poked `calendar: true` after every poll. Hyperdrive
is not the cause — Dayspring uses it and still sleeps.)*

→ **Open SQL only when a job needs it.** The gated minute tick already did. Non-minute crons
poke through `scheduledGatePoke`: rollover → `{ all }`; google-renew / resubscribe →
`{ calendar }`; github / prune / purge / trim / Notion → nothing.

→ **Notion rides the minute tick.** CronGate holds `hasNotion` / `notionNext` (not Neon). A
fresh DO fail-opens and polls once; zero sources → `hasNotion = false` and the poll never
opens SQL again until a connect poke (`/notion`, `/notion-oauth`). With sources, the poll
lands on `nextGridWakeAt` — the same :25/:55 minute the gate claims that grid point's
calendars — so it does not sit five minutes after the cluster and eat the suspend window.
The `*/10` Cloudflare cron is gone. HTTP `/api/cron/notion-poll` still works.

→ **Every background calendar poll is 30 minutes, on the wake clock.** Unwatched Google and
M365 were 600 s, iCloud 900 s; they now share `WAKE_GRID_MS` with ICS. `claimDueAccounts`
still writes `now() + interval` as a lease; `markSyncResult` overwrites it with `nextSyncAt`
(grid-aligned). The queue consumer reports that time (`gateReport({ calendar: { next } })`)
instead of poking `calendar: true`. In-app Refresh, Google push (watch channels), and
user-initiated writes stay immediate.

Reminders and push still fire in the minute they are due. The gate wakes Neon only then.

What it costs: an unwatched Google / iCloud / M365 change made outside Nuvo can take up to
45 minutes to appear on a closed app (15–45 until the next grid point; 30 once aligned).
Google with live watch channels still pushes every change. A missed Notion connect poke
means no poll until the next connect write (Settings sync is immediate). Strains **P7**
the same way D-247 did, a bit more for CalDAV. No ledger row (cost), no user-facing name,
no schema change.

*Status: built 2027-01-01 on `cursor/neon-idle-cron-e40f`. Pinned in `worker/src/cronGate.check.ts`
(zero-source Notion poll opens no SQL; non-minute crons do not blanket-poke; background polls
on the 30-min grid while Refresh stays incremental; a reminder due at minute M still fires at
M; claim lease is overwritten onto the grid). Not deployed.*
