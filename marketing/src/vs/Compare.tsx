import type { CSSProperties } from 'react'
import { NuvoMark } from '@nuvo/mark'
import { WORK } from '../components/hues'
import '../home.css'
import '../method/method.css'
import './vs.css'
import { ACCESS_MAILTO } from '../config'
import { CtaGroup, NavOpenAppCtas } from '../components/CtaButtons'
import type { Demo, Shot, VsPage } from './content'

/* ═══════════════════════════════════════════════════════════════════════════
   /vs/:competitor — an honest comparison, in the site's frame.

   Modelled on the fairest comparison essays in the category: a short verdict
   up front, a real table, four situations each ending in the trade, and a
   section that tells you when to pick the other app — before the one that says
   when to pick Nuvo. No dunking, no feature checklist with only our ticks.

   Static on purpose: no motion bundle, so the prerendered HTML is the page.
   ═══════════════════════════════════════════════════════════════════════════ */

/** A trailing full stop becomes the ember stop, as every statement on the site ends. */
function Statement({ text }: { text: string }) {
  if (!text.endsWith('.')) return <>{text}</>
  return (
    <>
      {text.slice(0, -1)}
      <span className="stop">.</span>
    </>
  )
}

/** A capture. The hero loads first; every other one waits until it's near. */
export function ShotFigure({ shot, hero = false }: { shot: Shot; hero?: boolean }) {
  return (
    <figure className={`vs-shot${hero ? ' is-hero' : ''}`} data-shot={shot.id}>
      <img
        className="vs-shot-img"
        src={shot.src}
        alt={shot.alt}
        width={1600}
        height={1000}
        loading={hero ? 'eager' : 'lazy'}
        decoding="async"
      />
      <figcaption>{shot.caption}</figcaption>
    </figure>
  )
}

/** The silent walkthrough. Muted so it may autoplay; controls so it can be stopped. */
function DemoFigure({ demo }: { demo: Demo }) {
  return (
    <figure className="vs-shot vs-demo" data-shot="demo">
      <video
        className="vs-shot-img"
        src={demo.src}
        poster={demo.poster}
        width={1280}
        height={720}
        autoPlay
        muted
        loop
        playsInline
        controls
        preload="metadata"
        aria-label={demo.label}
      />
      <figcaption>{demo.caption}</figcaption>
    </figure>
  )
}

export default function Compare({ page }: { page: VsPage }) {
  const { them } = page
  return (
    <div className="hm vs" style={{ '--work': WORK } as CSSProperties}>
      <header className="hm-nav">
        <a href="/" className="wordmark hm-mark tap" aria-label="Nuvo home">
          <NuvoMark size={24} />
          Nuvo
        </a>
        <nav className="hm-links">
          <a href="#side-by-side">Side by side</a>
          <a href="#situations">Four situations</a>
          <a href="#who">Who should pick which</a>
          <a href="#moving">Moving over</a>
          <a href="#faq">FAQ</a>
        </nav>
        <NavOpenAppCtas />
      </header>

      <main>
        {/* ── HERO: the name, then the verdict ──────────────────────────────── */}
        <section className="vs-hero">
          <p className="hero-kick">{`Compare · Nuvo and ${them}`}</p>
          <h1 className="vs-h1">
            Nuvo <em>vs.</em>
            {` ${them}`}
          </h1>
          <div className="vs-verdict">
            <p className="k-label accent">The short verdict</p>
            <p className="vs-verdict-p">{page.verdict}</p>
            <p className="vs-byline">{page.byline}</p>
          </div>
          <ShotFigure shot={page.hero} hero />
        </section>

        {/* ── SIDE BY SIDE ──────────────────────────────────────────────────── */}
        <section id="side-by-side" className="vs-sec">
          <h2 className="vs-h2">Side by side</h2>
          <table className="vs-table">
            <caption className="sr-only">
              {`${them} and Nuvo compared on price, platforms, capture, integrations, calendars, planning and AI`}
            </caption>
            <thead>
              <tr>
                <td />
                <th scope="col">{them}</th>
                <th scope="col" className="is-nuvo">
                  Nuvo
                </th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map(([label, a, b]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td data-label={them}>{a}</td>
                  <td data-label="Nuvo">{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="vs-sources">{page.sources}</p>
        </section>

        {/* ── BUILT AROUND ──────────────────────────────────────────────────── */}
        <section id="built-around" className="vs-sec vs-prose">
          <h2 className="vs-h2">What each tool is really built around</h2>
          {page.builtAround.map((p, i) => (
            <p key={i} className="body">
              {p}
            </p>
          ))}
          {page.builtAroundShot && <ShotFigure shot={page.builtAroundShot} />}
          <DemoFigure demo={page.demo} />
        </section>

        {/* ── FOUR SITUATIONS ───────────────────────────────────────────────── */}
        <section id="situations" className="vs-sec">
          <h2 className="vs-h2">Four real situations</h2>
          <ol className="vs-sits">
            {page.situations.map((s, i) => (
              <li key={s.title} className="vs-sit">
                <span className="mono vs-sit-n">{String(i + 1).padStart(2, '0')}</span>
                <h3 className="vs-sit-t">{s.title}</h3>
                <div className="vs-sit-cols">
                  <div>
                    <p className="k-label">{`In ${them}`}</p>
                    <p>{s.them}</p>
                  </div>
                  <div>
                    <p className="k-label accent">In Nuvo</p>
                    <p>{s.nuvo}</p>
                  </div>
                </div>
                <p className="vs-trade">
                  <b>The trade:</b> {s.trade}
                </p>
                {s.shot && <ShotFigure shot={s.shot} />}
              </li>
            ))}
          </ol>
        </section>

        {/* ── WHO SHOULD PICK WHICH — the other app first ───────────────────── */}
        <section id="who" className="vs-sec vs-who">
          <div className="vs-who-col">
            <h2 className="vs-h2">{`Who should pick ${them}`}</h2>
            <ul className="vs-list">
              {page.pickThem.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>
          <div className="vs-who-col is-nuvo">
            <h2 className="vs-h2">Who should pick Nuvo</h2>
            <ul className="vs-list">
              {page.pickNuvo.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          {page.pickNuvoShot && <ShotFigure shot={page.pickNuvoShot} />}
        </section>

        {/* ── MOVING OVER ───────────────────────────────────────────────────── */}
        <section id="moving" className="vs-sec">
          <div className="vs-prose">
            <h2 className="vs-h2">{`Moving from ${them} to Nuvo`}</h2>
            <p className="body">{page.moving.intro}</p>
          </div>
          <ol className="vs-steps">
            {page.moving.steps.map((step, i) => (
              <li key={i}>
                <span className="mono">{String(i + 1).padStart(2, '0')}</span>
                <p>{step}</p>
              </li>
            ))}
          </ol>
          <p className="body vs-prose">{page.moving.outro}</p>
          {page.moving.shot && <ShotFigure shot={page.moving.shot} />}
        </section>

        {/* ── FAQ — the same list the FAQPage schema is built from ───────────── */}
        <section id="faq" className="vs-sec">
          <h2 className="vs-h2">FAQ</h2>
          <dl className="vs-faq">
            {page.faq.map(({ q, a }) => (
              <div key={q}>
                <dt>{q}</dt>
                <dd>{a}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* ── CLOSE ─────────────────────────────────────────────────────────── */}
        <section className="cl vs-cl">
          <p className="cl-big">
            <span>
              <Statement text={page.close.big[0]} />
            </span>
            <span>
              <em>
                <Statement text={page.close.big[1]} />
              </em>
            </span>
          </p>
          <p className="cl-sub">{page.close.sub}</p>
          <CtaGroup className="cl-cta" />
          {page.close.note && <p className="hero-note">{page.close.note}</p>}
        </section>
      </main>

      <footer className="hm-foot">
        <span className="wordmark hm-foot-mark">
          <NuvoMark size={20} />
          Nuvo
        </span>
        <div>
          <a href="/">Home</a>
          <a href="/method">The method</a>
          <a href={`/vs/${page.other.slug}`}>{`Nuvo vs. ${page.other.name}`}</a>
          <a href="/support">Support</a>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
          <a href={ACCESS_MAILTO}>Contact</a>
          <span>© {new Date().getFullYear()} · Made for Greatness Labs</span>
        </div>
      </footer>
    </div>
  )
}
