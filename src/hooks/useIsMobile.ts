import { useEffect, useState } from "react";

// The breakpoint below which the app switches from the desktop spine/rail/calendar
// layout to the single-column mobile shell. 768px keeps tablets in portrait on
// mobile (where the dense desktop layout is unusable) but lets landscape iPads
// and laptops keep the full experience.
export const MOBILE_BREAKPOINT = 768;

// Width alone misses two things you hold in a hand and touch: a phone sideways
// (844×390) and a folding phone held open (iPhone Duo, ~951×669). Both are wide
// enough for the desktop shell and far too short for it — opened, a Duo gave the
// desktop's rail 240px, project names one letter, and a day 84px. So a landscape
// TOUCH viewport smaller than the smallest iPad (1024 wide or 744 tall, which
// keep the desktop shell, D-218) is a phone too. A squat desktop window has a
// fine pointer and is untouched.
const HELD = "(max-width: 1023px) and (max-height: 743px) and (orientation: landscape) and (pointer: coarse)";

/** Phone-sized. The same list opens every phone block in the CSS —
 *  `tests/phone-spread.test.tsx` fails when one of them says something else. */
export const PHONE_QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px), (${HELD})`;

// Turned upright (669×951) the fold runs across, so the pages stack. Narrower than
// the smallest iPad upright (744), wider and squarer than any folded phone.
const UPRIGHT =
  "(min-width: 600px) and (max-width: 743px) and (min-height: 700px) and (max-height: 1023px) and (orientation: portrait) and (pointer: coarse)";

/** A phone held open: room for two pages, side by side or stacked (D-265, D-266).
 *  Never a sideways iPhone — at ~400px tall a second page is a letterbox. */
export const SPREAD_QUERY = `(min-width: ${MOBILE_BREAKPOINT}px) and (min-height: 501px) and ${HELD}, ${UPRIGHT}`;

function read(query: string): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  // The native iOS app decides by viewport like every other surface (D-218).
  // It used to force MobileShell, which put an 11" iPad — 1180×820, a desktop's
  // worth of room — on the phone layout. An iPad in Split View narrower than
  // 768 gets the phone shell too.
  return window.matchMedia(query).matches;
}

function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => read(query));

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia(query);
    const onChange = () => setOn(read(query));
    onChange();
    // Safari < 14 only supports addListener
    if (mq.addEventListener) mq.addEventListener("change", onChange);
    else mq.addListener(onChange);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener("change", onChange);
      else mq.removeListener(onChange);
    };
  }, [query]);

  return on;
}

/** True when the viewport is phone-sized. Reacts to rotation / resize / folding. */
export function useIsMobile(): boolean {
  return useMedia(PHONE_QUERY);
}

/** True when the phone shell has two pages to draw on (an open folding phone).
 *  Implies `useIsMobile()`. It changes LAYOUT only: nothing may mount or unmount
 *  a sheet on it, or folding the phone would throw away what you were typing. */
export function useSpread(): boolean {
  return useMedia(SPREAD_QUERY);
}
