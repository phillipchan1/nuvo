/** Head data, FAQ and JSON-LD for the comparison pages (/vs/*).
 *
 *  Plain data, no JSX: routes.ts imports it, so the prerenderer and the client
 *  shell read the same title, description and schema. The FAQ shown on the page
 *  and the FAQPage schema are built from the one list below — Google treats a
 *  FAQPage whose answers aren't on the page as spam, so they can never differ.
 *
 *  Competitor facts were checked live on Dec 21, 2026 (marketing's
 *  comparison-page brief). Re-check them before changing a number here. */

export type Faq = { q: string; a: string }

export type VsSlug = 'akiflow' | 'sunsama'

export type VsSeo = {
  title: string
  desc: string
  canonical: string
  faq: readonly Faq[]
}

const SITE = 'https://nuvo.day'

/** The app as schema.org knows it. Identical on every page that carries it,
 *  under one @id, so crawlers merge them into one entity. */
const APP = {
  '@type': 'SoftwareApplication',
  '@id': `${SITE}/#app`,
  name: 'Nuvo',
  url: `${SITE}/`,
  applicationCategory: 'ProductivityApplication',
  operatingSystem: 'macOS, Web, iOS, iPadOS, watchOS',
  description:
    'Task management for the ambitious. Initiatives, projects and every task beneath them, each with a time on your calendar, plus a planning partner that commits the week with you.',
  publisher: { '@type': 'Organization', name: 'Made for Greatness Labs' },
  offers: [
    { '@type': 'Offer', name: 'Annual (web and Mac)', price: '228.00', priceCurrency: 'USD' },
    { '@type': 'Offer', name: 'Monthly (web and Mac)', price: '29.00', priceCurrency: 'USD' },
  ],
} as const

export const VS: Record<VsSlug, VsSeo> = {
  akiflow: {
    title: 'Nuvo vs. Akiflow: Fast Capture or a Week That Fits?',
    desc: 'Akiflow vs. Nuvo, compared honestly: command-bar speed and integrations against initiatives, projects, calendar blocks and a weekly commitment.',
    canonical: `${SITE}/vs/akiflow`,
    faq: [
      {
        q: 'Is Nuvo an Akiflow alternative?',
        a: 'Yes, for people who want their big outcomes tied to hours on the calendar. Akiflow is the stronger choice if you need tasks pulled in automatically from many tools, use Outlook calendars, or work on Windows or Android.',
      },
      {
        q: 'Does Nuvo integrate with Slack, Linear, Jira or Notion?',
        a: 'No. Nuvo connects Google and Apple/iCloud calendars and ICS feeds, and GitHub can be connected as a source of finished work for the weekly review. Tasks from other tools are captured by typing or dictation.',
      },
      {
        q: 'Does Nuvo support Outlook calendars?',
        a: 'Not currently. Nuvo removed Microsoft 365 calendar support in November 2026.',
      },
      {
        q: 'How much do Nuvo and Akiflow cost?',
        a: 'Nuvo is $29 a month, or $19 a month billed yearly ($228 a year), on the web and Mac, and $29.99 a month or $229.99 a year on the App Store, with a 14-day trial and no card. Akiflow Pro is $34 a month billed monthly, or $19 a month billed yearly ($228 a year), with a 7-day trial that requires a card.',
      },
      {
        q: 'Can I import my Akiflow tasks into Nuvo?',
        a: 'Not automatically today. Most people moving over rebuild their current initiatives and projects, which is usually a smaller list than the full backlog.',
      },
      {
        q: 'Does Nuvo schedule my day automatically?',
        a: 'No. Nuvo proposes a plan and offers new times when things slip, but nothing lands on or moves on your calendar until you commit it.',
      },
    ],
  },
  sunsama: {
    title: 'Nuvo vs. Sunsama: A Finishable Day or a Finished Goal?',
    desc: 'Sunsama vs. Nuvo, compared honestly: Sunsama’s calm daily ritual and shutdown against Nuvo’s initiatives, project pace and weekly commitment.',
    canonical: `${SITE}/vs/sunsama`,
    faq: [
      {
        q: 'Is Nuvo a Sunsama alternative?',
        a: 'Yes, for people who want their quarter’s outcomes tied to hours on the calendar. Sunsama is the stronger choice if you want a calm daily ritual and shutdown, use Windows, Linux or Android, use Outlook, or plan with a team.',
      },
      {
        q: 'What’s the main difference between Nuvo and Sunsama?',
        a: 'Sunsama is built around planning a realistic day and closing it with a shutdown. Nuvo is built around initiatives and projects carried down to calendar blocks, with a weekly commitment that checks whether the week fits.',
      },
      {
        q: 'How much do Nuvo and Sunsama cost?',
        a: 'Nuvo is $29 a month, or $19 a month billed yearly ($228 a year), on the web and Mac, and $29.99 a month or $229.99 a year on the App Store. Sunsama is $22 a month billed monthly, or $17 a month billed yearly ($204 a year), per person. Both offer a 14-day trial without a card.',
      },
      {
        q: 'Does Nuvo have a shutdown ritual?',
        a: 'Nuvo has an evening close that leads with what moved and sends leftovers back to the week. It isn’t a shutdown ritual in Sunsama’s sense, which is built to help the workday end.',
      },
      {
        q: 'Does Nuvo integrate with Slack, Notion or Outlook?',
        a: 'No. Nuvo connects Google and Apple/iCloud calendars and ICS feeds, and GitHub can be connected as a source of finished work for the weekly review.',
      },
      {
        q: 'Can I import my Sunsama tasks into Nuvo?',
        a: 'Not automatically today. Most people moving over set up their current initiatives and projects rather than moving a full backlog.',
      },
    ],
  },
}

export function vsJsonLd(slug: VsSlug) {
  const page = VS[slug]
  return {
    '@context': 'https://schema.org',
    '@graph': [
      APP,
      {
        '@type': 'FAQPage',
        '@id': `${page.canonical}#faq`,
        mainEntity: page.faq.map(({ q, a }) => ({
          '@type': 'Question',
          name: q,
          acceptedAnswer: { '@type': 'Answer', text: a },
        })),
      },
    ],
  }
}
