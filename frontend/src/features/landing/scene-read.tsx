"use client";

import { useRef } from "react";
import { loadLandingGsap, useGSAP } from "@/lib/motion/gsap";
import { MOTION } from "@/lib/motion/tokens";
import { useMotionMode } from "@/lib/motion/use-motion-mode";
import { QuoteVerifiedMark, SourceBadge } from "@/components/tickmarks";
import { STORY_SCENES } from "@/features/landing/story";

const scene = STORY_SCENES.aiReads;

const EXTRACTED_CHIPS = [
  {
    id: "chip-mrr",
    fact: "MRR",
    valueText: "€42k MRR",
    period: "2026-10",
    location: "Slide 3",
  },
  {
    id: "chip-arr",
    fact: "ARR",
    valueText: "€380k ARR",
    period: "2026-10",
    location: "Slide 3",
  },
  {
    id: "chip-runway",
    fact: "Runway",
    valueText: "Runway: 14 months",
    period: "2026-10",
    location: "Slide 6",
  },
];

export function SceneRead() {
  const sectionRef = useRef<HTMLElement>(null);
  const { reducedMotion, motionRevision } = useMotionMode();

  useGSAP(
    () => {
      if (reducedMotion) return;

      let cancelled = false;
      let mm: gsap.MatchMedia | null = null;

      void (async () => {
        const { gsap, ScrollTrigger } = await loadLandingGsap();
        if (cancelled || !sectionRef.current) return;

        const root = sectionRef.current;
        const scanLine = root.querySelector<HTMLElement>("[data-scan-line]");
        const highlights = gsap.utils.toArray<HTMLElement>("[data-highlight-fill]", root);
        const chips = gsap.utils.toArray<HTMLElement>("[data-fact-chip]", root);
        const checks = gsap.utils.toArray<SVGPathElement>("[data-quote-check] path", root);

        mm = gsap.matchMedia();

        // Desktop: 160vh pin & scrub
        mm.add(MOTION.scroll.desktopMedia, () => {
          checks.forEach((p) => {
            const len = p.getTotalLength();
            gsap.set(p, { strokeDasharray: len, strokeDashoffset: len });
          });

          gsap.set(highlights, { clipPath: "inset(0 100% 0 0)" });
          gsap.set(chips, { opacity: 0, y: 18, scale: MOTION.shift.scaleFrom });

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
              onEnter: () => gsap.set([scanLine, ...chips], { willChange: "transform" }),
              onLeave: () => gsap.set([scanLine, ...chips], { willChange: "auto" }),
              onEnterBack: () => gsap.set([scanLine, ...chips], { willChange: "transform" }),
              onLeaveBack: () => gsap.set([scanLine, ...chips], { willChange: "auto" }),
            },
          });

          if (scanLine) {
            tl.fromTo(
              scanLine,
              { yPercent: 0, opacity: 0.9 },
              { yPercent: 520, opacity: 0.9, duration: 0.72 },
              0,
            ).to(scanLine, { opacity: 0, duration: 0.1 }, 0.74);
          }

          // Left-to-right stabilo highlights as reading line passes each phrase
          highlights.forEach((hl, i) => {
            tl.to(
              hl,
              {
                clipPath: "inset(0 0% 0 0)",
                duration: 0.18,
              },
              0.1 + i * 0.22,
            );
          });

          // Fact chips lift off the slide with verbatim quote + source A
          chips.forEach((chip, i) => {
            tl.to(
              chip,
              {
                opacity: 1,
                y: 0,
                scale: 1,
                duration: 0.22,
              },
              0.24 + i * 0.22,
            );
          });

          // Graphite verbatim checkmarks draw once chips land
          checks.forEach((p, i) => {
            tl.to(
              p,
              {
                strokeDashoffset: 0,
                duration: 0.14,
              },
              0.44 + i * 0.2,
            );
          });
        });

        // Mobile: no pin, play once on enter
        mm.add(MOTION.scroll.mobileMedia, () => {
          const tl = gsap.timeline({
            defaults: { ease: MOTION.ease.gsapOut },
            scrollTrigger: {
              trigger: root,
              start: "top 80%",
              toggleActions: "play none none reverse",
            },
          });

          tl.from(chips, {
            opacity: 0,
            y: MOTION.shift.screen,
            scale: MOTION.shift.scaleFrom,
            duration: MOTION.dur.panel,
            stagger: MOTION.stagger.list,
          });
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

  return (
    <section
      id={scene.id}
      ref={sectionRef}
      data-scene="ai-reads"
      aria-labelledby="heading-ai-reads"
      className="flex min-h-[100dvh] items-center border-b border-rule bg-sheet py-12 md:py-16"
    >
      <div className="workpaper-container">
        <div className="workpaper-grid items-start">
          <div className="workpaper-main space-y-6">
            <div className="space-y-2">
              <p className="text-[13px] font-medium text-graphite">
                Step 2 of 5 · {scene.label}
              </p>
              <h2
                id="heading-ai-reads"
                className="font-display text-[31px] font-bold text-ink sm:text-[39px]"
              >
                {scene.headline}
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Source Slide Sheet */}
              <div className="workpaper-sheet relative overflow-hidden p-5 lg:col-span-7">
                {!reducedMotion ? (
                  <div
                    data-scan-line
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-12 z-10 h-[3px] bg-ink/35"
                  />
                ) : null}

                <div className="flex items-center justify-between border-b border-rule pb-3">
                  <div className="flex items-center gap-2">
                    <SourceBadge code="A" />
                    <span className="text-[14px] font-semibold text-ink">deck.md</span>
                  </div>
                  <span className="text-[13px] text-graphite">Slides 3 &amp; 6</span>
                </div>

                <div className="mt-4 space-y-4 text-[16px] leading-[1.6] text-ink">
                  <div>
                    <p className="text-[13px] font-semibold text-graphite">
                      Slide 3 — Traction (October 2026)
                    </p>
                    <p className="mt-1.5">
                      •{" "}
                      <span className="relative inline-block px-1">
                        <span
                          data-highlight-fill
                          aria-hidden="true"
                          className="absolute inset-0 rounded-[2px] bg-highlight"
                        />
                        <span className="relative font-semibold tabular-nums">€42k MRR</span>
                      </span>{" "}
                      ·{" "}
                      <span className="relative inline-block px-1">
                        <span
                          data-highlight-fill
                          aria-hidden="true"
                          className="absolute inset-0 rounded-[2px] bg-highlight"
                        />
                        <span className="relative font-semibold tabular-nums">€380k ARR</span>
                      </span>
                    </p>
                    <p className="mt-1 text-graphite">• 98 paying customers · 8% MoM growth</p>
                  </div>

                  <div className="border-t border-rule pt-3">
                    <p className="text-[13px] font-semibold text-graphite">
                      Slide 6 — Financials (October 2026)
                    </p>
                    <p className="mt-1.5 text-graphite">
                      • Cash in the bank: €653k · Net burn: €60k
                    </p>
                    <p className="mt-1">
                      •{" "}
                      <span className="relative inline-block px-1">
                        <span
                          data-highlight-fill
                          aria-hidden="true"
                          className="absolute inset-0 rounded-[2px] bg-highlight"
                        />
                        <span className="relative font-semibold tabular-nums">
                          Runway: 14 months
                        </span>
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Extracted Verbatim Fact Chips */}
              <div className="space-y-3 lg:col-span-5">
                <p className="text-[13px] font-semibold text-graphite">
                  Extracted fact chips (read-only)
                </p>
                {EXTRACTED_CHIPS.map((chip) => (
                  <div
                    key={chip.id}
                    data-fact-chip
                    className="workpaper-sheet flex items-start justify-between gap-3 p-3.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <SourceBadge code="A" />
                        <span className="text-[14px] font-semibold text-ink">
                          {chip.fact}
                        </span>
                        <span className="text-[13px] tabular-nums text-graphite">
                          {chip.period}
                        </span>
                      </div>
                      <p className="rounded bg-highlight/60 px-2 py-0.5 text-[14px] font-medium tabular-nums text-ink">
                        “{chip.valueText}”
                      </p>
                      <p className="text-[12px] text-graphite">{chip.location}</p>
                    </div>
                    <span
                      data-quote-check
                      title="Quote verified verbatim by code"
                      className="inline-flex shrink-0 items-center gap-1 pt-0.5 text-[12px] text-graphite"
                    >
                      <QuoteVerifiedMark />
                      <span>Exact</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="workpaper-margin space-y-4 md:pt-10">
            <p className="prose-measure text-[15px] leading-[1.55] text-graphite">
              {scene.marginNote}
            </p>
            <div className="rounded-md border border-rule bg-paper p-3.5 text-[13px] text-graphite">
              <p className="font-semibold text-ink">What AI never does here</p>
              <p className="mt-1">
                No math, no currency conversion, and no judgment on which figure is true.
                If the model&apos;s quote doesn&apos;t appear verbatim, code rejects it.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
