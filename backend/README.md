# Proofroom backend

FastAPI (Python 3.12), stateless, deployed as the Vercel project `proofroom-api` with `backend/` as Root Directory.
Vercel picks up `app/main.py` and installs `requirements.txt`.

## Environment

| Variable | Purpose |
| --- | --- |
| `GROQ_API_KEY` | Groq free plan key ([console.groq.com/keys](https://console.groq.com/keys)). |
| `OPENROUTER_API_KEY` | OpenRouter key ([openrouter.ai/settings/keys](https://openrouter.ai/settings/keys)), used when `LLM_PROVIDER=openrouter`. Only `:free` models are called (20 requests/minute, 50/day without purchased credits). |
| `HMAC_SECRET` | Signs run results. Required on Vercel (32+ random characters); the app refuses to start without it. |
| `ALLOWED_ORIGINS` | Comma-separated frontend origins for CORS. |
| `LLM_PROVIDER` | `groq` (default), `openrouter`, `ollama` for local mode, `none` to force regex. Without the matching key, extraction runs in regex mode. |
| `OLLAMA_URL`, `OLLAMA_MODEL` | Local mode for confidential data rooms (default `gpt-oss:20b`). |

## Endpoints

| Method and path | Purpose |
| --- | --- |
| `GET /api/v1/health` | Status, version, extraction mode |
| `GET /api/v1/demo` | Demo data room (fictional SAS) as text |
| `POST /api/v1/runs` | Multipart `cap_table`, `financial_model`, `deck`, `updates[]`; optional `X-Groq-Key` |
| `POST /api/v1/runs/preview` | `{run, decision}` → recomputed derived facts and documents to fix |
| `POST /api/v1/exports` | `{run, decisions[]}` → 422 until the checkpoint passes, then the reports |

Full schemas: [`../api/openapi.yaml`](../api/openapi.yaml). Every error is `application/problem+json` (RFC 9457).

## A full run with curl

```bash
D=app/demo/data
curl -s localhost:8000/api/v1/runs \
  -F cap_table=@$D/cap_table.csv -F financial_model=@$D/financial_model.csv -F deck=@$D/deck.md \
  -F updates=@$D/updates/2026-09.md -F updates=@$D/updates/2026-10.md -F updates=@$D/updates/2026-11.md \
  > run.json
# Export without decisions: 422 with the list of undecided critical conflicts
jq '{run: ., decisions: []}' run.json | curl -s localhost:8000/api/v1/exports -H 'content-type: application/json' -d @-
```

## Input templates

| File | Columns or structure |
| --- | --- |
| `cap_table.csv` | `holder, holder_type, security, shares, invested_eur, as_of`; security is common, preferred, BSA AIR, SAFE or option; an optional `TOTAL` row is checked against the sum |
| `financial_model.csv` | `month, mrr_eur, revenue_eur, cash_eur, net_burn_eur, headcount, paying_customers`, one row per month |
| `deck.md` | One `## Slide N` heading per slide (or a text PDF) |
| `updates/YYYY-MM.md` | One Markdown file per month |

The demo files in `app/demo/data/` double as templates.

## How a run works

1. **Ingest.** CSVs are parsed by code, with row and column in every error. Deck and updates are split into
   sections (slides, lines).
2. **AI reads.** One LLM call returns facts as JSON: key, quote, `value_text`, month. Each quote must appear verbatim
   in its section; rejected items get one retry call. At most 2 calls and 8,000 tokens per run. On a 429 the backup
   model is tried, then the regex extractor. The demo has a stored extraction (`extraction_cache.json`).
3. **Normalize.** Code converts `value_text` (€, k/M/Mio, "42 000 €", "42,5 %", per-year vs per-month) and months
   (English and French names).
4. **Code checks.** Nine rules in `app/reconcile/rules.py`:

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

   A stated-value clash and a derived clash on the same fact and month become one card.
5. **You decide.** Cards list values side by side, sorted by document, never by likelihood, with no default. The
   founder chooses a value, enters another, or marks a definition difference; evidence is required. Warnings may be
   deferred with a written reason. `POST /exports` re-verifies the signature, recomputes the conflicts and returns 422
   while anything critical is open.

## Evaluation

```bash
uv run python cmd/eval.py              # regex mode, what CI runs
uv run --env-file .env python cmd/eval.py --llm   # LLM_PROVIDER and its key in .env
uv run python cmd/eval.py --disable RUNWAY   # control: must FAIL
```

| Data room | Content |
| --- | --- |
| A (demo) | 22 planted contradictions across all 9 rules, plus control numbers that are correct |
| B (clean) | Same company, every number consistent |
| C (French) | "42 000 €", "8,0 %", "octobre 2026", 6 planted contradictions |

Results (10 Dec 2026): regex mode and LLM mode (OpenRouter `nvidia/nemotron-3.5-super-vl:free`) both reach recall
100% on every rule, precision 100% and 0 false alarms on B. In LLM mode all 105 quotes were found verbatim; each run
used 1 call and at most 4,806 tokens. These data rooms
were written by the same team that wrote the extractor, so this measures regressions, not real-world accuracy.
