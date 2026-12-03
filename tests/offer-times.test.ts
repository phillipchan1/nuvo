import { describe, expect, it } from "vitest";
import { offerTimes, readOfferAsk, stillFits } from "../supabase/functions/_shared/offerTimes.ts";
import { zonedInstant } from "../supabase/functions/_shared/dayShape.ts";

const TZ = "America/New_York";
const at = (date: string, h: number, m = 0) => zonedInstant(date, h * 60 + m, TZ);
const span = (date: string, h1: number, h2: number) => ({ startMs: at(date, h1), endMs: at(date, h2) });

// Monday 2026-12-07 … Friday 2026-12-11; "now" is the Friday before.
const NOW = at("2026-12-04", 15);
const base = {
  ask: { durations: [30, 60], fromDate: "2026-12-07", toDate: "2026-12-11" },
  busy: [],
  kept: [],
  workStartMin: 9 * 60,
  workEndMin: 17 * 60,
  tz: TZ,
  nowMs: NOW,
};

describe("offerTimes", () => {
  it("spreads across the week instead of filling the first day", () => {
    const { times } = offerTimes(base);
    expect(times).toHaveLength(8);
    const days = new Set(times.map((t) => t.localDate));
    expect(days.size).toBe(5);
  });

  it("never offers a time inside or touching busy time (buffer applies)", () => {
    const busy = [span("2026-12-07", 9, 12), span("2026-12-07", 13, 17)];
    const { times } = offerTimes({ ...base, busy, ask: { ...base.ask, toDate: "2026-12-07" } });
    // 12:00–13:00 open, minus 15m either side = 12:15–12:45: no half-hour start fits 30m.
    expect(times).toHaveLength(0);
  });

  it("holds back time the week's plan needs and says how much", () => {
    const kept = [span("2026-12-08", 9, 17)];
    const { times, keptMinutes } = offerTimes({ ...base, kept });
    expect(times.some((t) => t.localDate === "2026-12-08")).toBe(false);
    expect(keptMinutes).toBeGreaterThan(0);
  });

  it("skips weekends unless asked", () => {
    const ask = { durations: [30], fromDate: "2026-12-05", toDate: "2026-12-06" };
    expect(offerTimes({ ...base, ask }).times).toHaveLength(0);
    expect(offerTimes({ ...base, ask, weekends: true }).times.length).toBeGreaterThan(0);
  });

  it("respects notice — nothing in the next 12 hours", () => {
    const now = at("2026-12-07", 8);
    const ask = { durations: [30], fromDate: "2026-12-07", toDate: "2026-12-07" };
    expect(offerTimes({ ...base, nowMs: now, ask }).times).toHaveLength(0);
  });

  it("reports which asked lengths fit at each start", () => {
    const busy = [span("2026-12-07", 9, 16)]; // 16:15–17:00 open → 30m fits, 60m does not
    const ask = { durations: [30, 60], fromDate: "2026-12-07", toDate: "2026-12-07" };
    const { times } = offerTimes({ ...base, busy, ask });
    expect(times.length).toBeGreaterThan(0);
    for (const t of times) expect(t.durations).toEqual([30]);
  });

  it("starts on the half hour, in the owner's zone", () => {
    for (const t of offerTimes(base).times) {
      const mins = new Date(t.startISO).getUTCMinutes();
      expect(mins % 30).toBe(0);
    }
  });
});

describe("readOfferAsk", () => {
  // 2026-12-02 is a Wednesday.
  const today = "2026-12-02";
  it("reads lengths, a span and the name", () => {
    const r = readOfferAsk("Sam 30m or 1h next two weeks", today);
    expect(r.durations).toEqual([30, 60]);
    expect(r.fromDate).toBe("2026-12-03");
    expect(r.toDate).toBe("2026-12-16");
    expect(r.spanLabel).toBe("next two weeks");
    expect(r.rest).toBe("Sam");
  });
  it("reads 'an hour' and 'next week' as Monday to Sunday", () => {
    const r = readOfferAsk("coffee with Ana an hour next week", today);
    expect(r.durations).toEqual([60]);
    expect([r.fromDate, r.toDate]).toEqual(["2026-12-07", "2026-12-13"]);
    expect(r.rest).toBe("coffee");
  });
  it("defaults to 30 minutes over the next 7 days", () => {
    const r = readOfferAsk("Intro call", today);
    expect(r.durations).toEqual([30]);
    expect(r.saidLength).toBe(false);
    expect([r.fromDate, r.toDate, r.spanLabel]).toEqual(["2026-12-03", "2026-12-09", "next 7 days"]);
  });
  it("takes weekends only when asked", () => {
    expect(readOfferAsk("45 min this week", today).weekends).toBe(false);
    expect(readOfferAsk("45 min including weekends", today).weekends).toBe(true);
  });
});

describe("stillFits", () => {
  const t = { startISO: "2026-12-08T15:00:00.000Z", localDate: "2026-12-08", durations: [30, 60] };
  const ms = (iso: string) => new Date(iso).getTime();
  it("keeps both lengths on a clear morning", () => {
    expect(stillFits(t, [], 0)).toEqual([30, 60]);
  });
  it("drops the long length when a meeting lands after the short one", () => {
    // 15:00 start; a meeting at 15:50 leaves 30m + 15m buffer, not 60m.
    expect(stillFits(t, [{ startMs: ms("2026-12-08T15:50:00Z"), endMs: ms("2026-12-08T16:30:00Z") }], 0)).toEqual([30]);
  });
  it("drops the time inside the buffer of something before it", () => {
    expect(stillFits(t, [{ startMs: ms("2026-12-08T14:00:00Z"), endMs: ms("2026-12-08T14:50:00Z") }], 0)).toEqual([]);
  });
  it("drops a time that's now too soon", () => {
    expect(stillFits(t, [], ms("2026-12-08T15:30:00Z"))).toEqual([]);
  });
});

describe("forName", () => {
  const today = "2026-12-02";
  it("reads who it's for", () => {
    expect(readOfferAsk("Sam 30m or 1h next two weeks", today).forName).toBe("Sam");
    expect(readOfferAsk("coffee with Ana an hour next week", today).forName).toBe("Ana");
    expect(readOfferAsk("Intro call with José 45 min", today).forName).toBe("José");
  });
  it("leaves it empty when the sentence doesn't name anyone", () => {
    expect(readOfferAsk("Intro call 30m", today).forName).toBe("");
    expect(readOfferAsk("sync 1h this week", today).forName).toBe("");
    expect(readOfferAsk("sync 1h this week", today).message).toBe("");
  });
  it("reads a name typed in lower case", () => {
    const r = readOfferAsk("1hr with esther", today);
    expect([r.durations, r.forName, r.rest, r.message]).toEqual([[60], "Esther", "", ""]);
  });
  it("takes a second name word only when it was capitalised", () => {
    expect(readOfferAsk("30m with Esther Chan next week", today).forName).toBe("Esther Chan");
    expect(readOfferAsk("30m with esther chan", today).forName).toBe("Esther");
  });
});

describe("message", () => {
  const today = "2026-12-02";
  it("is what follows the name", () => {
    const r = readOfferAsk("1h with esther lets talk through hoshiland", today);
    expect([r.forName, r.message, r.rest]).toEqual(["Esther", "Lets talk through hoshiland", ""]);
  });
  it("keeps its own small words, and the span still comes out of the sentence", () => {
    const r = readOfferAsk("1h with esther next week to go over the plan for a launch", today);
    expect(r.spanLabel).toBe("next week");
    expect(r.message).toBe("To go over the plan for a launch");
  });
  it("splits the meeting's name from the line to them", () => {
    const r = readOfferAsk("Coffee with Ana 45 min — been too long", today);
    expect([r.rest, r.forName, r.message, r.durations]).toEqual(["Coffee", "Ana", "Been too long", [45]]);
  });
  it("takes a quoted line as written, lengths and all", () => {
    const r = readOfferAsk('30m with sam "can we do 1h next week instead?"', today);
    expect([r.durations, r.spanLabel, r.message]).toEqual([[30], "next 7 days", "can we do 1h next week instead?"]);
  });
});
