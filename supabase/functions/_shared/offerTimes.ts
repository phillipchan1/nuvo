/**
 * Which times to offer someone — one rule, for every runtime that makes a
 * times link (docs/times-links.md).
 *
 * "Sam 30m or 1h next two weeks" turns into a short list of concrete times a
 * stranger can pick from. The capture door's Event face ("Let them pick")
 * proposes it, the owner trims it, the link carries exactly what survived. So
 * the list is computed here — run by the Worker (worker/src/timesHttp.ts) and
 * importable by any other door (an assistant over MCP) — never re-derived in a
 * surface (root CLAUDE.md, "one rule, two runtimes").
 *
 * What makes this Nuvo's and not a booking tool's: a free hour is not the same
 * as a *spare* hour. Two kinds of time are held back:
 *
 *   • **busy** — anything `toBusyBlocks` / the agent's snapshot already counts
 *     as busy (meetings, placed task blocks). Padded by a buffer, because a
 *     meeting that ends at 2 and a call booked at 2 is not "free at 2".
 *   • **kept** — time the week's plan is holding: Slots. Busy in the strict
 *     sense; named separately only so the face can say how much it protected
 *     ("Kept 3h clear for the week's plan") — evidence, not a claim.
 *
 * The output spreads across days (round-robin, morning before afternoon), so a
 * guest sees a real choice rather than every half hour of Tuesday.
 *
 * Pure, and imports only its sibling kernel. Zone math is `zonedInstant`'s.
 */
import { MIN_GAP_MINUTES, openSpans, zonedInstant } from "./dayShape.ts";

export interface TimeSpan {
  startMs: number;
  endMs: number;
}

export interface OfferAsk {
  /** Lengths the guest may choose between, in minutes — "30m or 1h" → [30, 60]. */
  durations: number[];
  /** First and last local date (YYYY-MM-DD, in `tz`) the times may fall on, inclusive. */
  fromDate: string;
  toDate: string;
}

export interface OfferInput {
  ask: OfferAsk;
  busy: TimeSpan[];
  /** Busy time that exists because the week's plan put it there (Slots, committed project blocks). */
  kept: TimeSpan[];
  /** The owner's working window, minutes after local midnight (user_settings). */
  workStartMin: number;
  workEndMin: number;
  tz: string;
  nowMs: number;
  /** Include Saturday and Sunday. Off unless the ask said so. */
  weekends?: boolean;
  /** Gap kept either side of a busy block. */
  bufferMin?: number;
  /** Nothing sooner than this from now — a guest needs time to see the link. */
  noticeMin?: number;
  maxPerDay?: number;
  maxTimes?: number;
}

export interface OfferedTime {
  startISO: string;
  /** Local date in the owner's tz — the guest page re-groups in the guest's own zone. */
  localDate: string;
  /** Which of the asked lengths fit at this start. Always non-empty. */
  durations: number[];
}

export interface OfferResult {
  times: OfferedTime[];
  /** Open minutes inside the window that the week's plan is holding — said on the card, never hidden. */
  keptMinutes: number;
}

export const OFFER_DEFAULTS = {
  bufferMin: 15,
  noticeMin: 12 * 60,
  maxPerDay: 2,
  maxTimes: 8,
} as const;

/** Starts land on the half hour — a time a person would propose. */
const STEP_MS = 30 * 60_000;

function eachDate(fromDate: string, toDate: string): string[] {
  const out: string[] = [];
  const [fy, fm, fd] = fromDate.split("-").map(Number);
  const [ty, tm, td] = toDate.split("-").map(Number);
  const end = Date.UTC(ty, tm - 1, td);
  for (let t = Date.UTC(fy, fm - 1, fd); t <= end && out.length < 62; t += 86_400_000) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

function isWeekend(dateISO: string): boolean {
  const [y, m, d] = dateISO.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return dow === 0 || dow === 6;
}

function pad(spans: TimeSpan[], min: number): TimeSpan[] {
  const ms = min * 60_000;
  return spans.map((s) => ({ startMs: s.startMs - ms, endMs: s.endMs + ms }));
}

/** Every half-hour start inside the spans where at least the shortest length fits. */
function candidates(spans: { startMs: number; endMs: number }[], durations: number[]) {
  const shortest = Math.min(...durations) * 60_000;
  const out: { startMs: number; fits: number[] }[] = [];
  for (const s of spans) {
    let t = Math.ceil(s.startMs / STEP_MS) * STEP_MS;
    for (; t + shortest <= s.endMs; t += STEP_MS) {
      const fits = durations.filter((d) => t + d * 60_000 <= s.endMs);
      if (fits.length) out.push({ startMs: t, fits });
    }
  }
  return out;
}

/** Pick up to `n` starts from one day, spread out: the earliest, then the one
 *  farthest from what's picked, so two times read "a morning and an afternoon". */
function spread<T extends { startMs: number; fits: number[] }>(list: T[], n: number, longest: number): T[] {
  if (list.length <= n) return list;
  // Prefer starts where every asked length fits — the guest keeps their choice.
  const full = list.filter((c) => c.fits.includes(longest));
  const pool = full.length >= n ? full : list;
  const picked: T[] = [pool[0]];
  while (picked.length < n) {
    let best: T | null = null;
    let bestGap = -1;
    for (const c of pool) {
      if (picked.includes(c)) continue;
      const gap = Math.min(...picked.map((p) => Math.abs(p.startMs - c.startMs)));
      if (gap > bestGap) {
        best = c;
        bestGap = gap;
      }
    }
    if (!best) break;
    picked.push(best);
  }
  return picked.sort((a, b) => a.startMs - b.startMs);
}

export function offerTimes(input: OfferInput): OfferResult {
  const bufferMin = input.bufferMin ?? OFFER_DEFAULTS.bufferMin;
  const noticeMin = input.noticeMin ?? OFFER_DEFAULTS.noticeMin;
  const maxPerDay = input.maxPerDay ?? OFFER_DEFAULTS.maxPerDay;
  const maxTimes = input.maxTimes ?? OFFER_DEFAULTS.maxTimes;
  const durations = [...new Set(input.ask.durations.filter((d) => d > 0))].sort((a, b) => a - b);
  if (!durations.length) return { times: [], keptMinutes: 0 };
  const longest = durations[durations.length - 1];

  const earliestMs = input.nowMs + noticeMin * 60_000;
  const held = pad([...input.busy, ...input.kept], bufferMin);
  const onlyBusy = pad(input.busy, bufferMin);

  const perDay: { date: string; picks: { startMs: number; fits: number[] }[] }[] = [];
  let keptMinutes = 0;

  for (const date of eachDate(input.ask.fromDate, input.ask.toDate)) {
    if (!input.weekends && isWeekend(date)) continue;
    const ws = zonedInstant(date, input.workStartMin, input.tz);
    const we = zonedInstant(date, input.workEndMin, input.tz);
    if (!(we > ws) || we <= earliestMs) continue;

    const open = openSpans(held, ws, we, earliestMs, MIN_GAP_MINUTES);
    const openIgnoringPlan = openSpans(onlyBusy, ws, we, earliestMs, MIN_GAP_MINUTES);
    const sum = (xs: { mins: number }[]) => xs.reduce((a, s) => a + s.mins, 0);
    keptMinutes += Math.max(0, sum(openIgnoringPlan) - sum(open));

    const c = candidates(open, durations);
    if (!c.length) continue;
    // Alternate which end of the day leads, so one time per day across a
    // fortnight reads "Thu morning, Fri afternoon…" rather than 10am ten times.
    const picks = spread(c, maxPerDay, longest);
    if (perDay.length % 2 === 1) picks.reverse();
    perDay.push({ date, picks });
  }

  // Round-robin across days so two weeks offers two weeks, not the first three days.
  const times: OfferedTime[] = [];
  for (let round = 0; times.length < maxTimes; round++) {
    let any = false;
    for (const d of perDay) {
      const p = d.picks[round];
      if (!p) continue;
      any = true;
      times.push({ startISO: new Date(p.startMs).toISOString(), localDate: d.date, durations: p.fits });
      if (times.length >= maxTimes) break;
    }
    if (!any) break;
  }
  times.sort((a, b) => a.startISO.localeCompare(b.startISO));
  return { times, keptMinutes };
}

// ── Reading the ask out of a sentence ───────────────────────────────────────
// "Sam 30m or 1h next two weeks" → lengths [30, 60], the span, and what's left
// ("Sam") as the meeting's name. One reader for every door that makes a times
// link (the capture door's Event face, an assistant over MCP), so the same
// words always offer the same span.

export interface ReadAsk extends OfferAsk {
  weekends: boolean;
  /** The span said back in words: "next two weeks", "next week". */
  spanLabel: string;
  /** Whether the sentence named any length, or the default was used. */
  saidLength: boolean;
  /** The words before "with" that were neither a length nor a span — the
   *  meeting's name ("coffee with Ana" → "coffee"). */
  rest: string;
  /** Who it's for, when the sentence says: "with Ana" / "with ana" → Ana, or a
   *  lone capitalised name ("Sam") → Sam. The guest page greets them by it.
   *  Empty when unsure — a wrong name is worse than none. */
  forName: string;
  /** The line to the guest, when the sentence carries one: whatever follows
   *  the name ("1h with esther lets talk through hoshiland"), or anything in
   *  quotes, which wins. Empty when it says nothing past the name. */
  message: string;
}

const capital = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
const NAME = "[\\p{L}][\\p{L}'’-]*";
// A second name word is taken only when it was written capitalised
// ("with Esther Chan"); "with esther lets talk" is one name and a message.
const WITH_RE = new RegExp(`(?:^|\\s)[Ww]ith\\s+(${NAME})(?:\\s+(\\p{Lu}[\\p{L}'’-]*))?(?=\\s|$)`, "u");

/** "with Ana" / "with ana" → "Ana"; a rest that is one capitalised word → that word. */
export function forNameOf(rest: string): string {
  const m = WITH_RE.exec(rest);
  if (m) return [m[1], m[2]].filter(Boolean).map(capital).join(" ");
  const words = rest.split(/\s+/).filter(Boolean);
  return words.length === 1 && /^\p{Lu}[\p{L}'’-]*$/u.test(words[0]) ? words[0] : "";
}

const NUM_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10 };
const num = (w: string) => (w in NUM_WORDS ? NUM_WORDS[w] : Number(w));

function addDays(dateISO: string, n: number): string {
  const [y, m, d] = dateISO.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + n * 86_400_000).toISOString().slice(0, 10);
}
function dow(dateISO: string): number {
  const [y, m, d] = dateISO.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

const LENGTH_RE =
  /\b(?:(half an hour|half hour)|(\d+(?:\.\d+)?|an?|one|two|three)\s*-?\s*(h|hr|hrs|hour|hours)\b|(\d+)\s*-?\s*(m|min|mins|minute|minutes)\b)/gi;

/** Read lengths and a span from free text. `todayISO` is the owner's today. */
export function readOfferAsk(text: string, todayISO: string): ReadAsk {
  // A quoted line is the message as written — taken out before anything else
  // reads the sentence, so a length or a "next week" inside it stays put.
  let quoted = "";
  let rest = ` ${text} `.replace(/["“”]([^"“”]+)["“”]/u, (_m, q: string) => {
    quoted = q.trim();
    return " ";
  });
  const durations: number[] = [];
  rest = rest.replace(LENGTH_RE, (_m, half, h, _hu, m) => {
    if (half) durations.push(30);
    else if (h) durations.push(Math.round(num(h.toLowerCase()) * 60));
    else if (m) durations.push(Number(m));
    return " ";
  });

  let fromDate = addDays(todayISO, 1);
  let toDate = addDays(todayISO, 7);
  let spanLabel = "next 7 days";
  const span = (re: RegExp, f: (m: RegExpMatchArray) => void) => {
    const m = rest.match(re);
    if (!m) return false;
    f(m);
    rest = rest.replace(re, " ");
    return true;
  };
  const daysToMonday = (8 - dow(todayISO)) % 7 || 7;
  const said =
    span(/\b(?:in\s+)?(?:the\s+)?next\s+(\w+)\s+weeks?\b|\b(?:within\s+)?(two|three|2|3)\s+weeks\b/i, (m) => {
      const n = num((m[1] ?? m[2]).toLowerCase()) || 2;
      toDate = addDays(todayISO, 7 * n);
      spanLabel = n === 1 ? "next 7 days" : `next ${n === 2 ? "two" : n === 3 ? "three" : n} weeks`;
    }) ||
    span(/\b(?:in\s+)?(?:the\s+)?next\s+(\w+)\s+days?\b/i, (m) => {
      const n = num(m[1].toLowerCase()) || 7;
      toDate = addDays(todayISO, n);
      spanLabel = `next ${n} days`;
    }) ||
    span(/\bnext\s+week\b/i, () => {
      fromDate = addDays(todayISO, daysToMonday);
      toDate = addDays(fromDate, 6);
      spanLabel = "next week";
    }) ||
    span(/\bthis\s+week\b/i, () => {
      toDate = addDays(todayISO, daysToMonday - 1);
      spanLabel = "this week";
    }) ||
    span(/\btomorrow\b/i, () => {
      toDate = fromDate;
      spanLabel = "tomorrow";
    });
  void said;

  let weekends = false;
  rest = rest.replace(/\b(?:incl(?:uding)?\s+|and\s+)?weekends?\b|\bany\s+day\b/gi, () => {
    weekends = true;
    return " ";
  });
  // "… with <name> <the rest>": before is the meeting's name, the name is who
  // it's for, and what follows is the line to them.
  let after = "";
  let forName = "";
  const w = WITH_RE.exec(rest);
  if (w) {
    forName = [w[1], w[2]].filter(Boolean).map(capital).join(" ");
    after = rest.slice(w.index + w[0].length).replace(/\s+/g, " ").trim().replace(/^[,:;—–-]+\s*/, "");
    rest = rest.slice(0, w.index);
  }
  // Connective words the span and lengths leave behind.
  rest = rest
    .replace(/\b(?:i need|need|i want|meeting of|for|sometime|some time|or|and|in|within|the|a|an)\b/gi, " ")
    .replace(/[,·]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!w) forName = forNameOf(rest);
  const message = quoted || (after ? capital(after) : "");

  const lengths = [...new Set(durations.filter((d) => d >= 10 && d <= 480))].sort((a, b) => a - b);
  return {
    durations: lengths.length ? lengths : [30],
    saidLength: lengths.length > 0,
    fromDate,
    toDate,
    weekends,
    spanLabel,
    rest,
    forName,
    message: message.slice(0, 280),
  };
}

// ── Re-checking a sent time ─────────────────────────────────────────────────
/** Which of an offered time's lengths still fit against what's held right now
 *  (busy + Slots, padded by the buffer), or none if it starts before
 *  `earliestMs`. The guest page reads through this at open and again at book. */
export function stillFits(
  t: OfferedTime,
  held: TimeSpan[],
  earliestMs: number,
  bufferMin: number = OFFER_DEFAULTS.bufferMin,
): number[] {
  const s = new Date(t.startISO).getTime();
  if (!(s >= earliestMs)) return [];
  const pad = bufferMin * 60_000;
  return t.durations.filter((d) => {
    const e = s + d * 60_000;
    return !held.some((h) => h.startMs - pad < e && h.endMs + pad > s);
  });
}
