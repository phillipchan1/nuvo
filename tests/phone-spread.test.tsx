// @vitest-environment jsdom
/**
 * A phone held open wears the phone shell, on two pages (D-265).
 *
 *  1. Which layout a screen gets — by room and by finger, never by device name.
 *  2. The CSS and the hook ask the SAME question. They drifted once already (a
 *     sideways phone mounted the phone shell in the desktop's styles).
 *  3. Folding is a layout change: the sheet you are typing in is the same element
 *     on both sides of it.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Sheet from "../src/components/mobile/Sheet";
import { PHONE_QUERY, SPREAD_QUERY } from "../src/hooks/useIsMobile";

type Screen = { w: number; h: number; coarse: boolean };

/** Enough of matchMedia for these two queries: `(feature: value)` terms joined by
 *  `and`, alternatives by a comma. */
function matches(query: string, s: Screen): boolean {
  return query.split(", ").some((alt) =>
    [...alt.matchAll(/\(([a-z-]+): ([a-z0-9]+)\)/g)].every(([, k, v]) => {
      const n = parseInt(v, 10);
      if (k === "min-width") return s.w >= n;
      if (k === "max-width") return s.w <= n;
      if (k === "min-height") return s.h >= n;
      if (k === "max-height") return s.h <= n;
      if (k === "orientation") return (v === "landscape") === s.w > s.h;
      if (k === "pointer") return (v === "coarse") === s.coarse;
      throw new Error(`unknown media feature ${k}`);
    }),
  );
}
const layout = (w: number, h: number, coarse = true) => {
  const s = { w, h, coarse };
  return !matches(PHONE_QUERY, s) ? "desktop" : matches(SPREAD_QUERY, s) ? "spread" : "phone";
};

describe("which layout a screen gets", () => {
  it.each([
    ["iPhone", 393, 852, "phone"],
    ["iPhone, sideways", 852, 393, "phone"],
    ["the largest iPhone, sideways", 956, 440, "phone"],
    ["Duo, closed", 466, 678, "phone"],
    ["Duo, open", 951, 669, "spread"],
    ["Duo, open, the smaller published size", 890, 626, "spread"],
    ["Duo, open and turned upright", 669, 951, "spread"],
    ["Duo, upright, the smaller published size", 626, 890, "spread"],
    ["iPad mini, portrait", 744, 1133, "phone"],
    ["Duo, half of a split screen", 475, 669, "phone"],
    ["iPad mini, landscape", 1133, 744, "desktop"],
    ['iPad 11", landscape', 1180, 820, "desktop"],
    ['iPad 11", portrait', 820, 1180, "desktop"],
  ])("%s", (_name, w, h, want) => expect(layout(w, h)).toBe(want));

  it("leaves a squat desktop window alone — it has a mouse", () => {
    expect(layout(951, 669, false)).toBe("desktop");
  });
});

describe("the CSS asks the same question", () => {
  const root = join(__dirname, "../src");
  const css = (readdirSync(root, { recursive: true }) as string[])
    .filter((f) => f.endsWith(".css"))
    .map((f) => [f, readFileSync(join(root, f), "utf8")] as const);

  it("every phone block opens on PHONE_QUERY", () => {
    const off = css.flatMap(([f, s]) =>
      [...s.matchAll(/@media ([^{]*max-width: 767px[^{]*?) \{/g)].filter((m) => m[1] !== PHONE_QUERY).map((m) => `${f}: ${m[1]}`),
    );
    expect(off).toEqual([]);
  });

  it("no desktop block claims every screen past 768", () => {
    const off = css.flatMap(([f, s]) => (/@media \(min-width: 768px\) \{/.test(s) ? [f] : []));
    expect(off).toEqual([]);
  });

  it("the spread's block opens on SPREAD_QUERY's terms", () => {
    const phone = css.find(([f]) => f.endsWith("phone.css"))![1];
    const block = phone.match(/@media ([^{]*min-height: 501px[^{]*?) \{/)![1];
    const terms = (q: string) => q.split(", ").map((alt) => alt.split(" and ").sort());
    expect(terms(block)).toEqual(terms(SPREAD_QUERY));
  });
});

describe("a sheet across the fold", () => {
  let open = false;
  let listeners: Set<() => void>;
  const fold = (next: boolean) =>
    act(() => {
      open = next;
      listeners.forEach((l) => l());
    });

  beforeEach(() => {
    open = false;
    listeners = new Set();
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({
      get matches() {
        return q === SPREAD_QUERY ? open : q === PHONE_QUERY;
      },
      media: q,
      addEventListener: (_: string, l: () => void) => listeners.add(l),
      removeEventListener: (_: string, l: () => void) => listeners.delete(l),
    }));
  });
  afterEach(cleanup);

  const sheet = (docked: boolean, onBlur = () => {}) =>
    render(
      <>
        <button>beside</button>
        <Sheet docked={docked} title="Task" onClose={() => {}}>
          <input aria-label="name" onBlur={onBlur} />
        </Sheet>
      </>,
    );
  const locked = () => document.body.classList.contains("sheet-open");

  it("keeps the element, and what is typed in it, through opening and closing", () => {
    sheet(true);
    const field = screen.getByLabelText("name") as HTMLInputElement;
    fireEvent.change(field, { target: { value: "half a thought" } });
    fold(true);
    expect(screen.getByLabelText("name")).toBe(field);
    fold(false);
    expect(screen.getByLabelText("name")).toBe(field);
    expect(field.value).toBe("half a thought");
  });

  it("a record is modal folded, and beside a live page open", () => {
    sheet(true);
    const dialog = screen.getByRole("dialog");
    expect([dialog.getAttribute("aria-modal"), locked()]).toEqual(["true", true]);
    fold(true);
    expect([dialog.getAttribute("aria-modal"), locked()]).toEqual(["false", false]);
    fold(false);
    expect([dialog.getAttribute("aria-modal"), locked()]).toEqual(["true", true]);
  });

  it("anything else stays modal either way", () => {
    sheet(false);
    fold(true);
    expect([screen.getByRole("dialog").getAttribute("aria-modal"), locked()]).toEqual(["true", true]);
  });

  it("commits the field when you touch the page beside it", () => {
    const saved = vi.fn();
    sheet(true, saved);
    fold(true);
    screen.getByLabelText("name").focus();
    fireEvent.pointerDown(screen.getByText("beside"));
    expect(saved).toHaveBeenCalledTimes(1);
  });
});
