"use client";

import gsap from "gsap";
import { Flip } from "gsap/Flip";
import { useGSAP } from "@gsap/react";

let coreRegistered = false;

/**
 * GSAP core with Flip for the review screen.
 * The landing page loads its scroll motion from `landing-gsap.ts` instead.
 */
export function ensureCoreGsap() {
  if (!coreRegistered && typeof window !== "undefined") {
    gsap.registerPlugin(Flip, useGSAP);
    coreRegistered = true;
  }
  return { gsap, Flip, useGSAP };
}

export { gsap, Flip, useGSAP };
