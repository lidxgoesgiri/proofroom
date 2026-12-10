# Backlog

Status of the PRD requirements. Backend scope only for now.

| ID | Requirement | Status | Where |
| --- | --- | --- | --- |
| FR-01 | Upload four inputs (CSV, CSV, Markdown or text PDF, Markdown) | Done (backend) | `app/run/handler.py`, `app/run/ingest.py` |
| FR-02 | Demo data | Done (backend): `GET /api/v1/demo`, cached extraction | `app/demo/` |
| FR-03 | Downloadable templates | Partly: demo files double as templates; frontend download link pending | `app/demo/data/` |
| FR-04 | LLM extraction to JSON | Done | `app/extract/service.py`, `prompt.md` |
| FR-05 | Verbatim quote check, one retry | Done | `app/extract/quotes.py` |
| FR-06 | Normalize units, French formats, periods | Done | `app/normalize/` |
| FR-07 | Matching rules with tolerance and severity | Done (9 rules) | `app/reconcile/rules.py` |
| FR-08 | Review screen | Backend data ready (options, quotes, locations, no default); UI pending | — |
| FR-09 | Choose, enter, definition difference; evidence required | Done (backend) | `app/checkpoint/` |
| FR-10 | Impact preview | Done | `POST /api/v1/runs/preview`, `app/reconcile/impact.py` |
| FR-11 | Export gate, HTTP 422 | Done | `app/checkpoint/service.py` |
| FR-12 | Fact sheet, readiness report, fix list, decision log (MD + JSON) | Done; PDF via browser print pending UI | `app/report/service.py` |
| FR-13 | Public due diligence checklist | Dropped for the MVP: Proofroom only receives four files, so a completeness check would repeat the *Not checked* list. Revisit if uploads widen. | — |
| FR-14 | Fallback chain Groq (or OpenRouter free models), backup model, regex; Ollama local | Done | `app/platform/llm/` |
| FR-15 | Bring your own Groq key, never stored | Done (`X-Groq-Key`) | `app/run/handler.py` |
| FR-16 | Calls and tokens per run | Done (`usage`) | `app/run/model.py` |
| FR-17 | "Not checked" section | Done | `NOT_CHECKED`, readiness report |

## Test results (backend)

- `pytest`: 69 tests, including gate tests (422, 200, tampered payload 400), rule tolerances, Hypothesis properties,
  fake-LLM fallback tests and response checks against `api/openapi.yaml`.
- `cmd/eval.py` (regex mode): recall 100% per rule, precision 100%, 0 false alarms on the clean data room.
- `cmd/eval.py --llm` with OpenRouter (`nvidia/nemotron-3.5-super-vl:free`), 10 Dec 2026: recall 100% per rule, precision
  100%, 0 false alarms, 105/105 quotes verified, 1 call and at most 4,806 tokens per run, 12–45 s per run.
- Not yet measured: LLM mode with Groq (login failed), real founder documents.

## Tooling

- `api/`: `npm run lint` (Redocly + Spectral OWASP), `npm run postman` regenerates `postman/Proofroom.postman_collection.json` from the contract (regenerate after every contract change; CI checks that it converts).

## Deliberately skipped

- pandas: stdlib `csv` is enough for two small files and keeps the Vercel bundle small.
