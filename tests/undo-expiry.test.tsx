// @vitest-environment jsdom
/**
 * D-267. The undo stack outlives the day in an app that stays open. On
 * 2026-12-30 an undo reversed a five-day-old Inbox move, gave ten tasks a past
 * date back, and rollover carried them into Today.
 */
import { act, fireEvent, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => Object.assign(vi.fn(), { dismiss: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const { UndoProvider, useUndoStack } = await import("../src/hooks/useUndoStack");
const { UNDO_TTL_MS } = await import("../src/lib/undoTiers");

const NOON = new Date(2026, 11, 25, 12, 0);
const undo = vi.fn();
const redo = vi.fn();
const cmdZ = (shiftKey = false) => act(() => void fireEvent.keyDown(window, { key: "z", metaKey: true, shiftKey }));
/** Let the undo's promise settle, so the stack accepts new acts again. */
const settle = () => act(async () => {});

function stack() {
  const { result } = renderHook(() => useUndoStack(), { wrapper: UndoProvider });
  const record = () => act(() => result.current.recordUndo({ label: "Returned", tier: "toast", undo, redo }));
  return { result, record };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOON);
  vi.clearAllMocks();
});
afterEach(() => vi.useRealTimers());

describe("an undo expires", () => {
  it("still takes back a recent act", () => {
    const { record } = stack();
    record();
    vi.setSystemTime(NOON.getTime() + UNDO_TTL_MS - 1000);
    cmdZ();
    expect(undo).toHaveBeenCalledTimes(1);
  });

  it("⌘Z five days later changes nothing, and says why", () => {
    const { result, record } = stack();
    record();
    record();
    vi.setSystemTime(new Date(2026, 11, 30, 19, 43));
    expect(result.current.canUndo()).toBe(false);
    cmdZ();
    cmdZ();
    expect(undo).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith("Too old to undo", expect.anything());
  });

  it("a toast still on screen after the window was hidden is held to the same rule", () => {
    const { record } = stack();
    record();
    const { action } = toast.mock.calls[0][1] as { action: { onClick: () => void } };
    vi.setSystemTime(NOON.getTime() + UNDO_TTL_MS + 1);
    act(() => action.onClick());
    expect(undo).not.toHaveBeenCalled();
  });

  it("midnight ends it, however recent: the snapshot holds yesterday's date", () => {
    vi.setSystemTime(new Date(2026, 11, 25, 23, 58));
    const { record } = stack();
    record();
    vi.setSystemTime(new Date(2026, 11, 26, 0, 1));
    cmdZ();
    expect(undo).not.toHaveBeenCalled();
  });

  it("redo runs on its own clock, then expires too", async () => {
    const { record } = stack();
    record();
    vi.setSystemTime(NOON.getTime() + UNDO_TTL_MS - 1000);
    cmdZ();
    await settle();
    vi.setSystemTime(NOON.getTime() + UNDO_TTL_MS + 60_000);
    cmdZ(true);
    await settle();
    expect(redo).toHaveBeenCalledTimes(1);
    cmdZ();
    await settle();
    expect(undo).toHaveBeenCalledTimes(2);
    vi.setSystemTime(NOON.getTime() + 3 * UNDO_TTL_MS);
    cmdZ(true);
    expect(redo).toHaveBeenCalledTimes(1);
  });
});
