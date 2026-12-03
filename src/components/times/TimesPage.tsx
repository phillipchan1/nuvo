// The page a guest opens from a times link (docs/times-links.md, D-261) —
// app.nuvo.day/t/<token>, outside the sign-in gate.
//
// A statement page (D-192): the stage says whose time this is and how long,
// the door holds the one thing to do — pick a time. It shows the offered times
// and nothing else about the owner's week (O4): no busy blocks, no titles, no
// day that reads "full". Times are drawn in the GUEST's zone, and the page says
// which zone that is.
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Button, FormField, Input, Segmented } from "../kit";
import { DoorTitle, StatementPage } from "../statement/StatementPage";
import type { OfferedTime } from "../../../supabase/functions/_shared/offerTimes.ts";
import { bookTime, fetchTimesPage, type BookResult, type TimesPageData } from "../../lib/timesLinks";
import { clockIn, dateKey, dayLabel, lengthLabel, lengthsLabel, spanIn } from "./timesDraft";

export type { TimesPageData };

type Book = (input: { startISO: string; minutes: number; name: string; email: string; note: string }) => Promise<BookResult>;

type Phase = "pick" | "details" | "booking" | "booked" | "gone";

const GONE: TimesPageData = { state: "gone", ownerName: "", title: "", durations: [], times: [] };

/** The live page: reads the link, books through the public route. */
export function TimesRoute({ token }: { token: string }) {
  const guestTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [data, setData] = useState<TimesPageData | null>(null);
  useEffect(() => {
    document.title = "Pick a time · Nuvo";
    fetchTimesPage(token).then(setData, () => setData(GONE));
  }, [token]);
  if (!data) return <StatementPage hero="One moment" stage={null}>{null}</StatementPage>;
  return <TimesPage data={data} guestTz={guestTz} onBook={(input) => bookTime(token, input)} />;
}

export default function TimesPage({ data, guestTz, onBook }: { data: TimesPageData; guestTz: string; onBook: Book }) {
  const [times, setTimes] = useState<OfferedTime[]>(data.times);
  const durations = data.durations.length ? data.durations : [30];
  const [len, setLen] = useState<number>(durations[0]);
  const [picked, setPicked] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>(data.state === "open" && data.times.length ? "pick" : "gone");
  // A link made for a picked contact arrives with their details filled.
  const [name, setName] = useState(data.forEmail ? (data.forName ?? "") : "");
  const [email, setEmail] = useState(data.forEmail ?? "");
  const [note, setNote] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const fitting = times.filter((t) => t.durations.includes(len));
  const days = useMemo(() => {
    const m = new Map<string, OfferedTime[]>();
    for (const t of fitting) {
      const k = dateKey(t.startISO, guestTz);
      m.set(k, [...(m.get(k) ?? []), t]);
    }
    return [...m.values()];
  }, [fitting, guestTz]);

  const when = picked ? `${dayLabel(picked, guestTz)} · ${spanIn(picked, len, guestTz)}` : "";
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const zoneName = guestTz.replace(/_/g, " ").split("/").pop();
  const owner = data.ownerName;

  const book = async () => {
    if (!picked) return;
    setPhase("booking");
    setNotice(null);
    const r = await onBook({ startISO: picked, minutes: len, name: name.trim(), email: email.trim(), note: note.trim() });
    if (r.ok) return setPhase("booked");
    if (r.reason === "taken") {
      setTimes(r.times);
      setPicked(null);
      setNotice("That time just went. Pick another.");
      return setPhase(r.times.length ? "pick" : "gone");
    }
    if (r.reason === "gone") return setPhase("gone");
    setNotice("That didn't go through. Try again.");
    setPhase("details");
  };

  const them = data.forName?.trim().split(/\s+/)[0];
  const ask = owner ? `${lengthsLabel(durations)} with ${owner}` : lengthsLabel(durations);
  // A gone link says so as its statement — an unknown token carries no owner
  // or length, so the ask would read as a bare default ("30 min.").
  const hero =
    phase === "gone"
      ? "These times have gone"
      : phase === "booked" && picked
        ? `See you ${new Intl.DateTimeFormat("en-US", { timeZone: guestTz, weekday: "long" }).format(new Date(picked))}${them ? `, ${them}` : ""}`
        : them
          ? `${them}, ${ask.charAt(0).toLowerCase()}${ask.slice(1)}`
          : ask;

  return (
    <StatementPage
      hero={hero}
      aside={phase === "gone" ? null : <TimesNote image={data.ownerImage ?? null} owner={owner} message={data.message ?? ""} />}
      stage={phase === "gone" ? null : <TimesStage times={fitting} picked={picked} tz={guestTz} />}
      footer={<span>Times in {zoneName} · Nuvo</span>}
    >
      {phase === "gone" && (
        <p className="st-lead">{owner ? `Ask ${owner} for new ones.` : "Ask for new ones."}</p>
      )}

      {phase === "pick" && (
        <>
          <DoorTitle>Pick a time</DoorTitle>
          {notice && <p className="st-lead">{notice}</p>}
          {durations.length > 1 && (
            <Segmented
              label="Length"
              value={String(len)}
              onChange={(v) => {
                setLen(Number(v));
                setPicked(null);
              }}
              options={durations.map((d) => ({ value: String(d), label: lengthLabel(d) }))}
            />
          )}
          <div className="times-days">
            {days.map((ts) => (
              <section key={ts[0].startISO} className="times-daygroup">
                <h3 className="section-label">{dayLabel(ts[0].startISO, guestTz)}</h3>
                <div className="times-grid">
                  {ts.map((t) => (
                    <Button
                      key={t.startISO}
                      size="md"
                      className="tap"
                      active={picked === t.startISO}
                      aria-pressed={picked === t.startISO}
                      onClick={() => setPicked(t.startISO)}
                    >
                      <span className="mono">{clockIn(t.startISO, guestTz)}</span>
                    </Button>
                  ))}
                </div>
              </section>
            ))}
          </div>
          <div className="st-actions">
            <Button kind="primary" size="md" disabled={!picked} onClick={() => setPhase("details")}>
              {picked ? `Continue · ${when}` : "Continue"}
            </Button>
          </div>
        </>
      )}

      {(phase === "details" || phase === "booking") && picked && (
        <>
          <DoorTitle>{dayLabel(picked, guestTz)}</DoorTitle>
          <p className="st-lead">
            {spanIn(picked, len, guestTz)} · {lengthLabel(len)}
          </p>
          {notice && <p className="st-lead">{notice}</p>}
          <div className="st-actions">
            <FormField label="Your name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />}</FormField>
            <FormField label="Email">
              {(id) => <Input id={id} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" />}
            </FormField>
            <FormField label="Anything to know (optional)">
              {(id) => <Input id={id} value={note} onChange={(e) => setNote(e.target.value)} />}
            </FormField>
            <Button kind="primary" size="md" disabled={!name.trim() || !emailOk || phase === "booking"} onClick={() => void book()}>
              {phase === "booking" ? "Booking…" : "Book it"}
            </Button>
            <Button size="md" kind="ghost" disabled={phase === "booking"} onClick={() => setPhase("pick")}>
              Pick another time
            </Button>
          </div>
        </>
      )}

      {phase === "booked" && picked && (
        <>
          <DoorTitle>Booked</DoorTitle>
          <p className="st-lead">
            {when}. The invite is on its way to {email.trim()}.
          </p>
        </>
      )}
    </StatementPage>
  );
}

// What makes the page theirs (D-261): the owner's photo and their own line.
// Nothing renders when there's neither; a photo that fails to load falls back
// to the owner's initial rather than a broken image.
function TimesNote({ image, owner, message }: { image: string | null; owner: string; message: string }) {
  const [broken, setBroken] = useState(false);
  const text = message.trim();
  if (!text && (!image || broken)) return null;
  return (
    <figure className="times-note">
      {image && !broken ? (
        <img className="times-note-face" src={image} alt={owner} referrerPolicy="no-referrer" onError={() => setBroken(true)} />
      ) : (
        <span className="times-note-face times-note-initial" aria-hidden="true">
          {(owner || "·").charAt(0).toUpperCase()}
        </span>
      )}
      {text && <blockquote className="times-note-text">{text}</blockquote>}
    </figure>
  );
}

// The stage — only the offered times, drawn as open time (`--slot`) on the days
// they fall, so the guest sees the shape of the choice and nothing of the week
// behind it. Day columns are the offered days, at most five.
function TimesStage({ times, picked, tz }: { times: OfferedTime[]; picked: string | null; tz: string }) {
  const byDay = new Map<string, OfferedTime[]>();
  for (const t of times) {
    const k = dateKey(t.startISO, tz);
    byDay.set(k, [...(byDay.get(k) ?? []), t]);
  }
  const days = [...byDay.entries()].slice(0, 5);
  if (!days.length) return null;
  const hourOf = (iso: string) => {
    const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit", hour12: false }).formatToParts(new Date(iso));
    return (Number(p.find((x) => x.type === "hour")?.value) % 24) + Number(p.find((x) => x.type === "minute")?.value) / 60;
  };
  const hours = times.map((t) => hourOf(t.startISO));
  const lo = Math.floor(Math.min(...hours, 9));
  const hi = Math.ceil(Math.max(...hours.map((h) => h + 1), 17));
  let i = 0;
  return (
    <div className="ws">
      <div className="ws-days" style={{ gridTemplateColumns: `repeat(${days.length}, 1fr)` }}>
        {days.map(([k, ts]) => {
          const [w, , n] = dayLabel(ts[0].startISO, tz).replace(",", "").split(" ");
          return (
            <div key={k} className="ws-day">
              <span>{w}</span>
              <b>{n}</b>
            </div>
          );
        })}
      </div>
      <div className="ws-grid" style={{ gridTemplateColumns: `repeat(${days.length}, 1fr)` } as CSSProperties}>
        {days.map(([k, ts]) => (
          <div key={k} className="ws-col" style={{ backgroundSize: `100% calc(100% / ${hi - lo})` }}>
            {ts.map((t) => {
              const h = hourOf(t.startISO);
              const style = {
                top: `${((h - lo) / (hi - lo)) * 100}%`,
                height: `calc(${(1 / (hi - lo)) * 100}% - 3px)`,
                "--h": "var(--slot)",
                "--i": i++,
              } as CSSProperties;
              return <div key={t.startISO} className="ws-block times-stage-block" data-picked={picked === t.startISO || undefined} style={style} />;
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
