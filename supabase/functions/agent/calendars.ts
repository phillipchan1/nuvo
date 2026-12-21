// Which calendar the agent is allowed to write to — one answer, two callers.
//
// This exists because of a real miss: asked to add "Call with Tiffany Souers",
// the agent put it on a **Women's** calendar the user had hidden months earlier.
// Two gaps made that legal. The context listed every writable calendar as an
// equal peer (the events feed filtered hidden ones; the write-target list did
// not), and the fallback was "first Google row wins" — arbitrary DB order, with
// the user's actual default setting never consulted. With a list of topical
// names in front of it and a person's name in the request, the model matched on
// subject matter.
//
// So the rule here is: **hidden means never offered, still nameable.** A hidden
// calendar is a stated intent — the user took it off their board — and nothing
// unprompted may land there. It stays resolvable by explicit name ("put it on
// Women's"), because naming it is the user deciding, which is the whole point.
// Everything unnamed goes to one default, and the default is the account the
// user marked in Settings, not whatever Postgres hands back first — and, since
// D-152, the calendar within it they marked, through the same rule the app's
// composers use (`_shared/defaultCalendar.ts`).

import { accountDefaultCalendarId } from "../_shared/defaultCalendar.ts";

/** One writable calendar, plus the two facts that decide whether the agent may
 *  choose it on its own. */
export interface WritableCal {
  accountId: string;
  provider: "google" | "icloud";
  accountEmail: string;
  calendarId: string;
  name: string;
  /** Hidden from the board in Settings → Calendars. Nameable, never offered. */
  hidden: boolean;
  /** The calendar the user set as default (D-152), else the default account's
   *  own calendar. At most one. */
  isDefault: boolean;
}

export interface RawCalendarAccount {
  id: string;
  provider: string;
  email: string;
  sync_direction: string;
  calendars: { id: string; summary: string }[] | null;
}

/** Google holiday / subscription feeds — readable but not writable. */
export function isReadOnlyCalendarId(id: string): boolean {
  return (
    id.includes("@import.calendar.google.com") ||
    id.includes("#holiday@") ||
    id.includes("@group.v.calendar.google.com")
  );
}

/** An account's own calendar — Google names the primary after the account
 *  email. Falls back to the first visible one, then the first one at all, so an
 *  iCloud account (which has no such convention) still resolves. */
export function accountPrimary(cals: WritableCal[], accountId: string): WritableCal | undefined {
  const mine = cals.filter((c) => c.accountId === accountId);
  const email = mine[0]?.accountEmail.trim().toLowerCase() ?? "";
  return (
    mine.find((c) => c.calendarId.toLowerCase() === email) ??
    mine.find((c) => !c.hidden) ??
    mine[0]
  );
}

/** Every calendar the agent could write to, flagged. Order is not meaningful —
 *  read `isDefault`, never index 0. */
export function buildWritableCalendars(
  accounts: RawCalendarAccount[],
  hiddenCalendarIds: string[],
  defaultAccountId: string | null,
  defaultCalendarId: string | null = null,
): WritableCal[] {
  const hidden = new Set(hiddenCalendarIds);
  const out: WritableCal[] = [];

  for (const a of accounts) {
    if (a.sync_direction !== "two_way") continue;
    if (a.provider !== "google" && a.provider !== "icloud") continue;
    for (const c of a.calendars ?? []) {
      if (isReadOnlyCalendarId(c.id)) continue;
      out.push({
        accountId: a.id,
        provider: a.provider,
        accountEmail: a.email,
        calendarId: c.id,
        name: c.summary,
        hidden: hidden.has(c.id),
        isDefault: false,
      });
    }
  }

  // The default account's primary is the one calendar anything unnamed lands
  // on. Marked on the row rather than returned separately so every consumer —
  // the model reading context, the tool picking a fallback — sees the same fact.
  if (defaultAccountId) {
    const mine = out.filter((c) => c.accountId === defaultAccountId);
    const chosenId = mine.length
      ? accountDefaultCalendarId(
          mine.map((c) => c.calendarId),
          { accountEmail: mine[0].accountEmail, hiddenIds: hidden, defaultCalendarId },
        )
      : undefined;
    // Nothing visible left in the default account → mark its primary anyway;
    // `pickDefaultCalendar` skips a hidden default and falls back.
    const marked =
      (chosenId ? mine.find((c) => c.calendarId === chosenId) : undefined) ??
      accountPrimary(out, defaultAccountId);
    if (marked) marked.isDefault = true;
  }

  return out;
}

/** Where an unnamed event goes. Never a hidden calendar: if the user hid every
 *  writable calendar, the honest answer is "you tell me", not a silent guess. */
export function pickDefaultCalendar(cals: WritableCal[]): WritableCal | null {
  const offerable = cals.filter((c) => !c.hidden);
  return (
    cals.find((c) => c.isDefault && !c.hidden) ??
    offerable.find((c) => c.provider === "google") ??
    offerable[0] ??
    null
  );
}

/** What the model is shown as choosable. Hidden calendars are omitted on
 *  purpose — the model can't pick what it can't see, and a user who wants one
 *  can still name it. */
export function offerableCalendars(cals: WritableCal[]) {
  return cals
    .filter((c) => !c.hidden)
    .map((c) => ({
      accountId: c.accountId,
      provider: c.provider,
      accountEmail: c.accountEmail,
      calendarId: c.calendarId,
      name: c.name,
      ...(c.isDefault ? { isDefault: true as const } : {}),
    }));
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Match a phrase against connected ACCOUNTS ("phil@frontierchurch.com", "my
 *  frontierchurch account", "gmail"), not calendar names. Returns that account's
 *  primary calendar — or, if the phrase also names one of its calendars, that
 *  one. Null when the phrase points at no account, or at more than one. */
export function resolveAccountRef(cals: WritableCal[], q: string): WritableCal | null {
  const emails = [...new Set(cals.map((c) => c.accountEmail.toLowerCase()))];
  const hit = emails.filter((e) => {
    if (q.includes(e)) return true;
    const [local, domain] = e.split("@");
    const org = domain?.split(".")[0] ?? "";
    return (
      (org.length >= 4 && new RegExp(`\\b${escapeRe(org)}\\b`).test(q)) ||
      (local.length >= 4 && new RegExp(`\\b${escapeRe(local)}\\b`).test(q))
    );
  });
  if (hit.length !== 1) return null;

  const mine = cals.filter((c) => c.accountEmail.toLowerCase() === hit[0]);
  const residual = q.replace(hit[0], " ").replace(/\b(account|calendar|cal|my|on|the)\b/g, " ").trim();
  if (residual) {
    const named = mine.filter((c) => {
      const n = c.name.toLowerCase();
      return n === residual || n.includes(residual) || residual.includes(n);
    });
    if (named.length === 1) return named[0];
  }
  return accountPrimary(cals, mine[0].accountId) ?? null;
}

/** Fuzzy-match a user phrase ("apple family calendar", "phil@frontierchurch.com")
 *  to a writable calendar. Hidden calendars match here — naming one is the user
 *  deciding, which is exactly when a hidden calendar is a legitimate target. */
export function resolveCalendarByName(cals: WritableCal[], query: string): WritableCal {
  const q = query.trim().toLowerCase();
  if (!q) throw new Error("calendar_name is required");
  if (!cals.length) throw new Error("No writable calendars connected");

  const byAccount = resolveAccountRef(cals, q);
  if (byAccount) return byAccount;

  const prefersApple = /\b(apple|icloud|family)\b/.test(q);
  const prefersGoogle = /\bgoogle\b/.test(q);
  const nameQ = q
    .replace(/\b(apple|icloud|google|calendar|cal)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const score = (c: WritableCal): number => {
    const name = c.name.toLowerCase();
    let s = 0;
    if (name === q || name === nameQ) s += 100;
    else if (nameQ && (name.includes(nameQ) || nameQ.includes(name))) s += 60;
    else if (name.includes(q) || q.includes(name)) s += 40;
    else return 0;
    if (prefersApple && c.provider === "icloud") s += 25;
    if (prefersGoogle && c.provider === "google") s += 25;
    if (/\bfamily\b/.test(q) && name.includes("family") && c.provider === "icloud") s += 15;
    if (!c.hidden) s += 1;
    return s;
  };

  const ranked = cals
    .map((c) => ({ c, s: score(c) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);

  if (!ranked.length) {
    const names = cals.map((c) => `"${c.name}" (${c.provider})`).join(", ");
    throw new Error(`No calendar matching "${query}". Writable calendars: ${names}`);
  }
  if (ranked.length > 1 && ranked[0].s === ranked[1].s) {
    throw new Error(
      `Multiple calendars match "${query}": ${ranked
        .filter((x) => x.s === ranked[0].s)
        .map((x) => `"${x.c.name}" (${x.c.provider})`)
        .join(", ")}. Be more specific.`,
    );
  }
  return ranked[0].c;
}

export function providerLabel(provider: string): string {
  return provider === "icloud" ? "Apple Calendar" : "Google Calendar";
}

export function calendarLabel(cals: WritableCal[], accountId: string, calendarId: string, provider: string): string {
  const hit = cals.find((c) => c.accountId === accountId && c.calendarId === calendarId);
  if (hit) return hit.name;
  return providerLabel(provider);
}
