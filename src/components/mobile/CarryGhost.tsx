// The task in your hand, and where it would go (D-266). It rides above the finger,
// because the finger is exactly over the time you are choosing.

import { forwardRef } from "react";
import { parseDateISO } from "../../lib/dates";
import { span } from "./dayPlan";
import { dayWord } from "./sheetKit";
import type { Carry } from "./useCarry";

const CarryGhost = forwardRef<
  HTMLDivElement,
  { carry: Carry; at: { x: number; y: number }; color?: string | null; into?: string }
>(function CarryGhost({ carry, at, color, into }, ref) {
  const { drop, task, minutes } = carry;
  const where =
    drop?.kind === "time"
      ? span(drop.start, new Date(drop.start.getTime() + minutes * 60_000))
      : drop?.kind === "day"
        ? dayWord(parseDateISO(drop.dateISO))
        : drop?.kind === "slot"
          ? `Into ${into || "this slot"}`
          : drop?.kind === "task"
            ? `One slot with ${into || "this task"}`
            : null;
  return (
    // useCarry writes the transform every frame; this one is only where it starts.
    <div ref={ref} className="ph-carry" style={{ transform: `translate3d(${at.x}px, ${at.y}px, 0)` }} aria-hidden>
      <div className="glass-grab pop-in ph-carry-card">
        <span className="ph-carry-dot" style={{ background: color ?? "var(--accent)" }} />
        <span className="ph-carry-name">{task.title}</span>
        {where && <span className="ph-carry-where">{where}</span>}
      </div>
    </div>
  );
});
export default CarryGhost;
