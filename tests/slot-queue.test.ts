import { describe, expect, it } from "vitest";
import {
  joinSittingPatch,
  commitToSittingPatch,
  dequeuePatch,
  forecastSittings,
  hasHome,
  queueBack,
  queueFront,
  queueTaskPatch,
  releasedTaskPatch,
  restingTaskStatus,
  uncommitPatch,
} from "../supabase/functions/_shared/planningRules";

// D-263 · docs/slot-queue.md — a standing slot is a home. These hold the
// kernel half of §6 ("nothing gets lost"): every patch leaves the task somewhere
// a list shows it.

const none = { do_date: null, project_id: null, initiative_id: null, sprint_id: null, standing_id: null };

describe("a standing slot is a home (D-263)", () => {
  it("an undated task in a slot's queue rests in the backlog", () => {
    expect(restingTaskStatus({ ...none, standing_id: "series" })).toBe("backlog");
    expect(hasHome({ standing_id: "series" })).toBe(true);
  });

  it("a domain tag is still not a home (D-260 holds)", () => {
    expect(restingTaskStatus({ ...none, domain_id: "lead" } as typeof none)).toBe("inbox");
    expect(hasHome({})).toBe(false);
  });

  it("released work with a queue goes back to the backlog, not the Inbox", () => {
    expect(releasedTaskPatch(hasHome({ standing_id: "s" })).status).toBe("backlog");
    expect(releasedTaskPatch(hasHome({})).status).toBe("inbox");
  });
});

describe("the queue's acts", () => {
  it("queueing takes a task off any time or week and homes it", () => {
    const p = queueTaskPatch("series", 3);
    expect(p).toMatchObject({ standing_id: "series", standing_order: 3, do_date: null, slot_id: null, sprint_id: null });
    expect(restingTaskStatus({ ...none, ...p })).toBe(p.status);
  });

  it("commit adds a placement and keeps the membership", () => {
    const p = commitToSittingPatch({ id: "occ", do_date: "2026-12-22" }, "sprint");
    expect(p).toEqual({ slot_id: "occ", do_date: "2026-12-22", start_time: null, sprint_id: "sprint", status: "planned" });
    expect("standing_id" in p).toBe(false);
  });

  it("uncommit returns it to the given place in the queue, undated", () => {
    const p = uncommitPatch(-1);
    expect(p).toMatchObject({ slot_id: null, do_date: null, sprint_id: null, standing_order: -1, status: "backlog" });
    expect("standing_id" in p).toBe(false);
  });

  it("dequeue never strands: a project task goes back to its project, a loose one to the Inbox", () => {
    expect(dequeuePatch({ project_id: "p" }).status).toBe("backlog");
    expect(dequeuePatch({}).status).toBe("inbox");
    expect(dequeuePatch({}).standing_id).toBeNull();
  });

  it("front and back of a queue", () => {
    expect(queueFront([2, 5, null])).toBe(1);
    expect(queueBack([2, 5, null])).toBe(6);
    expect(queueFront([])).toBe(0);
  });
});

describe("the forecast is computed from order, two hours a sitting", () => {
  const sittings = [
    { key: "d22", minutes: 120 },
    { key: "d29", minutes: 120 },
    { key: "j05", minutes: 120 },
  ];
  const q = (pairs: [string, number | null][]) => pairs.map(([id, minutes]) => ({ id, minutes }));

  it("fills in order, caps each sitting, spills the rest", () => {
    const f = forecastSittings(
      q([["a", 45], ["b", 60], ["c", 30], ["d", 40], ["e", 90], ["f", 30], ["g", 45]]),
      sittings,
    );
    expect(f.sittings.map((s) => s.ids)).toEqual([["a", "b"], ["c", "d"], ["e", "f"]]);
    expect(f.later).toEqual(["g"]);
  });

  it("an item longer than a sitting gets one to itself instead of vanishing", () => {
    const f = forecastSittings(q([["big", 200], ["x", 30]]), sittings);
    expect(f.sittings[0].ids).toEqual(["big"]);
    expect(f.sittings[1].ids).toEqual(["x"]);
  });

  it("a part-full sitting takes only what still fits — never an oversize item", () => {
    const f = forecastSittings(q([["sixty", 60], ["x", 30]]), [
      { key: "s1", minutes: 120, used: 90 },
      { key: "s2", minutes: 120 },
    ]);
    expect(f.sittings[0].ids).toEqual([]);
    expect(f.sittings[1].ids).toEqual(["sixty", "x"]);
  });

  it("an un-estimated task counts as 30 minutes", () => {
    const f = forecastSittings(q([["a", null], ["b", null], ["c", null], ["d", null], ["e", null]]), sittings);
    expect(f.sittings[0].ids).toEqual(["a", "b", "c", "d"]);
    expect(f.sittings[1].ids).toEqual(["e"]);
  });

  it("every queued id is accounted for exactly once", () => {
    const ids = Array.from({ length: 20 }, (_, i) => `t${i}`);
    const f = forecastSittings(ids.map((id, i) => ({ id, minutes: (i % 4) * 25 + 15 })), sittings);
    const seen = [...f.sittings.flatMap((s) => s.ids), ...f.later];
    expect(seen.sort()).toEqual([...ids].sort());
  });
});

describe("joinSittingPatch — work dropped on a standing sitting joins its queue", () => {
  it("homes a task placed in a standing occurrence", () => {
    expect(joinSittingPatch({ recurrence_id: "s1", domain_id: "d1" }, { standing_id: null })).toEqual({ standing_id: "s1" });
    expect(joinSittingPatch({ recurrence_id: "s1", project_id: "p1" }, {})).toEqual({ standing_id: "s1" });
  });
  it("homes work in any repeating slot, with or without a domain", () => {
    expect(joinSittingPatch({ recurrence_id: "s1" }, {})).toEqual({ standing_id: "s1" });
  });
  it("leaves a one-off slot and an already-homed task alone", () => {
    expect(joinSittingPatch({ recurrence_id: null, domain_id: "d1" }, {})).toEqual({});
    expect(joinSittingPatch({ recurrence_id: "s1", domain_id: "d1" }, { standing_id: "s1" })).toEqual({});
  });
  it("moves a task homed in another slot's queue to this one", () => {
    expect(joinSittingPatch({ recurrence_id: "s2", domain_id: "d1" }, { standing_id: "s1" })).toEqual({ standing_id: "s2" });
  });
});
