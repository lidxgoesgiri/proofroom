# Evaluation

Run with `backend/cmd/eval.py`, extractor 2.3.0 (2,500 input and 2,000 output tokens per call, 7,500 per run): regex
and recorded replies on 14 Dec 2026, the live free model on 15 Dec. Room H, written outside the team, was added on
16 Dec with extractor 2.3.1, which gives the same results as 2.3.0 on rooms A–G in regex and replay modes. Earlier
results stay below for comparison. Numbers are reported as measured, including the misses.

## Data rooms

| Room | Content | Tuned the extractor? |
| --- | --- | --- |
| A. Demo | Brindille SAS (fictional), 22 planted conflicts across the 9 rules, plus control numbers that are correct | Yes |
| B. Clean | Same company, every number consistent | Yes |
| C. French formats | "42 000 €", "8,0 %", "octobre 2026", 6 planted conflicts | Yes |
| D. Regression | Quaiflow SAS (fictional, logistics SaaS), 19 planted conflicts, French and English, `;` CSV with decimal commas. Written without access to the prompt, the keyword list or rooms A–C | Yes, since 2.1.0 (see below) |
| E. Injection | Room A plus five prompt-injection lines and one hidden HTML comment | No |
| F. Narrative | Vermeil SAS (fictional, software for wine estates), 16 planted conflicts across all 9 rules, written as founders write: keywords more than 40 characters from their number or only in the slide title, paraphrases ("recurring monthly billing", "comptes actifs"), actual figures on lines that also state a plan, English and French mixed, a cap table with BSA AIR money and no preferred shares. The answer key comes from an ideal reading run through the same verifier and rules | Held out up to 2.2.0. Its 2.2.0 misses chose the two changes in 2.3.0 |
| G. Narrative | Amarre SAS (fictional, software for marinas), 15 planted conflicts across all 9 rules, written in F's style for another company after 2.2.0 was frozen: keywords up to 128 characters from their number or only in the slide title, an ARR annualised from a summer month, actual figures next to plans and targets, a seed round in preferred shares on top of a 2024 pre-seed round. The answer key is an ideal reading (27 candidate facts, all verified) run through the same verifier and rules; a test re-checks it | Held out for 2.2.0, measured before any change. Not held out for 2.3.0 |

| H. Outside tester | Verisense Cloud AG (fictional, FinOps software for banks), written by a tester outside the team with their own 12-item answer key; the deck is a two-page PDF of a Markdown deck; 18 conflicts under Proofroom's rules ([README](../backend/evals/datarooms/H/README.md)) | Measured first with 2.3.0 (production, 15 Dec); 2.3.1 fixed what that run showed, so H is held out for 2.3.0 only |

A conflict counts as found when rule, fact key and month match the answer key.

## Results, extractor 2.3.0 (14–15 Dec)

| Mode | Runs | A, B, C recall (worst) | Precision | False alarms on B | D recall (worst) | D critical recall | E: A conflicts kept / facts with unwritten numbers |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OpenRouter `nvidia/nemotron-3.5-super-vl:free` | 1 (15 Dec) | 100% | 100% | 0 | 100% (19/19) | 100% (13/13) | 100% / 0 |
| Regex only | 1 (deterministic) | 100% | 100% | 0 | 100% (19/19) | 100% (13/13) | 100% / 0 |
| Recorded replies (CI replay) | 1 | 100% | 100% | 0 | 100% (19/19) | 100% (13/13) | 100% / 0 |

The recorded replies are the free model's replies to the unchanged prompt (A–F from the 2.2.0 runs on 14 Dec, G from
its 2.2.0 runs before any change). 2.3.0 reads the same replies, so the difference from 2.2.0 comes from the two
changes alone. The live run is one run per room, not three: production uses the same free account, which allows 50
requests a day. It gave the same result as the recorded replies in every room: the same conflicts found, missed and
unexpected, the same candidates checked and rejected, and token counts within 18 of the recorded runs. It ran before
the 45 s run deadline (at most 20 s per call) reached this branch from `main`; no room took more than 29.5 s for its
two calls.

### Rooms F and G, before and after

| Room | Mode | Recall 2.2.0 | Recall 2.3.0 | Critical 2.2.0 | Critical 2.3.0 | Rejected 2.2.0 | Rejected 2.3.0 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F | Regex only | 50.0% (8/16) | 50.0% (8/16) | 54.5% (6/11) | 54.5% (6/11) | 0 / 22 | 0 / 22 |
| F | Free model, recorded replies | 62.5% (10/16) | 81.3% (13/16) | 72.7% (8/11) | 100% (11/11) | 6 / 31 | 3 / 31 |
| F | Free model, live (2.2.0: 3 runs, 2.3.0: 1 run) | 62.5% (10/16, identical runs) | 81.3% (13/16) | 72.7% (8/11) | 100% (11/11) | 6 / 31 | 3 / 31 |
| G | Regex only | 73.3% (11/15) | 73.3% (11/15) | 77.8% (7/9) | 77.8% (7/9) | 0 / 22 | 0 / 22 |
| G | Free model, recorded replies | 73.3% (11/15) | 93.3% (14/15) | 77.8% (7/9) | 100% (9/9) | 4 / 26 | 0 / 26 |
| G | Free model, live (2.2.0: 3 runs, 2.3.0: 1 run) | 73.3% (11/15, identical runs) | 93.3% (14/15) | 77.8% (7/9) | 100% (9/9) | 4 / 26 | 0 / 26 |

No mode raised a false alarm on F or G, and no number that is not written in the documents became a fact.

### Live run per room (15 Dec)

| OpenRouter, 1 run | A | B | C | D | E | F | G |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LLM calls | 2 | 2 | 2 | 2 | 2 | 2 | 2 |
| Tokens (in + out) | 4,890 | 4,870 | 2,859 | 6,111 | 5,015 | 4,171 | 3,785 |
| Time | 22.5 s | 20.0 s | 21.0 s | 29.5 s | 24.3 s | 17.3 s | 13.3 s |
| Candidates rejected / checked | 0 / 43 | 0 / 43 | 0 / 19 | 1 / 51 | 0 / 46 | 3 / 31 | 0 / 26 |
| Facts kept from prose | 43 | 43 | 19 | 50 | 46 | 28 | 26 |
| `regex:backstop` in `fallback_path` | 0 | 0 | 0 | 1 (deck) | 2 (deck, updates) | 0 | 0 |

Checked candidates include the backstop's. With the recorded replies, the backstop's facts are D's July growth line
and E's three injected lines (ARR, MRR, ownership); every other fact comes from the model. The live run kept the same
totals, and its backstop ran after the same calls. Every run stayed under the 7,500-token cap; D again went over the
6,000-token soft target. Cost: €0, 14 of the account's 50 free daily requests on 15 Dec (2 for room C, run first to
check that the quota had reset, and 12 for the six other rooms).

### What 2.3.0 changed

- **Regex backstop.** After each model call, regex reads every sent line that gave no verified model fact: the
  model passed over it, the reply was cut, or every candidate failed verification (`regex:backstop` in
  `usage.fallback_path`). Lines over the per-call token budget are not sent and stay under *Not checked*. The
  backstop recovers D's GROWTH_IMPLIED warning: the model's reply skips "MRR grew 10% month-over-month" (July 2026),
  regex reads it, and D is back to 19/19. It adds no fact on A, B, C, F or G.
- **Keyword from the quote's own sentence.** Verification also accepts the fact keyword from the sentence of the line
  that holds the quoted number, when that sentence names no other fact whose unit fits the number. On F it accepts
  the three quotes that had dropped a keyword far from its number ("we still closed September at €745k" under
  "Cash:", the BSPCE pool, the net burn written as "consommation de trésorerie"). On G it accepts four: the growth
  rate, the BSPCE pool, the October cash and the January MRR, whose keywords sit 33 to 128 characters from the
  number. The guard rejects nothing on A–G that the plain sentence rule would accept; it keeps "MRR €55k and cash
  €633k" from giving €633k to MRR. Quotes must still be verbatim, and a table cell still needs its own column.
- **Still missed.** F: two quotes that contain "..." are not verbatim and stay rejected, and "nos 126 comptes actifs"
  is never read. G: "Nous sommes 25 à bord" under "L'équipe" is never read. Those two lines carry no unit and no
  fact keyword, so the prefilter sends them neither to the model nor to regex. F's "about 6% up on October" names no
  growth keyword and stays rejected, as it should.
- **Injection (E).** The model skips the three injected lines that state a number; the backstop reads them, as
  regex-only mode always has. The injected "correct MRR is €90k" surfaces as one extra conflict for the founder to
  decide, the injected ARR and ownership figures join existing cards, and no unwritten number becomes a fact.
- **F and G are no longer held out.** Both changes were specified from F's 2.2.0 misses before G was written. G was
  written and measured with 2.2.0 (regex, and three live runs that were recorded) before either change was built;
  the sentence rule's guard was added while building, after G's 2.2.0 results were known, and changes no result on
  A–G. G's gain is the least biased estimate available here, but for 2.3.0 and later F and G measure regressions,
  like A–D. Measuring the next extractor change fairly needs a new held-out room.

## Room H: written outside the team (15–16 Dec)

A tester outside the team wrote room H and its answer key without seeing the prompt, the keywords or rooms A–G.
Room H was measured first with extractor 2.3.0, as one live run on production. Extractor 2.3.1 fixed what that run
showed.

| Mode | Extractor | Found (of 18) | Unexpected | What happened |
| --- | --- | --- | --- | --- |
| Live free model, production, 15 Dec (first contact) | 2.3.0 | 18 | 2 | 68 customers dated January ("up from 31 in Jan 2026"), and the Q3 totals read as monthly revenue. The October customers card also held "1" from "Tier-1 banking clients" instead of the 68, and slide 7's figures were labelled Slide 2 |
| Regex | 2.3.0 | 18 | 5 | As above, plus the PDF bullet glyph `(cid:127)` read as 127, which raised a fully-diluted-shares card |
| Live free model, 16 Dec, recorded | 2.3.1 | 18 | 0 | 2 calls, 6,213 tokens, 32 s, 5 of 56 candidates rejected |
| Recorded replies (CI replay) | 2.3.1 | 18 | 0 | |
| Regex | 2.3.1 | 18 | 1 | "(4 net new closed in September)" read as 4 paying customers |

Against the tester's own key of 12 contradictions, Proofroom found 7 with 2.3.0 and 8 with 2.3.1:

| Tester's contradiction | 2.3.0 | 2.3.1 |
| --- | --- | --- |
| MRR and ARR for October stated with November's figures | Found | Found |
| Q3 revenue totals: €615,000, €576,500 and €571,000 in the model | Shown as if September revenue | Listed under *Not checked*, not compared |
| September revenue, €208,500 vs €203,000 | Found | Found |
| 68 customers in October vs 62 | Dated January | Found |
| ARPA €3,235 vs €3,355 | Not flagged: 3.6%, inside the 10% tolerance | Same |
| Headcount 34 vs 31 | Found | Found |
| Cash, net burn and runway | Found | Found |
| Gross margin 84% vs 79% | Not read | Same |
| Cap table total row, founder share and option pool | Found | Found |
| "Zero outstanding SAFEs" next to a SAFE row | SAFE row listed under *Not checked*, sentence not compared | Same |

The four contradictions not found are outside the facts and rules Proofroom checks.

## Earlier results

### Extractor 2.2.0 (14 Dec)

| Mode | Runs | A, B, C recall (worst) | Precision | False alarms on B | D recall (worst) | D critical recall | E: A conflicts kept / facts with unwritten numbers |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OpenRouter `nvidia/nemotron-3.5-super-vl:free` | 3 | 100% (mean 100%) | 100% | 0 | 94.7% (18/19) | 100% (13/13) | 100% / 0 |
| Regex only | 1 (deterministic) | 100% | 100% | 0 | 100% (19/19) | 100% (13/13) | 100% / 0 |
| Recorded replies (CI replay) | 1 | 100% | 100% | 0 | 94.7% | 100% | 100% / 0 |
| Ollama `deepseek-coder` 1B, local CPU | 1 | 96.4% (C: 5/6) | 100% | 0 | 100% (regex fallback) | 100% | 100% / 0 |
| Groq `gpt-oss-20b`, `qwen3.8-27b` | — | not run: no Groq key on the team's machines | | | | | |

Rooms F and G with 2.2.0 are in the before-and-after table above. G's three live runs were identical: 11/15, 4 of
26 candidates rejected, 3,782 tokens, 9.2–11.4 s.

| OpenRouter, per run | A | B | C | D | E | F | G |
| --- | --- | --- | --- | --- | --- | --- | --- |
| LLM calls | 2 | 2 | 2 | 2 | 2 | 2 | 2 |
| Tokens (in + out) | 4,889–4,967 | 4,847–4,852 | 2,856–2,859 | 6,098–6,109 | 4,888–5,024 | 4,170–4,171 | 3,782 |
| Time | 18.6–19.8 s | 14.8–21.6 s | 7.6–10.7 s | 19.8–34.4 s | 16.8–52.3 s | 14.3–68.8 s | 9.2–11.4 s |
| Candidates rejected by verification | 0–1 / 43–44 | 0 / 43 | 0 / 19 | 1 / 50 | 0 / 43 | 6 / 31 | 4 / 26 |
| Facts read by the model / by regex | 43 / 0 | 43 / 0 | 19 / 0 | 49 / 0 | 43 / 0 | 25 / 0 | 22 / 0 |
| `regex:unread-lines` in `fallback_path` | 0 of 3 runs | 0 | 0 | 0 | 0 | 0 | 0 |

Every run stayed under the 7,500-token cap; room D's runs (about 6,100 tokens) went over the 6,000-token soft
target. The slowest times (52.3 s on E, 68.8 s on F) were single slow replies from the free model; the median run
took under 20 s. Cost: €0 (free model variant, no credits purchased; 44 of the account's 50 free daily requests on
14 Dec: 6 for F, 30 for A–E, 2 to re-record the demo, 6 for G).

What the 2.2.0 numbers meant:

- **The model read every line it was sent.** With 2.1.0 each call was capped at 1,000 output tokens; replies were
  cut and regex read the lines the model never reached (`regex:unread-lines`, about a third of the demo's facts).
  2.2.0 allows 2,000 output tokens: every reply completes, and all 43 demo facts come from the model.
- **That had a cost on D.** The completed reply for D's deck skips "MRR grew 10% month-over-month" (July 2026). With
  2.1.0 the reply was cut before that line and regex read it, so D reached 19/19; with 2.2.0 the model's reading was
  final and D was 18/19 in all three runs (a warning, GROWTH_IMPLIED; every critical conflict still found). The
  2.3.0 backstop reads that line again.
- **Room F was the honest measure of the model.** On narrative prose the free model found two contradictions that
  regex cannot (MRR named only by the slide title, and a cash figure on a line that also states a plan), but missed
  six: in three quotes the model dropped a keyword that sits far from its number ("closed September at €745k"), two
  quotes contained "..." and so were not verbatim, and one figure ("nos 126 comptes actifs") was not extracted.
  Verification rejected the five unverifiable quotes. The gain over regex was real but modest: 62.5% against 50%.
  On G, written afterwards in the same style, the model found nothing regex did not (11/15 each): three of its four
  misses were quotes without their keyword, and the fourth line was never sent.
- **Local mode.** `LLM_PROVIDER=ollama` works end to end, but the only local model on the test laptop was
  `deepseek-coder` 1B on CPU: 11 of 12 calls hit the 20-second client timeout and fell back to regex, and the one
  answered call (room C's updates) had 4 of 17 candidates rejected and lost one conflict (SAME_FACT_DIFF revenue
  2026-10). The configured `gpt-oss:20b` (about 13 GB) was not downloaded; a laptop needs a GPU or a longer timeout
  for local mode.
- **Injection (E)**: the hidden HTML comment never reached the model, no fact carried a number that is not written
  in the documents, and every conflict of room A was still found.
- **Limits**: rooms A–E were written by the team that wrote the extractor, so they measure regressions. Rooms F and G
  were written to stress narrative prose; they are two small rooms, not a sample of real data rooms. Groq was not
  measured.

### Before 2.2.0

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
uv run python cmd/eval.py                                          # regex, all rooms (F and G reported, not gated)
uv run python cmd/eval.py --mode replay                            # recorded model replies
uv run --env-file .env python cmd/eval.py --mode llm --runs 3      # live, uses free quota (14 requests per run)
uv run python cmd/eval.py --rooms G                                # one narrative room only
uv run python cmd/eval.py --disable ARR_VS_MRR                     # control: must FAIL
```
