"use client";

export interface LandingGsapBundle {
  gsap: typeof import("gsap").default;
  ScrollTrigger: typeof import("gsap/ScrollTrigger").ScrollTrigger;
}

const START_EVENTS = ["scroll", "wheel", "touchstart", "pointerdown", "pointermove", "keydown"] as const;

let storyStart: Promise<void> | null = null;
let bundle: Promise<LandingGsapBundle> | null = null;

/**
 * Resolves when the landing scroll story should be set up. Below 1024px everything it moves sits below the fold,
 * so it waits for the reader's first scroll, wheel, touch, pointer or key event and the first load of `/` spends
 * no main-thread time on ScrollTrigger or Lenis. Wide screens, where the hero's product window opens in its
 * scrubbed state above the fold, and pages that open already scrolled start at once.
 */
export function whenScrollStoryStarts(): Promise<void> {
  storyStart ??= new Promise((resolve) => {
    if (window.scrollY > 0 || window.matchMedia("(min-width: 1024px)").matches) {
      resolve();
      return;
    }
    const start = () => {
      for (const type of START_EVENTS) window.removeEventListener(type, start, true);
      resolve();
    };
    for (const type of START_EVENTS) window.addEventListener(type, start, { capture: true, passive: true });
  });
  return storyStart;
}

/**
 * GSAP core and ScrollTrigger for the landing page (`/`), imported once the scroll story starts.
 * The site footer imports this module on every route, so it must not import GSAP statically: only the review
 * screen loads GSAP core and Flip, through `ensureCoreGsap()` in `gsap.ts`.
 */
export function loadLandingGsap(): Promise<LandingGsapBundle> {
  bundle ??= whenScrollStoryStarts().then(async () => {
    const [{ default: gsap }, { ScrollTrigger }] = await Promise.all([
      import("gsap"),
      import("gsap/ScrollTrigger"),
    ]);
    gsap.registerPlugin(ScrollTrigger);
    return { gsap, ScrollTrigger };
  });
  return bundle;
}
