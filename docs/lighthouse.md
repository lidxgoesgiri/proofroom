# Lighthouse Mobile Audit

Measured locally against the Next.js production build (`next build` + `next start`) with Chrome headless mobile emulation on December 10, 2026, before the December 11 redesign. The redesigned screens and `/workspace` have not been re-measured.

| Route | Performance | Accessibility | Best Practices | SEO | LCP | CLS | TBT |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `/` (Landing) | 93 | 100 | 100 | 100 | 0.8 s | 0 | 330 ms |
| `/review` | 100 | 100 | 100 | 100 | 0.8 s | 0 | 60 ms |
| `/report` | 93 | 100 | 100 | 100 | 3.2 s | 0 | 90 ms |

## Targets (UI-10)

- Landing Performance ≥ 90: **Pass (93)**
- Accessibility ≥ 95 across all screens: **Pass (100 on `/`, `/review`, `/report`)**
- Landing LCP ≤ 2.5 s: **Pass (0.8 s)**
- CLS ≤ 0.1 across all screens: **Pass (0)**

## Notes

- ScrollTrigger, SplitText, and Lenis are dynamically imported only on `/`. `/review` and `/report` load only GSAP core and Flip.
- Fonts (`Plus Jakarta Sans`, `Instrument Serif` and `JetBrains Mono`) are self-hosted via `next/font`.
- `/report` reads the `?exported=1` toast query parameter inside a `<Suspense>` boundary, which accounts for its client-rendered LCP while keeping CLS at 0 and Performance at 93.
