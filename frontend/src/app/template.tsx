"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { hasUnexportedDecisions } from "@/lib/store/run-store";

/**
 * Screen-to-screen entrance transition: rises 8px while fading in over 280ms (--ease-out).
 * Uses animation-fill-mode: backwards so no transform lingers on the wrapper after completion,
 * and skips transform on `/` so fixed ScrollTrigger pins and ProgressRail never inherit a transform containing block.
 */
export default function Template({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isLanding = pathname === "/";

  // Decisions live only in this tab's sessionStorage until exported; let the browser warn before the tab closes.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (hasUnexportedDecisions()) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  return (
    <div className={isLanding ? "flex flex-1 flex-col" : "pr-screen-enter flex flex-1 flex-col"}>
      {children}
    </div>
  );
}
