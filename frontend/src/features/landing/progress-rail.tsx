"use client";

import { PROGRESS_CHAPTERS, type ChapterId } from "@/features/landing/story";

/**
 * Right-margin progress rail on desktop: Read · Check · Decide.
 * Keyboard-accessible buttons (Enter / Space) jump directly to each chapter start.
 */
export function ProgressRail({
  activeChapter,
  progress,
  onJumpTo,
}: {
  activeChapter: ChapterId;
  progress: number;
  onJumpTo: (targetId: string) => void;
}) {
  return (
    <nav
      aria-label="Story progress"
      className="no-print fixed right-3 top-1/2 z-30 hidden -translate-y-1/2 min-[1380px]:block"
    >
      <div className="relative flex flex-col gap-1.5 rounded-[6px] border border-rule bg-paper/95 p-2 backdrop-blur-xs">
        {/* Progress track */}
        <div
          aria-hidden="true"
          className="absolute top-3 bottom-3 left-[15px] w-[2px] bg-rule"
        >
          <div
            className="w-full origin-top bg-ink"
            style={{
              height: "100%",
              transform: `scaleY(${Math.min(1, Math.max(0, progress))})`,
            }}
          />
        </div>

        {PROGRESS_CHAPTERS.map((chapter) => {
          const isActive = activeChapter === chapter.id;
          return (
            <button
              key={chapter.id}
              type="button"
              onClick={() => onJumpTo(chapter.targetId)}
              aria-current={isActive ? "step" : undefined}
              className={`pr-pressable relative flex min-h-[44px] items-center gap-2.5 rounded-[4px] py-1.5 pr-3 pl-2 text-left text-[13px] font-medium cursor-pointer ${
                isActive ? "text-ink font-semibold" : "text-graphite"
              }`}
            >
              <span
                aria-hidden="true"
                className={`relative z-10 h-2.5 w-2.5 shrink-0 rounded-full border-[1.5px] ${
                  isActive
                    ? "border-ink bg-ink"
                    : "border-field bg-paper"
                }`}
              />
              <span>{chapter.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
