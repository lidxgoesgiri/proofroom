"use client";

import { useEffect, useRef } from "react";
import { loadLandingGsap } from "@/lib/motion/landing-gsap";
import { useMotionMode } from "@/lib/motion/use-motion-mode";

/**
 * Hairline 2px scroll-scrubbed progress bar tucked beneath the sticky navbar on `/`.
 * Pure GPU transform (`scaleX`), disabled cleanly under reduced motion.
 */
export function ScrollProgressBar() {
  const { reducedMotion } = useMotionMode();
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reducedMotion || !barRef.current) return;

    let cancelled = false;
    let cleanup: (() => void) | undefined;

    void (async () => {
      const { gsap } = await loadLandingGsap();
      if (cancelled || !barRef.current) return;

      const ctx = gsap.context(() => {
        gsap.fromTo(
          barRef.current,
          { scaleX: 0 },
          {
            scaleX: 1,
            ease: "none",
            scrollTrigger: {
              trigger: document.documentElement,
              start: "top top",
              end: "bottom bottom",
              scrub: 0.25,
            },
          },
        );
      });

      cleanup = () => ctx.revert();
    })();

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [reducedMotion]);

  if (reducedMotion) return null;

  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-x-0 top-[var(--header-height)] z-40 h-[2px] bg-transparent"
    >
      <div
        ref={barRef}
        data-testid="scroll-progress-bar"
        className="h-full w-full origin-left bg-tick/85 will-change-transform"
        style={{ transform: "scaleX(0)" }}
      />
    </div>
  );
}
