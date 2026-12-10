"use client";

import { useMotionMode } from "@/lib/motion/use-motion-mode";

export function SiteFooter() {
  const { reducedMotion, toggleReducedMotion, theme, toggleTheme } = useMotionMode();

  return (
    <footer className="no-print mt-auto border-t border-rule bg-sheet py-6">
      <div className="workpaper-container flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-[13px] text-graphite">
          <p className="font-medium text-ink">Proofroom doesn&apos;t store your files.</p>
          <p className="prose-measure">
            Checks numbers across uploaded documents only. Not a legal, tax, or accounting audit.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={reducedMotion}
            onClick={toggleReducedMotion}
            className="pr-pressable pr-hover-ink inline-flex min-h-[44px] items-center gap-2.5 rounded-[5px] border border-field bg-paper px-3.5 py-2 text-[14px] font-medium text-ink cursor-pointer"
          >
            <span
              aria-hidden="true"
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-field ${
                reducedMotion ? "bg-ink" : "bg-sheet"
              }`}
            >
              <span
                className={`pr-switch-thumb inline-block h-3.5 w-3.5 rounded-full ${
                  reducedMotion
                    ? "translate-x-[17px] bg-paper"
                    : "translate-x-[2px] bg-graphite"
                }`}
              />
            </span>
            <span>Reduce motion</span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={theme === "dark"}
            onClick={toggleTheme}
            className="pr-pressable pr-hover-ink inline-flex min-h-[44px] items-center gap-2.5 rounded-[5px] border border-field bg-paper px-3.5 py-2 text-[14px] font-medium text-ink cursor-pointer"
          >
            <span
              aria-hidden="true"
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-field ${
                theme === "dark" ? "bg-ink" : "bg-sheet"
              }`}
            >
              <span
                className={`pr-switch-thumb inline-block h-3.5 w-3.5 rounded-full ${
                  theme === "dark"
                    ? "translate-x-[17px] bg-paper"
                    : "translate-x-[2px] bg-graphite"
                }`}
              />
            </span>
            <span>Dark ledger</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
