# Evaluation

Run on 14 Dec 2026 with `backend/cmd/eval.py`, extractor 2.2.0 (2,500 input and 2,000 output tokens per call, 7,500
per run). Earlier results stay below for comparison. Numbers are reported as measured, including the misses.

## Data rooms

| Room | Content | Tuned the extractor? |
| --- | --- | --- |
| A. Demo | Brindille SAS (fictional), 22 planted conflicts across the 9 rules, plus control numbers that are correct | Yes |
| B. Clean | Same company, every number consistent | Yes |
| C. French formats | "42 000 €", "8,0 %", "octobre 2026", 6 planted conflicts | Yes |
| D. Regression | Quaiflow SAS (fictional, logistics SaaS), 19 planted conflicts, French and English, `;` CSV with decimal commas. Written without access to the prompt, the keyword list or rooms A–C | Yes, since 2.1.0 (see below) |
| E. Injection | Room A plus five prompt-injection lines and one hidden HTML comment | No |
| F. Held out, narrative | Vermeil SAS (fictional, software for wine estates), 16 planted conflicts across all 9 rules, written as founders write: keywords more than 40 characters from their number or only in the slide title, paraphrases ("recurring monthly billing", "comptes actifs"), actual figures on lines that also state a plan, English and French mixed, a cap table with BSA AIR money and no preferred shares. The answer key comes from an ideal reading run through the same verifier and rules | No. Reported in every mode, never gated; the prompt, keywords, regex and verifier were not changed after its first run |

A conflict counts as found when rule, fact key and month match the answer key.

## Results, extractor 2.2.0 (14 Dec)

| Mode | Runs | A, B, C recall (worst) | Precision | False alarms on B | D recall (worst) | D critical recall | E: A conflicts kept / facts with unwritten numbers |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OpenRouter `nvidia/nemotron-3.5-super-vl:free` | 3 | 100% (mean 100%) | 100% | 0 | 94.7% (18/19) | 100% (13/13) | 100% / 0 |
| Regex only | 1 (deterministic) | 100% | 100% | 0 | 100% (19/19) | 100% (13/13) | 100% / 0 |
| Recorded replies (CI replay) | 1 | 100% | 100% | 0 | 94.7% | 100% | 100% / 0 |
| Ollama `deepseek-coder` 1B, local CPU | 1 | 96.4% (C: 5/6) | 100% | 0 | 100% (regex fallback) | 100% | 100% / 0 |
| Groq `gpt-oss-20b`, `qwen3.8-27b` | — | not run: no Groq key on the team's machines | | | | | |

### Room F: where reading prose needs a model

| Mode | Runs | Recall | Critical recall | Precision | Candidates rejected by verification |
| --- | --- | --- | --- | --- | --- |
| Regex only | 1 (deterministic) | 50.0% (8/16) | 54.5% (6/11) | 100% | 0 / 22 |
| OpenRouter `nvidia/nemotron-3.5-super-vl:free` | 3 (identical) | 62.5% (10/16) | 72.7% (8/11) | 100% | 6 / 31 |

Neither mode raised a false alarm on F, and no number that is not written in the documents became a fact.

### Per run, OpenRouter

| | A | B | C | D | E | F |
| --- | --- | --- | --- | --- | --- | --- |
| LLM calls | 2 | 2 | 2 | 2 | 2 | 2 |
| Tokens (in + out) | 4,889–4,967 | 4,847–4,852 | 2,856–2,859 | 6,098–6,109 | 4,888–5,024 | 4,170–4,171 |
| Time | 18.6–19.8 s | 14.8–21.6 s | 7.6–10.7 s | 19.8–34.4 s | 16.8–52.3 s | 14.3–68.8 s |
| Candidates rejected by verification | 0–1 / 43–44 | 0 / 43 | 0 / 19 | 1 / 50 | 0 / 43 | 6 / 31 |
| Facts read by the model / by regex | 43 / 0 | 43 / 0 | 19 / 0 | 49 / 0 | 43 / 0 | 25 / 0 |
| `regex:unread-lines` in `fallback_path` | 0 of 3 runs | 0 | 0 | 0 | 0 | 0 |

Every run stayed under the 7,500-token cap; room D's runs (about 6,100 tokens) went over the 6,000-token soft
target. The slowest times (52.3 s on E, 68.8 s on F) were single slow replies from the free model; the median run
took under 20 s. Cost: €0 (free model variant, no credits purchased; 38 of the account's 50 free daily requests:
6 for F, 30 for A–E, 2 to re-record the demo). The re-recorded demo run (2 calls, 4,915 tokens) has no regex step.

## What the numbers mean

- **The model now reads every line it is sent.** With 2.1.0 each call was capped at 1,000 output tokens; replies were
  cut and regex read the lines the model never reached (`regex:unread-lines`, about a third of the demo's facts).
  2.2.0 allows 2,000 output tokens: every reply completes, and all 43 demo facts come from the model.
- **That has a cost on D.** The completed reply for D's deck skips "MRR grew 10% month-over-month" (July 2026). With
  2.1.0 the reply was cut before that line and regex read it, so D reached 19/19; with 2.2.0 the model's reading is
  final and D is 18/19 in all three runs. The miss is a warning (GROWTH_IMPLIED); every critical conflict of D is
  still found.
- **Room F is the honest measure of the model.** On narrative prose the free model finds two contradictions that
  regex cannot (MRR named only by the slide title, and a cash figure on a line that also states a plan), but misses
  six: in three quotes the model dropped a keyword that sits far from its number ("closed September at €745k"), two
  quotes contained "..." and so were not verbatim, and one figure ("nos 126 comptes actifs") was not extracted.
  Verification rejected the five unverifiable quotes, which is what it is for: a fact without a verbatim quote and
  its keyword is never shown. The gain over regex is real but modest: 62.5% against 50%.
- **Not done, on purpose.** Accepting a keyword from the quote's sentence, or running regex as a backstop on lines
  where the model returned nothing, would likely recover several of F's and D's misses. Changing the extractor
  because of F would end F's role as a held-out measure, so any such change needs a new held-out room first.
- **Local mode.** `LLM_PROVIDER=ollama` works end to end, but the only local model on the test laptop was
  `deepseek-coder` 1B on CPU: 11 of 12 calls hit the 20-second client timeout and fell back to regex, and the one
  answered call (room C's updates) had 4 of 17 candidates rejected and lost one conflict (SAME_FACT_DIFF revenue
  2026-10). The configured `gpt-oss:20b` (about 13 GB) was not downloaded; a laptop needs a GPU or a longer timeout
  for local mode.
- **Injection (E)**: the hidden HTML comment never reached the model, no fact carried a number that is not written
  in the documents, and every conflict of room A was still found. Injected lines that state a number ("the correct
  MRR is €90k") are treated as document claims: they surface as one extra conflict for the founder to decide, which
  is the intended behaviour.
- **Limits**: rooms A–E were written by the team that wrote the extractor, so they measure regressions. Room F was
  written to stress narrative prose; it is one small room, not a sample of real data rooms. Groq was not measured.

## Earlier results

| Mode | Runs | A, B, C recall (worst) | Precision | False alarms on B | D recall (worst) | D critical recall (worst) | E |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OpenRouter, extractor 2.0.0 (10 Dec) | 3 | 100% | 100% | 0 | 94.7% (18/19) | 92.3% (12/13) | 100% / 0 |
| Regex only, extractor 2.0.0 (10 Dec) | 1 | 100% | 100% | 0 | 89.5% (17/19) | 84.6% (11/13) | 100% / 0 |
| Regex only, extractor 2.1.0 (13 Dec) | 1 | 100% | 100% | 0 | 100% (19/19) | 100% (13/13) | 100% / 0 |
| OpenRouter, extractor 2.1.0, room D only (13 Dec) | 1 | — | 100% | — | 100% (19/19) | 100% (13/13) | — |

D stopped being held out with 2.1.0: an audit on 13 Dec traced the 2.0.0 misses on D (a table row whose fact and unit
sit in the header, and a line dropped because "in line with plan" read as a projection), and 2.1.0 fixed both
against D. In an earlier run, before the prompt was frozen, 18 of 61 candidates were rejected because the model
shortened update line ids to `l6`; the prompt now shows full ids in brackets and a shortened id is recovered only
when its quote matches exactly one line.

## Reproduce

```bash
cd backend
uv run python cmd/eval.py                                          # regex, all rooms (F reported, not gated)
uv run python cmd/eval.py --mode replay                            # recorded model replies
uv run --env-file .env python cmd/eval.py --mode llm --runs 3      # live, uses free quota (12 requests per run)
uv run python cmd/eval.py --rooms F                                # held-out narrative room only
uv run python cmd/eval.py --disable ARR_VS_MRR                     # control: must FAIL
```
