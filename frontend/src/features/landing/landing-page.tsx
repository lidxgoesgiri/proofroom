"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { loadLandingGsap, useGSAP } from "@/lib/motion/gsap";
import { LandingLenisProvider, useLandingScroll } from "@/lib/motion/lenis";
import { useMotionMode } from "@/lib/motion/use-motion-mode";
import { ApiProblemError, runDemoDataRoom } from "@/lib/api/client";
import type { RunResult } from "@/lib/api/types";
import { saveRun } from "@/lib/store/run-store";
import { Button } from "@/components/ui/button";
import { HeroScene } from "@/features/landing/hero-scene";
import { SceneDataRoom } from "@/features/landing/scene-data-room";
import { SceneRead } from "@/features/landing/scene-read";
import { SceneCheck } from "@/features/landing/scene-check";
import { SceneDecide } from "@/features/landing/scene-decide";
import { SceneExport } from "@/features/landing/scene-export";
import { ProgressRail } from "@/features/landing/progress-rail";
import { StartPanel } from "@/features/landing/start-panel";
import type { ChapterId } from "@/features/landing/story";

function LandingStoryShell() {
  const router = useRouter();
  const { scrollTo } = useLandingScroll();
  const { reducedMotion, motionRevision } = useMotionMode();

  const storyContainerRef = useRef<HTMLDivElement>(null);
  const startHeadingRef = useRef<HTMLHeadingElement>(null);

  const [activeChapter, setActiveChapter] = useState<ChapterId>("read");
  const [storyProgress, setStoryProgress] = useState(0);
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);

  // Track overall progress & active chapter for ProgressRail + refresh after fonts load
  useGSAP(
    () => {
      if (typeof window === "undefined") return;
      let cancelled = false;
      const triggers: Array<{ kill: () => void }> = [];

      void (async () => {
        const { ScrollTrigger } = await loadLandingGsap();
        if (cancelled || !storyContainerRef.current) return;

        await document.fonts.ready;
        if (cancelled || !storyContainerRef.current) return;

        const storySt = ScrollTrigger.create({
          trigger: storyContainerRef.current,
          start: "top top",
          end: "bottom bottom",
          onUpdate: (self) => setStoryProgress(self.progress),
        });
        triggers.push(storySt);

        const chapters: Array<{ selector: string; chapter: ChapterId }> = [
          { selector: "#scene-data-room", chapter: "read" },
          { selector: "#scene-ai-reads", chapter: "read" },
          { selector: "#scene-code-checks", chapter: "check" },
          { selector: "#scene-you-decide", chapter: "decide" },
          { selector: "#scene-export", chapter: "decide" },
        ];

        chapters.forEach(({ selector, chapter }) => {
          const el = document.querySelector(selector);
          if (!el) return;
          triggers.push(
            ScrollTrigger.create({
              trigger: el,
              start: "top center",
              end: "bottom center",
              onEnter: () => setActiveChapter(chapter),
              onEnterBack: () => setActiveChapter(chapter),
            }),
          );
        });

        ScrollTrigger.sort();
        ScrollTrigger.refresh();
      })();

      return () => {
        cancelled = true;
        triggers.forEach((t) => t.kill());
      };
    },
    { scope: storyContainerRef, dependencies: [reducedMotion, motionRevision] },
  );

  // Ensure ScrollTrigger recalculates once fonts finish loading on initial mount
  useEffect(() => {
    let mounted = true;
    void document.fonts.ready.then(async () => {
      if (!mounted) return;
      const { ScrollTrigger } = await loadLandingGsap();
      ScrollTrigger.refresh();
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleRunComplete = useCallback(
    (run: RunResult) => {
      saveRun(run);
      router.push("/review");
    },
    [router],
  );

  const handleTryDemo = useCallback(async () => {
    setDemoError(null);
    setDemoLoading(true);
    try {
      const run = await runDemoDataRoom();
      saveRun(run);
      router.push("/review");
    } catch (err) {
      const msg =
        err instanceof ApiProblemError
          ? err.problem.detail
          : "Could not reach the Proofroom API. Start the backend server and try again.";
      setDemoError(msg);
      scrollTo("#start");
    } finally {
      setDemoLoading(false);
    }
  }, [router, scrollTo]);

  const handleJumpToScene = useCallback(
    async (targetId: string) => {
      const targetEl = document.getElementById(targetId);
      if (!targetEl) return;

      if (!reducedMotion && window.innerWidth >= 768) {
        const { ScrollTrigger } = await loadLandingGsap();
        const match = ScrollTrigger.getAll().find((st) => st.trigger === targetEl);
        if (match) {
          scrollTo(match.start);
          return;
        }
      }
      scrollTo(targetEl);
    },
    [reducedMotion, scrollTo],
  );

  const handleSkipToDemo = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      e.preventDefault();
      scrollTo("#start");
      window.setTimeout(() => {
        startHeadingRef.current?.focus();
      }, 60);
    },
    [scrollTo],
  );

  return (
    <div className="relative flex flex-1 flex-col bg-sheet text-ink">
      {/* First focusable element on the page (UI-05) */}
      <a href="#start" onClick={handleSkipToDemo} className="skip-link">
        Skip to the demo
      </a>

      {/* Sticky header with persistent Try the demo button across all scroll positions (UI-02) */}
      <header className="no-print sticky top-0 z-40 border-b border-rule bg-sheet/95 backdrop-blur-xs">
        <div className="workpaper-container flex min-h-[var(--header-height)] items-center justify-between gap-4 py-2">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2 font-display text-[22px] font-bold tracking-tight text-ink no-underline"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-6 w-6 items-center justify-center rounded-full border-[1.75px] border-ink bg-paper text-[12px] font-bold"
            >
              P
            </span>
            <span translate="no">Proofroom</span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            <a
              href="#start"
              onClick={handleSkipToDemo}
              className="hidden min-h-[44px] items-center px-3 text-[14px] font-medium text-graphite hover:text-ink sm:inline-flex"
            >
              Upload files
            </a>
            <Button
              variant="primary"
              size="sm"
              onClick={handleTryDemo}
              disabled={demoLoading}
              data-testid="header-try-demo"
            >
              {demoLoading ? "Loading demo…" : "Try the demo"}
            </Button>
          </div>
        </div>
      </header>

      {demoError ? (
        <div role="alert" className="border-b border-redline bg-redline-tint py-3">
          <div className="workpaper-container flex flex-wrap items-center justify-between gap-2 text-[14px] text-ink">
            <p>
              <strong className="text-redline">Demo unavailable:</strong> {demoError}
            </p>
            <button
              type="button"
              onClick={() => setDemoError(null)}
              className="text-[13px] font-medium text-ink underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      <main id="main-content" className="flex-1">
        {/* Scene 0: Unpinned Hero */}
        <HeroScene
          onTryDemo={handleTryDemo}
          onJumpToUpload={() => scrollTo("#start")}
          demoLoading={demoLoading}
        />

        {/* Scenes 1–5: 640vh pinned/scrubbed story on desktop, stacked on mobile & reduced motion */}
        <div ref={storyContainerRef} className="relative">
          <ProgressRail
            activeChapter={activeChapter}
            progress={storyProgress}
            onJumpTo={handleJumpToScene}
          />
          <SceneDataRoom />
          <SceneRead />
          <SceneCheck />
          <SceneDecide />
          <SceneExport />
        </div>

        {/* Scene 6: Unpinned Start panel */}
        <StartPanel
          onRunComplete={handleRunComplete}
          onTryDemo={handleTryDemo}
          demoLoading={demoLoading}
          headingRef={startHeadingRef}
        />
      </main>
    </div>
  );
}

export function LandingPage() {
  return (
    <LandingLenisProvider>
      <LandingStoryShell />
    </LandingLenisProvider>
  );
}
