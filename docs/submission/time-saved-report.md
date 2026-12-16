# Time-Saved Report

## Task

Find every number that disagrees across cap table, financial model, deck and the last three investor updates, then
set the correct value with evidence.

## Before and after

- Before: the founder opens the four documents side by side, lists every figure by month, recomputes ARR, runway,
  ARPA, growth and ownership by hand, and decides which value to keep.
- After: Proofroom reads and checks every figure in one run and lists each contradiction with verbatim quotes. The
  founder decides each card with a supporting document and exports.

## How it was measured

The test used room H, Verisense Cloud AG. It was written by a tester outside the team together with their own answer
key of 12 contradictions ([room H](../../backend/evals/datarooms/H/README.md)).

- **By hand:** four people searched room H for contradictions. Two were team members and two were outside testers.
  They were timed on a phone stopwatch with a 40-minute cap, and nobody reached the cap. A pause in the session,
  10 min 49 s and the same for everyone, is not counted.
- **With Proofroom:** the same room ran on the deployed app with the free model, in two live runs on 16 Dec 2026.

## Results

| | By hand (4 people) | Proofroom |
| --- | --- | --- |
| Time to find the contradictions | 23:05, 23:56, 24:32 and 34:14; median **24.2 min**, range 23.1–34.2 | **32 s and 33 s** per run |
| What was found | Not recorded per person | 8 of the 12 in the tester's key, each with its verbatim quotes and the documents to fix. Two more (the Q3 totals and the SAFE) are listed under *Not checked*. The run shows 18 cards in all |

The search itself drops from a median of 24.2 minutes by hand to about half a minute. The founder still reads the
18 cards, chooses a value and evidence for each, and exports. That review is the human checkpoint, and it was not
timed, so this test does not measure the end-to-end saving.

Proofroom does not find everything. Four of the tester's 12 contradictions are outside what it checks: quarter
totals, gross margin, an ARPA gap inside its 10% tolerance, and a sentence denying a SAFE that the cap table lists.
See the [evaluation](../eval.md) for the details.

## Limits

- **Small sample:** four people, one data room. Two of the four built Proofroom, but this room was new to them.
- **No accuracy comparison:** the contradictions each person found by hand were not recorded, so accuracy is only
  measured on Proofroom's side.
- **Machine time only:** Proofroom's figure is the run itself, not the founder's review of the cards.
- **Not held out:** Proofroom found 7 of 12 on its first run on this room (extractor 2.3.0). Extractor 2.3.1 was then
  fixed with this room in view, so its 8 of 12 is not a held-out result.
- **Fuller test ready:** the kit in [`pilot/`](pilot/README.md) times both conditions for each tester on two
  equivalent rooms in counterbalanced order. It is ready for a fuller test.
