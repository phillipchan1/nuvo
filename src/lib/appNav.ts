import type { CalView } from "../components/CalendarPane";
import type { Rung, Focus } from "../components/AppShell";
import type { FlowName } from "../components/Spine";
import type { ProjectView, DetailView } from "../components/FloorPane";
import type { RailTab } from "../components/LeftRail";

export const NAV_HISTORY_KEY = "nuvo-nav";
export const NAV_STACK_INDEX_KEY = "nuvo-nav-idx";

export type OverlayKind =
  | "none"
  | "cmd"
  // `/` — the search door (D-210). Capture and search are separate doors (N-19).
  | "search"
  | "settings"
  | "shortcuts"
  | "evening"
  | "task"
  | "event"
  | "slot"
  // Record command center — a project / initiative opened as a full modal.
  // The record id rides in `overlayId`; no anchor (it's centered, not a popover).
  | "project-record"
  | "initiative-record"
  // A task opened as a centered modal (a reminder, the groom wall, Nuvo) — the same TaskPopover
  // UI, rung-agnostic, no anchor. Distinct from the on-Schedule anchored "task".
  | "task-record"
  // The Week's Plan / Review — slides over the Schedule work area. History-
  // backed so Esc / browser-back / ⌘[ dismiss it like every other overlay.
  | "week-plan"
  | "upkeep"
  // Memory (docs/memory.md) — its own page over everything, history-backed
  // so Esc / Back / ⌘[ leave it like every other overlay.
  | "memory"
  // A standing slot's page (D-263) — its queue and sittings. `overlayId` is
  // the SERIES id (recurrences.id), which outlives every occurrence.
  | "standing";

export type SettingsSection = "appearance" | "schedule" | "reminders" | "connections" | "inbound" | "notion" | "apps" | "labels" | "shortcuts" | "desktop" | "account" | "billing" | "about";

export type FloorModal = null | "new-initiative" | "new-project";

/** When a flow is opened pointed at one item (e.g. groom THIS project), the
 *  target rides here so the flow can skip its overview and open it directly.
 *  `lens` pins the grooming lens to open (a gap chip / to-groom row tap);
 *  `pass` starts the guided pass over a whole altitude instead of one item —
 *  `"project"` deals the demand-ordered On Deck queue (launched from the On Deck
 *  floor's "Groom the N" button); `"initiative"` deals the Initiatives floor,
 *  which has no On Deck hub (docs/grooming-lenses.md §8). Both are hubless — the
 *  pass finish closes straight back to the floor it was dealt from. */
export type FlowFocus = {
  kind?: "project" | "initiative";
  id?: string;
  lens?: "brief" | "path" | "okr";
  pass?: "initiative" | "project";
};

export interface AppNavState {
  v: 1;
  rung: Rung;
  projectView: ProjectView;
  initiativeView: DetailView;
  focus: Focus;
  flow: FlowName | null;
  flowStep: number;
  flowFocus: FlowFocus | null;
  tab: RailTab;
  calView: CalView;
  overlay: OverlayKind;
  overlayId: string | null;
  /** Task id open inside the slot popover (overlay must be "slot"). History-backed. */
  overlaySubId: string | null;
  settingsSection: SettingsSection;
  floorModal: FloorModal;
}

export const DEFAULT_NAV: AppNavState = {
  v: 1,
  rung: "day",
  projectView: "ondeck",
  initiativeView: "ondeck",
  focus: { domainId: "", initiativeId: "", projectId: "" },
  flow: null,
  flowStep: 0,
  flowFocus: null,
  tab: "today",
  calView: "timeGridWeek", // Week is home, at any width: 1 is always the default view
  overlay: "none",
  overlayId: null,
  overlaySubId: null,
  settingsSection: "appearance",
  floorModal: null,
};

/** Fallback anchor when a panel is restored from history (no live DOM target). */
export function fallbackPanelAnchor(): DOMRect {
  const cx = window.innerWidth / 2;
  const cy = window.innerHeight / 2;
  return new DOMRect(cx - 20, cy - 20, 40, 40);
}

export function mergeNav(prev: AppNavState, patch: Partial<AppNavState>): AppNavState {
  const next: AppNavState = { ...prev, ...patch };
  if (patch.overlay !== undefined && patch.overlay !== prev.overlay) {
    if (patch.overlay === "none") {
      next.overlayId = null;
      next.overlaySubId = null;
    } else if (patch.overlayId === undefined) next.overlayId = prev.overlayId;
  }
  if (patch.overlay === "slot" && patch.overlaySubId === undefined && patch.overlayId !== undefined && patch.overlayId !== prev.overlayId) {
    next.overlaySubId = null;
  }
  if (patch.flow !== undefined && patch.flow !== prev.flow && patch.flow === null) {
    next.flowStep = 0;
    next.flowFocus = null; // leaving a flow drops its focused target
  }
  return next;
}

export function navEqual(a: AppNavState, b: AppNavState): boolean {
  return (
    a.rung === b.rung &&
    a.projectView === b.projectView &&
    a.initiativeView === b.initiativeView &&
    a.focus.domainId === b.focus.domainId &&
    a.focus.initiativeId === b.focus.initiativeId &&
    a.focus.projectId === b.focus.projectId &&
    a.flow === b.flow &&
    a.flowStep === b.flowStep &&
    a.flowFocus?.kind === b.flowFocus?.kind &&
    a.flowFocus?.id === b.flowFocus?.id &&
    a.flowFocus?.lens === b.flowFocus?.lens &&
    a.flowFocus?.pass === b.flowFocus?.pass &&
    a.tab === b.tab &&
    a.calView === b.calView &&
    a.overlay === b.overlay &&
    a.overlayId === b.overlayId &&
    a.overlaySubId === b.overlaySubId &&
    a.settingsSection === b.settingsSection &&
    a.floorModal === b.floorModal
  );
}

export function readNavState(raw: unknown): AppNavState | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Partial<AppNavState>;
  if (s.v !== 1) return null;
  if (!s.rung || !s.tab || !s.calView) return null;
  return {
    ...DEFAULT_NAV,
    ...s,
    // The Today rung was retired (its coaching never earned the trip — the
    // Schedule is where the day is actually run) → fall home to Schedule.
    rung: (s.rung as string) === "now" ? "day" : s.rung,
    // The Week rail tab was retired (the board replaced it) — heal stale state.
    tab: s.tab === "inbox" ? "inbox" : "today",
    // The desktop Agenda was retired (D-101) — anyone whose last session ended
    // on it would otherwise restore into a view that renders nothing at all.
    calView: (s.calView as string) === "agenda" ? "timeGridWeek" : s.calView,
    // Heal retired project views ("portfolio"/"detail" full page, "sprint" This
    // Week) → On Deck, the front door.
    // Groom folded into the Table (D-220) — a saved "groom" lands there.
    projectView: (s.projectView as string) === "groom" ? "all" : (["ondeck", "all", "shipped"] as ProjectView[]).includes(s.projectView as ProjectView) ? (s.projectView as ProjectView) : "ondeck",
    // Heal retired initiative views (old "portfolio" front door, and the now-gone
    // "detail" full page — a bet opens in the Record modal instead) → On Deck.
    initiativeView: (s.initiativeView as string) === "groom"
      ? "all"
      : (["ondeck", "all", "shipped"] as DetailView[]).includes(s.initiativeView as DetailView)
        ? (s.initiativeView as DetailView)
        : "ondeck",
    overlaySubId: (s as { overlaySubId?: string | null; overlayParentId?: string | null }).overlaySubId
      ?? (s as { overlayParentId?: string | null }).overlayParentId
      ?? null,
    settingsSection:
      (s.settingsSection as string) === "integrations" || !s.settingsSection
        ? DEFAULT_NAV.settingsSection
        : (s.settingsSection as SettingsSection),
    focus: { ...DEFAULT_NAV.focus, ...(s.focus ?? {}) },
  };
}
