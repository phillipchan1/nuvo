// The right-hand page of a phone held open (D-265): a day.
//
// Not a second calendar. It is the Calendar's own surface, held on the Day lens,
// so the list on the left is read against real time on the right — the planner
// grammar the desktop draws (pool left, time right), at two pages. Beside the
// Month or the Agenda it is the day you selected there, and paging it moves that
// selection, so the two pages can never name different days.
//
// `initialMode` keeps it from writing the Calendar tab's remembered lens, and the
// week crown stays off: the places on the left already carry the week.

import { useEffect, useState } from "react";
import { isSameDay } from "date-fns";
import { CalendarTitle, FactLine } from "./ShellChrome";
import type { CalHero } from "./CalendarChrome";
import MobileCalendar from "./MobileCalendar";

type Props = Pick<
  React.ComponentProps<typeof MobileCalendar>,
  "now" | "onTapEvent" | "onTapTask" | "onToggleTask" | "onTapEmpty" | "draft" | "defaultDurationMins"
> & {
  /** The facing calendar's hero, when it is one — its day is ours. */
  beside?: CalHero | null;
};

export default function SpreadDay({ beside = null, ...props }: Props) {
  const [hero, setHero] = useState<CalHero | null>(null);

  // Paged here → carry the selection over there. Keyed on OUR day alone: a pick
  // over there arrives through `follow` and must not be answered with our old day.
  const day = hero?.date?.getTime();
  useEffect(() => {
    if (day == null || !beside?.date) return;
    const d = new Date(day);
    if (!isSameDay(d, beside.date)) beside.onJump(d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);

  return (
    <aside className="ph-facing pt-safe" aria-label="Your day">
      <div className="mobile-scroll relative min-h-0 flex-1 overflow-y-auto">
        <MobileCalendar
          {...props}
          initialMode="day"
          follow={beside?.date ?? null}
          onHero={setHero}
          lead={
            <div className="ph-facing-lead">
              {hero && <CalendarTitle hero={hero} />}
              <FactLine text={hero?.fact} accent={hero?.factAccent} />
            </div>
          }
        />
      </div>
    </aside>
  );
}
