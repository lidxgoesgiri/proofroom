# Lighthouse Mobile Audit

Measured on December 14, 2026 against the Next.js production build (`next build` + `next start`) with Lighthouse
13.8.0, default mobile emulation (4× CPU slowdown, slow 4G), headless Chrome on a Windows laptop. Each route was
audited three times; the table shows the run with the median Performance score. Scores move by several points
between runs on the same build, so the three Performance scores are listed too.

| Route | Performance (median; runs) | Accessibility | Best Practices | SEO | LCP | CLS | TBT |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `/` (Landing) | 98 (98, 98, 100) | 97 | 100 | 100 | 1.8 s | 0 | 17 ms |
| `/workspace` | 100 (100, 100, 100) | 100 | 100 | 100 | 0.8 s | 0 | 25 ms |
| `/review` | 100 (100, 100, 81) | 100 | 100 | 100 | 0.8 s | 0 | 27 ms |
| `/report` | 100 (100, 100, 99) | 100 | 100 | 100 | 0.8 s | 0.047 | 47 ms |

`/review` and `/report` were audited in their empty state (no run in the browser session), as a first visit sees them.
The third `/review` run (81) met a burst of background load on the machine; the old build's run next to it scored 83.

## Targets (UI-10)

- Performance ≥ 90 on every route: **Pass (98–100).**
- Accessibility ≥ 95 on every route: **Pass (97–100).** The three points lost on `/` are colour-contrast findings on
  the walkthrough's two inactive chapter cards, which stay dimmed (55% opacity) until the scroll reaches them.
- CLS ≤ 0.1 on every route: **Pass (0–0.047).**

## Changes since the first December 14 audit

The first audit that day scored `/` 79 (total blocking time 955 ms) and `/workspace` 80 (largest contentful paint
3.7 s). Changes since then:

- **`/workspace`.** The server already rendered the whole upload screen, but every screen except `/` faded in from
  opacity 0 on load. Chrome does not count content at opacity 0 as a contentful paint, so the largest contentful
  paint waited for the JavaScript. The entrance now plays only when you move between screens; a first load of
  `/workspace`, `/review` or `/report` paints at once.
- **`/`.** The scroll story (ScrollTrigger tweens, the pinned walkthrough, Lenis smooth scrolling) was set up right
  after hydration, in one long task. Below 1024 px wide everything it moves sits below the fold, so it now starts on
  the first scroll, touch, pointer or key event. Wider screens still set it up at once, because the hero's product
  window opens in its scrubbed state.
- **Every route.** The footer no longer pulls GSAP into screens that do not animate with it, the unused SplitText
  plugin is gone, and number formatters are built on first use instead of at page load.

The old and new builds were audited in alternation on the same machine. Medians, old → new: `/` 100 → 98,
`/workspace` 90 → 100, `/review` 100 → 100, `/report` 100 → 100. The old `/` passes here because most of the first
audit's total blocking time came from other programs running on the laptop: Lighthouse multiplies all main-thread
time it observes, not only the page's own. With the CPU slowdown raised from 4× to 8× to stand in for a busier
machine, the medians were `/` 85 → 97 and `/workspace` 86 → 91.

On `/`, two of the three new runs put first and largest contentful paint at 1.8 s, against 0.9 s for the old build,
though both builds present their first frame at the same moment (about 0.3 s, unthrottled). The new page hydrates
sooner, so Next.js starts prefetching the linked routes before headless Chrome presents that frame, and Lighthouse's
simulation then counts those prefetches toward the first paint. The third run, where the prefetch started later,
scored 100 with 0.9 s.

## December 15: nonce-based Content Security Policy

Scripts are now allowed by a nonce that `src/proxy.ts` generates for every page request, instead of
`'unsafe-inline'`. A nonce has to be unique per response, so every page now renders on request rather than at
build time. The build before this change and the build after it were audited in alternation on the same machine
(Performance category only, three runs each, medians):

| Route | Performance before → after | Server response time before → after |
| --- | ---: | ---: |
| `/` (Landing) | 98 → 100 | 4 ms → 10 ms |
| `/workspace` | 100 → 100 | 3 ms → 8 ms |
| `/review` | 100 → 100 | 3 ms → 9 ms |
| `/report` | 100 → 100 | 2 ms → 9 ms |

These are `next start` figures on a laptop. On Vercel the pages are no longer served from the CDN cache: each
page request runs the proxy and a server render in the function region (`iad1`). Measured through Vercel's `sin1`
edge on December 15, alternating requests to production (static) and the preview deployment of this change:

| Route | Time to first byte, production → preview (median of 10 warm requests) | First request, production → preview |
| --- | ---: | ---: |
| `/` (Landing) | 124 ms → 636 ms | 122 ms → 934 ms |
| `/workspace` | 126 ms → 623 ms | 453 ms → 895 ms |
| `/review` | 120 ms → 629 ms | 454 ms → 635 ms |
| `/report` | 123 ms → 620 ms | 425 ms → 895 ms |

Lighthouse still scores 99–100 on both deployments: its simulation estimates the server response at about 30 ms and
does not carry the slower document over, so the table above is the measure that counts. Visitors near `iad1` wait
less than this; that was not measured. The nonce stays: removing `'unsafe-inline'` from `script-src` is worth the
extra half second through a distant edge.

## Notes

- ScrollTrigger and Lenis are dynamically imported only on `/`. Only `/review` loads GSAP core and Flip;
  `/workspace` and `/report` load no GSAP.
- Fonts (`Plus Jakarta Sans`, `Instrument Serif` and `JetBrains Mono`) are self-hosted via `next/font`.
- The December 10 audit, before the December 11 redesign, scored `/` 93, `/review` 100 and `/report` 93 on
  Performance.
