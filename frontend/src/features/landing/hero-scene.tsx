"use client";

import { useRef } from "react";
import { loadLandingGsap, useGSAP } from "@/lib/motion/gsap";
import { MOTION } from "@/lib/motion/tokens";
import { useMotionMode } from "@/lib/motion/use-motion-mode";
import {
  ConflictInequalityMark,
  QuoteVerifiedMark,
  RedlineCircle,
  SourceBadge,
  TickmarkLegend,
} from "@/components/tickmarks";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export function HeroScene({
  onTryDemo,
  onJumpToUpload,
  demoLoading,
}: {
  onTryDemo: () => void;
  onJumpToUpload: () => void;
  demoLoading: boolean;
}) {
  const scopeRef = useRef<HTMLElement>(null);
  const headlineRef = useRef<HTMLHeadingElement>(null);
  const circlePathRef = useRef<SVGPathElement>(null);
  const marginNoteRef = useRef<HTMLDivElement>(null);
  const { reducedMotion, motionRevision } = useMotionMode();

  useGSAP(
    () => {
      if (reducedMotion) return;

      let cancelled = false;
      let splitInstance: { revert: () => void; lines: Element[] } | null = null;
      let timeline: gsap.core.Timeline | null = null;

      void (async () => {
        const { gsap, SplitText } = await loadLandingGsap();
        if (cancelled || !headlineRef.current) return;

        await document.fonts.ready;
        if (cancelled || !headlineRef.current) return;

        const split = SplitText.create(headlineRef.current, {
          type: "lines",
          mask: "lines",
          aria: "auto",
        });
        splitInstance = split;

        const circlePath = circlePathRef.current;
        let circleLen = 0;
        if (circlePath) {
          circleLen = circlePath.getTotalLength();
          gsap.set(circlePath, {
            strokeDasharray: circleLen,
            strokeDashoffset: circleLen,
          });
        }

        const tl = gsap.timeline({
          defaults: { ease: MOTION.ease.gsapExpressive },
        });
        timeline = tl;

        // One-shot 1.2s hero entrance: masked lines -> redline circle -> margin callout
        tl.from(split.lines, {
          yPercent: 100,
          opacity: 0,
          duration: 0.52,
          stagger: 0.08,
        });

        if (circlePath) {
          tl.to(
            circlePath,
            {
              strokeDashoffset: 0,
              duration: 0.36,
            },
            0.52,
          );
        }

        if (marginNoteRef.current) {
          tl.from(
            marginNoteRef.current,
            {
              opacity: 0,
              y: MOTION.shift.screen,
              scale: MOTION.shift.scaleFrom,
              duration: 0.32,
            },
            0.88,
          );
        }
      })();

      return () => {
        cancelled = true;
        timeline?.kill();
        splitInstance?.revert();
      };
    },
    { scope: scopeRef, dependencies: [reducedMotion, motionRevision], revertOnUpdate: true },
  );

  return (
    <section
      ref={scopeRef}
      aria-labelledby="hero-heading"
      className="border-b border-rule bg-sheet pt-8 pb-12 md:pt-12 md:pb-16"
    >
      <div className="workpaper-container">
        <div className="workpaper-grid items-start">
          {/* Columns 1-8: Headline + Audit Slide Excerpt */}
          <div className="workpaper-main space-y-8">
            <div className="space-y-4">
              <p className="text-[13px] font-medium text-graphite">
                Data room tie-out workpaper · Fictional demo company: Brindille SAS
              </p>
              <h1
                id="hero-heading"
                ref={headlineRef}
                className="font-display text-[39px] font-bold text-ink sm:text-[49px] lg:text-[61px]"
              >
                AI reads. Code checks. You decide.
              </h1>
              <p className="prose-measure text-[20px] leading-[1.45] text-graphite">
                Find the numbers in your data room that disagree, before an investor does.
              </p>
            </div>

            {/* Primary Actions — immediate shortcut for judges & founders */}
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="primary"
                size="lg"
                onClick={onTryDemo}
                disabled={demoLoading}
              >
                {demoLoading ? "Loading demo…" : "Try the demo"}
              </Button>
              <Button variant="secondary" size="lg" onClick={onJumpToUpload}>
                Upload your files
              </Button>
              <span className="text-[13px] text-graphite">
                Proofroom doesn&apos;t store your files.
              </span>
            </div>

            {/* Workpaper Document Excerpt — Brindille SAS Slide 3 */}
            <div className="workpaper-sheet overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule bg-sheet-raised px-5 py-3">
                <div className="flex items-center gap-2.5">
                  <SourceBadge code="A" />
                  <span className="text-[14px] font-semibold text-ink">
                    deck.md — Slide 3 · Traction (October 2026)
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[13px] text-graphite">
                  <QuoteVerifiedMark />
                  Verbatim excerpt
                </span>
              </div>

              <div className="space-y-4 px-5 py-6 sm:px-7">
                <p className="font-display text-[20px] font-semibold text-ink">
                  Brindille SAS — Seed deck
                </p>
                <ul className="space-y-3 text-[18px] leading-[1.55] text-ink">
                  <li className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span aria-hidden="true" className="text-graphite">•</span>
                    <span className="tabular-nums font-medium">€42k MRR</span>
                    <span aria-hidden="true" className="text-graphite">·</span>
                    <span className="relative inline-block px-1.5 font-condensed text-[22px] font-bold tabular-nums text-ink">
                      €380k
                      <RedlineCircle pathRef={circlePathRef} />
                    </span>
                    <span>ARR</span>
                    <Badge tone="redline" className="ml-1">
                      <ConflictInequalityMark size={14} />
                      ARR_VS_MRR
                    </Badge>
                  </li>
                  <li className="flex flex-wrap items-baseline gap-x-2">
                    <span aria-hidden="true" className="text-graphite">•</span>
                    <span className="tabular-nums">98 paying customers</span>
                    <span className="text-[13px] text-graphite">
                      (financial_model.csv: 101)
                    </span>
                  </li>
                  <li className="flex flex-wrap items-baseline gap-x-2">
                    <span aria-hidden="true" className="text-graphite">•</span>
                    <span className="tabular-nums">8% MoM growth</span>
                    <span className="inline-flex items-center gap-1 text-[13px] text-graphite">
                      <QuoteVerifiedMark />
                      Matches model 8.0%
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          {/* Columns 9-12: Audit Margin Annotation + Legend */}
          <div className="workpaper-margin space-y-5 md:pt-4">
            <div
              ref={marginNoteRef}
              className="rounded-md border border-redline bg-redline-tint p-4"
            >
              <div className="flex items-center gap-2">
                <ConflictInequalityMark size={20} />
                <p className="font-display text-[16px] font-semibold text-redline">
                  Flagged by rule ARR_VS_MRR
                </p>
              </div>
              <p className="mt-2 text-[14px] leading-[1.45] text-ink">
                Deck Slide 3 states{" "}
                <strong className="tabular-nums">€380,000 ARR</strong>, while October
                MRR (<span className="tabular-nums">€42,000</span>) × 12 implies{" "}
                <strong className="tabular-nums">€504,000</strong> — a{" "}
                <span className="tabular-nums font-medium text-redline">24.6%</span>{" "}
                gap.
              </p>
              <p className="mt-2 text-[13px] text-graphite">
                Scroll to watch how Proofroom reads, checks, and hands the decision to you.
              </p>
            </div>

            <TickmarkLegend compact />
          </div>
        </div>
      </div>
    </section>
  );
}
