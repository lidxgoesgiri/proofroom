"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { hasUnexportedDecisions } from "@/lib/store/run-store";

// Set once the first page has hydrated: every later Template mount is a client-side navigation.
let hydrated = false;

/**
 * Screen-to-screen entrance transition: rises 8px while fading in over 280ms (--ease-out).
 * Uses animation-fill-mode: backwards so no transform lingers on the wrapper after completion,
 * and skips transform on `/` so fixed ScrollTrigger pins and ProgressRail never inherit a transform containing block.
 * A first load paints the server-rendered screen at once instead: content that starts at opacity 0 is not
 * a contentful paint, so the entrance would hold back the largest contentful paint until the JavaScript has run.
 */
export default function Template({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isLanding = pathname === "/";
  const [navigated] = useState(() => hydrated);

  useEffect(() => {
    hydrated = true;
  }, []);

  // Decisions live only in this tab's sessionStorage until exported; let the browser warn before the tab closes.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (hasUnexportedDecisions()) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  return (
    <div className={isLanding || !navigated ? "flex flex-1 flex-col" : "pr-screen-enter flex flex-1 flex-col"}>
      {children}
    </div>
  );
}
