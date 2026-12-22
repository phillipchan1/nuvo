// A repeating slot's page (D-263, docs/slot-queue.md §7) — the Planner layout:
// the slot's own queue on the left (its inbox: the work waiting for this time,
// in order), the sittings on the right. This week's sittings are COMMITTED
// (dated, in the week, counted); later ones say where the queue's order lands
// them, and are never stored.
//
// Everything drags (pointer events — Tauri swallows HTML5 DnD): reorder the
// queue, drop a queued task on this week's sitting to commit it, move it
// between sittings, drop it back on the queue, or drop it on a later sitting
// to put it that far down the line. Every drop is ONE kernel act on ONE row.
// On a phone, long-press reorders and each row's ⋯ carries the moves.
//
// The general Inbox is not here: this page is the slot's own list. Work
// reaches it from anywhere through Move to… / Put in a slot, or the add line.

import { useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { FlowFrame } from "../rituals/FlowShell";
import TaskListView from "../tasks/TaskListView";
import TaskComposer from "../tasks/TaskComposer";
import { EmptyState, SectionHeader } from "../kit";
import { useStandingActs, useStandingQueue } from "../../hooks/useStandingQueue";
import { useVertical } from "../../hooks/useVertical";
import { fmtDuration } from "../../lib/dates";
import { isTypingIn } from "../../lib/a11y";
import { queueBack } from "../../../supabase/functions/_shared/planningRules.ts";
import type { Task } from "../../lib/types";
import { CommittedMoves, QueuedMoves, SittingHead, sittingDate, sittingSpan } from "./StandingParts";

/** Where a row may land. `queue` · `commit:<slotId>` · `later:<index>`. */
type Zone = string;
const ZONE_ATTR = "data-standing-zone";

/** The zone under the pointer, lit while a row hovers it. A row over its own
 *  list is a reorder, not a drop, so its own zone never answers. */
function zoneAt(x: number, y: number, own: Zone): Zone | null {
  const under = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>(`[${ZONE_ATTR}]`) ?? null;
  const zone = under?.getAttribute(ZONE_ATTR) ?? null;
  const live = zone && zone !== own ? under : null;
  document.querySelectorAll<HTMLElement>(`[${ZONE_ATTR}].rail-drop-active`).forEach((el) => {
    if (el !== live) el.classList.remove("rail-drop-active");
  });
  if (!live) return null;
  live.classList.add("rail-drop-active");
  return zone;
}

function clearZones() {
  document.querySelectorAll<HTMLElement>(`[${ZONE_ATTR}].rail-drop-active`).forEach((el) => el.classList.remove("rail-drop-active"));
}

export default function StandingPage({
  seriesId,
  onClose,
  onOpenTask,
}: {
  seriesId: string;
  onClose: () => void;
  onOpenTask: (t: Task) => void;
}) {
  const q = useStandingQueue(seriesId);
  const acts = useStandingActs(seriesId);
  const { data: vertical } = useVertical();
  const name = q.series?.title?.trim() || "Repeating slot";
  const domain = useMemo(() => {
    const id = q.series?.domain_id ?? vertical.projects.find((p) => p.id === q.series?.project_id)?.domainId ?? null;
    return vertical.domains.find((d) => d.id === id) ?? null;
  }, [q.series, vertical]);
  const hue = domain?.color ?? "var(--slot)";
  // The first of this week's sittings that's still ahead — where "commit" goes.
  const commitTo = q.thisWeek[0]?.slot ?? null;
  const open = (t: Task) => onOpenTask(t);
  const cadence = q.thisWeek[0]?.slot ?? q.later[0]?.slot ?? null;
  const slotById = useMemo(() => new Map(q.thisWeek.map((s) => [s.slot.id, s.slot] as const)), [q.thisWeek]);
  const backOrder = queueBack(q.queue.map((t) => t.standing_order));

  // ── the drops ──────────────────────────────────────────────────────────
  const drop = (zone: Zone, t: Task) => {
    clearZones();
    if (zone === "queue") return acts.uncommit(t);
    if (zone.startsWith("commit:")) {
      const slot = slotById.get(zone.slice("commit:".length));
      if (slot && slot.id !== t.slot_id) void acts.commit(t, slot);
      return;
    }
    if (zone.startsWith("later:")) {
      const k = Number(zone.slice("later:".length));
      const first = q.later[k]?.tasks.find((x) => x.id !== t.id) ?? null;
      acts.place(t, acts.orderBefore(first?.id ?? null, t.id));
    }
  };
  const label = (zone: Zone): string => {
    if (zone === "queue") return "Back to the queue";
    if (zone.startsWith("commit:")) {
      const s = slotById.get(zone.slice("commit:".length));
      return s ? `Commit to ${sittingDate(s)}` : "";
    }
    const s = q.later[Number(zone.slice("later:".length))]?.slot;
    return s ? `Queue for ${sittingDate(s)}` : "";
  };
  const zonesFor = (own: Zone) => ({
    at: (x: number, y: number) => zoneAt(x, y, own),
    drop,
    label,
  });

  /** A reorder of the queue writes ONE row: the one that moved, placed before
   *  its new next neighbour (lib/taskOrder's rule, on the queue's own field). */
  const reorderQueue = (next: string[]) => {
    const before = q.queue.map((t) => t.id);
    const moved = before.find((id) => {
      if (before.indexOf(id) === next.indexOf(id)) return false;
      const a = before.filter((x) => x !== id);
      const b = next.filter((x) => x !== id);
      return a.every((x, i) => x === b[i]);
    });
    const t = moved ? q.queue.find((x) => x.id === moved) : undefined;
    if (!t) return;
    const after = next[next.indexOf(t.id) + 1] ?? null;
    acts.place(t, acts.orderBefore(after, t.id));
  };

  // Escape leaves — the ✕ shows Esc as its keycap. A field, a menu or a sheet
  // that takes Escape first marks it handled.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || isTypingIn(e.target) || e.defaultPrevented) return;
      if (document.querySelector("[data-nested-surface]")) return;
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  useEffect(() => clearZones, []);

  // Portaled: the app panel isolates its stacking (`.app-panel`), and a Flow
  // covers the whole window, sidebar included.
  return createPortal(
    <FlowFrame label={name} onClose={onClose}>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row md:overflow-hidden">
        {/* The slot's own inbox: what waits for this time, in the order it
            will be taken. */}
        <aside
          className="flex w-full shrink-0 flex-col border-b px-4 pt-5 pb-4 md:w-[360px] md:overflow-y-auto md:border-b-0 md:border-r md:pb-5"
          style={{ borderColor: "var(--line)" }}
          aria-label={`${name} queue`}
          {...{ [ZONE_ATTR]: "queue" }}
        >
          <h1 className="text-display masthead">{name}</h1>
          <div className="text-body mt-1 mb-5 flex flex-wrap items-center gap-x-2" style={{ color: "var(--muted)" }}>
            {cadence && <span>{sittingSpan(cadence)}</span>}
            {domain && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: hue }} aria-hidden />
                {domain.name}
              </span>
            )}
            {q.series && !q.series.active && <span>· Paused</span>}
          </div>

          <SectionHeader
            title="Queue"
            count={q.waitingCount || undefined}
            actions={
              q.waitingMinutes ? (
                <span className="mono text-caption" style={{ color: "var(--muted)" }}>{fmtDuration(q.waitingMinutes)}</span>
              ) : undefined
            }
          />
          <TaskComposer
            context={{ standing: { id: seriesId, order: backOrder } }}
            contextLabel={{ name, color: hue }}
            placeholder={`Add to ${name}`}
            variant="row"
          />
          {q.queue.length ? (
            <TaskListView
              tasks={q.queue}
              context={{ standing: { id: seriesId, order: backOrder } }}
              keyboard={false}
              onOpen={open}
              onReorder={reorderQueue}
              dropZones={zonesFor("queue")}
              composer={false}
              flush
              whenShown
              rowAction={(t) => (
                <QueuedMoves t={t} commitTo={commitTo} onCommit={(x, s) => void acts.commit(x, s)} onNudge={acts.nudge} onTakeOut={acts.dequeue} />
              )}
            />
          ) : (
            <EmptyState>Nothing queued.</EmptyState>
          )}
        </aside>

        <section className="flex min-w-0 shrink-0 flex-col px-4 py-5 md:flex-1 md:shrink md:overflow-y-auto md:px-8 md:py-6">
          <SectionHeader title="Sittings" />
          <div className="grid min-w-0 gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>
            {q.thisWeek.map((s) => (
              <div
                key={s.slot.id}
                {...{ [ZONE_ATTR]: `commit:${s.slot.id}` }}
                className="flex min-w-0 flex-col gap-2 rounded-lg border p-3"
                style={{ borderColor: "var(--line-strong)", background: "var(--surface)" }}
              >
                <SittingHead slot={s.slot} used={s.used} committed />
                {/* Typed here, a line is committed to this sitting at once. */}
                <TaskComposer
                  context={{
                    slot: { id: s.slot.id, do_date: s.slot.do_date, project_id: s.slot.project_id, domain_id: s.slot.domain_id },
                    standing: { id: seriesId, order: backOrder },
                  }}
                  contextLabel={{ name: sittingDate(s.slot), color: hue }}
                  placeholder="Add"
                  variant="row"
                />
                {s.tasks.length ? (
                  <TaskListView
                    tasks={s.tasks}
                    context={{}}
                    keyboard={false}
                    onOpen={open}
                    dropZones={zonesFor(`commit:${s.slot.id}`)}
                    composer={false}
                    flush
                    whenShown
                    rowAction={(t) => <CommittedMoves t={t} onUncommit={acts.uncommit} />}
                  />
                ) : null}
              </div>
            ))}
            {q.later.map((s, k) => (
              <div
                key={s.slot.id}
                {...{ [ZONE_ATTR]: `later:${k}` }}
                className="flex min-w-0 flex-col gap-1 rounded-lg border border-dashed p-3"
                style={{ borderColor: "var(--line-strong)" }}
              >
                <SittingHead slot={s.slot} used={s.used} committed={false} />
                <ForecastLine tasks={s.tasks} />
              </div>
            ))}
          </div>
          {q.beyond.length > 0 && (
            <div className="text-caption mt-3" style={{ color: "var(--muted)" }}>
              {q.beyond.length} more after {q.later.length ? sittingDate(q.later[q.later.length - 1].slot) : "these"}
            </div>
          )}
          {!q.loading && !q.thisWeek.length && !q.later.length && (
            <EmptyState>No sittings in the next five weeks.</EmptyState>
          )}
        </section>
      </div>
    </FlowFrame>,
    document.body,
  );
}

/** A later sitting names what the queue's order will put there — words, not
 *  rows: the rows (and every act on them) live once, in the queue. */
function ForecastLine({ tasks }: { tasks: Task[] }) {
  if (!tasks.length) return <span className="text-caption" style={{ color: "var(--muted)" }}>Open</span>;
  const [first, ...rest] = tasks;
  return (
    <span className="text-caption truncate" style={{ color: "var(--muted)" }} title={tasks.map((t) => t.title).join("\n")}>
      {first.title}
      {rest.length ? ` +${rest.length}` : ""}
    </span>
  );
}
