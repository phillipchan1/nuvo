# Nuvo docs — the map

Two layers, and the difference matters:

| Layer | Where | Answers | Changes |
|---|---|---|---|
| **Why** — product truth | [`docs/product/`](./product/) | Who this is for · what we refuse · what "good" means | Rarely, deliberately |
| **How** — mechanism | `docs/*.md` | How one feature works, and why it's designed that way | Every time we build |

> Build conventions (mobile rules, Warm Paper enforcement, verify-against-live-code) live in
> the root [`CLAUDE.md`](../CLAUDE.md). Product backstory lives here.

---

## The why layer — `docs/product/`

| Doc | What it's for |
|---|---|
| **[overview.md](./product/overview.md)** | **The canon.** What Nuvo is, what it isn't, the core model, the funnel, where we are, and how we know it's working. *Wins over any spec.* |
| **[principles.md](./product/principles.md)** | The 16 rules, each with a *violated when* — **the audit standard.** |
| **[personas.md](./product/personas.md)** | Who this serves, who we disappoint on purpose, and **the Question Ledger** — the questions in their heads, scored by how honestly we answer them. Archetypes; the builder is cited as *persona zero*, not the definition. |
| **[brandscript.md](./product/brandscript.md)** | StoryBrand SB7: the hero, the villain (**Drift**), the guide, the plan, the stakes. Governs product decisions, not just copy. |
| **[landscape.md](./product/landscape.md)** | The field, the gap we own, and the feature-envy guardrail. |
| **[roadmap.md](./product/roadmap.md)** | Bets with the question each one closes. Now (max three) · Next · Later · Parked. |
| **[decisions.md](./product/decisions.md)** | The decision log — including **what we decided not to do**, so it stops coming back. |
| **[glossary.md](./product/glossary.md)** | Naming canon, incl. user-facing ↔ code drift (`Priority` = `big_rocks`, `Week` = `sprints`). |
| **[audit.md](./product/audit.md)** | The six-pass method for holding the running app against the truth (incl. the **stranger pass**), + the output template. |
| **[ideation.md](./product/ideation.md)** | How we brainstorm without drifting: the three modes, the anchor pass, the four no's, and how to work with Claude on product thinking. |

## The how layer — mechanism specs

Statuses are owned by each doc's own header.

**The engine**
- [`commitment-model.md`](./commitment-model.md) — Demand ÷ Capacity. **The most important idea in the product.**
- [`readiness-model.md`](./readiness-model.md) — the funnel made visible; the ambient gauge.
- [`priorities-and-projects.md`](./priorities-and-projects.md) — how a Priority binds to standing work.
- [`execution-flows.md`](./execution-flows.md) — the vertical meets the week; pools, the gate, the flows.
- [`planning-kernel.md`](./planning-kernel.md) — **one rule, two runtimes.** How the app and the agent are kept from answering "what is my week" differently, and the test that fails when they do.

**Planning & grooming**
- [`on-deck.md`](./on-deck.md) — the project timeline you open first (the *When* lens).
- [`grooming-lenses.md`](./grooming-lenses.md) — one hub, four views (*When · What · How · In the way*).
- [`refine-run.md`](./refine-run.md) — grooming as a winnable game (phone-first).
- [`weekly-review.md`](./weekly-review.md) — the closing valve; evidence + the Find.
- [`loose-weeks.md`](./loose-weeks.md) — giving a loose task an answer to "when?"

**Time**
- [`standing-slots.md`](./standing-slots.md) — recurring time with an affinity that acts as a magnet.
- [`slot-queue.md`](./slot-queue.md) — a standing slot as a home: its queue, the forecast of sittings, and the invariants that keep work from getting lost (D-263, spec).
- [`memory.md`](./memory.md) — what Nuvo learns about you, how sure it is, and where each memory is used; Rhythm (your hours and habits) is its first chapter (proposed).
- [`project-slots.md`](./project-slots.md) — protected project time, so capacity stops lying.
- [`activity-sources.md`](./activity-sources.md) — actuals from the world; GitHub as instance #2.

**Surfaces & craft**
- [`design-language.md`](./design-language.md) — **Warm Paper.** Read before building any surface.
- [`intelligence-home.md`](./intelligence-home.md) — the Reach: a kept placement advances the project it serves (D-202); where offers live is open (Q-16).
- [`outcome-readings.md`](./outcome-readings.md) — the four readings (Ready → Placed → Done → Significant) at every altitude, and the one motion each act gets (proposed; D-203).
- [`rail-modes.md`](./rail-modes.md) — the rail's three modes (Rest · Plan · Repair) and acts named by where the thing goes (proposed; D-204).
- [`rail-line.md`](./rail-line.md) — one crown on every planner page, whose last line is the door to Get ready; the kinds of offer (Repair · Plan · Groom · row offer · Read) and the landing that shows what improved (decided; D-207).
- [`native-feel/`](./native-feel/00-summary.md): **native feel.** The web-isms reset, the interaction primitives (menus, drag cancel, gestures, haptics, tooltips) and what is left for a decision.
- [`marquee.md`](./marquee.md) — Nuvo shows an answer as well as telling it.
- [`orientation.md`](./orientation.md) — first run forks: be shown, or be walked through.
- [`APPLE_WATCH.md`](./APPLE_WATCH.md) — wrist capture via Shortcuts → the `agent` endpoint.
- [`mcp.md`](./mcp.md) — a teammate (Grok Bot) acts through the chat's tools, not a second API.
- [`inbound-email.md`](./inbound-email.md) — forward a mail to a private address; the subject lands in the inbox.
- [`account-deletion.md`](./account-deletion.md) — in-app wipe (Settings → Account · locked screen). Type DELETE.
- [`ios-releases.md`](./ios-releases.md) — iPhone TestFlight auto-upload, widgets + Siri roadmap.
- [`cloudflare-cutover.md`](./cloudflare-cutover.md) — Workers + Neon + Better Auth rehearsal (inert unless `VITE_API_BASE_URL` is set).
- [`schema-drift.md`](./schema-drift.md) — `neon.sql` is generated from production; run `npm run check:schema-drift` before any migration (D-241).
- [`cloudflare-migration/inventory.md`](./cloudflare-migration/inventory.md) — every Supabase use, before a cutover.
- [`cloudflare-migration/access-audit.md`](./cloudflare-migration/access-audit.md) — Worker route × table access matrix. Neon has no RLS; this is the tenant wall.
- [`cloudflare-migration/route-inventory.md`](./cloudflare-migration/route-inventory.md) — every agent / MCP / function / cron route: tables, ported+tested / no-DB / blocked.
- [`cloudflare-migration/billing-live-check.md`](./cloudflare-migration/billing-live-check.md) — pre-flip Stripe test-account + StoreKit sandbox checklist for `GET /api/entitlement` on preview.
- [`app-store-review.md`](./app-store-review.md) — App Review sign-in (email + password, no OTP), listing notes, what still blocks Submit. **Never commit the review password.**
- [`apple-sign-in.md`](./apple-sign-in.md) — Sign in with Apple: the entitlement, the nonce, the revoke on delete, and the two-accounts-one-person case. **Guideline 4.8 — keep Apple beside Google.**
- [`../KEYBOARD_SHORTCUTS.md`](../KEYBOARD_SHORTCUTS.md) — the keyboard model.

---

## Reading orders

**I'm about to build a feature** → `product/principles.md` → the relevant mechanism spec →
`design-language.md` → root `CLAUDE.md` (mobile + verification rules).

**I'm ideating** → `product/ideation.md` → the Question Ledger in `product/personas.md` →
`product/decisions.md` §2 (the N-list).

**I'm writing copy** → `product/brandscript.md` → `product/glossary.md` →
`marketing/HANDOFF.md`.

**I'm auditing** → `product/audit.md`, with `product/overview.md` and
`product/principles.md` open.

**I'm new here** → root `readme.md` → `product/overview.md` → `product/personas.md` →
`design-language.md`.

## Conventions for docs in this folder

1. **Open with a status line** — `canonical` · `spec` · `spec, in build` · `built <date>` ·
   `design proposal` · `superseded by <doc>`. The roadmap trusts these; keep them current.
2. **Then one paragraph of thesis** — the idea in a sentence, before any mechanism.
3. **Link the siblings you build on**, at the top. Specs here are a graph, not a pile.
4. **Update the status header the day it ships.**
5. **Supersede, don't delete.** A spec we abandoned is evidence; mark it and move on.
6. **New user-facing name → [`glossary.md`](./product/glossary.md) entry.** No exceptions.
