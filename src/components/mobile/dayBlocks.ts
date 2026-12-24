// Which block a drag is over on the day canvas (D-266). The canvas already holds
// each item it drew; this hands the drag that same item instead of a second read
// of the day keyed off ids in the DOM.

import type { TimedItem } from "./dayPlan";

const drawn = new WeakMap<Element, TimedItem>();

/** Ref for a drawn block. */
export const dayBlockRef = (item: TimedItem) => (el: Element | null) => {
  if (el) drawn.set(el, item);
};

export const dayBlockOf = (el: Element | null | undefined): TimedItem | null => (el && drawn.get(el)) || null;
