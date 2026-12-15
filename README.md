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

- App: <https://proofroom-delta.vercel.app>. *Try the demo* opens a recorded model run instantly; *Run live* reads
  the demo files with the free model again (about 20 seconds).
- API: <https://proofroom-api.vercel.app/api/v1/health>. The contract is [`api/openapi.yaml`](api/openapi.yaml).

Live runs are limited to 6 per 10 minutes per IP. The free OpenRouter models allow 50 requests a day (2 per run).
When the server has a Groq key too, Groq's free models take over at that limit (and the other way round); only when
every free model is unavailable does extraction fall back to regex, and the review screen says so. A founder can
also bring their own Groq or OpenRouter key for one run; it is never stored or logged.

## Status

| Part | State |
| --- | --- |
| Backend API (`backend/`) | Working: 5 endpoints, 9 rules, checkpoint gate, reports, demo data, tests, eval set of seven data rooms (two in narrative prose) |
| Frontend (`frontend/`) | Working: Next.js App Router landing scroll story (`/`), checkpoint review (`/review`), export report (`/report`), Vitest + Playwright e2e |
| API contract (`api/openapi.yaml`) | OpenAPI 3.1, linted by Redocly and Spectral (OWASP ruleset) |
| CI (`.github/workflows/ci.yml`) | ruff, pytest, pip-audit, bandit, contract lint, eval, frontend typecheck/lint/test/build |
| Deployment | Two Vercel projects from this repo: `proofroom` (root `frontend/`) and `proofroom-api` (root `backend/`); every push to `main` redeploys both |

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
G's first results were known.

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
frontend/   Next.js App Router UI, GSAP ScrollTrigger/Flip/SplitText, Lenis, tests
```

## Limits

Proofroom is not a legal, tax or accounting audit. It does not read bank statements, contracts, scanned PDFs or
spreadsheet formulas, and every report says so in a *Not checked* section.

## License

MIT
