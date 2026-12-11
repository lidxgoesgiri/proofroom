# Time-Saved Report

_Template. Fill in after the stopwatch pilot; do not publish estimates as measurements._

## Task

Find every number that disagrees across cap table, financial model, deck and the last three investor updates, then
set the correct value with evidence.

## Before and after

- Before: the founder opens the four documents side by side, lists every figure by month, recomputes ARR, runway,
  ARPA, growth and ownership by hand, and decides which value to keep.
- After: Proofroom reads and checks every figure in one run and lists each contradiction with verbatim quotes. The
  founder decides each card with a supporting document and exports.

## Protocol

The full kit is in [`pilot/`](pilot/README.md): tester brief, answer sheet, the two rooms, answer key and results sheet.

1. 3–5 testers (student founders or incubator members) who have not used Proofroom.
2. Two equivalent synthetic data rooms: room 1 has 22 planted contradictions, room 2 has 19. Each tester does one by
   hand and the other with Proofroom; order and room are counterbalanced.
3. Same task in both conditions, timed with a stopwatch, with a 40-minute cap per condition. In the Proofroom
   condition the clock stops at a successful export with every card decided or deferred.
4. Report median minutes, contradictions found per condition, and one quote per tester. This is a small pilot.

## Results

| Tester | Role | Order | Manual (min) | Proofroom (min) | Saving | Found manually | Found with Proofroom |
| --- | --- | --- | --- | --- | --- | --- | --- |
| | | | | | | | |

Median time saved: _TBD_ (range _TBD_).

Reference points: room 1 (evaluation room A) has 22 planted contradictions; the backend lists them in well under a
second in regex mode (`cmd/eval.py` prints the timing), leaving only the founder's decisions. On the deployed app on
11 Dec 2026, a live run took 7.5–14.3 s across the five evaluation rooms.
