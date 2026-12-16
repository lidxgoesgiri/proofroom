# Proofroom

**AI reads. Code checks. You decide.**

Proofroom checks a pre-seed or seed data room before due diligence. It reads four founder documents (cap table,
financial model, deck text, recent investor updates), finds numbers that contradict each other, and asks the founder
to decide the correct value and name the evidence. The fact sheet can only be exported once every critical
contradiction has a decision.

| Step | Done by | What the founder decides |
| --- | --- | --- |
| Read numbers from deck and updates | LLM (Groq free plan or OpenRouter free models, failing over to each other), regex fallback | — |
| Read cap table and financial model | Code (CSV) | — |
| Normalize units, match documents, recompute derived numbers | Code (9 deterministic rules) | — |
| Set the correct number | — | Value, definition and evidence |
| Fix documents and share the data room | — | Everything; Proofroom never acts outside |

Built for the [AI Agents for Founders Challenge — HETIC 2026](https://ai-agents-founders-hetic-26.devpost.com/).

## Try it

- App: <https://proofroom-delta.vercel.app>.
  - *Try the demo* opens a signed, recorded model run of the demo data room instantly. It makes no model call and uses
    no quota, so it works at any hour, even when every free model is at its daily limit.
  - *Run live* reads the demo files with the free model again (about 20 seconds).
  - `/workspace` checks your own files (CSV, Markdown or text PDF) and accepts your own Groq or OpenRouter key for
    one run (sent as `X-Groq-Key` or `X-OpenRouter-Key`).
- API: <https://proofroom-api.vercel.app/api/v1/health>. The contract is [`api/openapi.yaml`](api/openapi.yaml).

Live runs are limited to 6 per 10 minutes per IP. The free OpenRouter models allow 50 requests a day (2 per run).
When the server has a Groq key too, Groq's free models take over at that limit (and the other way round); only when
every free model is unavailable does extraction fall back to regex, and the review screen says so. A founder can
also bring their own Groq or OpenRouter key for one run; it is never stored or logged.

## Status

| Part | State |
| --- | --- |
| Backend API (`backend/`) | Working: 5 endpoints, 9 rules, checkpoint gate, reports, demo data, tests, eval set of eight data rooms (A–C core, D regression, E prompt-injection, F and G narrative prose, H written by an outside tester) |
| Frontend (`frontend/`) | Working: Next.js App Router landing scroll story (`/`), upload and bring-your-own-key workspace (`/workspace`), checkpoint review (`/review`), export report (`/report`), custom 404, Vitest + Playwright e2e |
| API contract (`api/openapi.yaml`) | OpenAPI 3.1, linted by Redocly and Spectral (OWASP ruleset) |
| CI (`.github/workflows/ci.yml`) | ruff, pytest, pip-audit, bandit, contract lint, Postman sync check, eval (regex and recorded replies), frontend typecheck/lint/test/build, Playwright e2e |
| Deployment | Two Vercel projects from this repo: `proofroom` (root `frontend/`) and `proofroom-api` (root `backend/`); every push to `main` redeploys both |

## Submission documents

| Document | What it covers |
| --- | --- |
| [AI Disclosure Statement](docs/submission/ai-disclosure.md) | Every runtime model, provider and plan, calls and tokens per run, and the tools used to build Proofroom |
| [Time-Saved Report](docs/submission/time-saved-report.md) | Four people timed searching room H by hand (median 24.2 min) vs Proofroom's run on the same room (about 33 s), with what was and was not measured |
| [Human Judgment](docs/submission/human-judgment.md) | What the code does, what the founder decides, and the nine checkpoint rules, with the export gate enforced on the server |
| [Responsible AI](docs/submission/responsible-ai.md) | Data used, privacy, reliability safeguards including prompt-injection defence, known limits, failure cases and bias |
| [Evaluation](docs/eval.md) | Reproducible benchmark on rooms A–H, before and after extractor 2.3.0, including the narrative-prose rooms F and G and room H, written by an outside tester |
| [Lighthouse audit](docs/lighthouse.md) | Lighthouse scores, live response times and the content security policy on Vercel |

## Declared third-party libraries and components

The challenge allows pre-existing libraries, templates and open-source components when they are declared. Proofroom
uses these, as listed in [`backend/pyproject.toml`](backend/pyproject.toml),
[`frontend/package.json`](frontend/package.json) and [`api/package.json`](api/package.json):

| Area | Libraries |
| --- | --- |
| Backend runtime | FastAPI, Pydantic, python-multipart, httpx, pdfplumber |
| Backend tests, security and local server | pytest, Hypothesis, Ruff, Bandit, pip-audit, jsonschema, PyYAML, Uvicorn |
| Frontend runtime | Next.js 16, React 19 (`react`, `react-dom`), GSAP (`gsap`, `@gsap/react`), Lenis, Lucide React, `react-rough-notation`, `clsx`, `tailwind-merge`, `class-variance-authority` |
| Frontend build, tests and lint | Tailwind CSS v4 (`@tailwindcss/postcss`), TypeScript with `@types/node`, `@types/react` and `@types/react-dom`, ESLint (`eslint-config-next`), Vitest (`@vitejs/plugin-react`, jsdom), Testing Library (`@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`), Playwright |
| API contract tooling | Redocly CLI, Stoplight Spectral with `@stoplight/spectral-owasp-ruleset`, `openapi-to-postmanv2` |
| Packaging and CI | uv (Python dependencies and lockfile), GitHub Actions `actions/checkout`, `actions/setup-node` and `astral-sh/setup-uv` |
| Fonts | Instrument Serif, Plus Jakarta Sans and JetBrains Mono (Google Fonts, loaded with `next/font`) |
| Scaffolding | Next.js project defaults (`create-next-app`) and the shadcn/ui setup (`components.json`, the `cn` class helper); the UI components themselves were written for Proofroom |

Everything else in this repository, including the application code, reconciliation rules, UI components, demo and
evaluation data rooms and documentation, was written for Proofroom during the submission period (first commit on
10 Dec 2026).

## Architecture

```mermaid
flowchart LR
  B[Browser] -- multipart files --> R[POST /runs]
  subgraph API[FastAPI on Vercel, stateless]
    R --> I[ingest: CSV + Markdown/PDF text]
    I --> X[extract: LLM JSON, quotes verified]
    X -. 429 / error .-> RX[regex fallback]
    I --> N[normalize: €, k/M, French formats, months]
    X --> N
    RX --> N
    N --> C[reconcile: 9 rules]
    C --> S[sign result with HMAC]
    P[POST /runs/preview] --> IM[impact preview]
    E[POST /exports] --> G{gate: critical decided + evidence?}
    G -- no --> E422[422 problem+json]
    G -- yes --> RP[fact sheet, readiness report, fix list, decision log]
  end
  X -- deck + updates text only --> GQ[Groq free plan: gpt-oss-20b, backup qwen3.8-27b]
  X -. LLM_PROVIDER=openrouter, or failover .-> OR[OpenRouter free models: nemotron-3.5-super-vl, backup gemma-4-31b-it]
  X -. local mode .-> OL[Ollama gpt-oss-20b]
  S -- signed RunResult --> B
  B -- run + decisions --> E
```

Evaluation ([docs/eval.md](docs/eval.md)): on the demo, clean and French-format rooms the free model finds every
planted contradiction with no false alarm. On two rooms written as narrative prose, extractor 2.3.0 finds 13 of 16
and 14 of 15 (regex alone: 8 and 11), still with no false alarm: verification drops any figure it cannot trace to a
verbatim quote. Neither room is held out for 2.3.0: F's misses chose its two changes, and they were finished after
G's first results were known. Room H was written by an outside tester with their own answer key. Proofroom found 7
of its 12 contradictions on first contact and 8 with extractor 2.3.1. The other four are outside what it checks:
quarter totals, gross margin, ARPA within tolerance, and a sentence denying a SAFE that the cap table lists.

Only the extract module calls an LLM, and it only sends deck and update text. Cap table and financial model never
leave the backend. There is no database and no file storage: the browser keeps the signed run result, and the
backend verifies the signature and recomputes all matching on every preview and export.

## Run the backend locally

```bash
cd backend
uv sync
cp .env.example .env          # optional: set LLM_PROVIDER and its key; without a key extraction runs in regex mode
uv run --env-file .env uvicorn app.main:app --reload
```

Then try the demo:

```bash
curl localhost:8000/api/v1/health
curl localhost:8000/api/v1/demo
```

Tests, lint and the evaluation set:

```bash
cd backend
uv run pytest -q
uv run ruff check .
uv run python cmd/eval.py          # fails if recall < 90% for any rule
cd ../api && npm ci && npm run lint
```

See [backend/README.md](backend/README.md) for the API walk-through and [docs/](docs/) for the submission
sections.

## Run the frontend locally

```bash
cd frontend
npm ci
cp .env.example .env.local    # defaults NEXT_PUBLIC_API_URL to http://127.0.0.1:8000
npm run dev
```

Open `http://localhost:3000`. Requests to `/api/v1/*` are proxied to the local FastAPI backend via `frontend/next.config.ts`.

Frontend checks:

```bash
cd frontend
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e              # Playwright desktop + mobile + reduced-motion checks
```

## Repository layout

```text
api/        OpenAPI 3.1 contract and lint config (source of truth)
backend/    FastAPI app, demo data, eval data rooms, tests
docs/       Evaluation report, Lighthouse audit, and Devpost submission sections
frontend/   Next.js App Router UI, GSAP ScrollTrigger/Flip, Lenis, tests
```

## Limits

Proofroom is not a legal, tax or accounting audit. It does not read bank statements, contracts, scanned PDFs or
spreadsheet formulas, and every report says so in a *Not checked* section.

## License

MIT
