"use client";

import gsap from "gsap";
import { Flip } from "gsap/Flip";
import { useGSAP } from "@gsap/react";

let coreRegistered = false;
let landingRegistered = false;

export function ensureCoreGsap() {
  if (!coreRegistered && typeof window !== "undefined") {
    gsap.registerPlugin(Flip, useGSAP);
    coreRegistered = true;
  }
  return { gsap, Flip, useGSAP };
}

export interface LandingGsapBundle {
  gsap: typeof gsap;
  Flip: typeof Flip;
  ScrollTrigger: typeof import("gsap/ScrollTrigger").ScrollTrigger;
  SplitText: typeof import("gsap/SplitText").SplitText;
}

/**
 * Dynamically loads ScrollTrigger and SplitText only on the landing page (`/`).
 * Review and Report routes import only ensureCoreGsap().
 */
export async function loadLandingGsap(): Promise<LandingGsapBundle> {
  ensureCoreGsap();
  const [{ ScrollTrigger }, { SplitText }] = await Promise.all([
    import("gsap/ScrollTrigger"),
    import("gsap/SplitText"),
  ]);

  if (!landingRegistered && typeof window !== "undefined") {
    gsap.registerPlugin(ScrollTrigger, SplitText);
    landingRegistered = true;
  }

  return { gsap, Flip, ScrollTrigger, SplitText };
}

export { gsap, Flip, useGSAP };
