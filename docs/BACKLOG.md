# Backlog

Status of the product and UI/UX PRD requirements.

| ID | Requirement | Status | Where |
| --- | --- | --- | --- |
| FR-01 | Upload four inputs (CSV, CSV, Markdown or text PDF, Markdown) | Done | `backend/app/run/handler.py`, `frontend/src/features/landing/start-panel.tsx` |
| FR-02 | Demo data | Done (`GET /api/v1/demo`, cached extraction, Try the demo button) | `backend/app/demo/`, `frontend/src/features/landing/landing-page.tsx` |
| FR-03 | Downloadable templates | Done | `backend/app/demo/data/`, `frontend/src/features/landing/start-panel.tsx` |
| FR-04 | LLM extraction to JSON | Done | `backend/app/extract/service.py`, `prompt.md` |
| FR-05 | Verbatim quote check, one retry | Done | `backend/app/extract/quotes.py` |
| FR-06 | Normalize units, French formats, periods | Done | `backend/app/normalize/` |
| FR-07 | Matching rules with tolerance and severity | Done (9 rules) | `backend/app/reconcile/rules.py` |
| FR-08 | Review screen | Done (side-by-side options, verbatim quotes, no default, facts ledger) | `frontend/src/features/review/` |
| FR-09 | Choose, enter, definition difference; evidence required | Done | `backend/app/checkpoint/`, `frontend/src/features/review/conflict-card.tsx` |
| FR-10 | Impact preview | Done | `POST /api/v1/runs/preview`, `frontend/src/features/review/conflict-card.tsx` |
| FR-11 | Export gate, HTTP 422 | Done | `backend/app/checkpoint/service.py`, `frontend/src/features/review/export-gate.tsx` |
| FR-12 | Fact sheet, readiness report, fix list, decision log (MD, CSV, JSON, Print PDF) | Done | `backend/app/report/service.py`, `frontend/src/features/report/report-workspace.tsx` |
| FR-13 | Public due diligence checklist | Dropped for the MVP: Proofroom only receives four files, so a completeness check would repeat the *Not checked* list. Revisit if uploads widen. | — |
| FR-14 | Fallback chain Groq (or OpenRouter free models), backup model, regex; Ollama local | Done | `backend/app/platform/llm/` |
| FR-15 | Bring your own Groq key, never stored | Done (`X-Groq-Key`) | `backend/app/run/handler.py`, `frontend/src/features/landing/start-panel.tsx` |
| FR-16 | Calls and tokens per run | Done (`usage`) | `backend/app/run/model.py`, `frontend/src/components/app-header.tsx` |
| FR-17 | "Not checked" section | Done | `NOT_CHECKED`, readiness report, `/review`, `/report` |

## Backend PRD requirements

| ID | Requirement | Status | Verification |
| --- | --- | --- | --- |
| BE-01 | Prefilter numeric lines with stable `line_id` | Done | `extract_test.py::test_line_ids_are_stable_and_lines_without_figures_are_not_sent` |
| BE-02 | English and French keyword dictionary (`extract/keywords.py`) | Done | `test_every_fact_has_english_and_french_keywords` (one case per fact key) |
| BE-03 | Strict JSON schema with key enum, Pydantic re-validation | Done | `test_broken_json_is_retried_once_then_next_model`, `test_schema_violations_are_dropped_not_fatal` |
| BE-04 | Token budget per call and `truncated` flag | Done | `test_input_over_budget_is_truncated_keyword_lines_first`, `test_run_never_exceeds_the_token_cap` |
| BE-05 | Quote, number, unit and keyword verification | Done | `test_each_check_rejects_its_fake`, `test_planted_fakes_never_become_facts`, Hypothesis in `property_test.py` |
| BE-06 | French CSV: `;`, decimal comma, Windows-1252, BOM | Done | `run_test.py::test_french_excel_csv_semicolons_decimal_commas_cp1252_and_month_names`; room C |
| BE-07 | Router: BYOK, primary, backup, regex, quota headers | Done | `test_short_retry_after_waits_and_long_one_moves_on`, `test_byok_goes_first_and_server_key_is_next` |
| BE-08 | Signed recorded demo | Done (backend); the frontend still reads the old `/demo` shape | `test_demo_returns_files_and_a_signed_recorded_run` |
| BE-09 | HMAC over canonical JSON, 24-hour TTL, `rules_version` | Done | `test_expired_run_is_400_and_other_rules_version_is_409`, `test_signature_covers_expiry` |
| BE-10 | problem+json error catalog in `api/openapi.yaml` | Done | contract checks in `run_test.py` and `checkpoint_test.py` |
| BE-11 | Structured JSON logs without document text | Done | `test_log_line_has_stats_but_no_document_text_or_key` |
| BE-12 | Data rooms D and E | Done | `evals/datarooms/D` (held out), `evals/datarooms/E` |
| BE-13 | Live eval, 3 runs, report | Done for OpenRouter and regex; Groq modes not run (Groq console login failed) | [`docs/eval.md`](eval.md) |
| BE-14 | Rate limit per IP (6 per 10 minutes) | Done | `test_seventh_run_in_ten_minutes_is_429` |
| BE-15 | Text-layer PDF | Done; pages without text go to *Not checked* | no sample PDF test yet |
| BE-16 | Local Ollama mode | Implemented, not tested manually | — |

## UI/UX requirements

| ID | Requirement | Status | Verification |
| --- | --- | --- | --- |
| UI-01 | Landing with 5 pinned and scrubbed desktop scenes (640vh) | Done | `frontend/e2e/motion.spec.ts` |
| UI-02 | Persistent *Try the demo* header button across landing | Done | `frontend/e2e/motion.spec.ts` |
| UI-03 | Reduced motion from system preference and footer toggle | Done | `frontend/e2e/motion.spec.ts` |
| UI-04 | Mobile layout (≤ 767 px) stacked with no pin | Done | `frontend/e2e/motion.spec.ts` (390 × 844) |
| UI-05 | Keyboard skip link and progress rail (`Read`, `Check`, `Decide`) | Done | `frontend/e2e/motion.spec.ts` |
| UI-06 | Unselected decision radios and mandatory evidence before Decide | Done | `frontend/src/features/review/conflict-card.test.tsx` |
| UI-07 | Export gate padlock, rolling counter, and 422 `problem+json` display | Done | `frontend/e2e/motion.spec.ts` |
| UI-08 | Honest waiting panel with live elapsed timer, no fake stages | Done | `frontend/src/features/landing/start-panel.test.tsx` |
| UI-09 | Centralized color and motion tokens | Done | `frontend/src/app/globals.css`, `frontend/src/lib/motion/tokens.ts` |
| UI-10 | Lighthouse mobile: Performance ≥ 90 on `/`, Accessibility ≥ 95 on all screens | Done | [`docs/lighthouse.md`](lighthouse.md) (Perf 93/100/93, A11y 100/100/100) |
| UI-11 | GSAP Flip for chip-to-ledger transition and conflict card reorder | Done | `scene-check.tsx`, `review-workspace.tsx` |
| UI-12 | Lenis smooth scroll on `/` only, synced with ScrollTrigger | Done | `frontend/src/lib/motion/lenis.tsx` |
| UI-13 | WCAG-verified dark ledger mode | Done | `frontend/src/app/globals.css`, `site-footer.tsx` |
| UI-14 | Comprehension test with 3 external testers (~30s scroll target) | Pending external pilot | Manual stopwatch + question session |

## Test results (frontend)

- `npm run typecheck` (`tsc --noEmit`): 0 errors.
- `npm run lint` (`eslint`): 0 errors, 0 warnings.
- `npm test` (Vitest): 7 passed across `conflict-card.test.tsx` and `start-panel.test.tsx`.
- `npm run test:e2e` (Playwright): 6 passed (desktop scroll + sticky CTA, system reduced motion, footer toggle, mobile 390 × 844, keyboard skip link & rail, export gate 422 + export).
- Live full-stack verification against local FastAPI backend: demo run loaded 115 facts and 22 conflicts (10 critical), resolved all 10 critical conflicts via UI, exported via `POST /api/v1/exports` to `/report` with 0 console errors.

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
