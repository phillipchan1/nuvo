# Times links

**Status:** built 2026-12-02 on `claude/times-links`, **not shipped**. Kernel rule (`offerTimes`,
`readOfferAsk`) built and tested; the Event face's **Let them pick**, the Worker routes and the guest
page at `/t/<token>` built and driven end to end against the local Worker. `times_links` applied
to production 2026-12-03 (backup branch `pre-times-links-20261203`). **Not yet:** the Worker deploy, a booking that writes to a real Google calendar (needs a real
account), a QA scenario. Decision [D-261](./product/decisions.md). Closes the other half of ledger
row **D8** (*"Getting this on the calendar means three messages and a guess"*); touches **W4**.
Siblings: the capture door (D-125, D-149), Meet links (D-056), the default calendar (D-152).

D-069 answered D8 when *you* know the time. A times link answers it when *they* have to choose:
you say what you need in the capture door, Nuvo shows a handful of concrete times from your real
week, you take out the ones you don't want, and you send one private link. The guest picks one, and
it lands on your calendar as an ordinary event with them as a guest.

**The line that makes it Nuvo's and not Calendly's:** a link never offers an hour a Slot is holding.
Free is not the same as spare, and the face says how much it kept clear.

**And it's personal.** A Calendly link says *here's my calendar, help yourself*; a times link says
*I picked these for you*. The page greets the guest by name, carries a line in the owner's own
words, and shows the owner's face — and when the owner picked them from their contacts, arrives
with their details already filled, so booking is a time and one tap.

## What the person does

1. **Share times** on the Schedule's bar (desktop) opens the capture door already on **Event →
   Let them pick**, the line focused. Any door works too — ⌘K, ⌥Space, the phone's ＋ — then
   **Event** (⌘2) and **When → Let them pick**. Type the ask as a sentence:
   *"Sam 30m or 1h next two weeks"*.
2. **The face shows the times.** The date and time controls give way to up to 8
   times spread across the span, grouped by day, each removable, with one line above
   (*30 min or 1 hour · next two weeks · weekdays 8am–4:30pm*) and one below
   (*Kept 3h clear for the week's plan*). The parse chips under the line hide — the sentence is an
   ask here, not a when.
3. **Make it theirs — usually by saying it.** *"1h with esther lets talk through hoshiland"* fills
   **For** (Esther) and **Message** (*Lets talk through hoshiland*) as you type; when exactly one
   **contact** answers to the name (the composer's own lookup — Google · Apple · Met before), it
   resolves to them — *Esther Chan*, her address filled, × to keep a bare name. Two Esthers stay a
   choice of suggestions. Either field can still be typed in; once touched, it stops following
   the sentence.
4. **↵ — Copy link.** On a desk the link goes to the clipboard and the door closes (*Times link
   copied*). On a phone **Make link** shows the link with **Share link** (a share sheet needs a
   fresh tap). Nothing exists server-side until this step.
   Under the face, **Open links** lists what's out (name · N times · until …) with **Cancel** — a
   cancelled link shows the guest *"These times have gone"*.
5. **The guest opens the link** (no account) to *"Ana, 1 hour with Phil."*, the owner's photo and
   message beneath it. They pick a length if more than one was offered, a time, and book — name and
   email already filled when the owner picked a contact, typed otherwise.
6. **It lands** on the owner's Google calendar — the default calendar (D-152), Meet per the
   account's rule (D-056) — with the guest invited. The guest gets Google's invite. The link is spent.

## Rules

- **Reading the ask** — `readOfferAsk` in [`_shared/offerTimes.ts`](../supabase/functions/_shared/offerTimes.ts).
  Lengths: `30m`, `45 min`, `1h`, `an hour`, `half an hour`, joined by *or*; none said → 30 min.
  Span: *next N weeks* / *two weeks* (tomorrow → +7N days), *next week* (next Mon–Sun), *this week*
  (to Sunday), *next N days*, *tomorrow*; none said → the next 7 days. *weekends* / *any day*
  includes Sat–Sun. **with *name*** is who it's for — any case; a second word only when written
  capitalised (*with Esther Chan*). What follows the name is the **message**; a quoted line wins
  and is taken as written. What's left before *with* is the meeting's name.
  The face runs this reader in the browser on every keystroke (it's the kernel's, the Worker
  runs the same one), so lengths, span, For and Message answer instantly; only the times wait on
  `propose`, dimmed while they reload.
- **Which times** — `offerTimes`, same file, run by the Worker (`POST /api/times`, `propose`) over
  the owner's real week: busy is `busyIntervalsFor` (events on visible calendars, placed tasks) —
  the rule `/api/day` reads; **kept** is Slots. Inside `work_start_minutes`–`work_end_minutes` in
  `user_settings.time_zone`, weekdays unless asked, 15 min clear both sides, ≥12h from now, on the
  half hour, ≤2 a day, ≤8 total, round-robin across days with mornings and afternoons alternating.
- **Lengths.** Each offered start carries which lengths fit there; the guest's length switch shows
  only the starts that fit it.
- **Fresh at open and at book.** `GET /api/t/:token` re-checks every time against busy + Slots right
  now (and drops anything within the hour); `POST` checks again before it books. A taken time
  answers 409 with what's left; none left → *"These times have gone."*
- **One booking per link.** The row is claimed (`booked_at`) before the calendar write; a failed write
  releases it. Expires at the end of its last time's day. A standing "book me any time" page is
  **not** this feature.
- **Personal (the owner's choice).** `for_name` (greeting), `message` (≤280 chars, one line) and,
  only when a contact was picked, `for_email` ride the link. The photo is the account's own
  (`"user".image`, filled by Google at sign-in), read live and served only if it's `https:`; none →
  the owner's initial. A spent, cancelled or expired link shows none of it — just *"gone"*.
- **Privacy (O4).** The page shows the owner's first name (Better Auth `user.name`) and photo, the
  owner's message, the lengths and the offered times — nothing else about the owner's week.
  Anyone holding the link sees the greeting, the message and (if a contact was picked) the guest's
  own address prefilled; the link is sent to that person, so that's who holds it. No titles, no busy blocks, no day density. The token is 128-bit;
  only `sha256(token)` is stored.
- **Time zones.** Times are instants. The face shows the owner's zone; the page shows the guest's and
  says which.
- **Consent (D-046).** The guest's booking is their ask for the invite. Event description footer:
  *Booked by times link · Nuvo*.
- **Google only, for now.** Making a link without a Google account answers *Times links book into
  Google Calendar — connect one in Settings.*
- **Words.** The thing sent is a **times link**; what's in it are **times**. Never "slots", never
  "availability", never "booking page".

## Mechanism

| Piece | Where |
|---|---|
| Ask + which times + re-check | `supabase/functions/_shared/offerTimes.ts` (`readOfferAsk`, `offerTimes`, `stillFits`) · `tests/offer-times.test.ts` |
| Owner routes | `worker/src/timesHttp.ts` — `POST /api/times` `{action: propose \| create \| list \| cancel}` (also `/functions/v1/times`, which `functions.invoke` uses) |
| Guest routes | same file — `GET /api/t/:token` (open times), `POST /api/t/:token` (book). Public, `OPEN_CORS`, writes frozen under maintenance |
| Booking write | `handleGoogleEvents(…, {action: "create"})` — the composer's own create path, as the owner |
| Table | `times_links` in `worker/schema/neon.sql` (token hash, times jsonb, durations, tz, expiry, `for_name` · `for_email` · `message`, booking columns) |
| Client | `src/lib/timesLinks.ts` · `src/components/times/TimesPick.tsx` (the face) · `TimesPage.tsx` (the guest page, `TimesRoute` at `/t/<token>` — routed in `main.tsx` before the sign-in gate) |
| Harness | `?times` (guest page over a fixture) · `?times=gone` · `?times=taken` |

## Shipping it

1. ~~`npm run check:schema-drift`, then apply the `times_links` block of `neon.sql` to production.~~ Done 2026-12-03.
2. Deploy the API Worker and the app.
3. Book once against a real Google account; confirm the event, the guest's invite and Meet.
4. Add a QA scenario once the catalog is on master: make a link from the Event face, open it signed
   out, book with a `QA ` name.

## Not in v1

Holds on the Schedule for sent links (the page re-checks instead), standing or reusable links, Apple/iCloud write, per-link buffers,
questions forms, payments, guest reschedule/cancel (they answer Google's invite), an MCP
`propose_times` tool (the routes are ready for one), rate limiting beyond the token. Each is either
Calendly's product or a follow-up once someone sends a link they regret.

## Open

- **Working hours for a fresh account** (Q-07) — the face names the hours it used and says
  *(set your hours in Settings)* when they were never set.
- **Holds.** If owners double-give times, show sent times as faint `--slot` ghosts on the Schedule.
