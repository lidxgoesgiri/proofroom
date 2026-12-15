# Proofroom backend

FastAPI (Python 3.12), stateless, deployed as the Vercel project `proofroom-api` with `backend/` as Root Directory.
Vercel picks up `app/main.py` and installs the locked dependencies from `uv.lock`. Live at
<https://proofroom-api.vercel.app/api/v1/health>.

## Environment

| Variable | Purpose |
| --- | --- |
| `LLM_PROVIDER` | `groq` (default), `openrouter`, `ollama` for local mode, `none` to force regex. Without the matching key, extraction runs in regex mode. |
| `GROQ_API_KEY` | Groq free plan key ([console.groq.com/keys](https://console.groq.com/keys)). |
| `OPENROUTER_API_KEY` | OpenRouter key ([openrouter.ai/settings/keys](https://openrouter.ai/settings/keys)), used when `LLM_PROVIDER=openrouter`. Only `:free` models are called (20 requests/minute, 50/day without purchased credits). |
| `HMAC_SECRET` | Signs run results. Required on Vercel (32+ random characters); the app refuses to start without it. |
| `ALLOWED_ORIGINS` | Comma-separated frontend origins for CORS. |
| `OLLAMA_URL`, `OLLAMA_MODEL` | Local mode for confidential data rooms (default `gpt-oss:20b`). |

Load a local `.env` with `uv run --env-file .env <command>`.

## Endpoints

| Method and path | Purpose |
| --- | --- |
| `GET /api/v1/health` | Status, extraction mode, rules version, each model step `ok` or `limited` with its reset time |
| `GET /api/v1/demo` | `{files, recorded_run}`: the demo data room and a recorded model run of it, signed at request time |
| `POST /api/v1/runs` | Multipart `cap_table`, `financial_model`, `deck`, `updates[]`; optional `X-Groq-Key` or `X-OpenRouter-Key` |
| `POST /api/v1/runs/preview` | `{run, decision, decisions[]}` → `resolved_value`, recomputed derived facts (`affected_facts`), documents to fix (`documents_to_fix`) and decisions that set a document figure to a different value than this one (`clashes[]`, which export refuses with 422); the other decisions replace model inputs, as at export |
| `POST /api/v1/exports` | `{run, decisions[]}` → 422 until the checkpoint passes, then the reports |

`GET /demo` and `GET /health` are not rate limited; `POST /runs` allows 6 runs per 10 minutes per IP (best effort,
in memory). Full schemas: [`../api/openapi.yaml`](../api/openapi.yaml).

### Errors (RFC 9457 problem+json)

| `type` | Status | When |
| --- | --- | --- |
| `/problems/file-schema-invalid` | 400 | A CSV header or value, slide count or update count is wrong; `errors[]` lists every `file`, `row`, `column`, `problem` at once |
| `/problems/unsupported-file` | 415 | Not CSV, Markdown or PDF |
| `/problems/payload-too-large` | 413 | Files above 4 MB in total |
| `/problems/signature-invalid` | 400 | The run was changed after signing |
| `/problems/run-expired` | 400 | The run is older than 24 hours |
| `/problems/rules-version-mismatch` | 409 | The server's `rules_version` changed since the run |
| `/problems/invalid-request` | 400 | Malformed JSON body or a missing required field; `errors[]` names each field |
| `/problems/invalid-value` | 400 | Preview of an entered value that cannot be true (negative revenue or cash, ownership above 100%, fractional headcount); at export the same check lands in `invalid_decisions` |
| `/problems/duplicate-decision` | 400 | More than one decision for the same `conflict_id` (`duplicates[]`) |
| `/problems/unknown-conflict` | 400 | A decision refers to a `conflict_id` that is not in the signed run (`unknown[]`) |
| `/problems/checkpoint-incomplete` | 422 | A critical conflict lacks a decision, a decision other than a deferral lacks evidence, a decision is incomplete (a deferred critical conflict, a deferral without a reason, fewer than two definitions, a value that is not on the card or cannot be true), or two decisions give one document figure different values (beyond its rule tolerance, same month); listed in `undecided_critical`, `missing_evidence` and `invalid_decisions` |
| `/problems/rate-limited` | 429 | More than 6 runs in 10 minutes |
| `/problems/internal` | 500 | Unexpected error; includes `request_id` |

A model at its quota is not an error: the run moves to the next step and still returns 200.

## Input templates

| File | Columns or structure |
| --- | --- |
| `cap_table.csv` | `holder, holder_type, security, shares, invested_eur, as_of`; security is common, preferred, BSA AIR, SAFE, option or BSPCE; the round is the latest preferred rows, or the latest BSA AIR / SAFE money when there are none, so a cap table must include the round being raised (pro-forma) for the round checks to compare like with like; BSA AIR / SAFE money with 0 shares is listed under *Not checked*; an optional `TOTAL` row is checked against the sum; up to 500 rows |
| `financial_model.csv` | `month, mrr_eur, revenue_eur, cash_eur, net_burn_eur, headcount, paying_customers`, one row per month, up to 120 rows |
| `deck.md` | One `## Slide N` heading per slide, up to 40 slides (or a text PDF: one slide per page, a short label line above its value is read as one line, pages without text go to *Not checked*) |
| `updates/YYYY-MM.md` | One Markdown file per month, up to 12; only the three latest are read, older ones go to *Not checked* |

CSVs exported by French Excel work as they are: UTF-8 with or without BOM or Windows-1252, `,` `;` or tab as
delimiter (sniffed), decimal commas in `;` files, thousands spaces, and months like `2026-11`, `2026-11-30`,
`11/2026`, `nov. 2026` or `novembre 2026`. The demo files in `app/demo/data/` double as templates.

## How a run works

| Stage | Module | What happens |
| --- | --- | --- |
| Ingest | `run/ingest.py` | CSVs are parsed by code; each CSV fact cites its cell (`financial_model.csv!B11`). HTML comments and tags are stripped from Markdown; every line gets a stable id (`deck:s3:l2`, `update:2026-11:l5`); table rows are separate lines. |
| Prefilter | `extract/prefilter.py` | Only lines with a number plus a currency, percent, scale or fact keyword are sent. |
| AI reads | `extract/service.py` | Two calls: deck lines, then the latest update lines. Each call stays within 2,500 input and 2,000 output tokens, 7,500 per run; lines with fact keywords are kept first when a call is over budget (`usage.truncated`, skipped ids under *Not checked*). Strict JSON schema with an enum of fact keys, re-validated with Pydantic. Document text sits in a delimited data block the prompt tells the model to treat as untrusted. Every sent line that gives no verified model fact (passed over, cut off or rejected) is then read by regex (`regex:backstop` in `usage.fallback_path`). |
| Fallback | `platform/llm/router.py` | The user's key first (`X-Groq-Key`: both Groq models; `X-OpenRouter-Key`: both free OpenRouter models), then the primary provider's server key (primary, then backup model), then the other free provider's models when the server has keys for both, then regex. A BYOK 429 never marks a shared model as limited. Invalid JSON or a 400 is retried once on the same model; a 429 waits only when `retry-after` is 5 s or less. Quota headers mark a step `limited` until reset. Model calls share a 45 s deadline per run (`RUN_DEADLINE_S`): each call gets at most the time left, capped at 20 s on the wall clock because OpenRouter keeps a slow reply open with whitespace, and after the deadline regex reads the remaining lines (`deadline` step). Every step is recorded in `usage.fallback_path`. |
| Verify | `extract/quotes.py` | Four checks for LLM and regex candidates alike: the quote is in its line (after NFKC, French spaces, Markdown, quotes and case are normalized on both sides), `value_text` is one of the numbers in the quote, the unit fits the fact, and the quote, the slide title or the quote's own sentence names the fact (the sentence counts only when it names no other fact whose unit fits the number). Revenue or burn stated as a total over several months (Q3, H1, year to date, Jul–Sep) is not taken as one month's figure; its line is listed under *Not checked*. Failures are counted in `usage.rejected_facts` and never shown. |
| Normalize | `normalize/` | €, k/M/Mio, French formats, per-year vs per-month, English and French months. |
| Code checks | `reconcile/` | Nine deterministic rules (below). |
| Sign | `platform/signing.py` | HMAC-SHA256 over the canonical JSON of `run_id`, `created_at`, `expires_at`, `rules_version`, `extractor_version`, `facts`, `conflicts`, `not_checked`, `usage`; valid 24 hours. |

| Rule | Check | Tolerance | Severity |
| --- | --- | --- | --- |
| SAME_FACT_DIFF | Same fact and month, different values | >1% money and ownership; any for counts | Critical for money/ownership |
| ARR_VS_MRR | ARR vs 12 × MRR | >5% | Critical |
| RUNWAY | Runway vs cash ÷ net burn | >1 month | Critical |
| OWNERSHIP_SUM | Cap table rows vs total row | >0.1 point from 100% | Critical |
| OPTION_POOL | Deck pool vs cap table | >0.5 point | Critical |
| ROUND_TERMS | Round size or pre-money vs cap table | >1% | Critical |
| REVENUE_VS_CUSTOMERS | ARPA vs MRR ÷ customers | >10% | Warning |
| GROWTH_IMPLIED | Claimed MoM vs two MRR points | >3 points | Warning |
| STALE_FACT | Deck older than latest update, value changed | any | Warning |

A stated-value clash and a derived clash on the same fact and month become one card. Cards list values side by
side, sorted by document, never by likelihood, with no default. `POST /exports` re-verifies the signature, expiry
and rules version, recomputes the conflicts, and returns 422 while anything critical is open. It also returns 422
when two decisions give one document figure values beyond its rule tolerance for the same month (for example a
runway of 14 months next to a decided cash and burn that give 10.9). Otherwise the fix list has one instruction per
figure: the newest month wins, so a decided stale-fact warning updates the deck figure.

## Logs

One JSON line per request: `request_id`, `route`, `status`, `duration_ms`, and for runs `stage_ms`, `mode`, `model`,
`fallback_path`, `input_tokens`, `output_tokens`, `facts`, `rejected_facts`, `conflicts`. Document text, quotes,
headers and keys are never logged.

## Demo recording

`uv run --env-file .env python cmd/make_demo.py` runs the demo once with the configured model and stores the
extracted facts and usage in `app/demo/data/recorded_run.json`. `GET /demo` recomputes the conflicts and signs the
run at request time, so it works when every free model is at its limit. Re-record before submitting and after any
rule or prompt change.

## Evaluation

```bash
uv run python cmd/eval.py                               # regex (CI)
uv run python cmd/eval.py --mode replay                 # recorded model replies (CI, no quota)
uv run --env-file .env python cmd/eval.py --mode llm --runs 3 --record
uv run python cmd/eval.py --disable ARR_VS_MRR          # control: must FAIL
```

Rooms A (demo), B (clean), C (French formats), D (regression: Quaiflow SAS, French and English, tuned since
2.1.0), E (A plus prompt-injection lines), F and G (narrative prose: Vermeil SAS and Amarre SAS; reported, never
gated; regressions rather than held out from extractor 2.3.0) and H (Verisense Cloud AG, written by an outside tester
with a PDF deck; reported, never gated; held out for 2.3.0 only). Results: [`../docs/eval.md`](../docs/eval.md).
