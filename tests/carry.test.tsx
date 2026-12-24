// @vitest-environment jsdom
/**
 * Carrying a task across an open phone (D-266): hold lifts, moving carries, and
 * letting go writes once. The gestures it shares a finger with keep their meaning.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dayBlockRef } from "../src/components/mobile/dayBlocks";
import type { TimedItem } from "../src/components/mobile/dayPlan";
import { LIFT_MS, startOnCanvas, useCarry } from "../src/components/mobile/useCarry";
import { COMBINE_DWELL_MS } from "../src/lib/slots";
import type { Slot, Task } from "../src/lib/types";

const task = (id: string, extra: Partial<Task> = {}) =>
  ({ id, title: id, status: "planned", duration_minutes: 30, start_time: null, slot_id: null, ...extra }) as Task;
const tasks: Record<string, Task> = {
  loose: task("loose"),
  done: task("done", { status: "done" }),
  timed: task("timed", { start_time: "2026-12-24T18:00:00Z" }),
};
const at = new Date(2026, 11, 24, 10);
const item = (o: Partial<TimedItem>) => ({ title: "", start: at, end: at, kind: "block", ...o }) as TimedItem;
const slotItem = item({ kind: "slot", slot: { id: "s1" } as Slot });
const timedItem = item({ taskId: "timed" });

const onLift = vi.fn();
const onHold = vi.fn();
const onDrop = vi.fn();
let under: Element | null = null;

function Pages({ enabled = true }: { enabled?: boolean }) {
  const { carry } = useCarry({ enabled, taskOf: (id) => tasks[id], defaultMinutes: 30, onLift, onHold, onDrop });
  return (
    <div className="ph-shell">
      <main>
        <div data-row-task="loose">loose</div>
        <div data-row-task="done">done</div>
      </main>
      <aside className="ph-facing">
        <button data-day="2026-12-25" onClick={() => onDay()}>fri</button>
        <div data-day-canvas="" data-day="2026-12-24" data-from="480" data-to="1080" data-testid="canvas">
          <button data-cal-item ref={dayBlockRef(slotItem)}>slot</button>
          <button data-cal-item ref={dayBlockRef(timedItem)}>timed</button>
        </div>
      </aside>
      <output>{carry ? carry.drop?.kind ?? "nowhere" : "empty"}</output>
    </div>
  );
}
const onDay = vi.fn();

const P = { pointerId: 1, pointerType: "touch", isPrimary: true };
const down = (el: Element) => fireEvent.pointerDown(el, { ...P, clientX: 50, clientY: 50 });
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const move = (el: Element, x: number, y: number) => {
  under = el;
  fireEvent.pointerMove(document.documentElement, { ...P, clientX: x, clientY: y });
  wait(40);
};
const up = () => fireEvent.pointerUp(document.documentElement, P);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  vi.clearAllMocks();
  // jsdom has no PointerEvent: a MouseEvent carrying the three fields we read.
  class PE extends MouseEvent {
    pointerId: number;
    pointerType: string;
    isPrimary: boolean;
    constructor(t: string, o: PointerEventInit = {}) {
      super(t, o);
      this.pointerId = o.pointerId ?? 0;
      this.pointerType = o.pointerType ?? "";
      this.isPrimary = o.isPrimary ?? false;
    }
  }
  vi.stubGlobal("PointerEvent", PE);
  document.elementFromPoint = () => under;
  Element.prototype.getBoundingClientRect = () => ({ left: 0, right: 400, top: 0, bottom: 880, width: 400, height: 880, x: 0, y: 0 }) as DOMRect;
});
afterEach(() => {
  vi.runOnlyPendingTimers(); // the guard on the click after a release
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("carrying a task", () => {
  it("puts a held row down at the time under it", () => {
    render(<Pages />);
    down(screen.getByText("loose"));
    wait(LIFT_MS);
    move(screen.getByTestId("canvas"), 200, 190); // two hours down, less the grip
    expect(onLift).toHaveBeenCalledTimes(1);
    up();
    expect(onDrop).toHaveBeenCalledTimes(1);
    expect(onDrop.mock.calls[0][1]).toEqual({ kind: "time", start: new Date(2026, 11, 24, 10, 0) });
    expect(screen.getByRole("status").textContent).toBe("empty");
  });

  it("joins a slot at once, and a task only after a pause", () => {
    render(<Pages />);
    down(screen.getByText("loose"));
    wait(LIFT_MS);
    move(screen.getByText("slot"), 200, 100);
    expect(screen.getByRole("status").textContent).toBe("slot");
    move(screen.getByText("timed"), 200, 100);
    expect(screen.getByRole("status").textContent).toBe("time");
    wait(COMBINE_DWELL_MS + 40);
    expect(screen.getByRole("status").textContent).toBe("task");
    up();
    expect(onDrop.mock.calls[0][1]).toEqual({ kind: "task", taskId: "timed" });
  });

  it("files to a day it is dropped on, and opens one it rests on", () => {
    render(<Pages />);
    down(screen.getByText("loose"));
    wait(LIFT_MS);
    move(screen.getByText("fri"), 200, 20);
    expect(onDay).not.toHaveBeenCalled();
    wait(700);
    expect(onDay).toHaveBeenCalledTimes(1);
    up();
    expect(onDrop.mock.calls[0][1]).toEqual({ kind: "day", dateISO: "2026-12-25" });
  });

  it("held and let go in place is still the hold that selects", () => {
    render(<Pages />);
    down(screen.getByText("loose"));
    wait(LIFT_MS + 100);
    up();
    expect(onHold).toHaveBeenCalledWith(tasks.loose);
    expect(onDrop).not.toHaveBeenCalled();
  });

  it("leaves a scroll, a finished task and Escape alone", () => {
    render(<Pages />);
    down(screen.getByText("loose"));
    move(screen.getByTestId("canvas"), 50, 90); // moved before the lift
    wait(LIFT_MS);
    expect(document.body.classList.contains("ph-carrying")).toBe(false);
    up();

    down(screen.getByText("done"));
    wait(LIFT_MS);
    expect(document.body.classList.contains("ph-carrying")).toBe(false);

    down(screen.getByText("loose"));
    wait(LIFT_MS);
    move(screen.getByTestId("canvas"), 200, 190);
    fireEvent.keyDown(window, { key: "Escape" });
    up();
    expect(onDrop).not.toHaveBeenCalled();
  });

  it("does nothing on a folded phone", () => {
    render(<Pages enabled={false} />);
    down(screen.getByText("loose"));
    wait(LIFT_MS);
    expect(document.body.classList.contains("ph-carrying")).toBe(false);
  });
});

it("a start snaps to the quarter hour and stays on the day", () => {
  expect(startOnCanvas(0, 480, 1080, 30)).toBe(480);
  expect(startOnCanvas(-500, 480, 1080, 30)).toBe(480);
  expect(startOnCanvas(95, 480, 1080, 30)).toBe(540);
  expect(startOnCanvas(9999, 480, 1080, 30)).toBe(1065);
});
