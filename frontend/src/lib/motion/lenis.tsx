"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import type Lenis from "lenis";
import { loadLandingGsap, whenScrollStoryStarts } from "@/lib/motion/landing-gsap";
import { useMotionMode } from "@/lib/motion/use-motion-mode";

interface LandingScrollContextValue {
  // immediate: jump without the eased glide, for direct manipulation such as a range slider.
  scrollTo: (target: string | HTMLElement | number, options?: { immediate?: boolean }) => void;
}

const LandingScrollContext = createContext<LandingScrollContextValue>({
  scrollTo: (target) => {
    if (typeof window === "undefined") return;
    if (typeof target === "number") {
      window.scrollTo({ top: target, behavior: "auto" });
      return;
    }
    const el = typeof target === "string" ? document.querySelector(target) : target;
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ behavior: "auto", block: "start" });
    }
  },
});

export function useLandingScroll() {
  return useContext(LandingScrollContext);
}

/**
 * Landing-only Lenis smooth scrolling synchronized with GSAP ticker and ScrollTrigger.
 * Never initialized when reduced motion is active.
 */
export function LandingLenisProvider({ children }: { children: ReactNode }) {
  const { reducedMotion } = useMotionMode();
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    if (reducedMotion || typeof window === "undefined") {
      lenisRef.current?.destroy();
      lenisRef.current = null;
      return;
    }

    let cancelled = false;
    let rafCallback: ((time: number) => void) | null = null;
    let activeGsap: typeof import("gsap").default | null = null;

    void (async () => {
      const [{ default: LenisCtor }, { gsap, ScrollTrigger }] = await Promise.all([
        whenScrollStoryStarts().then(() => import("lenis")),
        loadLandingGsap(),
      ]);

      if (cancelled) return;

      const lenis = new LenisCtor({
        lerp: 0.1,
        smoothWheel: true,
      });

      lenisRef.current = lenis;
      activeGsap = gsap;

      lenis.on("scroll", ScrollTrigger.update);

      rafCallback = (time: number) => {
        lenis.raf(time * 1000);
      };

      gsap.ticker.add(rafCallback);
      gsap.ticker.lagSmoothing(0);
    })();

    return () => {
      cancelled = true;
      if (activeGsap && rafCallback) {
        activeGsap.ticker.remove(rafCallback);
      }
      if (lenisRef.current) {
        lenisRef.current.destroy();
        lenisRef.current = null;
      }
    };
  }, [reducedMotion]);

  const scrollTo = useCallback(
    (target: string | HTMLElement | number, options?: { immediate?: boolean }) => {
      if (reducedMotion || !lenisRef.current) {
        if (typeof target === "number") {
          window.scrollTo({ top: target, behavior: "auto" });
          return;
        }
        const el = typeof target === "string" ? document.querySelector(target) : target;
        if (el instanceof HTMLElement) {
          el.scrollIntoView({ behavior: "auto", block: "start" });
        }
        return;
      }

      lenisRef.current.scrollTo(target, {
        // Lenis adds the offset to numeric targets too; only element targets need room for the sticky header.
        offset: typeof target === "number" ? 0 : -72,
        duration: 0.9,
        immediate: options?.immediate,
      });
    },
    [reducedMotion],
  );

  return (
    <LandingScrollContext.Provider value={{ scrollTo }}>
      {children}
    </LandingScrollContext.Provider>
  );
}
