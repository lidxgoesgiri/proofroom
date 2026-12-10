"use client";

import { useRef } from "react";
import { loadLandingGsap, useGSAP } from "@/lib/motion/gsap";
import { MOTION } from "@/lib/motion/tokens";
import { useMotionMode } from "@/lib/motion/use-motion-mode";
import { SourceBadge } from "@/components/tickmarks";
import { DEMO_SHEETS, STORY_SCENES } from "@/features/landing/story";

const scene = STORY_SCENES.dataRoom;

export function SceneDataRoom() {
  const sectionRef = useRef<HTMLElement>(null);
  const { reducedMotion, motionRevision } = useMotionMode();

  useGSAP(
    () => {
      if (reducedMotion) return;

      let cancelled = false;
      let mm: gsap.MatchMedia | null = null;

      void (async () => {
        const { gsap, ScrollTrigger } = await loadLandingGsap();
        if (cancelled || !sectionRef.current) return;

        const root = sectionRef.current;
        const cards = gsap.utils.toArray<HTMLElement>("[data-room-card]", root);
        const rings = gsap.utils.toArray<SVGCircleElement>("[data-room-badge] circle", root);
        const folderLid = root.querySelector<HTMLElement>("[data-folder-lid]");

        mm = gsap.matchMedia();

        // Desktop: 80vh pin & scrub
        mm.add(MOTION.scroll.desktopMedia, () => {
          rings.forEach((circle) => {
            const len = circle.getTotalLength();
            gsap.set(circle, { strokeDasharray: len, strokeDashoffset: len });
          });

          const tl = gsap.timeline({
            defaults: { ease: MOTION.ease.scrub },
            scrollTrigger: {
              trigger: root,
              start: "top top",
              end: () => `+=${Math.round(window.innerHeight * scene.vhFactor)}`,
              pin: true,
              scrub: MOTION.scroll.scrub,
              anticipatePin: MOTION.scroll.anticipatePin,
              invalidateOnRefresh: true,
              onEnter: () => gsap.set(cards, { willChange: "transform" }),
              onLeave: () => gsap.set(cards, { willChange: "auto" }),
              onEnterBack: () => gsap.set(cards, { willChange: "transform" }),
              onLeaveBack: () => gsap.set(cards, { willChange: "auto" }),
            },
          });

          if (folderLid) {
            tl.to(folderLid, { y: -10, opacity: 0.75, duration: 0.25 }, 0);
          }

          // Four sheets emerge from stacked folder into 2x2 spread
          cards.forEach((card, i) => {
            const xOffset = (i % 2 === 0 ? 1 : -1) * 32;
            const yOffset = i < 2 ? 36 : -24;
            const rot = (i - 1.5) * 2.5;
            tl.from(
              card,
              {
                x: xOffset,
                y: yOffset,
                rotation: rot,
                scale: MOTION.shift.scaleFrom,
                opacity: 0.2,
                duration: 0.55,
              },
              0.08 + i * 0.07,
            );
          });

          // Draw A–D source circles in corners
          rings.forEach((circle, i) => {
            tl.to(
              circle,
              {
                strokeDashoffset: 0,
                duration: 0.25,
              },
              0.52 + i * 0.08,
            );
          });
        });

        // Mobile (<=767px): no pin, play once on enter & reverse on scroll up
        mm.add(MOTION.scroll.mobileMedia, () => {
          const tl = gsap.timeline({
            defaults: { ease: MOTION.ease.gsapOut },
            scrollTrigger: {
              trigger: root,
              start: "top 80%",
              toggleActions: "play none none reverse",
            },
          });

          tl.from(cards, {
            y: MOTION.shift.screen,
            opacity: 0,
            scale: MOTION.shift.scaleFrom,
            duration: MOTION.dur.panel,
            stagger: MOTION.stagger.list,
          });
        });

        ScrollTrigger.sort();
        ScrollTrigger.refresh();
      })();

      return () => {
        cancelled = true;
        mm?.revert();
      };
    },
    { scope: sectionRef, dependencies: [reducedMotion, motionRevision], revertOnUpdate: true },
  );

  return (
    <section
      id={scene.id}
      ref={sectionRef}
      data-scene="data-room"
      aria-labelledby="heading-data-room"
      className="flex min-h-[100dvh] items-center border-b border-rule bg-sheet py-12 md:py-16"
    >
      <div className="workpaper-container">
        <div className="workpaper-grid items-start">
          <div className="workpaper-main space-y-6">
            <div className="space-y-2">
              <p className="text-[13px] font-medium text-graphite">
                Step 1 of 5 · {scene.label}
              </p>
              <h2
                id="heading-data-room"
                className="font-display text-[31px] font-bold text-ink sm:text-[39px]"
              >
                {scene.headline}
              </h2>
            </div>

            {/* Folder Header + 4 Tactile Workpaper Sheets */}
            <div className="space-y-3">
              <div
                data-folder-lid
                className="inline-flex items-center gap-2 rounded-t-md border border-b-0 border-rule bg-paper px-4 py-2 text-[13px] font-semibold text-ink"
              >
                <span>Brindille SAS — Seed Data Room</span>
                <span className="tabular-nums text-graphite">4 inputs · &lt; 4 MB</span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {DEMO_SHEETS.map((sheet) => (
                  <article
                    key={sheet.code}
                    data-room-card
                    className="workpaper-sheet flex flex-col justify-between p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[16px] text-ink">
                            {sheet.filename}
                          </p>
                          <p className="text-[13px] text-graphite">
                            {sheet.kindLabel} · {sheet.period}
                          </p>
                        </div>
                        <span data-room-badge>
                          <SourceBadge code={sheet.code} size="md" />
                        </span>
                      </div>

                      <ul className="mt-3 space-y-1.5 border-t border-rule pt-3 text-[13px] tabular-nums text-ink">
                        {sheet.excerpt.map((line) => (
                          <li key={line} className="truncate">
                            {line}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <p className="mt-3 border-t border-rule pt-2 text-[13px] text-graphite">
                      {sheet.handledBy}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          </div>

          <div className="workpaper-margin space-y-4 md:pt-10">
            <p className="prose-measure text-[15px] leading-[1.55] text-graphite">
              {scene.marginNote}
            </p>
            <div className="rounded-md border border-rule bg-paper p-3.5 text-[13px] text-graphite">
              <p className="font-semibold text-ink">Privacy boundary</p>
              <p className="mt-1">
                Only deck and investor update text is read by the language model.
                <code className="mx-1 font-mono text-[12px] text-ink">cap_table.csv</code>
                and
                <code className="mx-1 font-mono text-[12px] text-ink">financial_model.csv</code>
                stay inside Python code.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
