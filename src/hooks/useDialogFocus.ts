import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// A composer, not the ✕ and not an inspect title. Sheet's title row puts
// Close first in DOM; focusing ✕ eats the gesture and iOS then refuses a
// later input.focus() (lock-screen widget → capture). Inspect sheets also
// have a title field, and landing there raises the keyboard over the
// thing you opened to *read*. Only a field marked by useRaiseKeyboard
// is the initial landing. Tab order is unchanged.
const INITIAL_FIELD = "[data-raise-keyboard]";

/**
 * Dialog focus management for Sheet and Modal: move focus into the panel on
 * open (unless something inside already took it — e.g. an autofocused input),
 * keep Tab cycling inside, and hand focus back to the trigger on close.
 * Pair with role="dialog" aria-modal="true" on the panel.
 *
 * `modal` false: the panel still takes focus and hands it back, but Tab may
 * leave it — the page beside it is live (a record docked on an open phone).
 */
export function useDialogFocus(panelRef: RefObject<HTMLElement | null>, modal = true) {
  const trap = useRef(modal);
  trap.current = modal;
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    if (!panel.contains(document.activeElement)) {
      const field = panel.querySelector<HTMLElement>(INITIAL_FIELD);
      (field ?? panel).focus();
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !trap.current) return;
      const nodes = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (n) => n.offsetParent !== null || n === document.activeElement,
      );
      if (nodes.length === 0) {
        e.preventDefault();
        panel.focus();
        return;
      }
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !panel.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      // The trigger may be gone (tab switched, row removed) — focus() on a
      // detached node is a no-op, which is fine.
      trigger?.focus?.();
    };
  }, [panelRef]);
}
