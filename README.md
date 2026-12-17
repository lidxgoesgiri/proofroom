<div align="center">

# Proofroom

**AI reads. Code checks. You decide.**

[![Live app](https://img.shields.io/badge/Live_app-proofroom--delta.vercel.app-157A4F?style=flat-square&logo=vercel&logoColor=white)](https://proofroom-delta.vercel.app)
[![Demo video](https://img.shields.io/badge/Demo_video-2%3A47-C2303A?style=flat-square&logo=youtube&logoColor=white)](https://youtu.be/IxKR0OWdgds)
[![CI](https://img.shields.io/github/actions/workflow/status/lidxgoesgiri/proofroom/ci.yml?branch=main&style=flat-square&label=CI&logo=githubactions&logoColor=white)](https://github.com/lidxgoesgiri/proofroom/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-1F2937?style=flat-square)](LICENSE)
[![HETIC 2026](https://img.shields.io/badge/HETIC_2026-AI_Agents_for_Founders-1F2937?style=flat-square)](https://ai-agents-founders-hetic-26.devpost.com/)

[Live app](https://proofroom-delta.vercel.app) · [Demo video](https://youtu.be/IxKR0OWdgds) ·
[API health](https://proofroom-api.vercel.app/api/v1/health) · [Evaluation](docs/eval.md)

</div>

Proofroom checks a pre-seed or seed data room before due diligence. It reads four founder documents (cap table,
financial model, deck text, recent investor updates), finds numbers that contradict each other, and asks the founder
to decide the correct value and name the evidence.

The fact sheet can only be exported once every critical contradiction has a decision. Built for the
[AI Agents for Founders Challenge — HETIC 2026](https://ai-agents-founders-hetic-26.devpost.com/).

## 🎬 Demo Video (2:47)

[![Watch the Proofroom demo video (2:47)](https://img.youtube.com/vi/IxKR0OWdgds/maxresdefault.jpg)](https://youtu.be/IxKR0OWdgds)

Numbers drift between four documents. Then the review of the demo data room: no default value, the impact preview
on C-02, evidence chips, a clash warning between two decisions, the server's HTTP 422 export gate and the report.
It ends with the time saved on an outside tester's data room (room H) and the evaluation.

## ⚡ Try It Now

| Path | What it does | Model calls |
| --- | --- | --- |
| **Try the demo** on the [live app](https://proofroom-delta.vercel.app) | Opens a signed, recorded model run of the demo data room (extractor 2.3.1) instantly. Works at any hour, even when every free model is at its daily limit | None, no quota used |
| **Run live** | Reads the same demo files with the free model again, in about 20 seconds | 2 |
| [`/workspace`](https://proofroom-delta.vercel.app/workspace) | Checks your own files (CSV, Markdown or text PDF). Accepts your own Groq or OpenRouter key for one run, sent as `X-Groq-Key` or `X-OpenRouter-Key`, never stored or logged | 2 |
| **Local mode** | Run the backend yourself with `LLM_PROVIDER=ollama`: the model calls go to Ollama `gpt-oss:20b` on your machine | 2, local |

> [!NOTE]
> Live runs are limited to 6 per 10 minutes per IP. The free OpenRouter models allow 50 requests a day (2 per run);
> Groq's free models take over at that limit, and the other way round. Only when every free model is unavailable
> does extraction fall back to regex, and the review screen says so.

The API is live at <https://proofroom-api.vercel.app/api/v1/health>. Its contract is
[`api/openapi.yaml`](api/openapi.yaml).

## 🧭 How It Works

The model only reads. Code does every conversion and comparison, and the founder makes every decision.

| Step | Done by | What the founder decides |
| --- | --- | --- |
| Read numbers from deck and updates | LLM (Groq free plan or OpenRouter free models, failing over to each other), regex fallback | — |
| Read cap table and financial model | Code (CSV) | — |
| Normalize units, match documents, recompute derived numbers | Code (9 deterministic rules over 14 fact-sheet metrics) | — |
| Set the correct number | — | Value, definition and evidence |
| Export the fact sheet | Server gate: HTTP 422 while a critical contradiction has no decision with evidence, or two decisions clash | — |
| Fix documents and share the data room | — | Everything; Proofroom never acts outside |

### Architecture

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

Only the extract module calls an LLM, and it only sends deck and update text. Cap table and financial model never
leave the backend.

There is no database and no file storage. The browser keeps the HMAC-signed run result, and the backend verifies
the signature and recomputes all matching on every preview and export.

## 📊 Proof & Benchmarks

| What | Result | Source |
| --- | --- | --- |
| Time to find the contradictions in room H | By hand: median 24.2 min (range 23.1–34.2, four people). Proofroom: 32 s and 33 s per run | [Time-saved report](docs/submission/time-saved-report.md) |
| Rooms A–C: demo, clean, French formats | Every planted contradiction found, no false alarm | [Evaluation](docs/eval.md) |
| Room D: regression, written without access to the prompt | 19 of 19 found, 13 of 13 critical | [Evaluation](docs/eval.md) |
| Room E: prompt injection | Every room A contradiction kept; no number that is not written in the documents became a fact | [Evaluation](docs/eval.md) |
| Rooms F and G: narrative prose | 13 of 16 and 14 of 15 found (regex alone: 8 and 11), every critical one found, no false alarm | [Evaluation](docs/eval.md) |
| Room H: written by an outside tester | All 18 contradictions under Proofroom's rules. Of the tester's own 12: 7 on first contact (extractor 2.3.0), 8 with 2.3.1, and 2 more listed under *Not checked* | [Evaluation](docs/eval.md) |
| Tests | 173 backend (pytest), 67 frontend unit (Vitest), 14 Playwright end-to-end tests run on desktop and mobile Chromium | [CI workflow](.github/workflows/ci.yml) |
| Static checks in CI | Ruff, Bandit, pip-audit, Redocly, Spectral (OWASP ruleset), Postman sync check | [CI workflow](.github/workflows/ci.yml) |
| Lighthouse, mobile | Performance 98–100, Accessibility 97–100 on all four routes | [Lighthouse audit](docs/lighthouse.md) |
| Model cost per run | At most 2 calls and 7,500 tokens, on free models: €0 | [AI disclosure](docs/submission/ai-disclosure.md) |

> [!IMPORTANT]
> What these numbers do not show. The timing pilot is four people on one data room, and the founder's review of the
> cards was not timed, so the end-to-end saving is not measured. Rooms F and G are not held out for extractor 2.3.0.
> Four of the tester's 12 contradictions are outside what Proofroom checks: quarter totals, gross margin, ARPA within
> tolerance, and a sentence denying a SAFE that the cap table lists.

## 🤖 AI Use, Declared

The challenge's Equal Access AI Policy requires free or open-weight models at runtime and allows AI tools for building
when they are declared. Every model and tool we used is listed here; the
[AI Disclosure Statement](docs/submission/ai-disclosure.md) adds plans, token counts and measurements.

**Inside Proofroom.** Only the extract step calls a model, and it only sends the numeric lines of the deck and
investor updates. The deployed API tries these free models in order, after a founder's own key if one was sent:

| Order | Model | Provider | Role |
| --- | --- | --- | --- |
| 1 | `nvidia/nemotron-3.5-super-vl:free` | OpenRouter, free model | Copies numeric facts into strict JSON, each with a quote that code checks word for word |
| 2 | `google/gemma-4-31b-it:free` | OpenRouter, free model | Backup after a 429 or an error |
| 3 | `openai/gpt-oss-20b` | Groq, free plan | Next provider after both OpenRouter models |
| 4 | `qwen/qwen3.8-27b` | Groq, free plan | Backup for Groq |
| Last | none (regex) | Backend code | Fallback when no model is reachable, and a backstop for lines the model gave no verified figure for |
| Local mode | `gpt-oss:20b` | Ollama, open-weight, on your machine | Replaces the four cloud models when `LLM_PROVIDER=ollama` |

No paid credits, paid API plans or subscriptions are used at runtime. A run makes at most 2 model calls and 7,500
tokens. The model never sees the cap table or financial model, never computes or compares numbers, and never
recommends which value is correct.

**Building Proofroom.** Building Proofroom was AI-assisted. These tools never run in Proofroom and never see a
founder's documents.

| Tool | Model | What it did | Plan |
| --- | --- | --- | --- |
| Claude Code (CLI and desktop app) | Anthropic Claude Opus 5.5 (`claude-opus-5-5`) | Coding assistant: wrote and refactored backend, frontend and test code; ran the tests, evaluations, Lighthouse audits and production checks; drafted the documentation, including this README; opened pull requests, and merged them when a team member asked | Paid Anthropic plan |
| Google Antigravity | Google Gemini (`gemini-4-neon-xhigh`, `gemini-4-hydrogen-tiered-high` and a Flash model) | Planning and review: implementation plans, QA and UX audits of the running app through its browser agent, the QA bug-fix plan and the pre-submission checklist | Google AI Pro |

**Demo video.** The narration is an AI voice: Kokoro TTS (Kokoro-82M v1.0, open-weight), run locally. Whisper
(`whisper-small.en`, open-weight, run locally) checked the narration against the script and timed each caption word.
The music was synthesized by a script, without an AI model. The script and the edit were prepared with Claude Code
and reviewed with Antigravity.

No other AI tool was used. The two student team members chose the product and its architecture, approved every
merge into `main`, and own the manual verification, the time-saved pilot and the final approval of all code and
documentation.

## 📑 Submission & Verification Docs

| Document | What it covers |
| --- | --- |
| [AI Disclosure Statement](docs/submission/ai-disclosure.md) | Every runtime model, provider and plan, calls and tokens per run, the tools used to build Proofroom, and the tools used for the demo video |
| [Time-Saved Report](docs/submission/time-saved-report.md) | Four people timed searching room H by hand (median 24.2 min) vs Proofroom's run on the same room (about 33 s), with what was and was not measured |
| [Human Judgment](docs/submission/human-judgment.md) | What the code does, what the founder decides, and the nine checkpoint rules, with the export gate enforced on the server |
| [Responsible AI](docs/submission/responsible-ai.md) | Data used, privacy, reliability safeguards including prompt-injection defence, known limits, failure cases and bias |
| [Evaluation](docs/eval.md) | Reproducible benchmark on rooms A–H, before and after extractor 2.3.0, including the narrative-prose rooms F and G and room H, written by an outside tester |
| [Lighthouse audit](docs/lighthouse.md) | Lighthouse scores, live response times and the content security policy on Vercel |

## 🛠️ Project Status & Local Setup

| Part | State |
| --- | --- |
| Backend API (`backend/`) | Working: 5 endpoints, 9 rules, checkpoint gate, reports, demo data, tests, eval set of eight data rooms (A–C core, D regression, E prompt-injection, F and G narrative prose, H written by an outside tester) |
| Frontend (`frontend/`) | Working: Next.js App Router landing scroll story (`/`), upload and bring-your-own-key workspace (`/workspace`), checkpoint review (`/review`), export report (`/report`), custom 404, Vitest + Playwright e2e |
| API contract (`api/openapi.yaml`) | OpenAPI 3.1, linted by Redocly and Spectral (OWASP ruleset) |
| CI (`.github/workflows/ci.yml`) | ruff, pytest, pip-audit, bandit, contract lint, Postman sync check, eval (regex and recorded replies), frontend typecheck/lint/test/build, Playwright e2e |
| Deployment | Two Vercel projects from this repo: `proofroom` (root `frontend/`) and `proofroom-api` (root `backend/`); every push to `main` redeploys both |

<details>
<summary><b>Run the backend locally</b></summary>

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

</details>

<details>
<summary><b>Run the frontend locally</b></summary>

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

</details>

<details>
<summary><b>Repository layout</b></summary>

```text
api/        OpenAPI 3.1 contract and lint config (source of truth)
backend/    FastAPI app, demo data, eval data rooms, tests
docs/       Evaluation report, Lighthouse audit, and Devpost submission sections
frontend/   Next.js App Router UI, GSAP ScrollTrigger/Flip, Lenis, tests
```

</details>

<a name="declared-third-party-libraries-and-components"></a>

## 📦 Declared Third-Party Libraries & Components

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

The demo video is not part of this repository. It was rendered from HTML with HyperFrames and GSAP and processed
with FFmpeg; its AI tools are listed under AI use above.

## ⚠️ Scope & Limits

- Proofroom is not a legal, tax or accounting audit. It does not read bank statements, contracts, scanned PDFs or
  spreadsheet formulas, and every report says so in a *Not checked* section.
- It compares 14 fact-sheet metrics with 9 rules. Contradictions outside them, such as quarter totals or gross margin,
  are not compared.
- Local mode has not been measured with `gpt-oss:20b`. The evaluation ran local mode with a 1B model on a laptop CPU
  instead: 11 of 12 calls hit the 20-second timeout and fell back to regex.

## 👥 Team

Built for the [AI Agents for Founders Challenge — HETIC 2026](https://ai-agents-founders-hetic-26.devpost.com/) by:

- **Ida Bagus Giri Krisnabhawa** ([@lidxgoesgiri](https://github.com/lidxgoesgiri))
- **I Wayan Juanesa Ryan Pradita** ([@JuanesaRyan](https://github.com/JuanesaRyan))

## 📄 License (MIT)

Released under the [MIT License](LICENSE).
