// D-263 — Sunday fills a standing slot from its queue first, in the queue's
// order, by the same rule the slot's page forecasts. docs/slot-queue.md §5.
import { describe, expect, it } from "vitest";
import { routeToStanding } from "../src/lib/standingSlots";
import type { Slot, Task } from "../src/lib/types";
import type { VerticalData } from "../src/lib/vertical";

const data = { domains: [], initiatives: [], projects: [], tasks: [] } as unknown as VerticalData;

const slot = (id: string, day: string, mins = 120): Slot =>
  ({
    id,
    title: "Leadership strategy",
    do_date: day,
    start_time: `${day}T21:00:00Z`,
    duration_minutes: mins,
    project_id: null,
    domain_id: "lead",
    recurrence_id: "series",
  }) as Slot;

let n = 0;
const task = (over: Partial<Task>): Task =>
  ({
    id: `t${++n}`,
    title: "x",
    status: "backlog",
    priority: "medium",
    do_date: null,
    duration_minutes: 30,
    project_id: null,
    domain_id: "lead",
    deadline: null,
    created_at: `2026-12-0${n % 9}T00:00:00Z`,
    ...over,
  }) as Task;

describe("routeToStanding · the queue goes first (D-263)", () => {
  it("fills in standing_order, not by deadline", () => {
    const a = task({ standing_id: "series", standing_order: 2, duration_minutes: 60 });
    const b = task({ standing_id: "series", standing_order: 1, duration_minutes: 60, deadline: "2027-06-01" });
    const c = task({ standing_id: "series", standing_order: 3, duration_minutes: 60 });
    const r = routeToStanding([], [slot("s1", "2026-12-22")], new Map(), data, [a, b, c]);
    expect(r.assignments[0].taskIds).toEqual([b.id, a.id]);
    expect(r.routedTaskIds.has(c.id)).toBe(false); // stays queued
  });

  it("spills to the next sitting in order, and leftover room takes pool work", () => {
    const q1 = task({ standing_id: "series", standing_order: 0, duration_minutes: 90 });
    const q2 = task({ standing_id: "series", standing_order: 1, duration_minutes: 90 });
    const loose = task({ duration_minutes: 30 });
    const r = routeToStanding([loose], [slot("s1", "2026-12-22"), slot("s2", "2026-12-24")], new Map(), data, [q1, q2]);
    const by = new Map(r.assignments.map((x) => [x.slot.id, x.taskIds]));
    expect(by.get("s1")).toEqual([q1.id, loose.id]);
    expect(by.get("s2")).toEqual([q2.id]);
  });

  it("respects what a sitting already holds", () => {
    const q = task({ standing_id: "series", standing_order: 0, duration_minutes: 60 });
    const r = routeToStanding([], [slot("s1", "2026-12-22")], new Map([["s1", 90]]), data, [q]);
    expect(r.assignments).toEqual([]);
  });

  it("never routes queued work as pool work into another slot", () => {
    const q = task({ standing_id: "other-series", standing_order: 0 });
    const r = routeToStanding([q], [slot("s1", "2026-12-22")], new Map(), data, []);
    expect(r.routedTaskIds.has(q.id)).toBe(false);
  });
});
