"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";
import { useMotionMode } from "@/lib/motion/use-motion-mode";
import { cn } from "@/lib/utils";

/**
 * Tactile cursor-tracking specular sheen surface (Linear / Raycast hardware craft).
 * Updates CSS custom properties directly on the DOM node (zero React re-renders).
 */
export function SpotlightCard({
  children,
  className,
  as: Tag = "article",
  "data-bento-card": dataBentoCard,
}: {
  children: ReactNode;
  className?: string;
  as?: "article" | "div" | "section";
  "data-bento-card"?: boolean | "";
}) {
  const { reducedMotion } = useMotionMode();
  const ref = useRef<HTMLElement>(null);

  const handlePointerMove = (e: PointerEvent<HTMLElement>) => {
    if (reducedMotion || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    ref.current.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
    ref.current.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
  };

  return (
    <Tag
      ref={ref as never}
      data-bento-card={dataBentoCard !== undefined ? "" : undefined}
      onPointerMove={handlePointerMove}
      className={cn("pr-spotlight-card saas-card-interactive relative overflow-hidden", className)}
    >
      {children}
    </Tag>
  );
}
