// The marks a standing slot's queue wears on both shells (D-263,
// docs/slot-queue.md §7). The desktop page and the phone screen are two
// layouts over `useStandingQueue`; these are the words and marks they share,
// so a sitting reads the same everywhere.

import { useMemo, useState, type ReactNode } from "react";
import { useIsMobile } from "../../hooks/useIsMobile";
import { PickSheet } from "../mobile/sheetKit";
import { format } from "date-fns";
import { Icon } from "../Icon";
import { IconButton, Row } from "../kit";
import { fmtDuration, parseDateISO, todayISO } from "../../lib/dates";
import { span } from "../mobile/dayPlan";
import type { Recurrence, Slot, Task } from "../../lib/types";
import { useQueuedHead, useStandingSeries } from "../../hooks/useStandingQueue";
import { useSlots } from "../../hooks/useSlots";
import { useVertical } from "../../hooks/useVertical";

/** `Tue Dec 22` */
export function sittingDate(slot: Slot): string {
  return format(parseDateISO(slot.do_date), "EEE MMM d");
}

/** `2–4pm` */
export function sittingSpan(slot: Slot): string {
  const a = new Date(slot.start_time);
  const b = new Date(a.getTime() + slot.duration_minutes * 60_000);
  return span(a, b);
}

/** `1h45 of 2h` · `open` */
export function fillLabel(used: number, minutes: number): string {
  return used > 0 ? `${fmtDuration(used)} of ${fmtDuration(minutes)}` : "open";
}

/** The two states a sitting can be in, said once (glossary: Committed · Queued). */
export function SittingHead({
  slot,
  used,
  committed,
  aside,
}: {
  slot: Slot;
  used: number;
  committed: boolean;
  aside?: ReactNode;
}) {
  const over = used > slot.duration_minutes;
  return (
    <div className="flex items-baseline justify-between gap-2">
      <div className="min-w-0">
        <div className="text-body font-semibold">{sittingDate(slot)}</div>
        <div className="text-meta" style={{ color: committed ? "var(--accent)" : "var(--muted)" }}>
          {committed ? "Committed" : "Queued"} ·{" "}
          <span className="mono" style={over ? { color: "var(--signal)" } : undefined}>
            {fillLabel(used, slot.duration_minutes)}
          </span>
        </div>
      </div>
      {aside}
    </div>
  );
}

/** ↑ / ↓ as icons (the icon set has one arrow; turn it). */
export function Arrow({ dir }: { dir: "up" | "down" }) {
  return <Icon name="arrow-right" size={14} style={{ transform: `rotate(${dir === "up" ? -90 : 90}deg)` }} />;
}

/** The moves a QUEUED row offers: commit to this week (when there is a sitting
 *  this week), earlier, later, out of the slot. Always visible under a finger. */
export function QueuedMoves({
  t,
  commitTo,
  onCommit,
  onNudge,
  onTakeOut,
}: {
  t: Task;
  commitTo: Slot | null;
  onCommit: (t: Task, slot: Slot) => void;
  onNudge: (t: Task, by: -1 | 1) => void;
  onTakeOut: (t: Task) => void;
}) {
  const phone = useIsMobile();
  const [picking, setPicking] = useState(false);
  if (phone) {
    // A phone can't spare four buttons per row — the title is the row. One ⋯,
    // and the moves in a bottom sheet (rule 3).
    const acts: Record<string, () => void> = {
      ...(commitTo ? { commit: () => onCommit(t, commitTo) } : {}),
      earlier: () => onNudge(t, -1),
      later: () => onNudge(t, 1),
      out: () => onTakeOut(t),
    };
    return (
      <>
        <IconButton
          size="sm"
          className="tap-icon"
          label="Move"
          icon={<Icon name="more" size={16} />}
          onClick={(e) => {
            e.stopPropagation();
            setPicking(true);
          }}
        />
        {picking && (
          <PickSheet
            title={t.title}
            value={null}
            rows={[
              ...(commitTo ? [{ id: "commit", name: `Commit to ${sittingDate(commitTo)}`, lead: <Icon name="check" size={16} /> }] : []),
              { id: "earlier", name: "Earlier", lead: <Arrow dir="up" /> },
              { id: "later", name: "Later", lead: <Arrow dir="down" /> },
              { id: "out", name: "Take out of this slot", lead: <Icon name="close" size={16} /> },
            ]}
            onPick={(id) => acts[id]?.()}
            onClose={() => setPicking(false)}
          />
        )}
      </>
    );
  }
  return (
    <span className="flex shrink-0 items-center gap-0.5 opacity-0 focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
      {commitTo && (
        <IconButton
          size="xs"
          label={`Commit to ${sittingDate(commitTo)}`}
          icon={<Icon name="check" size={14} />}
          onClick={(e) => {
            e.stopPropagation();
            onCommit(t, commitTo);
          }}
        />
      )}
      <IconButton size="xs" label="Earlier" icon={<Arrow dir="up" />} onClick={(e) => { e.stopPropagation(); onNudge(t, -1); }} />
      <IconButton size="xs" label="Later" icon={<Arrow dir="down" />} onClick={(e) => { e.stopPropagation(); onNudge(t, 1); }} />
      <IconButton size="xs" label="Take out of this slot" icon={<Icon name="close" size={14} />} onClick={(e) => { e.stopPropagation(); onTakeOut(t); }} />
    </span>
  );
}

/** A COMMITTED row's one move: back to the front of the queue. */
export function CommittedMoves({ t, onUncommit }: { t: Task; onUncommit: (t: Task) => void }) {
  return (
    <span className="flex shrink-0 items-center opacity-0 focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
      <IconButton
        size="xs"
        label="Back to the queue"
        icon={<Icon name="refresh" size={14} />}
        onClick={(e) => {
          e.stopPropagation();
          onUncommit(t);
        }}
      />
    </span>
  );
}

/** A pool row's one move: into this slot's queue. */
export function QueueIt({ t, name, onQueue }: { t: Task; name: string; onQueue: (t: Task) => void }) {
  return (
    <span className="flex shrink-0 items-center opacity-0 focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
      <IconButton
        size="xs"
        label={`Queue in ${name}`}
        icon={<Icon name="plus" size={14} />}
        onClick={(e) => {
          e.stopPropagation();
          onQueue(t);
        }}
      />
    </span>
  );
}

/** The standing slots that belong to a domain: its own, and its projects'. */
export function useDomainStanding(domainId: string): Recurrence[] {
  const { data: series } = useStandingSeries();
  const { data: vertical } = useVertical();
  return useMemo(
    () =>
      (series ?? []).filter((r) => {
        if (r.domain_id) return r.domain_id === domainId;
        return vertical.projects.find((p) => p.id === r.project_id)?.domainId === domainId;
      }),
    [series, vertical, domainId],
  );
}

/** The Domain's "Standing time" (D-263) — every standing slot whose affinity
 *  is this domain (or one of its projects), each with its next sitting and how
 *  much is queued. The way to every slot: the slots live where their work
 *  does, not on a page of their own. Both shells: the desktop floor and the
 *  phone's domain screen. Renders nothing when the domain has none. */
export function StandingTime({
  domainId,
  onOpen,
  phone = false,
}: {
  domainId: string;
  onOpen: (seriesId: string) => void;
  phone?: boolean;
}) {
  const mine = useDomainStanding(domainId);
  const today = todayISO();
  const range = useMemo(() => {
    const start = new Date(`${today}T00:00:00`);
    const end = new Date(start);
    end.setDate(end.getDate() + 35);
    return [start.toISOString(), end.toISOString()] as const;
  }, [today]);
  const { data: slots } = useSlots(range[0], range[1]);
  const next = useMemo(() => {
    const m = new Map<string, Slot>();
    for (const s of slots ?? []) {
      if (!s.recurrence_id || s.do_date < today) continue;
      const cur = m.get(s.recurrence_id);
      if (!cur || s.start_time < cur.start_time) m.set(s.recurrence_id, s);
    }
    return m;
  }, [slots, today]);
  if (!mine.length) return null;
  return (
    <div className={phone ? "flex flex-col" : "fl-rows"}>
      {mine.map((r) => (
        <StandingTimeRow key={r.id} series={r} next={next.get(r.id) ?? null} phone={phone} onOpen={() => onOpen(r.id)} />
      ))}
    </div>
  );
}

function StandingTimeRow({
  series,
  next,
  phone,
  onOpen,
}: {
  series: Recurrence;
  next: Slot | null;
  phone: boolean;
  onOpen: () => void;
}) {
  const { queue } = useQueuedHead(series.id);
  const when = next ? `${sittingDate(next)} · ${sittingSpan(next)}` : series.active ? "No sitting soon" : "Paused";
  return (
    <Row
      density="comfy"
      className={phone ? "tap" : undefined}
      leading={<Icon name="repeat" size={14} style={{ color: "var(--slot)" }} />}
      title={series.title || "Standing slot"}
      meta={
        // A phone row can't hold both: the name and how much waits. The next
        // sitting is the page's first line.
        <span className="mono">{phone ? `${queue.length} queued` : `${when} · ${queue.length} queued`}</span>
      }
      trailing={phone ? <Icon name="chevron-right" size={14} style={{ color: "var(--faint)" }} /> : undefined}
      onActivate={onOpen}
    />
  );
}
