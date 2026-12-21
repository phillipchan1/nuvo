/** Route head data, shared by the client shell (App.tsx) and the prerenderer
 *  (scripts/prerender.mjs via entry-server.tsx) so the two can never drift.
 *
 *  Prerendering exists for a specific reason: this is a client-rendered SPA, so
 *  a fetch of /privacy returns the empty shell. Google's OAuth reviewers — and
 *  any crawler that doesn't run JS — would see a privacy policy that isn't
 *  there. Every legal route must ship as real HTML. */

import { VS, vsJsonLd } from './vs/seo'

export const HOME_TITLE = 'Nuvo — Ambition, down to the hour'
export const HOME_DESC =
  'Task management for ambitious people. Initiatives, projects, and every task beneath them — each with a time on your calendar — plus a planning partner that commits the week with you and keeps every day on course.'
export const HOME_CANONICAL = 'https://nuvo.day/'

export type RouteHead = {
  title: string
  desc: string
  canonical: string
  /** Share-card copy when it should differ from title/desc. Without it the
   *  prerenderer uses title/desc, so no route's card claims to be the homepage. */
  og?: { title: string; desc: string }
  /** Emitted as <script type="application/ld+json"> in the prerendered head. */
  jsonLd?: object
}

/** `canonical` matters: index.html hardcodes the homepage URL, so without this
 *  every route would tell search engines it *is* the homepage — which would keep
 *  the support page out of results entirely. */
export const ROUTES: Record<string, RouteHead> = {
  '/': {
    title: HOME_TITLE,
    desc: HOME_DESC,
    canonical: HOME_CANONICAL,
    og: {
      title: HOME_TITLE,
      desc: 'Initiatives, projects, and every task beneath them — each with a time on your calendar. Plan the week on Sunday; land it every day.',
    },
  },
  '/method': {
    title: 'How the ambitious get it all done — the five habits · Nuvo',
    desc: 'One place for everything. The long view. A time and a place for every task. A measured day. All of it tied together. The five habits of people who finish big things, and how Nuvo makes each one the default.',
    canonical: 'https://nuvo.day/method',
  },
  '/privacy': {
    title: 'Privacy Policy — Nuvo',
    desc: 'What Nuvo collects, why, and how your calendar data is handled.',
    canonical: 'https://nuvo.day/privacy',
  },
  '/terms': {
    title: 'Terms of Service — Nuvo',
    desc: 'The agreement covering your Nuvo account, subscription, connected calendars, and content.',
    canonical: 'https://nuvo.day/terms',
  },
  '/support': {
    title: 'Support — Nuvo',
    desc: 'Guides, keyboard shortcuts, troubleshooting, billing, and how to reach a human. Everything you need to run Nuvo.',
    canonical: 'https://nuvo.day/support',
  },
  '/share': {
    title: 'Share Nuvo — friend codes',
    desc: 'Your personal Nuvo code. Friends get 50% off their first month; you get a free month when they pay. Nothing to apply for.',
    canonical: 'https://nuvo.day/share',
  },
  '/vs/akiflow': { ...VS.akiflow, jsonLd: vsJsonLd('akiflow') },
  '/vs/sunsama': { ...VS.sunsama, jsonLd: vsJsonLd('sunsama') },
}

// /help is the address people guess; serve the same page, canonical to /support.
ROUTES['/help'] = { ...ROUTES['/support'] }

/** Routes emitted as static HTML at build time. /help is deliberately absent —
 *  it's an alias, and prerendering it would publish a second copy of the same
 *  page; the SPA rewrite still serves it. The home page is included: Google's
 *  OAuth branding reviewer fetches "/" without running JS, and an un-prerendered
 *  SPA shell there reads as "the home page does not explain the app's purpose"
 *  and "the app name doesn't match" — there is no name or copy to find. */
export const PRERENDER_PATHS = [
  '/',
  '/method',
  '/vs/akiflow',
  '/vs/sunsama',
  '/privacy',
  '/terms',
  '/support',
  '/share',
]
