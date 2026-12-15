"use client";

import { useEffect, useRef } from "react";
import { loadLandingGsap } from "@/lib/motion/landing-gsap";
import { useMotionMode } from "@/lib/motion/use-motion-mode";
import {
  ConflictInequalityMark,
  ExportGateLock,
  FounderTickMark,
  QuoteVerifiedMark,
  SourceBadge,
} from "@/components/tickmarks";
import { Badge } from "@/components/ui/badge";
import { KineticText, type KineticSegment } from "@/components/ui/kinetic-text";
import { SpotlightCard } from "@/components/ui/spotlight-card";

const BENTO_HEADING_SEGMENTS: KineticSegment[] = [
  { text: "Built like an audit desk," },
  {
    text: "not a chat wrapper",
    notation: {
      type: "underline",
      tone: "ink",
      strokeWidth: 1.7,
      padding: [1, 3],
      duration: 600,
    },
  },
];

/**
 * Balanced 12-column editorial Bento Grid (Row 1: 7 + 5, Row 2: 5 + 7).
 * Continuous scroll scrubbing across heading words, subtitle, asymmetrical cards,
 * and nested product UI preview rows.
 */
export function CapabilitiesBento() {
  const { reducedMotion } = useMotionMode();
  const sectionRef = useRef<HTMLElement>(null);
  const subtitleRef = useRef<HTMLParagraphElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reducedMotion || !sectionRef.current || !gridRef.current) return;

    let cancelled = false;
    let mm: ReturnType<typeof import("gsap").default.matchMedia> | null = null;

    void (async () => {
      const { gsap } = await loadLandingGsap();
      if (cancelled || !sectionRef.current || !gridRef.current) return;

      mm = gsap.matchMedia();

      // Shared vertical scrub for subtitle & nested preview rows on all viewports
      const setupShared = () => {
        if (subtitleRef.current) {
          gsap.fromTo(
            subtitleRef.current,
            { y: 18, opacity: 0.2 },
            {
              y: 0,
              opacity: 1,
              ease: "none",
              scrollTrigger: {
                trigger: subtitleRef.current,
                start: "top 92%",
                end: "top 64%",
                scrub: 0.55,
                invalidateOnRefresh: true,
              },
            },
          );
        }

        const cards = gsap.utils.toArray<HTMLElement>(
          "[data-bento-card]",
          gridRef.current!,
        );

        cards.forEach((card) => {
          const innerRows = gsap.utils.toArray<HTMLElement>("[data-bento-row]", card);
          if (innerRows.length > 0) {
            gsap.fromTo(
              innerRows,
              { y: 14, opacity: 0.14 },
              {
                y: 0,
                opacity: 1,
                stagger: 0.09,
                ease: "none",
                scrollTrigger: {
                  trigger: card,
                  start: "top 86%",
                  end: "center 56%",
                  scrub: 0.6,
                  invalidateOnRefresh: true,
                },
              },
            );
          }
        });
      };

      mm.add("(min-width: 1024px)", () => {
        setupShared();
        const cards = gsap.utils.toArray<HTMLElement>(
          "[data-bento-card]",
          gridRef.current!,
        );

        cards.forEach((card, idx) => {
          const fromX = idx % 2 === 0 ? -24 : 24;
          const fromY = idx % 2 === 0 ? 38 : 52;
          gsap.fromTo(
            card,
            { x: fromX, y: fromY, scale: 0.965, opacity: 0.22 },
            {
              x: 0,
              y: 0,
              scale: 1,
              opacity: 1,
              ease: "none",
              scrollTrigger: {
                trigger: card,
                start: "top 96%",
                end: "top 54%",
                scrub: 0.68,
                invalidateOnRefresh: true,
              },
            },
          );
        });
      });

      mm.add("(max-width: 1023px)", () => {
        setupShared();
        const cards = gsap.utils.toArray<HTMLElement>(
          "[data-bento-card]",
          gridRef.current!,
        );

        cards.forEach((card) => {
          gsap.fromTo(
            card,
            { y: 30, opacity: 0.3 },
            {
              y: 0,
              opacity: 1,
              ease: "none",
              scrollTrigger: {
                trigger: card,
                start: "top 94%",
                end: "top 62%",
                scrub: 0.55,
                invalidateOnRefresh: true,
              },
            },
          );
        });
      });
    })();

    return () => {
      cancelled = true;
      mm?.revert();
    };
  }, [reducedMotion]);

  return (
    <section
      ref={sectionRef}
      id="capabilities"
      aria-labelledby="capabilities-heading"
      className="overflow-x-clip border-b border-rule bg-sheet py-20 md:py-24"
    >
      <div className="workpaper-container space-y-10">
        <div className="max-w-2xl space-y-3">
          <p className="font-mono text-[12px] text-muted">Architecture</p>
          <KineticText
            id="capabilities-heading"
            as="h2"
            mode="scroll-scrub"
            scrubStart="top 90%"
            scrubEnd="top 46%"
            segments={BENTO_HEADING_SEGMENTS}
            className="font-editorial text-[38px] text-ink sm:text-[48px]"
          />
          <p
            ref={subtitleRef}
            className="prose-measure text-[16px] text-graphite will-change-transform"
          >
            Every figure traces back to a file, a line, and a deterministic formula before
            your team enters due diligence.
          </p>
        </div>

        <div ref={gridRef} className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Row 1, Left (7 cols): Deterministic Python engine */}
          <SpotlightCard
            data-bento-card
            className="flex flex-col justify-between gap-6 p-6 sm:p-7 lg:col-span-7 will-change-transform"
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-[20px] text-ink">
                Nine deterministic reconciliation rules
              </h3>
              <p className="line-clamp-2 text-[14.5px] text-graphite">
                Cap tables and financial models stay inside Python code—normalizing English and
                French number formats and cross-checking derived metrics automatically.
              </p>
            </div>

            <div className="overflow-hidden rounded-[10px] border border-rule bg-sheet">
              <div className="grid grid-cols-12 border-b border-rule bg-sheet-raised px-4 py-2 font-mono text-[11.5px] text-muted">
                <span className="col-span-5">Rule</span>
                <span className="col-span-4">Check</span>
                <span className="col-span-3 text-right">Tolerance</span>
              </div>
              <div className="divide-y divide-rule text-[13px] tabular-nums">
                {[
                  { rule: "ARR_VS_MRR", formula: "ARR vs 12 × MRR", tol: "> 5%" },
                  { rule: "RUNWAY", formula: "Cash ÷ Net burn", tol: "> 1.0 mo" },
                  { rule: "OWNERSHIP_SUM", formula: "Rows vs TOTAL", tol: "> 0.1 pt" },
                  { rule: "OPTION_POOL", formula: "Deck vs Cap table", tol: "> 0.5 pt" },
                ].map((r) => (
                  <div
                    key={r.rule}
                    data-bento-row
                    className="grid grid-cols-12 items-center px-4 py-2.5 pr-hover-surface will-change-transform"
                  >
                    <span className="col-span-5 font-mono text-[12px] text-ink">
                      {r.rule}
                    </span>
                    <span className="col-span-4 text-graphite">{r.formula}</span>
                    <span className="col-span-3 text-right font-mono text-[12px] text-redline">
                      {r.tol}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </SpotlightCard>

          {/* Row 1, Right (5 cols): Verbatim quote verification */}
          <SpotlightCard
            data-bento-card
            className="flex flex-col justify-between gap-6 p-6 sm:p-7 lg:col-span-5 will-change-transform"
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-[20px] text-ink">
                Verbatim quote verification
              </h3>
              <p className="line-clamp-2 text-[14.5px] text-graphite">
                Every extraction is matched verbatim against its source slide or update.
                Ungrounded claims are rejected.
              </p>
            </div>

            <div className="space-y-3 rounded-[10px] border border-rule bg-sheet p-4">
              <div
                data-bento-row
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[12px] will-change-transform"
              >
                <span className="inline-flex items-center gap-2 whitespace-nowrap font-mono text-ink">
                  <SourceBadge code="A" />
                  deck.md · Slide 3
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap text-tick">
                  <QuoteVerifiedMark className="text-tick" />
                  43 / 43 run quotes verified
                </span>
              </div>
              <div
                data-bento-row
                className="rounded-[8px] border border-rule bg-paper p-3 text-[13px] leading-[1.6] text-graphite will-change-transform"
              >
                •{" "}
                <mark className="rounded-[3px] bg-highlight px-1 font-mono text-ink">
                  €42k MRR
                </mark>{" "}
                ·{" "}
                <mark className="rounded-[3px] bg-highlight px-1 font-mono text-ink">
                  €380k ARR
                </mark>
                <br />• 98 paying customers
                <br />• 8% MoM growth
              </div>
              <div
                data-bento-row
                className="flex items-center justify-between font-mono text-[11.5px] text-muted will-change-transform"
              >
                <span>Max 2 calls · 7,500 tokens</span>
                <span>Regex fallback built in</span>
              </div>
            </div>
          </SpotlightCard>

          {/* Row 2, Left (5 cols): HMAC-signed export gate */}
          <SpotlightCard
            data-bento-card
            className="flex flex-col justify-between gap-6 p-6 sm:p-7 lg:col-span-5 will-change-transform"
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-[20px] text-ink">
                Server-enforced export gate
              </h3>
              <p className="line-clamp-2 text-[14.5px] text-graphite">
                Run payloads are HMAC-signed and recomputed on every export. Unresolved
                critical conflicts fail with HTTP 422.
              </p>
            </div>

            <div className="space-y-2.5 rounded-[10px] border border-rule bg-sheet p-4">
              <div
                data-bento-row
                className="flex items-center justify-between will-change-transform"
              >
                <span className="inline-flex items-center gap-2 text-[13.5px] font-medium text-ink">
                  <ExportGateLock unlocked size={18} />
                  Checkpoint verified
                </span>
                <Badge tone="tick">0 critical left</Badge>
              </div>
              <div
                data-bento-row
                className="flex items-center justify-between rounded-[8px] border border-rule bg-paper px-3 py-2 font-mono text-[12px] will-change-transform"
              >
                <span className="text-graphite">POST /api/v1/exports</span>
                <span className="text-tick">200 OK</span>
              </div>
              <div
                data-bento-row
                className="flex items-center justify-between rounded-[8px] border border-rule bg-paper px-3 py-2 font-mono text-[12px] will-change-transform"
              >
                <span className="inline-flex items-center gap-1.5 text-graphite">
                  <ConflictInequalityMark size={14} />
                  Missing evidence
                </span>
                <span className="text-redline">422 Problem</span>
              </div>
            </div>
          </SpotlightCard>

          {/* Row 2, Right (7 cols): Executive export binder */}
          <SpotlightCard
            data-bento-card
            className="flex flex-col justify-between gap-6 p-6 sm:p-7 lg:col-span-7 will-change-transform"
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-[20px] text-ink">
                Executive investor export pack
              </h3>
              <p className="line-clamp-2 text-[14.5px] text-graphite">
                Generate a reconciled fact sheet with glossary, per-document fix list,
                founder decision log, and print-ready PDF.
              </p>
            </div>

            <div className="overflow-hidden rounded-[10px] border border-rule bg-sheet">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule bg-sheet-raised px-4 py-2 text-[12px]">
                <span className="font-medium text-ink">Fact sheet · Brindille SAS</span>
                <div className="flex gap-2 font-mono text-[11px] text-muted">
                  <span>.md</span>
                  <span>.csv</span>
                  <span>.json</span>
                  <span>PDF</span>
                </div>
              </div>
              <div className="divide-y divide-rule text-[13px]">
                {[
                  { fact: "ARR", period: "Oct 2026", val: "€504,000", ev: "Stripe ledger (accounting)" },
                  { fact: "Runway", period: "Oct 2026", val: "10.9 mo", ev: "Qonto statement (bank)" },
                  { fact: "Option pool", period: "Current", val: "10.0%", ev: "Board resolution (legal)" },
                ].map((row) => (
                  <div
                    key={row.fact}
                    data-bento-row
                    className="grid grid-cols-12 items-center gap-2 px-4 py-2.5 will-change-transform"
                  >
                    <span className="col-span-4 font-medium text-ink">
                      {row.fact}{" "}
                      <span className="text-[11.5px] font-normal text-muted">{row.period}</span>
                    </span>
                    <span className="col-span-3 text-right font-mono font-medium tabular-nums text-ink">
                      {row.val}
                    </span>
                    <span className="col-span-5 inline-flex items-center justify-end gap-1.5 truncate text-[12px] text-graphite">
                      <FounderTickMark size={15} />
                      <span className="truncate">{row.ev}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </SpotlightCard>
        </div>
      </div>
    </section>
  );
}
