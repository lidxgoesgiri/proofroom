/**
 * Motion tokens mirrored from globals.css for GSAP timelines and tweens.
 * Components import from here instead of writing inline durations or easings.
 */
export const MOTION = {
  dur: {
    micro: 0.12,
    ui: 0.2,
    panel: 0.28,
    exit: 0.16,
    panelExit: 0.224,
    hero: 1.2,
  },
  ease: {
    out: "cubic-bezier(0.23, 1, 0.32, 1)",
    inOut: "cubic-bezier(0.645, 0.045, 0.355, 1)",
    expressive: "cubic-bezier(0.4, 0.14, 0.3, 1)",
    gsapOut: "power3.out",
    gsapInOut: "power2.inOut",
    gsapExpressive: "power3.out",
    scrub: "none",
  },
  stagger: {
    list: 0.04,
    maxItems: 8,
  },
  shift: {
    screen: 8,
    card: 4,
    scaleFrom: 0.95,
  },
  scroll: {
    scrub: 1,
    anticipatePin: 1,
    desktopMedia: "(min-width: 768px)",
    mobileMedia: "(max-width: 767px)",
  },
} as const;
