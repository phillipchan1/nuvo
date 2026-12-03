// ?times — the guest page over a fixture fortnight (docs/times-links.md).
// ?times=gone — a spent link · ?times=taken — booking loses a race ·
// ?times=initial — no photo, so the owner's initial · ?times=plain — nothing personal.
// The owner's side (the Event face's "Let them pick") is verified in the live
// app: it reads your real week through /api/times.
import { useMemo } from "react";
import { offerTimes, type OfferedTime, type TimeSpan } from "../../../supabase/functions/_shared/offerTimes.ts";
import { zonedInstant } from "../../../supabase/functions/_shared/dayShape.ts";
import TimesPage from "./TimesPage";

const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;

function ymd(d: Date): string {
  return `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, "0")}-${`${d.getDate()}`.padStart(2, "0")}`;
}

/** A lived-in fortnight: standups, a few meetings, lunch — and the week's plan
 *  (two project blocks and a Slot) that a link must not give away. */
function fixture(durations: number[]): OfferedTime[] {
  const now = new Date();
  const from = new Date(now);
  from.setDate(from.getDate() + 1);
  const to = new Date(now);
  to.setDate(to.getDate() + 14);
  const busy: TimeSpan[] = [];
  const kept: TimeSpan[] = [];
  const s = (date: string, h1: number, h2: number) => ({ startMs: zonedInstant(date, h1 * 60, TZ), endMs: zonedInstant(date, h2 * 60, TZ) });
  for (let i = 0; i < 15; i++) {
    const d = new Date(from);
    d.setDate(d.getDate() + i);
    const date = ymd(d);
    const dow = d.getDay();
    if (dow === 0 || dow === 6) continue;
    busy.push(s(date, 9, 9.5)); // standup
    busy.push(s(date, 12, 13)); // lunch
    if (dow === 1) busy.push(s(date, 14, 16)); // planning
    if (dow === 2) kept.push(s(date, 9.5, 12)); // project block: Onboarding v2
    if (dow === 3) busy.push(s(date, 10, 11.5), s(date, 15, 16));
    if (dow === 4) kept.push(s(date, 13, 16)); // Slot: deep work
    if (dow === 5) busy.push(s(date, 15, 17));
  }
  return offerTimes({
    ask: { durations, fromDate: ymd(from), toDate: ymd(to) },
    busy,
    kept,
    workStartMin: 9 * 60,
    workEndMin: 17 * 60,
    tz: TZ,
    nowMs: now.getTime(),
  }).times;
}

export default function TimesHarness() {
  const mode = new URLSearchParams(window.location.search).get("times") || "page";
  const durations = [30, 60];
  const times = useMemo(() => fixture(durations), []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div style={{ height: "100dvh" }}>
      <TimesPage
        guestTz={TZ}
        data={{
          state: mode === "gone" ? "gone" : "open",
          ownerName: "Alex",
          title: "",
          durations,
          times,
          // ?times=plain — no name, no message, no photo (a link made in a hurry).
          forName: mode === "plain" ? "" : "Sam",
          message: mode === "plain" ? "" : "So good to finally connect — grab whatever's easiest, and bring your questions about the launch.",
          ownerImage: mode === "plain" || mode === "initial" ? null : "/apple-touch-icon.png",
        }}
        onBook={async () => {
          await new Promise((r) => setTimeout(r, 400));
          return mode === "taken" ? { ok: false, reason: "taken", times: times.slice(2) } : { ok: true };
        }}
      />
    </div>
  );
}
