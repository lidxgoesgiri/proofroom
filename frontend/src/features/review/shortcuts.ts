export type ReviewShortcut = "previous" | "next" | "decide";

type Keys = Pick<KeyboardEvent, "key" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey">;

/** Alt+←/→ move between conflicts (not inside a text field, where they jump words); Ctrl/⌘+Enter decides. */
export function reviewShortcut(e: Keys, inTextField: boolean): ReviewShortcut | null {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) return "decide";
  if (inTextField || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return null;
  return e.key === "ArrowLeft" ? "previous" : e.key === "ArrowRight" ? "next" : null;
}
