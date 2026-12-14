import { describe, expect, it } from "vitest";
import { altArrowsTaken, reviewShortcut } from "@/features/review/shortcuts";

const key = (k: string, mods: Partial<Record<"altKey" | "ctrlKey" | "metaKey" | "shiftKey", boolean>> = {}) => ({
  key: k,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  ...mods,
});

describe("review keyboard shortcuts", () => {
  it("moves with Alt+arrows outside text fields and decides with Ctrl/Cmd+Enter anywhere", () => {
    expect(reviewShortcut(key("ArrowRight", { altKey: true }), false)).toBe("next");
    expect(reviewShortcut(key("ArrowLeft", { altKey: true }), false)).toBe("previous");
    expect(reviewShortcut(key("Enter", { ctrlKey: true }), true)).toBe("decide");
    expect(reviewShortcut(key("Enter", { metaKey: true }), false)).toBe("decide");
  });

  it("leaves typing alone", () => {
    expect(reviewShortcut(key("ArrowRight", { altKey: true }), true)).toBeNull(); // word jump in a text field
    expect(reviewShortcut(key("ArrowRight"), false)).toBeNull();
    expect(reviewShortcut(key("ArrowLeft", { altKey: true, shiftKey: true }), false)).toBeNull();
    expect(reviewShortcut(key("Enter"), true)).toBeNull();
  });
});

describe("who owns Alt+arrows", () => {
  const el = (html: string) => {
    document.body.innerHTML = html;
    return document.body.firstElementChild;
  };

  it("leaves them to a text field only on macOS, where they jump words; elsewhere they would mean browser Back", () => {
    expect(altArrowsTaken(el('<input type="text">'), "MacIntel")).toBe(true);
    expect(altArrowsTaken(el("<textarea></textarea>"), "MacIntel")).toBe(true);
    expect(altArrowsTaken(el('<input type="text">'), "Win32")).toBe(false);
    expect(altArrowsTaken(el('<input type="radio">'), "MacIntel")).toBe(false);
    expect(altArrowsTaken(el("<select></select>"), "MacIntel")).toBe(false);
    expect(altArrowsTaken(null, "MacIntel")).toBe(false);
  });
});
