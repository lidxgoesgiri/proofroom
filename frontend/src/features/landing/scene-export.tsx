"use client";

import { useRef, useState } from "react";
import { loadLandingGsap, useGSAP } from "@/lib/motion/gsap";
import { MOTION } from "@/lib/motion/tokens";
import { useMotionMode } from "@/lib/motion/use-motion-mode";
import {
  ExportGateLock,
  FounderTickMark,
  SourceBadge,
  TickmarkLegend,
} from "@/components/tickmarks";
import { EXPORT_PREVIEW_ROWS, STORY_SCENES } from "@/features/landing/story";

const scene = STORY_SCENES.export;

export function SceneExport() {
  const sectionRef = useRef<HTMLElement>(null);
  const { reducedMotion, motionRevision } = useMotionMode();
  const [unlocked, setUnlocked] = useState(true);

  useGSAP(
    () => {
      if (reducedMotion) {
        setUnlocked(true);
        return;
      }

      let cancelled = false;
      let mm: gsap.MatchMedia | null = null;

      void (async () => {
        const { gsap, ScrollTrigger } = await loadLandingGsap();
        if (cancelled || !sectionRef.current) return;

        const root = sectionRef.current;
        const countOne = root.querySelector<HTMLElement>("[data-count-one]");
        const countZero = root.querySelector<HTMLElement>("[data-count-zero]");
        const factSheet = root.querySelector<HTMLElement>("[data-export-sheet]");
        const legendBox = root.querySelector<HTMLElement>("[data-export-legend]");

        mm = gsap.matchMedia();

        // Desktop: 80vh pin & scrub
        mm.add(MOTION.scroll.desktopMedia, () => {
          setUnlocked(false);

          if (countZero) gsap.set(countZero, { yPercent: 100, opacity: 0 });
          if (factSheet) gsap.set(factSheet, { opacity: 0.25, y: 24, scale: MOTION.shift.scaleFrom });
          if (legendBox) gsap.set(legendBox, { opacity: 0.25, y: 16 });

          const tl = gsap.timeline({
            defaults: { ease: MOTION.ease.scrub },
            scrollTrigger: {
              trigger: root,
              start: "top top",
              end: () => `+=${Math.round(window.innerHeight * scene.vhFactor)}`,
              pin: true,
              scrub: MOTION.scroll.scrub,
              anticipatePin: MOTION.scroll.anticipatePin,
              invalidateOnRefresh: true,
              onUpdate: (self) => {
                setUnlocked(self.progress >= 0.38);
              },
              onEnter: () => gsap.set([factSheet, legendBox], { willChange: "transform" }),
              onLeave: () => gsap.set([factSheet, legendBox], { willChange: "auto" }),
              onEnterBack: () => gsap.set([factSheet, legendBox], { willChange: "transform" }),
              onLeaveBack: () => gsap.set([factSheet, legendBox], { willChange: "auto" }),
            },
          });

          // Counter 1 -> 0 vertical slide
          if (countOne && countZero) {
            tl.to(countOne, { yPercent: -100, opacity: 0, duration: 0.3 }, 0.14).to(
              countZero,
              { yPercent: 0, opacity: 1, duration: 0.3 },
              0.2,
            );
          }

          // Fact sheet + legend rise once gate unlocks
          if (factSheet) {
            tl.to(factSheet, { opacity: 1, y: 0, scale: 1, duration: 0.42 }, 0.4);
          }
          if (legendBox) {
            tl.to(legendBox, { opacity: 1, y: 0, duration: 0.38 }, 0.46);
          }
        });

        // Mobile: no pin, unlocked state shown on enter
        mm.add(MOTION.scroll.mobileMedia, () => {
          setUnlocked(true);
          if (factSheet) {
            gsap.from(factSheet, {
              opacity: 0,
              y: MOTION.shift.screen,
              duration: MOTION.dur.panel,
              ease: MOTION.ease.gsapOut,
              scrollTrigger: {
                trigger: root,
                start: "top 80%",
                toggleActions: "play none none reverse",
              },
            });
          }
        });

        ScrollTrigger.sort();
        ScrollTrigger.refresh();
      })();

      return () => {
        cancelled = true;
        mm?.revert();
      };
    },
    { scope: sectionRef, dependencies: [reducedMotion, motionRevision], revertOnUpdate: true },
  );

  const isGateOpen = reducedMotion || unlocked;

  return (
    <section
      id={scene.id}
      ref={sectionRef}
      data-scene="export"
      aria-labelledby="heading-export"
      className="flex min-h-[100dvh] items-center border-b border-rule bg-sheet py-12 md:py-16"
    >
      <div className="workpaper-container">
        <div className="workpaper-grid items-start">
          <div className="workpaper-main space-y-6">
            <div className="space-y-2">
              <p className="text-[13px] font-medium text-graphite">
                Step 5 of 5 · {scene.label}
              </p>
              <h2
                id="heading-export"
                className="font-display text-[31px] font-bold text-ink sm:text-[39px]"
              >
                {scene.headline}
              </h2>
            </div>

            {/* Export Gate Status Bar */}
            <div
              className={`flex flex-wrap items-center justify-between gap-4 rounded-[6px] border p-4 ${
                isGateOpen
                  ? "border-tick bg-tick-tint"
                  : "border-field bg-paper"
              }`}
            >
              <div className="flex items-center gap-3">
                <ExportGateLock unlocked={isGateOpen} size={26} />
                <div className="flex items-baseline gap-2 text-[16px] font-semibold text-ink">
                  <span className="relative inline-block h-[24px] w-[14px] overflow-hidden align-bottom tabular-nums">
                    {!reducedMotion ? (
                      <span
                        data-count-one
                        className="absolute inset-x-0 top-0 text-redline"
                        aria-hidden={isGateOpen}
                      >
                        1
                      </span>
                    ) : null}
                    <span
                      data-count-zero
                      className={
                        reducedMotion
                          ? "text-tick"
                          : "absolute inset-x-0 top-0 text-tick"
                      }
                    >
                      0
                    </span>
                  </span>
                  <span>
                    {isGateOpen
                      ? "critical conflicts left — ready to export"
                      : "critical conflict left"}
                  </span>
                </div>
              </div>

              <span
                className={`inline-flex min-h-[38px] items-center rounded-[5px] px-4 text-[14px] font-semibold ${
                  isGateOpen
                    ? "bg-tick text-paper"
                    : "border border-field bg-sheet text-graphite"
                }`}
              >
                {isGateOpen ? "Export unlocked" : "Export locked"}
              </span>
            </div>

            {/* Tie-out Fact Sheet Preview */}
            <div data-export-sheet className="workpaper-sheet overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule bg-sheet-raised px-5 py-3">
                <span className="text-[14px] font-semibold text-ink">
                  Fact sheet · Brindille SAS
                </span>
                <span className="text-[13px] text-graphite">
                  Markdown · CSV fix list · JSON decision log · Print PDF
                </span>
              </div>
              <div className="overflow-x-auto px-5 py-3">
                <table className="w-full border-collapse text-left text-[14px]">
                  <thead>
                    <tr className="border-b border-rule text-[13px] font-medium text-graphite">
                      <th className="py-2 pr-3">Fact</th>
                      <th className="py-2 pr-3 text-right">Value</th>
                      <th className="py-2 pr-3">Source</th>
                      <th className="py-2">Evidence &amp; status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule">
                    {EXPORT_PREVIEW_ROWS.map((row) => (
                      <tr key={row.fact}>
                        <td className="py-2.5 pr-3 font-medium text-ink">
                          {row.fact}
                          <span className="ml-1.5 text-[12px] font-normal text-graphite">
                            {row.period}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-semibold tabular-nums text-ink">
                          {row.value}
                        </td>
                        <td className="py-2.5 pr-3">
                          <SourceBadge code={row.sourceCode} />
                        </td>
                        <td className="py-2.5">
                          <span className="inline-flex items-center gap-1.5 text-[13px] text-graphite">
                            {row.decided ? <FounderTickMark size={16} /> : null}
                            <span className={row.decided ? "text-ink" : undefined}>
                              {row.evidence}
                            </span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="workpaper-margin space-y-5 md:pt-10">
            <p className="prose-measure text-[15px] leading-[1.55] text-graphite">
              {scene.marginNote}
            </p>
            <div data-export-legend>
              <TickmarkLegend compact />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
