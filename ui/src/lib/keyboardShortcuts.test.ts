import { describe, expect, it } from "vitest";
import {
  isEditableTarget,
  resolveTabShortcutIndex,
} from "./keyboardShortcuts";

describe("keyboardShortcuts", () => {
  it("detects editable and interactive targets accurately", () => {
    const input = document.createElement("input");
    const textarea = document.createElement("textarea");
    const button = document.createElement("button");
    const div = document.createElement("div");

    expect(isEditableTarget(input)).toBe(true);
    expect(isEditableTarget(textarea)).toBe(true);
    expect(isEditableTarget(button)).toBe(true);
    expect(isEditableTarget(div)).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });

  it("resolves Ctrl/Cmd+1..9 tab shortcuts within bounds", () => {
    expect(
      resolveTabShortcutIndex(
        { key: "1", ctrlKey: true, metaKey: false, altKey: false, shiftKey: false },
        6
      )
    ).toBe(0);
    expect(
      resolveTabShortcutIndex(
        { key: "6", ctrlKey: false, metaKey: true, altKey: false, shiftKey: false },
        6
      )
    ).toBe(5);
    expect(
      resolveTabShortcutIndex(
        { key: "7", ctrlKey: true, metaKey: false, altKey: false, shiftKey: false },
        6
      )
    ).toBeNull();
    expect(
      resolveTabShortcutIndex(
        { key: "2", ctrlKey: true, metaKey: false, altKey: true, shiftKey: false },
        6
      )
    ).toBeNull();
    expect(
      resolveTabShortcutIndex(
        { key: "2", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false },
        6
      )
    ).toBeNull();
  });
});
