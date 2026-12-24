// Carrying a task across an open phone (D-266).
//
// Held open, the list and the day face each other, so work can be picked up from
// one and put down on the other: the planner's own act, with a finger. Hold a task
// and it lifts; move, and it goes where you let go. Let go without moving and it
// is still the hold it always was (the list selects it).
//
// The gesture is read here, off whatever is under the finger, because it crosses
// two pages that know nothing about each other. WHAT a drop on a block does is not
// decided here: `gatherActFor` decides, as it does for the Schedule's drag (D-170).

import { useEffect, useRef, useState } from "react";
import { armDragCancel } from "../../lib/dragCancel";
import { haptic } from "../../lib/haptics";
import { blockDropZoneFromPointer, COMBINE_DWELL_MS, gatherActFor } from "../../lib/slots";
import { parseDateISO } from "../../lib/dates";
import type { Slot, Task } from "../../lib/types";
import { DAY_HOUR_PX, dateAtMinutes, TAP_SNAP_MINS } from "./canvasTap";
import { dayBlockOf } from "./dayBlocks";
import { scrollParent } from "./dayPlan";

/** Just before a list row's own hold (450ms), so this one is what you feel. */
export const LIFT_MS = 400;
/** Travel that says "scroll" before the lift, and "drag" after it. */
const SLOP_PX = 8;
/** A pause over another day opens it, so a drag can reach Thursday 2pm. */
const DAY_DWELL_MS = 550;
/** How near a page's edge the finger must be for the day to scroll under it. */
const EDGE_PX = 44;

export type CarryDrop =
  | { kind: "time"; start: Date }
  | { kind: "day"; dateISO: string }
  | { kind: "slot"; slot: Slot }
  | { kind: "task"; taskId: string };

export type Carry = { task: Task; minutes: number; drop: CarryDrop | null };

const same = (a: CarryDrop | null, b: CarryDrop | null): boolean => {
  if (!a || !b || a.kind !== b.kind) return a === b;
  if (a.kind === "time") return a.start.getTime() === (b as typeof a).start.getTime();
  if (a.kind === "day") return a.dateISO === (b as typeof a).dateISO;
  if (a.kind === "slot") return a.slot.id === (b as typeof a).slot.id;
  return a.taskId === (b as typeof a).taskId;
};

/** The start a block's top edge would snap to, kept on the day's canvas. */
export function startOnCanvas(topPx: number, from: number, to: number, minutes: number): number {
  const raw = from + (topPx / DAY_HOUR_PX) * 60;
  const snapped = Math.round(raw / TAP_SNAP_MINS) * TAP_SNAP_MINS;
  return Math.max(from, Math.min(Math.max(from, to - Math.min(minutes, TAP_SNAP_MINS)), snapped));
}

export function useCarry({
  enabled,
  taskOf,
  defaultMinutes,
  onLift,
  onHold,
  onDrop,
}: {
  enabled: boolean;
  taskOf: (id: string) => Task | undefined;
  defaultMinutes: number;
  /** It started to move: clear the way (the day may be under an open record). */
  onLift: () => void;
  /** Held in a list and let go where it was. */
  onHold: (task: Task) => void;
  onDrop: (task: Task, drop: CarryDrop) => void;
}) {
  const [carry, setCarry] = useState<Carry | null>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const at = useRef({ x: 0, y: 0 });
  const live = useRef({ taskOf, defaultMinutes, onLift, onHold, onDrop });
  live.current = { taskOf, defaultMinutes, onLift, onHold, onDrop };

  useEffect(() => {
    if (!enabled) return;
    let stop: (() => void) | null = null;

    // iOS only honours a touchmove that was listening when the touch began, so
    // this one always is; it does nothing until something is in hand.
    let inHand = false;
    const holdStill = (e: TouchEvent) => {
      if (!inHand) return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("touchmove", holdStill, { passive: false, capture: true });

    const onDown = (e: PointerEvent) => {
      if (stop || !e.isPrimary || e.pointerType === "mouse") return;
      const target = e.target as HTMLElement;
      if (!target.closest?.(".ph-shell") || target.closest("input, textarea, [role='checkbox']")) return;
      const block = target.closest<HTMLElement>("[data-cal-item]");
      const source = block ?? target.closest<HTMLElement>("main [data-row-task], .ph-facing [data-row-task]");
      const item = dayBlockOf(block);
      const id = block ? (item?.kind === "block" ? item.taskId : null) : source?.dataset.rowTask;
      const task = id ? live.current.taskOf(id) : undefined;
      if (!source || !task || task.status === "done" || task.status === "trashed") return;

      const from = { x: e.clientX, y: e.clientY };
      const minutes = task.duration_minutes ?? live.current.defaultMinutes;
      // A block keeps the finger where it grabbed it; a row is carried by its top.
      const grab = block ? from.y - block.getBoundingClientRect().top : 14;
      let moved = false;
      let drop: CarryDrop | null = null;
      let lit: Element | null = null;
      let disarm = () => {};
      let raf = 0;
      let dwell: { el: Element; since: number; done: boolean } | null = null;
      at.current = from;

      const light = (el: Element | null) => {
        if (lit === el) return;
        lit?.removeAttribute("data-receiving");
        el?.setAttribute("data-receiving", "");
        lit = el;
      };
      const rest = (el: Element, now: number) => {
        if (dwell?.el !== el) dwell = { el, since: now, done: false };
        return now - dwell.since;
      };

      /** What letting go here would do. */
      const read = (now: number): CarryDrop | null => {
        const { x, y } = at.current;
        const under = document.elementFromPoint(x, y);
        const day = under?.closest<HTMLElement>("[data-day]:not([data-day-canvas])");
        if (day) {
          light(day);
          if (rest(day, now) >= DAY_DWELL_MS && dwell && !dwell.done) {
            dwell.done = true;
            // On the day already selected a tap means something else (D-121).
            if (day.getAttribute("aria-pressed") !== "true") day.click();
          }
          return { kind: "day", dateISO: day.dataset.day! };
        }
        const canvas = under?.closest<HTMLElement>("[data-day-canvas]");
        if (!canvas) {
          light(null);
          dwell = null;
          return null;
        }
        const over = under!.closest("[data-cal-item]");
        const target = dayBlockOf(over);
        if (over && target && target.taskId !== task.id && blockDropZoneFromPointer(over.getBoundingClientRect(), x, y) === "inside") {
          const payload = { kind: "tasks", tasks: [task] } as const;
          if (target.kind === "slot" && target.slot && target.slot.id !== task.slot_id && gatherActFor(payload, { kind: "slot", slot: target.slot }) === "join") {
            light(over);
            return { kind: "slot", slot: target.slot };
          }
          const other = target.taskId ? live.current.taskOf(target.taskId) : undefined;
          if (target.kind === "block" && other && gatherActFor(payload, { kind: "task", task: other }) === "combine" && rest(over, now) >= COMBINE_DWELL_MS) {
            light(over);
            return { kind: "task", taskId: other.id };
          }
        } else dwell = null;
        light(null);
        const start = startOnCanvas(
          y - grab - canvas.getBoundingClientRect().top,
          Number(canvas.dataset.from),
          Number(canvas.dataset.to),
          minutes,
        );
        return { kind: "time", start: dateAtMinutes(parseDateISO(canvas.dataset.day!), start) };
      };

      /** Near the top or bottom of the hours, the day moves under the finger. */
      const edge = () => {
        const { x, y } = at.current;
        const canvas = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-day-canvas]");
        const scroller = canvas ? scrollParent(canvas) : null;
        if (!scroller) return;
        const box = scroller.getBoundingClientRect();
        // The week row is stuck over the scroller's top; the hours start below it.
        const row = scroller.querySelector(".ph-day")?.getBoundingClientRect();
        const top = Math.max(box.top, row?.bottom ?? box.top);
        const pull = y < top + EDGE_PX ? y - top - EDGE_PX : y > box.bottom - EDGE_PX ? y - box.bottom + EDGE_PX : 0;
        if (pull) scroller.scrollTop += Math.max(-9, Math.min(9, pull / 4));
      };

      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        if (!moved) return;
        const { x, y } = at.current;
        if (ghostRef.current) ghostRef.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        edge();
        const next = read(now);
        if (same(drop, next)) return;
        drop = next;
        if (next) haptic("selection");
        setCarry({ task, minutes, drop: next });
      };

      const end = () => {
        clearTimeout(timer);
        cancelAnimationFrame(raf);
        disarm();
        window.removeEventListener("pointermove", onMove, true);
        window.removeEventListener("pointerup", onUp, true);
        window.removeEventListener("pointercancel", onCancel, true);
        light(null);
        source.removeAttribute("data-carried");
        document.body.classList.remove("ph-carrying");
        inHand = false;
        stop = null;
        setCarry(null);
      };
      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== e.pointerId) return;
        const far = Math.hypot(ev.clientX - from.x, ev.clientY - from.y) > SLOP_PX;
        if (!inHand) {
          if (far) end();
          return;
        }
        ev.stopPropagation();
        at.current = { x: ev.clientX, y: ev.clientY };
        if (far && !moved) {
          moved = true;
          setCarry({ task, minutes, drop: null });
          live.current.onLift();
        }
      };
      // Before the lift, the browser taking the touch to scroll. After it, the OS.
      const onCancel = (ev: PointerEvent) => {
        if (ev.pointerId === e.pointerId && ev.isTrusted) end();
      };
      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId !== e.pointerId) return;
        if (!inHand) return end();
        ev.stopPropagation();
        // The release is the end of a hold, never also a tap on what is under it.
        const swallow = (c: Event) => {
          c.preventDefault();
          c.stopPropagation();
        };
        window.addEventListener("click", swallow, true);
        setTimeout(() => window.removeEventListener("click", swallow, true), 350);
        const last = moved ? read(performance.now()) : null;
        end();
        if (last) {
          haptic("medium");
          live.current.onDrop(task, last);
        } else if (!moved && !block) live.current.onHold(task);
      };

      const timer = setTimeout(() => {
        // Whatever else was reading this touch (a swipe, a page turn, the row's
        // own hold) lets go of it now.
        source.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, pointerId: e.pointerId, pointerType: e.pointerType }));
        // The row may leave the screen while its task is in hand: turning to
        // another day unmounts the block. The page itself keeps the finger.
        try {
          document.documentElement.setPointerCapture(e.pointerId);
        } catch {
          /* the touch already ended */
        }
        inHand = true;
        disarm = armDragCancel(end);
        source.setAttribute("data-carried", "");
        document.body.classList.add("ph-carrying");
        haptic("medium");
        raf = requestAnimationFrame(frame);
      }, LIFT_MS);

      stop = end;
      window.addEventListener("pointermove", onMove, true);
      window.addEventListener("pointerup", onUp, true);
      window.addEventListener("pointercancel", onCancel, true);
    };
    document.addEventListener("pointerdown", onDown, true);

    return () => {
      stop?.();
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("touchmove", holdStill, true);
    };
  }, [enabled]);

  return { carry, ghostRef, at };
}
