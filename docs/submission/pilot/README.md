# Time-saved pilot kit

Measures how long a founder needs to tie out a data room by hand and with Proofroom. The results go into
[`../time-saved-report.md`](../time-saved-report.md).

| File | For | Use |
| --- | --- | --- |
| [`tester-brief.md`](tester-brief.md) | Testers | Read at the start: task, rules, consent |
| [`manual-answer-sheet.md`](manual-answer-sheet.md) | Testers | Filled in during the manual condition |
| [`room-1/`](room-1/), [`room-2/`](room-2/) | Testers | The two data rooms. Zip each folder and send it when its condition starts |
| `answer-key.md` | Facilitator only | Planted contradictions per room, for scoring. Kept locally, not in the repository |
| `results.csv` | Facilitator | One row per tester and condition. Kept locally, not in the repository |

## Design

- 3–5 testers: student founders or incubator members who have not used Proofroom.
- Two equivalent synthetic data rooms with the same four documents. Room 1 (Brindille SAS) has 22 planted
  contradictions, 10 of them critical. Room 2 (Quaiflow SAS) has 19, 13 of them critical.
- Each tester does one room by hand and the other with Proofroom. Order and room are counterbalanced, so learning
  effects and room difficulty do not favour one condition:

  | Tester | First | Second |
  | --- | --- | --- |
  | T1 | Manual, room 1 | Proofroom, room 2 |
  | T2 | Proofroom, room 1 | Manual, room 2 |
  | T3 | Manual, room 2 | Proofroom, room 1 |
  | T4 | Proofroom, room 2 | Manual, room 1 |
  | T5 | Manual, room 1 | Proofroom, room 2 |

- Same task in both conditions: find every number that disagrees across the documents, and set the value to use
  with the document that supports it.
- Manual means the tester's usual tools: a spreadsheet, a text editor and a calculator. No AI assistants.
- Time cap: 40 minutes per condition. At the cap, stop and record 40 with `cap_reached = yes`. The cap shortens manual
  times more than Proofroom times, so it understates the saving.

## Before each session

- [ ] The tester has not opened the Proofroom site or its demo. The demo uses room 1's company.
- [ ] Zip `room-1/` and `room-2/` (Windows: right-click, *Send to*, *Compressed (zipped) folder*). Do not share the
      repository, `answer-key.md` or `results.csv`.
- [ ] Laptop with a desktop browser, a spreadsheet app and a calculator. A stopwatch on your phone.
- [ ] <https://proofroom-api.vercel.app/api/v1/health> shows `"mode":"llm"`.
- [ ] Run sessions one at a time when testers share a network. The app allows 6 runs per 10 minutes per IP address,
      and the free model quota is 50 requests a day (2 per run). Avoid other live runs on pilot days.

## Session script (about 90 minutes)

1. Consent and brief, 5 minutes. Hand over `tester-brief.md`. Answer questions about the task, not about the numbers.
2. First condition, up to 40 minutes.
3. Break, 5 minutes.
4. Second condition, up to 40 minutes.
5. Two questions, 5 minutes: *"How did the two ways compare for you?"* and *"What would you still check yourself
   before sharing the data room?"* Write down one quote, with permission.

### Manual condition

- Send the room zip and `manual-answer-sheet.md`. Start the stopwatch when the tester opens the zip.
- Stop when the tester says they are done (every row they wrote has a value and a supporting document), or at 40
  minutes.
- Do not hint and do not confirm findings.

### Proofroom condition

- Open <https://proofroom-delta.vercel.app/workspace> for the tester. Skip the landing page and do not click
  *Try the demo*. Give one line of introduction: *"Upload the four documents, then go through each card: pick the
  value you trust and name the supporting document."*
- Send the room zip. Start the stopwatch when the tester opens the zip, as in the manual condition.
- Stop when the report page shows *Checkpoint passed* and the queue showed *Open 0* before export: every critical
  conflict decided, every warning decided or deferred with a reason.
- If export answers *Decisions disagree*, keep the clock running: fixing it is part of the task. Count it in
  `decide_422`.
- Note the extraction mode from *Run statistics* on the report page. `regex` means the free quota ran out; on these
  two rooms regex alone still lists every planted contradiction.

## Scoring

- Manual: compare the answer sheet with `answer-key.md`. A row counts as found when it names the fact, the month (if
  the key has one) and at least one of the disagreeing values. Rows that match no key entry go in `extra_finds`; some
  may be real, so note them.
- Proofroom: found is the number of cards the run listed that match the key (in the evaluation, all of room 1 and
  all 19 of room 2), plus any key entry the tester added by hand.
- `results.csv` has one row per tester and condition, pre-filled with the order above. `minutes` takes one decimal.

## Reporting

- Minutes per condition: median across testers. Saving per tester: (manual − Proofroom) ÷ manual. Report the median
  saving and its range.
- Contradictions found: median per condition, out of the key total.
- One quote per tester, attributed by tester ID and role.
- State the limits: a small pilot, synthetic rooms written by the team, a 40-minute cap.

## Privacy

The rooms are synthetic. Record a tester ID, a role (for example "student founder") and the date. No names or contact
details go into the repository. Quote testers only with their permission.
