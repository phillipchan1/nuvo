import type { CSSProperties } from 'react'
import { place } from '../home/data'
import {
  CAPACITY,
  CAPTURE_CHIPS,
  CAPTURE_LINE,
  COMMITMENT,
  DAY,
  DEMAND,
  FRIDAY,
  MEETINGS,
  PACE,
  PLACED,
} from './data'

/* The method page's five product scenes, drawn the way the app draws them.
   Shared with the comparison pages (src/vs/), so a visual of the same act is
   the same markup everywhere. Each scene's FINAL state is the markup;
   method/motion.ts animates toward it when it runs, and nothing else needs to. */

const fmtH = (h: number) => `${Number.isInteger(h) ? h : h.toFixed(1)}h`

/* ── the five scenes, one per habit ──────────────────────────────────────── */

export function CaptureScene() {
  return (
    <div className="mth-card mth-cap" aria-label={`Typing “${CAPTURE_LINE}” becomes a task with a time, a length and a domain`}>
      <div className="mth-cap-field">
        <span className="mth-cap-k mono" aria-hidden>
          ⌥Space
        </span>
        <span className="mth-cap-text" data-cap-text>
          {CAPTURE_LINE}
        </span>
      </div>
      <div className="mth-cap-arrow" aria-hidden>
        ↓
      </div>
      <ul className="mth-cap-chips">
        {CAPTURE_CHIPS.map((c) => (
          <li key={c.k} data-chip style={'hue' in c ? ({ '--hue': c.hue } as CSSProperties) : undefined}>
            <span className="k-label">{c.k}</span>
            <b>
              {'hue' in c && <i className="mth-dot" />}
              {c.v}
            </b>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function ChainScene() {
  return (
    <div className="mth-card mth-chain">
      {[
        ['Initiative', 'Launch v2', 'Q4 · due Dec 12'],
        ['Project', 'Pricing page', '12h left · on pace'],
        ['Task', 'Draft tier copy', '45m'],
      ].map(([k, name, meta], i) => (
        <div key={k} className="mth-chain-row" style={{ '--i': i } as CSSProperties} data-chain>
          <span className="k-label">{k}</span>
          <b>{name}</b>
          <span className="mono">{meta}</span>
        </div>
      ))}
    </div>
  )
}

export function WeekScene() {
  return (
    <div className="mth-card mth-week" aria-label="A week of meetings with five pieces of project work placed in the open hours between them">
      <div className="mth-wk-head">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="mth-wk-body">
        {MEETINGS.map((m, i) => (
          <span key={i} className="mth-mtg" style={place(m)}>
            {m.title}
          </span>
        ))}
        {PLACED.map((b, i) => (
          <span key={i} className="mth-blk" style={{ ...place(b), '--hue': b.hue } as CSSProperties} data-blk>
            <b>{b.title}</b>
            <span>{b.sub}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

export function DayScene() {
  return (
    <div className="mth-card mth-day">
      <ol>
        {DAY.map((d) => (
          <li key={d.at} data-moment>
            <span className="mono mth-day-at">{d.at}</span>
            <div>
              <span className="k-label">{d.label}</span>
              <p>
                {d.line}
                {'prepared' in d && <span className="mth-prep">✦ Prepared</span>}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}

export function TrackScene() {
  return (
    <div className="mth-card mth-track">
      <div className="mth-commit-row">
        <span className="mono mth-commit-num">
          <span data-count={COMMITMENT}>{COMMITMENT}</span>%
        </span>
        <div>
          <p className="mth-commit-l">Commitment, this week</p>
          <p className="mono mth-commit-m">
            {DEMAND}h of pace ÷ {CAPACITY}h open
          </p>
        </div>
      </div>
      <ul className="mth-pace">
        {PACE.map((p) => (
          <li key={p.name} style={{ '--hue': p.hue } as CSSProperties} data-pace>
            <i className="mth-dot" />
            <span>{p.name}</span>
            <span className="mono mth-pace-math">{fmtH(p.pace)}/wk</span>
            <b className={'behind' in p ? 'is-behind' : ''}>{p.status}</b>
          </li>
        ))}
      </ul>
      <div className="mth-fri">
        <p className="k-label">Friday</p>
        <ul>
          {FRIDAY.map((m) => (
            <li key={m} data-moved>
              <span aria-hidden>✓</span>
              {m}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
