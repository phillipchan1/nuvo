// How a times link says its times (docs/times-links.md) — in the app's one
// time spelling (`at` / `span`), in whichever zone is reading.
import { at, span } from "../mobile/dayPlan";

/** "30 min", "1 hour" — joined by a no-break space so a headline never
 *  strands the number at the end of a line. */
export function lengthLabel(mins: number): string {
  if (mins < 60) return `${mins}\u00a0min`;
  if (mins === 60) return "1\u00a0hour";
  return mins % 60 === 0 ? `${mins / 60}\u00a0hours` : `${Math.floor(mins / 60)}h\u00a0${mins % 60}m`;
}

/** "30 min or 1 hour" */
export function lengthsLabel(durations: number[]): string {
  const ls = durations.map(lengthLabel);
  return ls.length <= 1 ? ls[0] ?? "" : `${ls.slice(0, -1).join(", ")} or ${ls[ls.length - 1]}`;
}

export function minsLabel(mins: number): string {
  const d = new Date(2000, 0, 1, 0, mins);
  return at(d);
}

/** "Tue, Dec 8" in the given zone. */
export function dayLabel(iso: string, tz?: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric" }).format(
    new Date(iso),
  );
}

/** The local date an instant falls on in a zone — for grouping. */
export function dateKey(iso: string, tz?: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(iso),
  );
}

/** An instant's wall clock in a zone, as a local Date — so `at` / `span`
 *  (the app's one time spelling) can read it. */
function wall(iso: string, tz?: string): Date {
  if (!tz) return new Date(iso);
  const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit", hour12: false }).formatToParts(
    new Date(iso),
  );
  const h = Number(p.find((x) => x.type === "hour")?.value ?? 0) % 24;
  const m = Number(p.find((x) => x.type === "minute")?.value ?? 0);
  return new Date(2000, 0, 1, h, m);
}

export function clockIn(iso: string, tz?: string): string {
  return at(wall(iso, tz));
}

export function spanIn(iso: string, mins: number, tz?: string): string {
  const end = new Date(new Date(iso).getTime() + mins * 60_000).toISOString();
  return span(wall(iso, tz), wall(end, tz));
}
