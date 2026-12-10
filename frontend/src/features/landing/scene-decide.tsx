"use client";

import { useRef } from "react";
import { loadLandingGsap, useGSAP } from "@/lib/motion/gsap";
import { MOTION } from "@/lib/motion/tokens";
import { useMotionMode } from "@/lib/motion/use-motion-mode";
import {
  ConflictInequalityMark,
  FounderTickMark,
  SourceBadge,
} from "@/components/tickmarks";
import { Badge } from "@/components/ui/badge";
import { STORY_SCENES } from "@/features/landing/story";

const scene = STORY_SCENES.youDecide;

const DEMO_OPTIONS = [
  {
    id: "opt-deck",
    code: "A" as const,
    doc: "deck.md · Slide 3",
    value: "€380,000",
    quote: "“€380k ARR”",
    picked: false,
  },
  {
    id: "opt-update",
    code: "D" as const,
    doc: "updates/2026-10.md · Line 5",
    value: "€504,000",
    quote: "“ARR run-rate €504k”",
    picked: true,
  },
  {
    id: "opt-derived",
    code: "C" as const,
    doc: "financial_model.csv · Derived",
    value: "€504,000",
    quote: "12 × MRR €42,000 = €504,000",
    picked: false,
  },
  {
    id: "opt-other",
    code: null,
    doc: "Enter another value or definition difference",
    value: "Custom",
    quote: "Supply your own figure or label two definitions",
    picked: false,
  },
];

export function SceneDecide() {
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
        const pickedRow = root.querySelector<HTMLElement>("[data-picked-option]");
        const pickedDot = root.querySelector<HTMLElement>("[data-picked-dot]");
        const evidenceText = root.querySelector<HTMLElement>("[data-evidence-text]");
        const tickCircle = root.querySelector<SVGCircleElement>("[data-founder-tick] circle");
        const tickCheck = root.querySelector<SVGPathElement>("[data-founder-tick] path");
        const decidedPill = root.querySelector<HTMLElement>("[data-decided-pill]");
        const impactBox = root.querySelector<HTMLElement>("[data-impact-preview]");

        mm = gsap.matchMedia();

        // Desktop: 160vh pin & scrub
        mm.add(MOTION.scroll.desktopMedia, () => {
          if (pickedDot) gsap.set(pickedDot, { scale: 0.4, opacity: 0 });
          if (evidenceText) gsap.set(evidenceText, { clipPath: "inset(0 100% 0 0)" });
          if (decidedPill) gsap.set(decidedPill, { opacity: 0, scale: MOTION.shift.scaleFrom });
          if (impactBox) gsap.set(impactBox, { opacity: 0, y: 12 });

          if (tickCircle && tickCheck) {
            const cLen = tickCircle.getTotalLength();
            const pLen = tickCheck.getTotalLength();
            gsap.set(tickCircle, { strokeDasharray: cLen, strokeDashoffset: cLen });
            gsap.set(tickCheck, { strokeDasharray: pLen, strokeDashoffset: pLen });
          }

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
              onEnter: () => gsap.set([impactBox, decidedPill], { willChange: "transform" }),
              onLeave: () => gsap.set([impactBox, decidedPill], { willChange: "auto" }),
              onEnterBack: () => gsap.set([impactBox, decidedPill], { willChange: "transform" }),
              onLeaveBack: () => gsap.set([impactBox, decidedPill], { willChange: "auto" }),
            },
          });

          // 0.0 -> 0.18: Pause cleanly with ALL 4 options visibly unselected
          // 0.18 -> 0.34: Founder picks option D (€504,000)
          if (pickedRow) {
            tl.to(
              pickedRow,
              {
                borderColor: "var(--color-ink)",
                backgroundColor: "var(--color-ink-subtle)",
                duration: 0.16,
              },
              0.18,
            );
          }
          if (pickedDot) {
            tl.to(pickedDot, { scale: 1, opacity: 1, duration: 0.14 }, 0.2);
          }

          // 0.36 -> 0.56: Founder enters evidence document
          if (evidenceText) {
            tl.to(
              evidenceText,
              { clipPath: "inset(0 0% 0 0)", duration: 0.22 },
              0.36,
            );
          }

          // 0.60 -> 0.78: Green founder tick draws (ONLY human decision turns green)
          if (tickCircle && tickCheck) {
            tl.to(tickCircle, { strokeDashoffset: 0, duration: 0.14 }, 0.6).to(
              tickCheck,
              { strokeDashoffset: 0, duration: 0.14 },
              0.66,
            );
          }
          if (decidedPill) {
            tl.to(decidedPill, { opacity: 1, scale: 1, duration: 0.14 }, 0.68);
          }

          // 0.76 -> 0.96: Impact preview slides in showing old -> new & document fix
          if (impactBox) {
            tl.to(impactBox, { opacity: 1, y: 0, duration: 0.2 }, 0.76);
          }
        });

        // Mobile: play once without pin
        mm.add(MOTION.scroll.mobileMedia, () => {
          if (impactBox) {
            gsap.from(impactBox, {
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

  return (
    <section
      id={scene.id}
      ref={sectionRef}
      data-scene="you-decide"
      aria-labelledby="heading-you-decide"
      className="flex min-h-[100dvh] items-center border-b border-rule bg-sheet py-12 md:py-16"
    >
      <div className="workpaper-container">
        <div className="workpaper-grid items-start">
          <div className="workpaper-main space-y-6">
            <div className="space-y-2">
              <p className="text-[13px] font-medium text-graphite">
                Step 4 of 5 · {scene.label}
              </p>
              <h2
                id="heading-you-decide"
                className="font-display text-[31px] font-bold text-ink sm:text-[39px]"
              >
                {scene.headline}
              </h2>
            </div>

            {/* Conflict Decision Card */}
            <div className="workpaper-sheet p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3">
                <div className="flex items-center gap-2">
                  <ConflictInequalityMark size={18} />
                  <span className="font-display text-[20px] font-bold text-ink">
                    ARR · Oct 2026
                  </span>
                  <Badge tone="redline">Critical · ARR_VS_MRR</Badge>
                </div>
                <div
                  data-decided-pill
                  className="inline-flex items-center gap-1.5 rounded-[4px] border border-tick bg-tick-tint px-2.5 py-1 text-[13px] font-semibold text-tick"
                >
                  <span data-founder-tick>
                    <FounderTickMark size={18} />
                  </span>
                  <span>Decided by founder</span>
                </div>
              </div>

              {/* Four options — zero default preselected */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {DEMO_OPTIONS.map((opt) => (
                  <div
                    key={opt.id}
                    data-picked-option={opt.picked ? "true" : undefined}
                    className={`rounded-[5px] border-[1.5px] p-3 ${
                      reducedMotion && opt.picked
                        ? "border-ink bg-ink-subtle"
                        : "border-field bg-paper"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink bg-paper"
                        >
                          {opt.picked ? (
                            <span
                              data-picked-dot
                              className="h-2 w-2 rounded-full bg-ink"
                            />
                          ) : null}
                        </span>
                        {opt.code ? <SourceBadge code={opt.code} /> : null}
                        <span className="font-semibold tabular-nums text-[16px] text-ink">
                          {opt.value}
                        </span>
                      </div>
                    </div>
                    <p className="mt-1.5 pl-6 text-[13px] font-medium text-ink">
                      {opt.doc}
                    </p>
                    <p className="mt-0.5 pl-6 text-[12px] text-graphite">{opt.quote}</p>
                  </div>
                ))}
              </div>

              {/* Evidence input illustration */}
              <div className="grid grid-cols-1 gap-3 border-t border-rule pt-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <p className="text-[13px] font-medium text-graphite">
                    Supporting evidence (required)
                  </p>
                  <div className="mt-1 flex min-h-[40px] items-center rounded-[5px] border border-field bg-paper px-3 text-[15px] text-ink">
                    <span data-evidence-text className="inline-block font-medium">
                      Stripe billing ledger, Oct 2026
                    </span>
                  </div>
                </div>
                <div>
                  <p className="text-[13px] font-medium text-graphite">Evidence type</p>
                  <div className="mt-1 flex min-h-[40px] items-center rounded-[5px] border border-field bg-paper px-3 text-[15px] text-ink">
                    Accounting
                  </div>
                </div>
              </div>

              {/* Impact preview */}
              <div
                data-impact-preview
                className="rounded-[5px] border border-tick bg-tick-tint p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13px] font-semibold text-tick">
                    Impact preview — Fact sheet entry
                  </p>
                  <Badge tone="tick" className="tabular-nums">
                    +€124,000 vs deck
                  </Badge>
                </div>
                <div className="mt-2 flex flex-wrap items-baseline gap-3 text-[16px] tabular-nums">
                  <span className="text-graphite line-through">€380,000</span>
                  <span className="font-display text-[22px] font-bold text-ink">
                    €504,000
                  </span>
                  <span className="text-[13px] text-graphite">
                    Fix needed in <strong className="text-ink">deck.md, Slide 3</strong>
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="workpaper-margin space-y-4 md:pt-10">
            <p className="prose-measure text-[15px] leading-[1.55] text-graphite">
              {scene.marginNote}
            </p>
            <div className="rounded-md border border-tick bg-tick-tint p-3.5 text-[13px] text-ink">
              <p className="font-semibold text-tick">Why green appears here first</p>
              <p className="mt-1 text-graphite">
                In Proofroom&apos;s tie-out system, green is reserved exclusively for a
                founder&apos;s verified decision. Neither AI nor deterministic code can turn
                an item green.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
