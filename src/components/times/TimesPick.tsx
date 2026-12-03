// "Let them pick" — the Event face's other answer to When (docs/times-links.md,
// D-261). The sentence already said who and how long ("Sam 30m or 1h next two
// weeks"); this shows the times Nuvo would offer over your real week, you take
// out the ones you don't want, and ↵ makes the link. Nothing is held or written
// to the calendar until the guest picks one.
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon } from "../Icon";
import { Button, IconButton, Input } from "../kit";
import { fmtMins } from "../../../supabase/functions/_shared/dayShape.ts";
import { cancelTimesLink, createTimesLink, listTimesLinks, proposeTimes } from "../../lib/timesLinks";
import { useIsMobile } from "../../hooks/useIsMobile";
import { supabase } from "../../lib/supabase";
import { sourceLabel, type ContactSource } from "../../../supabase/functions/_shared/invites.ts";

interface Contact {
  email: string;
  display_name: string;
  sources: ContactSource[];
}
import { clockIn, dateKey, dayLabel, lengthLabel, lengthsLabel, minsLabel } from "./timesDraft";

export interface TimesPickHandle {
  submit: () => void;
}

/** Copy inside the gesture where the platform allows it (Safari needs the
 *  ClipboardItem promise form to survive the await on the network). */
async function copyDuringGesture(url: Promise<string>): Promise<boolean> {
  try {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": url.then((u) => new Blob([u], { type: "text/plain" })) })]);
      return true;
    }
    await navigator.clipboard.writeText(await url);
    return true;
  } catch {
    return false;
  }
}

/** The contact's name as a person would write it. The contacts lookup can hand
 *  names back all lower-case (it groups on lower()); a name that arrives that
 *  way gets its words capitalised — one that has any capitals is left alone. */
function nameOf(c: Contact): string {
  const n = c.display_name?.trim() ?? "";
  return n && n === n.toLowerCase() ? n.replace(/(^|[\s'’-])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase()) : n;
}

const TimesPick = forwardRef<TimesPickHandle, {
  text: string;
  size: "xs" | "sm";
  /** The link exists and the person has it — the door can close. */
  onDone: (summary: { title: string; where: string }) => void;
}>(function TimesPick({ text, size, onDone }, ref) {
  const isMobile = useIsMobile();
  const [asked, setAsked] = useState(text.trim());
  useEffect(() => {
    const t = setTimeout(() => setAsked(text.trim()), 350);
    return () => clearTimeout(t);
  }, [text]);

  const q = useQuery({
    queryKey: ["times-propose", asked],
    queryFn: () => proposeTimes(asked),
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  });
  const p = q.data;
  const qc = useQueryClient();
  const open = useQuery({ queryKey: ["times-links"], queryFn: listTimesLinks, staleTime: 30_000 });
  const [cancelling, setCancelling] = useState<string | null>(null);
  const cancel = async (id: string) => {
    setCancelling(id);
    try {
      await cancelTimesLink(id);
      await qc.invalidateQueries({ queryKey: ["times-links"] });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't cancel that link");
    } finally {
      setCancelling(null);
    }
  };
  const [dropped, setDropped] = useState<string[]>([]);
  const times = useMemo(() => (p?.times ?? []).filter((t) => !dropped.includes(t.startISO)), [p, dropped]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<string | null>(null);
  // Who it's for follows the sentence until a hand touches it.
  const [forName, setForName] = useState("");
  const forTouched = useRef(false);
  useEffect(() => {
    if (!forTouched.current && p) setForName(p.ask.forName);
  }, [p]);
  const [message, setMessage] = useState("");
  // A picked contact (Google · Apple · Met before — the composer's own lookup)
  // carries an address, so the page can arrive with their details filled.
  const [picked, setPicked] = useState<Contact | null>(null);
  const who = forName.trim();
  const contacts = useQuery({
    queryKey: ["contacts", who],
    queryFn: async () => ((await supabase.rpc("contacts", { search: who })).data ?? []) as Contact[],
    enabled: who.length >= 2 && !picked,
    staleTime: 60_000,
  });
  const matches = picked ? [] : (contacts.data ?? []).slice(0, 3);
  const pick = (c: Contact) => {
    forTouched.current = true;
    setPicked(c);
    setForName(nameOf(c) || who);
  };
  const onFieldKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void make();
    }
  };

  const title = p?.ask.rest ?? "";
  const summary = () => ({ title, where: `times link · ${times.length} ${times.length === 1 ? "time" : "times"}` });

  const make = async () => {
    if (!p || !times.length || saving || made) return;
    setSaving(true);
    setError(null);
    const link = createTimesLink({ times, title, forName: forName.trim(), forEmail: picked?.email ?? null, message: message.trim() });
    // On a desk the link goes straight to the clipboard; a phone gets a
    // receipt with Share, because a share sheet needs a fresh tap.
    const copied = isMobile ? false : await copyDuringGesture(link.then((l) => l.url));
    try {
      const { url } = await link;
      void qc.invalidateQueries({ queryKey: ["times-links"] });
      if (copied) {
        onDone(summary());
      } else {
        setMade(url);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't make the link");
    } finally {
      setSaving(false);
    }
  };

  useImperativeHandle(ref, () => ({ submit: () => void make() }));

  if (made) {
    const canShare = typeof navigator.share === "function";
    const share = async () => {
      try {
        if (canShare) await navigator.share({ url: made });
        else await navigator.clipboard.writeText(made);
        onDone(summary());
      } catch {
        /* dismissed the sheet — the link stays here to copy by hand */
      }
    };
    return (
      <div className="times-pick">
        <p className="times-pick-sub">Your times link — open until its last time, or the first booking.</p>
        <div className="times-url mono" data-selectable>
          {made}
        </div>
        <Button kind="primary" size="md" className="tap w-full" onClick={() => void share()} icon={<Icon name="copy" size={14} />}>
          {canShare ? "Share link" : "Copy link"}
        </Button>
      </div>
    );
  }

  let prevDay = "";
  return (
    <div className="times-pick" aria-busy={q.isFetching || undefined}>
      {p && (
        <p className="times-pick-sub">
          {lengthsLabel(p.ask.durations)} · {p.ask.spanLabel} · {p.ask.weekends ? "any day" : "weekdays"} {minsLabel(p.workStartMin)}–{minsLabel(p.workEndMin)}
          {p.assumedHours ? " (set your hours in Settings)" : ""}
        </p>
      )}

      {q.isError && !p && <p className="cd-note">Couldn't read your week — try again.</p>}
      {!p && q.isLoading && <p className="cd-note">Reading your week…</p>}

      {p && (
        <ul className="times-list">
          {times.map((t) => {
            const day = dateKey(t.startISO);
            const first = day !== prevDay;
            prevDay = day;
            return (
              <li key={t.startISO} className="times-row" data-first={first || undefined}>
                <span className="times-day">{first ? dayLabel(t.startISO) : ""}</span>
                <span className="times-at mono">{clockIn(t.startISO)}</span>
                <span className="times-fits">
                  {t.durations.length < p.ask.durations.length ? `${lengthLabel(t.durations[t.durations.length - 1])} only` : ""}
                </span>
                <IconButton
                  size="xs"
                  label={`Remove ${dayLabel(t.startISO)} ${clockIn(t.startISO)}`}
                  icon={<Icon name="close" size={12} />}
                  onClick={() => setDropped((d) => [...d, t.startISO])}
                  className="tap-icon"
                />
              </li>
            );
          })}
          {times.length === 0 && <li className="cd-note">No open times in that span.</li>}
        </ul>
      )}

      {p && p.keptMinutes > 0 && <p className="times-pick-sub">Kept {fmtMins(p.keptMinutes)} clear for the week's plan.</p>}

      {/* What makes it theirs: the page greets them by name and shows this
          line beside your photo. */}
      {p && (
        <div className="times-personal">
          <div className="cd-row">
            <span className="cd-label">For</span>
            <div className="cd-ctl">
              <Input
                size="sm"
                value={forName}
                onChange={(e) => {
                  forTouched.current = true;
                  setPicked(null);
                  setForName(e.target.value);
                }}
                onKeyDown={onFieldKey}
                placeholder="Their first name"
                aria-label="Who it's for"
                maxLength={60}
              />
            </div>
          </div>
          {picked ? (
            <div className="cd-row">
              <span className="cd-label" />
              <div className="cd-ctl times-picked">
                <span className="times-fits">{picked.email}</span>
                <IconButton size="xs" label="Don't fill their details" icon={<Icon name="close" size={12} />} onClick={() => setPicked(null)} className="tap-icon" />
              </div>
            </div>
          ) : (
            matches.length > 0 && (
              <div className="cd-row">
                <span className="cd-label" />
                <div className="cd-ctl" role="group" aria-label="Contacts">
                  {matches.map((c) => (
                    <Button key={c.email} size={size} kind="ghost" onClick={() => pick(c)} title={`${c.email} · ${c.sources.map(sourceLabel).join(" · ")}`}>
                      {nameOf(c) || c.email}
                    </Button>
                  ))}
                </div>
              </div>
            )
          )}
          <div className="cd-row">
            <span className="cd-label">Message</span>
            <div className="cd-ctl">
              <Input
                size="sm"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={onFieldKey}
                placeholder="Optional"
                aria-label="Message"
                maxLength={280}
              />
            </div>
          </div>
        </div>
      )}
      {error && (
        <div role="alert" className="cd-alert">
          {error}
        </div>
      )}

      <Button
        kind="primary"
        size={size === "xs" ? "sm" : "md"}
        className={isMobile ? "tap w-full" : undefined}
        onClick={() => void make()}
        disabled={!times.length || saving}
        shortcut={isMobile ? undefined : "↵"}
        icon={<Icon name="copy" size={14} />}
      >
        {saving ? "Making link…" : isMobile ? "Make link" : "Copy link"}
      </Button>

      {/* Links already out — so one sent to the wrong person, or a week that
          changed, can be taken back. A cancelled link shows the guest "These
          times have gone". */}
      {(open.data?.length ?? 0) > 0 && (
        <div className="times-open">
          <h3 className="section-label">Open links</h3>
          <ul className="times-list">
            {open.data!.map((l) => (
              <li key={l.id} className="times-row times-open-row">
                <span className="times-open-name">{l.for_name || l.title || "Untitled"}</span>
                <span className="times-fits">
                  {l.times.length} {l.times.length === 1 ? "time" : "times"} · until {dayLabel(l.times[l.times.length - 1]?.startISO ?? l.expires_at)}
                </span>
                <Button size={isMobile ? "sm" : "xs"} className={isMobile ? "tap" : undefined} kind="ghost" disabled={cancelling === l.id} onClick={() => void cancel(l.id)}>
                  {cancelling === l.id ? "Cancelling…" : "Cancel"}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
});

export default TimesPick;
