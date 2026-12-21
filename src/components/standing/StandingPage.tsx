// A standing slot's page (D-263, docs/slot-queue.md §7) — the Planner layout:
// the domain's unqueued work on the left, the sittings on the right. This
// week's sittings are COMMITTED (dated, in the week, counted); later ones are a
// forecast drawn from the queue's order, never stored. One component on both
// shells: at ≤767px it reflows to one column, sittings first, the pool last.

import { useEffect, useMemo } from "react";
import { isTypingIn } from "../../lib/a11y";
import { createPortal } from "react-dom";
import { FlowFrame } from "../rituals/FlowShell";
import TaskListView from "../tasks/TaskListView";
import TaskComposer from "../tasks/TaskComposer";
import { EmptyState, SectionHeader } from "../kit";
import { useStandingActs, useStandingQueue } from "../../hooks/useStandingQueue";
import { useVertical } from "../../hooks/useVertical";
import { fmtDuration } from "../../lib/dates";
import { queueBack } from "../../../supabase/functions/_shared/planningRules.ts";
import type { Task } from "../../lib/types";
import { CommittedMoves, QueuedMoves, QueueIt, SittingHead, sittingDate, sittingSpan } from "./StandingParts";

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
  const name = q.series?.title?.trim() || "Standing slot";
  const domain = useMemo(() => {
    const id = q.series?.domain_id ?? vertical.projects.find((p) => p.id === q.series?.project_id)?.domainId ?? null;
    return vertical.domains.find((d) => d.id === id) ?? null;
  }, [q.series, vertical]);
  const hue = domain?.color ?? "var(--slot)";
  // The first of this week's sittings that's still ahead — where "commit" goes.
  const commitTo = q.thisWeek[0]?.slot ?? null;
  const open = (t: Task) => onOpenTask(t);
  const cadence = q.thisWeek[0]?.slot ?? q.later[0]?.slot ?? null;

  const queuedList = (tasks: Task[]) => (
    <TaskListView
      tasks={tasks}
      context={{ standing: { id: seriesId, order: queueBack(q.queue.map((t) => t.standing_order)) } }}
      keyboard={false}
      onOpen={open}
      reorderable={false}
      composer={false}
      flush
      whenShown
      emptyHint="Open"
      rowAction={(t) => (
        <QueuedMoves t={t} commitTo={commitTo} onCommit={(x, s) => void acts.commit(x, s)} onNudge={acts.nudge} onTakeOut={acts.dequeue} />
      )}
    />
  );

  const poolList = (tasks: Task[]) => (
    <TaskListView
      tasks={tasks}
      context={{}}
      keyboard={false}
      onOpen={open}
      reorderable={false}
      composer={false}
      flush
      rowAction={(t) => <QueueIt t={t} name={name} onQueue={(x) => acts.queue(x)} />}
    />
  );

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

  // Portaled: the app panel isolates its stacking (`.app-panel`), and a Flow
  // covers the whole window, sidebar included.
  return createPortal(
    <FlowFrame label={name} onClose={onClose}>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row md:overflow-hidden">
        <aside
          className="order-last flex w-full shrink-0 flex-col gap-5 border-t px-4 pt-5 md:order-first md:w-[300px] md:overflow-y-auto md:border-t-0 md:border-r"
          style={{ borderColor: "var(--line)", paddingBottom: "calc(20px + env(safe-area-inset-bottom, 0px))" }}
          aria-label="Not in this slot yet"
        >
          <div>
            <SectionHeader title={`Inbox${domain ? ` · ${domain.name}` : ""}`} count={q.pool.inbox.length || undefined} />
            {q.pool.inbox.length ? poolList(q.pool.inbox) : <EmptyState>Nothing waiting.</EmptyState>}
          </div>
          {(domain || q.series?.project_id) && (
            <div>
              <SectionHeader title={domain ? `In ${domain.name} projects` : "In its project"} count={q.pool.projects.length || undefined} />
              {q.pool.projects.length ? poolList(q.pool.projects) : <EmptyState>All queued.</EmptyState>}
            </div>
          )}
        </aside>

        <section className="flex min-w-0 shrink-0 flex-col px-4 py-5 md:flex-1 md:shrink md:overflow-y-auto md:px-8 md:py-6">
          <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-display masthead">{name}</h1>
              <div className="text-body mt-1 flex flex-wrap items-center gap-2" style={{ color: "var(--muted)" }}>
                {cadence && <span>{sittingSpan(cadence)}</span>}
                {domain && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full" style={{ background: hue }} aria-hidden />
                    {domain.name}
                  </span>
                )}
                {q.series && !q.series.active && <span>· Paused</span>}
                {q.waitingMinutes > 0 && <span className="mono">· {fmtDuration(q.waitingMinutes)} queued</span>}
              </div>
            </div>
          </header>

          {/* The queue — the slot's own list, in order: what waits for this
              time. Always on the page, empty or not; the sittings below only
              say where it lands. */}
          <div className="mb-8 max-w-[640px]">
            <SectionHeader
              title="Queue"
              count={q.waitingCount || undefined}
            />
            <div className="mb-1">
              <TaskComposer
                context={{ standing: { id: seriesId, order: queueBack(q.queue.map((t) => t.standing_order)) } }}
                contextLabel={{ name, color: hue }}
                placeholder={`Add to ${name}`}
                variant="row"
              />
            </div>
            {q.queue.length ? queuedList(q.queue) : <EmptyState>Nothing queued.</EmptyState>}
          </div>

          <SectionHeader title="Sittings" />
          <div className="grid min-w-0 gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>
            {q.thisWeek.map((s) => (
              <div key={s.slot.id} className="flex min-w-0 flex-col gap-2 rounded-lg border p-3" style={{ borderColor: "var(--line-strong)", background: "var(--surface)" }}>
                <SittingHead slot={s.slot} used={s.used} committed />
                {s.tasks.length ? (
                  <TaskListView
                    tasks={s.tasks}
                    context={{}}
                    keyboard={false}
                    onOpen={open}
                    reorderable={false}
                    composer={false}
                    flush
                    whenShown
                    rowAction={(t) => <CommittedMoves t={t} onUncommit={acts.uncommit} />}
                  />
                ) : (
                  <EmptyState>Nothing committed.</EmptyState>
                )}
              </div>
            ))}
            {q.later.map((s) => (
              <div key={s.slot.id} className="flex min-w-0 flex-col gap-1 rounded-lg border border-dashed p-3" style={{ borderColor: "var(--line-strong)" }}>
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
 *  rows: the rows (and every act on them) live once, in the Queue above. */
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
