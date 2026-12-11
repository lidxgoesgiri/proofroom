"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { ensureCoreGsap, loadLandingGsap } from "@/lib/motion/gsap";
import { useMotionMode } from "@/lib/motion/use-motion-mode";
import { AuditNotation, type NotationTone } from "@/components/ui/audit-notation";
import type { types as NotationType } from "react-rough-notation/dist/RoughNotation/types";
import { cn } from "@/lib/utils";

export interface KineticSegment {
  text: string;
  className?: string;
  notation?: {
    type?: NotationType;
    tone?: NotationTone;
    strokeWidth?: number;
    padding?: number | [number, number] | [number, number, number, number];
    duration?: number;
  };
}

export type KineticRevealMode = "hero" | "scroll-rise" | "scroll-scrub";

/**
 * Sequential word-by-word kinetic typography component powered by GSAP.
 * Words emerge sequentially from baseline masks (never appearing all at once),
 * or illuminate one word at a time scrubbed strictly to scroll position.
 * Coordinates seamlessly with Rough Notation (`AuditNotation`) so strokes draw
 * right after the annotated phrase settles.
 */
export function KineticText({
  id,
  segments,
  mode = "scroll-rise",
  as: Tag = "span",
  className,
  stagger,
  delay = 0,
  scrubStart = "top 88%",
  scrubEnd = "top 42%",
}: {
  id?: string;
  segments: KineticSegment[];
  mode?: KineticRevealMode;
  as?: "h1" | "h2" | "h3" | "p" | "span";
  className?: string;
  stagger?: number;
  delay?: number;
  scrubStart?: string;
  scrubEnd?: string;
}) {
  const { reducedMotion } = useMotionMode();
  const rootRef = useRef<HTMLElement>(null);
  const [notationReady, setNotationReady] = useState(false);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || reducedMotion) return;

    const words = Array.from(el.querySelectorAll<HTMLElement>("[data-kw]"));
    if (words.length === 0) return;

    let cancelled = false;
    let cleanup: (() => void) | undefined;

    if (mode === "hero") {
      const { gsap } = ensureCoreGsap();
      const ctx = gsap.context(() => {
        gsap.fromTo(
          words,
          { yPercent: 118, opacity: 0, rotateZ: 1.4 },
          {
            yPercent: 0,
            opacity: 1,
            rotateZ: 0,
            duration: 0.72,
            delay,
            stagger: stagger ?? 0.075,
            ease: "power4.out",
            clearProps: "transform",
            onComplete: () => {
              if (!cancelled) setNotationReady(true);
            },
          },
        );
      }, el);

      cleanup = () => ctx.revert();
    } else if (mode === "scroll-rise") {
      void (async () => {
        const { gsap } = await loadLandingGsap();
        if (cancelled || !rootRef.current) return;

        const ctx = gsap.context(() => {
          gsap.fromTo(
            words,
            { yPercent: 115, opacity: 0 },
            {
              yPercent: 0,
              opacity: 1,
              duration: 0.62,
              delay,
              stagger: stagger ?? 0.055,
              ease: "power3.out",
              clearProps: "transform",
              scrollTrigger: {
                trigger: el,
                start: "top 88%",
                once: true,
              },
              onComplete: () => {
                if (!cancelled) setNotationReady(true);
              },
            },
          );
        }, el);

        cleanup = () => ctx.revert();
      })();
    } else if (mode === "scroll-scrub") {
      void (async () => {
        const { gsap } = await loadLandingGsap();
        if (cancelled || !rootRef.current) return;

        const ctx = gsap.context(() => {
          gsap.fromTo(
            words,
            { opacity: 0.16, y: 7 },
            {
              opacity: 1,
              y: 0,
              stagger: stagger ?? 0.08,
              ease: "none",
              scrollTrigger: {
                trigger: el,
                start: scrubStart,
                end: scrubEnd,
                scrub: 0.5,
                invalidateOnRefresh: true,
                onUpdate: (self) => {
                  if (!cancelled) {
                    setNotationReady(self.progress >= 0.72);
                  }
                },
              },
            },
          );
        }, el);

        cleanup = () => ctx.revert();
      })();
    }

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [mode, reducedMotion, stagger, delay, scrubStart, scrubEnd]);

  const showNotation = reducedMotion || notationReady;
  const isMasked = mode !== "scroll-scrub";

  const renderWords = (text: string, wordClass?: string, segIdx = 0) => {
    const tokens = text.split(" ");
    return tokens.map((word, wIdx) => {
      const trailingSpace = wIdx < tokens.length - 1 ? " " : "";
      if (isMasked) {
        return (
          <Fragment key={`${segIdx}-${wIdx}`}>
            <span className="inline-block overflow-hidden align-bottom pb-[0.1em] -mb-[0.1em] pr-[0.04em] -mr-[0.04em]">
              <span
                data-kw
                className={cn("inline-block will-change-transform", wordClass)}
              >
                {word}
              </span>
            </span>
            {trailingSpace}
          </Fragment>
        );
      }

      return (
        <Fragment key={`${segIdx}-${wIdx}`}>
          <span
            data-kw
            className={cn("inline-block will-change-transform", wordClass)}
          >
            {word}
          </span>
          {trailingSpace}
        </Fragment>
      );
    });
  };

  return (
    <Tag id={id} ref={rootRef as never} className={className}>
      {segments.map((seg, idx) => {
        const spaceBefore = idx > 0 ? " " : "";
        if (seg.notation) {
          return (
            <Fragment key={idx}>
              {spaceBefore}
              <AuditNotation
                type={seg.notation.type ?? "underline"}
                tone={seg.notation.tone ?? "tick"}
                show={showNotation}
                strokeWidth={seg.notation.strokeWidth ?? 2}
                padding={seg.notation.padding ?? [1, 4]}
                duration={seg.notation.duration ?? 620}
              >
                <span className={seg.className}>
                  {renderWords(seg.text, seg.className, idx)}
                </span>
              </AuditNotation>
            </Fragment>
          );
        }

        return (
          <Fragment key={idx}>
            {spaceBefore}
            {renderWords(seg.text, seg.className, idx)}
          </Fragment>
        );
      })}
    </Tag>
  );
}
