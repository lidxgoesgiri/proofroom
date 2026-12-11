"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { RoughNotation } from "react-rough-notation";
import type { types as NotationType } from "react-rough-notation/dist/RoughNotation/types";
import { useMotionMode } from "@/lib/motion/use-motion-mode";
import { cn } from "@/lib/utils";

export type NotationTone = "tick" | "redline" | "highlight" | "ink";

const TONE_COLORS: Record<"dark" | "light", Record<NotationTone, string>> = {
  dark: {
    tick: "#34D399",
    redline: "#F87171",
    highlight: "rgba(217, 165, 32, 0.30)",
    ink: "rgba(245, 245, 242, 0.34)",
  },
  light: {
    tick: "#157A4F",
    redline: "#C2303A",
    highlight: "rgba(249, 236, 184, 0.88)",
    ink: "rgba(20, 20, 19, 0.28)",
  },
};

const noopSubscribe = () => () => {};
const getClientMounted = () => true;
const getServerMounted = () => false;

/**
 * Theme-aware Rough Notation wrapper anchored inside a local `relative inline-block`
 * container so annotations remain locked to text through scroll scrubbing, pinning,
 * and Dark/Light theme switches. Respects reduced-motion preferences automatically.
 */
export function AuditNotation({
  children,
  type = "underline",
  tone = "tick",
  show,
  triggerOnView = false,
  delay = 0,
  duration = 650,
  strokeWidth = 1.8,
  padding = [1, 4],
  iterations = 2,
  multiline = false,
  brackets,
  className,
}: {
  children: ReactNode;
  type?: NotationType;
  tone?: NotationTone;
  show?: boolean;
  triggerOnView?: boolean;
  delay?: number;
  duration?: number;
  strokeWidth?: number;
  padding?: number | [number, number] | [number, number, number, number];
  iterations?: number;
  multiline?: boolean;
  brackets?: "left" | "right" | "top" | "bottom" | Array<"left" | "right" | "top" | "bottom">;
  className?: string;
}) {
  const { theme, reducedMotion } = useMotionMode();
  const mounted = useSyncExternalStore(noopSubscribe, getClientMounted, getServerMounted);
  const hostRef = useRef<HTMLSpanElement>(null);
  const [inView, setInView] = useState(!triggerOnView);

  useEffect(() => {
    if (!triggerOnView || inView) return;
    const node = hostRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.35, rootMargin: "0px 0px -8% 0px" },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [triggerOnView, inView]);

  const resolvedShow =
    mounted && (typeof show === "boolean" ? show : triggerOnView ? inView : true);

  const color = TONE_COLORS[theme][tone];

  return (
    <span ref={hostRef} className={cn("relative inline-block", className)}>
      <RoughNotation
        type={type}
        show={resolvedShow}
        color={color}
        strokeWidth={strokeWidth}
        padding={padding}
        iterations={iterations}
        multiline={multiline}
        brackets={brackets}
        animate={!reducedMotion}
        animationDelay={reducedMotion ? 0 : delay}
        animationDuration={reducedMotion ? 0 : duration}
      >
        {children}
      </RoughNotation>
    </span>
  );
}
