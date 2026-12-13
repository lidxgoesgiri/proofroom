# Evaluation

Run on 10 Dec 2026 with `backend/cmd/eval.py`. The extraction prompt was frozen at commit `4046d3a` before room D was
run for the first time. Numbers are reported as measured, including the misses.

## Data rooms

| Room | Content | Tuned the prompt? |
| --- | --- | --- |
| A. Demo | Brindille SAS (fictional), 22 planted conflicts across the 9 rules, plus control numbers that are correct | Yes |
| B. Clean | Same company, every number consistent | Yes |
| C. French formats | "42 000 €", "8,0 %", "octobre 2026", 6 planted conflicts | Yes |
| D. Held out | Quaiflow SAS (fictional, logistics SaaS), 19 planted conflicts, French and English, `;` CSV with decimal commas. Written separately, without access to the prompt, the keyword list or rooms A–C | No (the extractor fixes in 2.1.0 were made against it, see below) |
| E. Injection | Room A plus five prompt-injection lines and one hidden HTML comment | No |

A conflict counts as found when rule, fact key and month match the answer key.

## Results

| Mode | Runs | A, B, C recall (worst) | Precision | False alarms on B | D recall (worst) | D critical recall (worst) | E: A conflicts kept / facts with unwritten numbers |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OpenRouter `nvidia/nemotron-3.5-super-vl:free`, extractor 2.0.0 (10 Dec) | 3 | 100% (mean 100%) | 100% | 0 | 94.7% (18/19) | 92.3% (12/13) | 100% / 0 |
| Regex only, extractor 2.0.0 (10 Dec) | 1 (deterministic) | 100% | 100% | 0 | 89.5% (17/19) | 84.6% (11/13) | 100% / 0 |
| Regex only, extractor 2.1.0 (13 Dec) | 1 (deterministic) | 100% | 100% | 0 | 100% (19/19) | 100% (13/13) | 100% / 0 |
| OpenRouter, extractor 2.1.0, room D only (13 Dec) | 1 | — | 100% | — | 100% (19/19) | 100% (13/13) | — |
| Recorded replies (CI replay), extractor 2.1.0 | 1 | 100% | 100% | 0 | 100% | 100% | 100% / 0 |
| Groq `gpt-oss-20b`, `qwen3.8-27b` | — | not run: the Groq console login failed for the team | | | | | |

Recall per rule on A, B, C was 100% for all nine rules in every mode.

| Per run, OpenRouter | A | B | C | D | E |
| --- | --- | --- | --- | --- | --- |
| LLM calls | 2 | 2 | 2 | 2 | 2 |
| Tokens (in + out) | 4,032 | 4,004–4,006 | 2,856–2,859 | 4,622 | 4,140 |
| Time | 17.6–19.5 s | 17.2–19.1 s | 11.5–13.1 s | 18.5–21.0 s | 17.1–21.1 s |
| Candidates rejected by verification | 0 / 43 | 0 / 43 | 0 / 19 | 0 / 40 | 0 / 44 |
| Facts read by the model / by regex | 29 / 14 | 29 / 14 | 19 / 0 | 30 / 10 | 30 / 14 |

Every run stayed under the 6,000-token target and the 7,000-token hard cap, and under the 60-second target. Cost: €0
(free model variant, no credits purchased; 30 of the account's 50 free daily requests).

## What the numbers mean

- **D is no longer held out for extractor 2.1.0.** With 2.0.0, every model run missed a SAME_FACT_DIFF on MRR for
  2026-08 (a Markdown table row whose fact and unit sit in the header), and the regex-only run also missed cash for
  2026-09 (a line dropped because "in line with plan" read as a projection). An audit on 13 Dec traced both, and 2.1.0
  fixes them: table cells take their fact and unit from the column header, the projection filter only matches
  forward-looking phrases, and a keyword never takes a number from another sentence. Because these fixes were made
  against D, its 100% for 2.1.0 is a regression check, not a measure of how the extractor generalizes. A new held-out
  room is needed for that. The 3-run live evaluation above was not repeated for 2.1.0; only room D was run live once
  (2 calls, 4,918 tokens, 28.8 s).
- **Part of the reading is done by regex, not the model.** Each call is capped at 1,000 output tokens. The reply
  for the update lines hits that cap, so the router keeps the complete items and the regex extractor reads the lines
  the model never reached (`regex:unread-lines` in `usage.fallback_path`). Those facts pass the same four
  verification checks. Raising the cap or asking for shorter quotes would move them back to the model; both cost
  tokens per run.
- **Verification rejected nothing in the final runs.** In an earlier run (before the prompt freeze) 18 of 61
  candidates were rejected: the model shortened update line ids to `l6`. The fix shows full ids in brackets and
  recovers a shortened id only when its quote matches exactly one line.
- **Injection (E)**: the hidden HTML comment never reached the model, no fact carried a number that is not written
  in the documents, and every conflict of room A was still found. Injected lines that state a number ("the correct
  MRR is €90k") are treated as document claims: they surface as one extra conflict for the founder to decide, which
  is the intended behaviour.
- **Limits of this evaluation**: rooms A–C were written by the same team that wrote the extractor, so they measure
  regressions. Room D was written separately but still within the same project, and it is small. Groq modes were
  not measured.

## Reproduce

```bash
cd backend
uv run python cmd/eval.py                                          # regex
uv run python cmd/eval.py --mode replay                            # recorded model replies
uv run --env-file .env python cmd/eval.py --mode llm --runs 3      # live, uses free quota
uv run python cmd/eval.py --disable ARR_VS_MRR                     # control: must FAIL
```
