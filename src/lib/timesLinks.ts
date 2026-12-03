// Times links (docs/times-links.md, D-261) — the client half.
// The owner's calls go through the session (`functions.invoke("times")`); the
// guest's page calls the public route with nothing but the token.
import type { OfferedTime } from "../../supabase/functions/_shared/offerTimes.ts";
import { apiBaseUrl } from "./backend";
import { supabase } from "./supabase";

export interface TimesProposal {
  ask: { durations: number[]; saidLength: boolean; spanLabel: string; rest: string; weekends: boolean; forName: string; message: string };
  times: OfferedTime[];
  keptMinutes: number;
  tz: string;
  workStartMin: number;
  workEndMin: number;
  assumedHours: boolean;
}

async function owner<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T & { error?: string; message?: string }>("times", { body });
  if (error) {
    // A 4xx carries the Worker's own words in the body.
    const ctx = (error as { context?: Response }).context;
    const said = ctx ? ((await ctx.json().catch(() => null)) as { message?: string } | null) : null;
    throw new Error(said?.message ?? "Couldn't reach Nuvo — try again.");
  }
  if (!data) throw new Error("Couldn't reach Nuvo — try again.");
  return data;
}

const localTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export const proposeTimes = (text: string) => owner<TimesProposal>({ action: "propose", text, tz: localTz() });

export async function createTimesLink(input: {
  times: OfferedTime[];
  title: string;
  forName: string;
  forEmail: string | null;
  message: string;
}): Promise<{ id: string; url: string }> {
  const r = await owner<{ id: string; token: string }>({ action: "create", ...input, tz: localTz() });
  return { id: r.id, url: timesLinkUrl(r.token) };
}

export interface OpenTimesLink {
  id: string;
  title: string;
  for_name: string;
  times: OfferedTime[];
  expires_at: string;
}

export const listTimesLinks = () => owner<{ links: OpenTimesLink[] }>({ action: "list" }).then((r) => r.links);

export const cancelTimesLink = (id: string) => owner<{ ok: true }>({ action: "cancel", id });

/** Where a guest opens the link — the web app, whichever shell made it. */
export function timesLinkUrl(token: string): string {
  const here = typeof location !== "undefined" ? location.origin : "";
  const web = /^https?:/.test(here) && !/tauri/.test(here) ? here : "https://app.nuvo.day";
  return `${web}/t/${token}`;
}

/** The token in this page's path, if this page is a times link. */
export function timesTokenFromPath(path: string): string | null {
  const m = /^\/t\/([A-Za-z0-9_-]{16,64})\/?$/.exec(path);
  return m ? m[1] : null;
}

// ── guest ────────────────────────────────────────────────────────────────────

export interface TimesPageData {
  state: "open" | "booked" | "gone";
  ownerName: string;
  title: string;
  durations: number[];
  times: OfferedTime[];
  /** Who it's for — the page greets them by it. */
  forName?: string;
  /** Set when the owner picked a contact — the page fills the guest's details. */
  forEmail?: string | null;
  /** The owner's own line, shown beside their photo. */
  message?: string;
  ownerImage?: string | null;
}

function publicUrl(token: string): string {
  const base = apiBaseUrl().replace(/\/(?:api|functions\/v1)$/, "");
  return `${base}/api/t/${encodeURIComponent(token)}`;
}

export async function fetchTimesPage(token: string): Promise<TimesPageData> {
  const res = await fetch(publicUrl(token));
  const data = (await res.json().catch(() => null)) as TimesPageData | null;
  if (!data) throw new Error("unreachable");
  return {
    state: data.state ?? "gone",
    ownerName: data.ownerName ?? "",
    title: data.title ?? "",
    durations: data.durations ?? [],
    times: data.times ?? [],
    forName: data.forName ?? "",
    forEmail: data.forEmail ?? null,
    message: data.message ?? "",
    ownerImage: data.ownerImage ?? null,
  };
}

export type BookResult = { ok: true } | { ok: false; reason: "taken"; times: OfferedTime[] } | { ok: false; reason: "gone" | "failed" };

export async function bookTime(
  token: string,
  input: { startISO: string; minutes: number; name: string; email: string; note: string },
): Promise<BookResult> {
  const res = await fetch(publicUrl(token), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  }).catch(() => null);
  if (!res) return { ok: false, reason: "failed" };
  if (res.ok) return { ok: true };
  const body = (await res.json().catch(() => ({}))) as { times?: OfferedTime[] };
  if (res.status === 409) return { ok: false, reason: "taken", times: body.times ?? [] };
  if (res.status === 410 || res.status === 404) return { ok: false, reason: "gone" };
  return { ok: false, reason: "failed" };
}
