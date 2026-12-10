"use client";

import { useRef } from "react";
import { loadLandingGsap, useGSAP } from "@/lib/motion/gsap";
import { MOTION } from "@/lib/motion/tokens";
import { useMotionMode } from "@/lib/motion/use-motion-mode";
import { ConflictInequalityMark, SourceBadge } from "@/components/tickmarks";
import { Badge } from "@/components/ui/badge";
import { NINE_RULES, STORY_SCENES } from "@/features/landing/story";

const scene = STORY_SCENES.codeChecks;

export function SceneCheck() {
  const sectionRef = useRef<HTMLElement>(null);
  const { reducedMotion, motionRevision } = useMotionMode();

  useGSAP(
    () => {
      if (reducedMotion) return;

      let cancelled = false;
      let mm: gsap.MatchMedia | null = null;

      void (async () => {
        const { gsap, Flip, ScrollTrigger } = await loadLandingGsap();
        if (cancelled || !sectionRef.current) return;

        const root = sectionRef.current;
        const flyingChipRow = root.querySelector<HTMLElement>("[data-flip-row]");
        const flyingChip = root.querySelector<HTMLElement>("[data-flip-chip]");
        const targetSlot = root.querySelector<HTMLElement>("[data-flip-target]");
        const rawText = root.querySelector<HTMLElement>("[data-raw-value]");
        const normText = root.querySelector<HTMLElement>("[data-norm-value]");
        const derivedRow = root.querySelector<HTMLElement>("[data-derived-row]");
        const bracketPath = root.querySelector<SVGPathElement>("[data-redline-bracket]");
        const conflictPill = root.querySelector<HTMLElement>("[data-conflict-pill]");
        const activeRuleBadge = root.querySelector<HTMLElement>("[data-rule-arr]");

        mm = gsap.matchMedia();

        // Desktop: 160vh pin & scrub using Flip.fit coordinate delta
        mm.add(MOTION.scroll.desktopMedia, () => {
          if (bracketPath) {
            const len = bracketPath.getTotalLength();
            gsap.set(bracketPath, { strokeDasharray: len, strokeDashoffset: len });
          }

          if (normText) gsap.set(normText, { opacity: 0, y: 6 });
          if (derivedRow) gsap.set(derivedRow, { opacity: 0.25, y: 8 });
          if (conflictPill) {
            gsap.set(conflictPill, { opacity: 0, scale: MOTION.shift.scaleFrom });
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
              onEnter: () => gsap.set([flyingChip, conflictPill], { willChange: "transform" }),
              onLeave: () => gsap.set([flyingChip, conflictPill], { willChange: "auto" }),
              onEnterBack: () => gsap.set([flyingChip, conflictPill], { willChange: "transform" }),
              onLeaveBack: () => gsap.set([flyingChip, conflictPill], { willChange: "auto" }),
            },
          });

          // Phase 1: Flip extracted chip into the normalized ledger cell
          if (flyingChip && targetSlot) {
            const fitVars = Flip.fit(flyingChip, targetSlot, {
              getVars: true,
              scale: false,
            }) as gsap.TweenVars;
            tl.to(flyingChip, { ...fitVars, duration: 0.32 }, 0.04).to(
              flyingChipRow ?? flyingChip,
              { opacity: 0, duration: 0.08 },
              0.34,
            );
          }

          // Phase 2: "€380k" normalizes to "380,000 EUR"
          if (rawText && normText) {
            tl.to(rawText, { opacity: 0, y: -6, duration: 0.14 }, 0.34).to(
              normText,
              { opacity: 1, y: 0, duration: 0.16 },
              0.4,
            );
          }

          // Phase 3: Derived 12 × MRR row illuminates
          if (derivedRow) {
            tl.to(derivedRow, { opacity: 1, y: 0, duration: 0.2 }, 0.48);
          }

          // Phase 4: Redline ≠ bracket draws between ARR and 12 × MRR rows
          if (bracketPath) {
            tl.to(bracketPath, { strokeDashoffset: 0, duration: 0.24 }, 0.64);
          }
          if (conflictPill) {
            tl.to(conflictPill, { opacity: 1, scale: 1, duration: 0.18 }, 0.78);
          }
          if (activeRuleBadge) {
            tl.fromTo(
              activeRuleBadge,
              { scale: MOTION.shift.scaleFrom },
              { scale: 1, duration: 0.16 },
              0.82,
            );
          }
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
          if (conflictPill) {
            tl.from(conflictPill, {
              opacity: 0,
              y: MOTION.shift.screen,
              duration: MOTION.dur.panel,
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
      data-scene="code-checks"
      aria-labelledby="heading-code-checks"
      className="flex min-h-[100dvh] items-center border-b border-rule bg-sheet py-12 md:py-16"
    >
      <div className="workpaper-container">
        <div className="workpaper-grid items-start">
          <div className="workpaper-main space-y-6">
            <div className="space-y-2">
              <p className="text-[13px] font-medium text-graphite">
                Step 3 of 5 · {scene.label}
              </p>
              <h2
                id="heading-code-checks"
                className="font-display text-[31px] font-bold text-ink sm:text-[39px]"
              >
                {scene.headline}
              </h2>
            </div>

            {/* Source chip that Flips into ledger row on desktop */}
            {!reducedMotion ? (
              <div data-flip-row className="hidden md:flex items-center gap-3">
                <span className="text-[13px] text-graphite">Incoming chip:</span>
                <div
                  data-flip-chip
                  className="inline-flex items-center gap-2 rounded-[5px] border border-field bg-paper px-3 py-1.5 text-[14px] font-semibold tabular-nums text-ink"
                >
                  <SourceBadge code="A" />
                  <span>ARR · “€380k”</span>
                </div>
              </div>
            ) : null}

            {/* Reconciliation Ledger Table */}
            <div className="workpaper-sheet relative overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule bg-sheet-raised px-5 py-3">
                <span className="text-[14px] font-semibold text-ink">
                  Deterministic ledger · October 2026
                </span>
                <div
                  data-conflict-pill
                  className="inline-flex items-center gap-1.5 rounded-[4px] border border-redline bg-redline-tint px-2.5 py-1 text-[13px] font-semibold text-redline"
                >
                  <ConflictInequalityMark size={16} />
                  <span>ARR_VS_MRR · Critical (&gt; 5%)</span>
                </div>
              </div>

              <div className="relative overflow-x-auto px-5 py-4">
                <table className="w-full border-collapse text-left text-[15px]">
                  <thead>
                    <tr className="border-b border-rule text-[13px] font-medium text-graphite">
                      <th className="py-2 pr-3">Fact</th>
                      <th className="py-2 pr-3">Source</th>
                      <th className="py-2 text-right">Normalized value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule">
                    <tr>
                      <td className="py-3 pr-3 font-medium text-ink">ARR (stated)</td>
                      <td className="py-3 pr-3">
                        <span className="inline-flex items-center gap-2 text-[14px] text-graphite">
                          <SourceBadge code="A" />
                          <span>deck.md, Slide 3</span>
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div
                          data-flip-target
                          className="relative inline-flex min-w-[150px] justify-end font-semibold tabular-nums text-redline"
                        >
                          {!reducedMotion ? (
                            <span
                              data-raw-value
                              className="absolute right-0 text-graphite"
                              aria-hidden="true"
                            >
                              €380k
                            </span>
                          ) : null}
                          <span data-norm-value>380,000 EUR</span>
                        </div>
                      </td>
                    </tr>

                    <tr data-derived-row>
                      <td className="py-3 pr-3 font-medium text-ink">
                        MRR × 12{" "}
                        <span className="text-[13px] font-normal text-graphite">
                          (42,000 × 12)
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <span className="inline-flex items-center gap-2 text-[14px] text-graphite">
                          <SourceBadge code="C" />
                          <span>financial_model.csv</span>
                        </span>
                      </td>
                      <td className="py-3 text-right font-semibold tabular-nums text-ink">
                        504,000 EUR
                      </td>
                    </tr>

                    <tr>
                      <td className="py-3 pr-3 font-medium text-ink">ARR run-rate</td>
                      <td className="py-3 pr-3">
                        <span className="inline-flex items-center gap-2 text-[14px] text-graphite">
                          <SourceBadge code="D" />
                          <span>updates/2026-10.md</span>
                        </span>
                      </td>
                      <td className="py-3 text-right font-semibold tabular-nums text-ink">
                        504,000 EUR
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* Redline ≠ bracket connecting Row 1 (ARR) and Row 2 (MRR × 12) */}
                <div className="mt-4 flex items-center gap-3 rounded-[5px] border border-redline bg-redline-tint px-3.5 py-2.5">
                  <svg
                    width="48"
                    height="24"
                    viewBox="0 0 48 24"
                    fill="none"
                    className="shrink-0 text-redline"
                    aria-hidden="true"
                  >
                    <path
                      data-redline-bracket
                      d="M4 4 H24 V20 H44"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <ConflictInequalityMark size={18} />
                  <p className="text-[14px] tabular-nums text-ink">
                    <strong className="text-redline">380,000 EUR ≠ 504,000 EUR</strong> —
                    differs by 24.6% (tolerance 5%). Card{" "}
                    <code className="font-mono text-[13px]">C-06</code> opened.
                  </p>
                </div>
              </div>
            </div>

            {/* Nine deterministic rules overview */}
            <div className="flex flex-wrap gap-2" aria-label="Nine deterministic check rules">
              {NINE_RULES.map((r) => (
                <Badge
                  key={r.name}
                  tone={r.name === "ARR_VS_MRR" ? "redline" : "neutral"}
                  data-rule-arr={r.name === "ARR_VS_MRR" ? "true" : undefined}
                  className="font-mono text-[12px]"
                >
                  {r.name}
                </Badge>
              ))}
            </div>
          </div>

          <div className="workpaper-margin space-y-4 md:pt-10">
            <p className="prose-measure text-[15px] leading-[1.55] text-graphite">
              {scene.marginNote}
            </p>
            <div className="rounded-md border border-rule bg-paper p-3.5 text-[13px] text-graphite">
              <p className="font-semibold text-ink">Same facts, same conflicts</p>
              <p className="mt-1">
                Every rule is deterministic, unit-tested, and covered by an evaluation
                suite with 100% recall on synthetic data rooms.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
