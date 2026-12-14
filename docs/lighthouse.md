# Lighthouse Mobile Audit

Measured on December 14, 2026 against the Next.js production build (`next build` + `next start`) with Lighthouse
13.8.0, default mobile emulation (4× CPU slowdown, slow 4G), headless Chrome on a Windows laptop. Each route was
audited three times; the table shows the run with the median Performance score. Scores move by several points
between runs on the same build, so the three Performance scores are listed too.

| Route | Performance (median; runs) | Accessibility | Best Practices | SEO | LCP | CLS | TBT |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `/` (Landing) | 79 (74, 81, 79) | 97 | 100 | 100 | 0.9 s | 0 | 955 ms |
| `/workspace` | 80 (58, 83, 80) | 100 | 100 | 100 | 3.7 s | 0 | 378 ms |
| `/review` | 97 (99, 93, 97) | 100 | 100 | 100 | 1.1 s | 0 | 196 ms |
| `/report` | 93 (81, 93, 98) | 100 | 100 | 100 | 0.9 s | 0.047 | 294 ms |

`/review` and `/report` were audited in their empty state (no run in the browser session), as a first visit sees them.

## Targets (UI-10)

- Performance ≥ 90 on every route: **Pass on `/review` (97) and `/report` (93); miss on `/` (79) and `/workspace`
  (80).** Both misses come from main-thread work, not layout: total blocking time on `/` (the GSAP scroll story) and
  a late largest contentful paint on `/workspace` (3.7 s).
- Accessibility ≥ 95 on every route: **Pass (97–100).** The three points lost on `/` are colour-contrast findings on
  scroll-scrubbed headline words that start dimmed and brighten as the page scrolls; Lighthouse audits them in their
  first, dimmed frame.
- CLS ≤ 0.1 on every route: **Pass (0–0.047).**

## Notes

- ScrollTrigger, SplitText and Lenis are dynamically imported only on `/`. `/review` and `/report` load only GSAP core
  and Flip.
- Fonts (`Plus Jakarta Sans`, `Instrument Serif` and `JetBrains Mono`) are self-hosted via `next/font`.
- The previous audit (December 10, before the December 11 redesign) scored `/` 93, `/review` 100 and `/report` 93 on
  Performance. The redesigned landing page has not yet been optimized for total blocking time.
