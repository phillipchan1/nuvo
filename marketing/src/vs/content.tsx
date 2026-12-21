import type { ReactNode } from 'react'
import { APP_URL, PRIVACY_URL } from '../config'
import { TrackScene, WeekScene } from '../method/Scenes'
import { appUrlWithCode } from '../referral'
import { VS, type Faq, type VsSlug } from './seo'

/* The words on /vs/akiflow and /vs/sunsama, from marketing's Dec 21, 2026
   drafts. Change a fact here only after re-checking it at the source the page
   cites — these pages name another company's prices. */

/** One screenshot slot. With `src` it's the capture; without, a placeholder
 *  frame in its place. `scene` borrows one of the site's product scenes where
 *  it shows the same act. To drop a capture in, set `src` (and its size) —
 *  `alt` is already written for it. */
export type Shot = {
  id: string
  alt: string
  caption: string
  src?: string
  width?: number
  height?: number
  /** Placeholder panes, left to right: whose UI, and what it shows. */
  panes?: readonly (readonly ['them' | 'nuvo', string])[]
  scene?: ReactNode
}

export type Situation = { title: string; them: ReactNode; nuvo: ReactNode; trade: ReactNode }

export type VsPage = {
  slug: VsSlug
  them: string
  other: { slug: VsSlug; name: string }
  verdict: ReactNode
  byline: string
  hero: Shot
  rows: readonly (readonly [string, ReactNode, ReactNode])[]
  sources: string
  builtAround: readonly ReactNode[]
  situations: readonly Situation[]
  situationShots: readonly Shot[]
  pickThem: readonly ReactNode[]
  pickNuvo: readonly string[]
  moving: { intro: ReactNode; steps: readonly ReactNode[]; outro: string; shot?: Shot }
  faq: readonly Faq[]
  close: { big: readonly [string, string]; sub: string; note?: string }
}

const trial = (
  <>
    <b>Start the 14-day trial</b> at{' '}
    <a href={appUrlWithCode(APP_URL)} rel="noopener noreferrer">
      nuvo.day
    </a>
    . No card is needed.
  </>
)

const calendarStep = (
  <>
    <b>Connect your calendar</b> (Google, Apple/iCloud or an ICS feed), and set your working hours and time zone.
  </>
)

const NUVO_PRICE = (
  <>
    One price, everything included: <b>$29/mo</b>, or <b>$19/mo billed yearly ($228/yr)</b> on the web and Mac.{' '}
    <b>App Store:</b> $29.99/mo or $229.99/yr. 14-day trial, no card.
  </>
)

const NUVO_RHYTHM =
  'Sunday: commit the week, with a check of whether it fits. Morning brief. Evening close. Friday review from evidence.'
const NUVO_ABOVE =
  'Initiatives with an outcome and a date. Projects with a pace, so you see one slipping weeks before its deadline.'

export const AKIFLOW: VsPage = {
  slug: 'akiflow',
  them: 'Akiflow',
  other: { slug: 'sunsama', name: 'Sunsama' },
  verdict: (
    <>
      Akiflow is built for speed and reach. Its command bar captures a task from anywhere on your laptop, and its
      universal inbox pulls work in from Slack, Gmail, Notion, Linear, Jira and more. If your problem is that tasks
      are scattered across tools, Akiflow solves it well. Nuvo is built around a different question: will the big
      things you’re committed to this quarter actually get hours this week? It connects initiatives, projects and
      tasks to blocks on your calendar, and tells you on Sunday whether the week fits. Both are serious tools. The
      right one depends on where your weeks break down.
    </>
  ),
  byline: 'Written by the team behind Nuvo. We’ll say plainly where Akiflow is the better choice.',
  hero: {
    id: 'akiflow-hero',
    alt: 'Akiflow’s command bar beside Nuvo’s initiatives with project pace.',
    caption: 'Left, Akiflow’s command bar. Right, Nuvo’s initiatives, each project showing its pace.',
    panes: [
      ['them', 'Akiflow · Command bar'],
      ['nuvo', 'Nuvo · Initiatives'],
    ],
  },
  rows: [
    [
      'Centre of gravity',
      'Capture and consolidation: one inbox for tasks from many tools, driven by a fast command bar',
      'The long view down to the hour: domains → initiatives → projects → tasks → calendar blocks',
    ],
    [
      'Price',
      <>
        <b>Pro:</b> $34/mo billed monthly, or $19/mo billed yearly ($228/yr). 7-day trial, <b>card required</b>. No
        free plan. The AI Meeting Assistant is an optional add-on.
      </>,
      NUVO_PRICE,
    ],
    [
      'Platforms',
      'Mac and Windows desktop, web, iPhone, iPad, Android, Apple Watch, Wear OS',
      <>
        Mac app, web, iPhone, iPad, Apple Watch. <b>No Windows or Android app.</b>
      </>,
    ],
    [
      'Capture',
      'Command bar from anywhere on the laptop (⌘E by default on Mac), natural language and special characters, clipboard capture',
      '⌥Space anywhere on the Mac, ⌘K in the app, voice dictation on the phone. Natural language for day, time, length, label, priority and project.',
    ],
    [
      'Integrations',
      'Broad: Slack, Gmail, Outlook email, Notion, Asana, ClickUp, Trello, Todoist, Jira, GitHub, Linear, Microsoft Teams, Microsoft To Do, Zoom, Zapier, IFTTT',
      <>
        Calendars: Google (two-way), Apple/iCloud (two-way), ICS feeds (read-only). GitHub can be connected as a
        source of finished work for the weekly review.{' '}
        <b>No task integrations with Slack, email, Linear, Jira, Asana or Notion.</b>
      </>,
    ],
    [
      'Calendars',
      'Google, Outlook and iCloud',
      <>
        Google and Apple/iCloud, plus ICS. <b>Outlook/Microsoft 365 calendar support was removed in November 2026.</b>
      </>,
    ],
    [
      'Planning rhythm',
      'Daily planning ritual, time blocking, time slots, daily rituals including shutdown',
      NUVO_RHYTHM,
    ],
    ['Above the week', 'Projects, folders, sections, labels and tags', NUVO_ABOVE],
    [
      'AI',
      'Aki, an AI executive assistant in the app, by email and on WhatsApp. MCP connector for AI clients.',
      'A planning partner that drafts into quiet places and waits. It proposes, you commit. Memory notices patterns in how you work and asks before using them.',
    ],
    ['Teams', 'Team collaboration and team plans', 'Single-player by design. No team board.'],
    [
      'Best for',
      'People whose work arrives from many tools and who want to capture and triage it fast',
      'People carrying a few large outcomes who need those outcomes to reach real hours on the calendar',
    ],
  ],
  sources:
    'Akiflow prices, trial and features: akiflow.com/pricing, akiflow.com/integrations, akiflow.com/llms.txt and Akiflow’s command bar help article, checked Dec 21, 2026. Nuvo prices: nuvo.day and the Nuvo App Store listing, checked Dec 21, 2026.',
  builtAround: [
    'Akiflow’s strength is getting everything into one place quickly. Its command bar opens from anywhere on your laptop, reads dates, durations, projects and priorities out of what you type, and drops the task into an inbox. Its integrations bring in messages, emails and issues from the tools where work is assigned to you. For someone whose day is a stream of requests from many systems, that reach is the point, and Akiflow has built it with care.',
    <>
      Nuvo’s strength is the line from a quarter’s outcome to Tuesday’s block. An initiative names what something is
      for and when it’s due. Projects break it into things that finish, and each carries a pace. Tasks are the next
      real action, and a scheduled task <em>is</em> the block on your calendar, so there’s no second copy to keep in
      sync. On Sunday, Nuvo drafts the week’s work into the hours that are actually open and tells you if it doesn’t
      fit.
    </>,
    'Capture isn’t the dividing line. Nuvo’s capture is fast too: ⌥Space from anywhere on the Mac, typed the way you’d text it. The dividing line is what happens after capture. Akiflow is optimised for gathering and scheduling work from everywhere. Nuvo is optimised for making sure the work that serves your biggest commitments gets time.',
  ],
  situations: [
    {
      title: 'Your tasks arrive from Slack, email, Linear and meeting notes',
      them: 'Those tools feed one inbox, with two-way sync for many of them. You triage in one place instead of five.',
      nuvo: (
        <>
          You capture each task yourself, by typing or dictating it, and route it to a project with{' '}
          <code className="mono">@project</code>. There’s no Slack, email or issue-tracker inbox.
        </>
      ),
      trade:
        'If most of your work is assigned to you in other tools, Akiflow removes real friction. If most of your work comes from your own projects, the missing integrations matter less.',
    },
    {
      title: 'Sunday night: can this week actually hold what you’ve promised?',
      them: 'You plan and time-block, and it has daily planning rituals. Judging whether the week’s commitments fit is mostly left to you.',
      nuvo: 'The Sunday flow pulls work from your projects, already sized, and drafts it into open hours around your meetings. It shows a Commitment figure: what you’ve taken on against the hours you really have, at the pace you’ve proven. Over a hundred percent, it lets you carry it, but it won’t pretend.',
      trade:
        'If you already judge capacity well on your own, Akiflow’s speed is a gift. If you regularly find out on Wednesday that the week was impossible, Nuvo’s Sunday check is built for that.',
    },
    {
      title: 'A big project is quietly slipping',
      them: 'Projects and labels organise tasks, and you can see what’s scheduled.',
      nuvo: 'Each project carries a pace (“on pace”, “1 wk behind”), so a slipping project shows up weeks before its deadline, and the next block knows which project it moves.',
      trade: 'Akiflow organises work well. Nuvo adds a measure of whether the work is keeping up.',
    },
    {
      title: 'A meeting runs long and two blocks lose their time',
      them: 'You reschedule from the command bar or by dragging, quickly.',
      nuvo: 'It offers, on the task itself, the next time that fits, with a second option. Nothing moves until you tap it, and every change can be undone. What didn’t happen rolls forward with its project attached.',
      trade: 'Both get the work moved. Nuvo adds the suggestion and keeps the link to the project.',
    },
  ],
  situationShots: [
    {
      id: 'akiflow-displaced',
      alt: 'Nuvo offering the next time that fits for a task displaced by a long meeting.',
      caption: 'A meeting ran long. Nuvo offers the next time that fits, on the task itself: Schedule, or Not now.',
      panes: [['nuvo', 'Nuvo · A displaced task']],
    },
    {
      id: 'akiflow-sunday',
      alt: 'Nuvo’s Sunday planning flow showing the week’s commitment against available hours.',
      caption:
        'The week’s Commitment: what your projects need at their pace, against the hours you really have open. Over 100% is a week that doesn’t fit.',
      scene: <TrackScene />,
    },
  ],
  pickThem: [
    <>
      <b>Your work lives in many tools.</b> If you need tasks pulled in from Slack, Gmail, Outlook, Notion, Linear, Jira,
      Asana or GitHub issues, Akiflow’s integrations do that. Nuvo doesn’t have them.
    </>,
    <>
      <b>You use Outlook or Microsoft 365 calendars.</b> Akiflow syncs Outlook Calendar. Nuvo currently connects
      Google, Apple/iCloud and ICS feeds.
    </>,
    <>
      <b>You use Windows or Android.</b> Akiflow has Windows and Android apps. Nuvo doesn’t.
    </>,
    <>
      <b>You plan with other people.</b> Akiflow has team collaboration and team plans. Nuvo is single-player by
      design.
    </>,
    <>
      <b>You want an AI assistant you can reach outside the app,</b> by email or WhatsApp, or meeting recording and
      summaries. Akiflow offers Aki across those channels, and its meeting assistant as an add-on.
    </>,
    <>
      <b>Speed of capture and triage is your main bottleneck,</b> and you already plan realistic weeks on your own.
    </>,
  ],
  pickNuvo: [
    'You’re carrying a few big outcomes, such as a launch, a book or a second company, and your weeks fill up with everything except them.',
    'You want every task tied to the project and initiative it serves, and every project tied to hours on the calendar.',
    'You want to know on Sunday whether the week fits, measured against the hours you really have.',
    'You want a planning partner that proposes and waits, and never moves your calendar without you.',
    'You want one price with everything included, and a 14-day trial with no card.',
  ],
  moving: {
    intro: (
      <>
        There is <b>no one-click import from Akiflow</b> today, so moving takes some deliberate setup. Here’s an
        honest path:
      </>
    ),
    steps: [
      trial,
      <>
        <b>Name your domains,</b> the parts of life you’re responsible for, such as work, family, health and the
        thing you serve.
      </>,
      calendarStep,
      <>
        <b>Rebuild only what matters.</b> Create the initiatives and projects you’re actually committed to this
        quarter, then add their next real tasks. Leave the rest of your Akiflow backlog where it is until you need it.
      </>,
      <>
        <b>Run your first Sunday flow</b> and see whether the week fits.
      </>,
    ],
    outro:
      'Keep Akiflow running alongside during the trial if you rely on its integrations. You’ll know within a week or two whether the long view changes what gets finished.',
    shot: {
      id: 'akiflow-first-run',
      alt: 'Choosing domains on first run in Nuvo.',
      caption: 'First run: name the parts of your life you’re responsible for. Nothing is seeded for you.',
      panes: [['nuvo', 'Nuvo · First run']],
    },
  },
  faq: VS.akiflow.faq,
  close: { big: ['Ambition,', 'down to the hour.'], sub: 'Fourteen days free. No card.' },
}

export const SUNSAMA: VsPage = {
  slug: 'sunsama',
  them: 'Sunsama',
  other: { slug: 'akiflow', name: 'Akiflow' },
  verdict: (
    <>
      Sunsama is a carefully made daily planner built around a calm rhythm: a guided morning plan, realistic time
      estimates, and a shutdown that lets the day end. If what you want is a finishable day and a clean line between
      work and the evening, Sunsama is very good at that. Nuvo shares the belief that a plan should be honest about
      the hours you have, but it starts higher up, with the outcomes you’re committed to this quarter, and asks
      whether this week’s hours actually move them. Nuvo’s own words: “Most planners promise you calm. You don’t want
      calm. You want the thing finished.” Neither approach is better in general. They serve different aims.
    </>
  ),
  byline:
    'Written by the team behind Nuvo. Sunsama’s comparison essays are a model of fairness, and we’ve tried to match that standard here.',
  hero: {
    id: 'sunsama-hero',
    alt: 'Sunsama’s daily plan beside Nuvo’s initiatives and project pace.',
    caption: 'Left, Sunsama’s daily plan. Right, Nuvo’s initiatives, each project showing its pace.',
    panes: [
      ['them', 'Sunsama · Daily plan'],
      ['nuvo', 'Nuvo · Initiatives'],
    ],
  },
  rows: [
    [
      'Centre of gravity',
      'The day: plan it deliberately in the morning, work it, close it with a shutdown',
      'The quarter down to the hour: domains → initiatives → projects → tasks → calendar blocks',
    ],
    [
      'Price',
      <>
        <b>Pro:</b> $22/mo billed monthly, or $17/mo billed yearly ($204/yr), per person. 14-day trial, no credit
        card. Enterprise plans available.
      </>,
      NUVO_PRICE,
    ],
    [
      'Pricing stance',
      'A published Pricing Manifesto: price set by value, no free-forever plan, easy cancellation',
      'One price, no tiers, no add-ons',
    ],
    [
      'Platforms',
      'macOS, Windows and Linux desktop, web, iOS/iPadOS, Android',
      <>
        Mac app, web, iPhone, iPad, Apple Watch. <b>No Windows, Linux or Android app.</b>
      </>,
    ],
    [
      'Planning rhythm',
      'Guided daily planning ritual (typically 10–15 minutes), time estimates per task, end-of-day shutdown, weekly planning and review, weekly objectives',
      NUVO_RHYTHM,
    ],
    [
      'Integrations',
      'Broad: calendars (Google, Outlook, iCloud, CalDAV), task tools (Asana, Jira, Linear, Notion, Trello, Todoist and more), email and messages (Gmail, Outlook, Slack, Teams), AI agents over MCP',
      <>
        Calendars: Google (two-way), Apple/iCloud (two-way), ICS feeds (read-only). GitHub can be connected as a
        source of finished work for the weekly review.{' '}
        <b>No Outlook calendar, and no task integrations with Slack, email, Linear, Jira, Asana or Notion.</b>
      </>,
    ],
    ['Above the week', 'Weekly objectives, which tasks can be tied to', NUVO_ABOVE],
    [
      'AI',
      'Can draft a daily plan from your priorities and connected tools, an in-app assistant (Sunny), and a voice assistant. You review and decide.',
      'Drafts the week into open hours, prepares blocks, offers new times when things slip. It proposes, you commit. Memory notices patterns in how you work and asks before using them.',
    ],
    [
      'Security',
      'SOC 2 Type II audited',
      <>
        Your planning data sits in a private database with row-level security, and calendar credentials are stored
        apart from it. Details in the{' '}
        <a href={PRIVACY_URL}>privacy policy</a>.
      </>,
    ],
    [
      'Teams',
      'Workspaces, shared rituals, highlights you can post to Slack or Teams',
      'Single-player by design. No team board.',
    ],
    [
      'Best for',
      'People who want calm, realistic days and a clear end to the workday',
      'People carrying big outcomes who want those outcomes to reach real hours each week',
    ],
  ],
  sources:
    'Sunsama prices, trial and features: sunsama.com/pricing, sunsama.com, sunsama.com/llms.txt, sunsama.com/desktop and /mobile, checked Dec 21, 2026. Nuvo prices: nuvo.day and the Nuvo App Store listing, checked Dec 21, 2026.',
  builtAround: [
    'Sunsama is built around intention at the scale of a day. Each morning it walks you through choosing today’s work, estimating how long each task will take, and laying it against the hours you actually have after meetings. At the end of the day, a shutdown helps you review what got done, roll over what didn’t, and stop. Sunsama has held to that idea for years, and its Pricing Manifesto explains why it charges for a premium product rather than chasing growth. That consistency shows in the product.',
    'Nuvo is built around intention at the scale of a quarter, carried down to the hour. An initiative names an outcome and its date. Projects break it into things that finish, and each carries a pace. On Sunday, Nuvo pulls work from those projects, drafts it into open hours around the meetings you can’t move, and shows a Commitment figure: what you’ve taken on against the hours you really have, at the pace you’ve proven.',
    'Both tools reject the idea that a calendar should be filled automatically. Both propose, and let you decide. The difference is the question each one puts in front of you. Sunsama asks: what can today realistically hold, and when will it end? Nuvo asks: is this week moving the things you said mattered most?',
  ],
  situations: [
    {
      title: 'Your days are full, but the big project hasn’t moved in weeks',
      them: 'Weekly objectives sit beside your daily plan, and tasks can show whether they’re a priority for the week.',
      nuvo: 'Each project shows its pace, so one that’s slipping is visible weeks before its deadline, and the next block on your calendar knows which project it moves and how far behind it is.',
      trade:
        'If your main problem is an overloaded day, Sunsama’s daily focus helps. If your main problem is that important work keeps losing to urgent work, Nuvo’s link from project to hour is built for that.',
    },
    {
      title: 'You want the workday to end',
      them: 'The shutdown is a first-class ritual. At your shutdown time, a reminder asks you to wrap up. You review the day, roll over what’s unfinished, and can share highlights with your team.',
      nuvo: 'The evening close leads with what moved, and leftovers go back to the week rather than piling onto tomorrow by default. It’s a close, but the product isn’t built around protecting a boundary between work and home.',
      trade: 'If ending the day well is the habit you most need help with, Sunsama is the better fit.',
    },
    {
      title: 'Sunday: committing a whole week',
      them: 'Weekly planning and review rituals set up the week, and weekly objectives give it direction.',
      nuvo: 'The Sunday flow is the gate: nothing reaches a day without passing through a week you agreed to. It drafts the week’s project work into open hours, walks you through it one block at a time, and tells you if it doesn’t fit.',
      trade: 'Sunsama centres the day within the week. Nuvo centres the week as the commitment, and the day follows from it.',
    },
    {
      title: 'Your work arrives from Slack, email and project tools',
      them: 'Those tools feed your plan, still linked to where the work lives, and its planning assistant can suggest a shortlist based on what you say matters today.',
      nuvo: 'You capture tasks yourself, by typing or dictating, and route them to a project. There’s no inbox from Slack, email or issue trackers.',
      trade: 'If your work is assigned to you across many systems, Sunsama’s integrations remove friction Nuvo doesn’t.',
    },
  ],
  situationShots: [
    {
      id: 'sunsama-sunday',
      alt: 'Nuvo’s Sunday planning flow placing project work into open hours.',
      caption: 'Sunday: project work drafted into the hours your meetings leave open, before you keep any of it.',
      scene: <WeekScene />,
    },
    {
      id: 'sunsama-friday',
      alt: 'Nuvo’s Friday review showing where the week went and what moved.',
      caption: 'Friday reads the week back from evidence: the Commitment you carried, each project’s pace, and what moved.',
      scene: <TrackScene />,
    },
  ],
  pickThem: [
    <>
      <b>You want calmer days and a clear end to work.</b> Sunsama’s daily planning and shutdown rituals are designed
      for exactly that.
    </>,
    <>
      <b>You work on Windows, Linux or Android.</b> Sunsama has apps for all three. Nuvo doesn’t.
    </>,
    <>
      <b>You use Outlook calendars,</b> or need tasks pulled in from Slack, email, Asana, Jira, Linear or Notion.
    </>,
    <>
      <b>You plan with a team.</b> Sunsama has workspaces, shared rituals and highlights you can share. Nuvo is
      single-player by design.
    </>,
    <>
      <b>Your company needs SOC 2 audited vendors</b> before approving a planning tool. Sunsama is SOC 2 Type II
      audited.
    </>,
    <>
      <b>You prefer a lower yearly price.</b> Sunsama is $204 a year billed annually, compared with $228 a year for
      Nuvo on the web and Mac.
    </>,
  ],
  pickNuvo: [
    'You have more ambition than hours, and you want the launch, the book or the second company finished, not just a calmer Tuesday.',
    'You want every task tied to a project and an initiative, and every project measured by pace.',
    'You want to commit a whole week on Sunday and know then whether it fits.',
    'You want a planning partner that proposes and waits, shows its evidence, and never nags you about what didn’t happen.',
    'You plan on a Mac, iPhone, iPad, Apple Watch or the web, with Google or Apple calendars.',
  ],
  moving: {
    intro: (
      <>
        There is <b>no one-click import from Sunsama</b> today. An honest path:
      </>
    ),
    steps: [
      trial,
      <>
        <b>Name your domains,</b> the parts of life you’re responsible for.
      </>,
      calendarStep,
      <>
        <b>Set up your initiatives and projects</b> for this quarter, and add their next real tasks.
      </>,
      <>
        <b>Run your first Sunday flow.</b> If you like Sunsama’s shutdown, keep your own end-of-day habit and use
        Nuvo’s evening close alongside it.
      </>,
    ],
    outro:
      'Run both for the length of the trial if you want a fair comparison. Keep whichever one helps you finish what matters to you.',
  },
  faq: VS.sunsama.faq,
  close: { big: ['Go build', 'the thing.'], sub: 'We’ll find it a time.', note: 'Fourteen days free. No card.' },
}
