export type ReviewShortcut = "previous" | "next" | "decide";

type Keys = Pick<KeyboardEvent, "key" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey">;

const TEXT_INPUTS = new Set(["text", "search", "email", "number", "password", "tel", "url"]);

/**
 * Whether the focused field needs Alt+←/→ itself: only text entry on macOS, where they jump words. Elsewhere
 * (radios, selects, text fields on Windows and Linux) the browser would go Back and the card's draft would be lost.
 */
export function altArrowsTaken(target: EventTarget | null, platform: string): boolean {
  const el = target instanceof HTMLElement ? target : null;
  const typing = Boolean(
    el &&
      (el.isContentEditable ||
        el.tagName === "TEXTAREA" ||
        (el instanceof HTMLInputElement && TEXT_INPUTS.has(el.type))),
  );
  return typing && /Mac|iPhone|iPad/.test(platform);
}

/** Alt+←/→ move between conflicts unless the field takes them; Ctrl/⌘+Enter decides. */
export function reviewShortcut(e: Keys, fieldTakesAltArrows: boolean): ReviewShortcut | null {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) return "decide";
  if (fieldTakesAltArrows || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return null;
  return e.key === "ArrowLeft" ? "previous" : e.key === "ArrowRight" ? "next" : null;
}
