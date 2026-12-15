/**
 * Index a WAI-ARIA tablist or radio group moves to for a key, or null for any other key.
 * Arrows wrap at both ends; Home and End jump to the first and last item.
 */
export function nextTabIndex(key: string, index: number, count: number): number | null {
  if (key === "ArrowRight" || key === "ArrowDown") return (index + 1) % count;
  if (key === "ArrowLeft" || key === "ArrowUp") return (index - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}
