Data room H was written outside the team. A tester who had not seen the prompt, the keyword list or rooms A–G built
it to test Proofroom and wrote their own answer key. Verisense Cloud AG (fictional) sells multi-cloud FinOps and
AI-compliance software to banks. The deck is a two-page PDF exported from Markdown: eight `## Slide N` headings, and
slide 7 runs over the page break. The cap table is from after a seed round in preferred shares and holds a €500k
SAFE. The updates cover September to November 2026. It is published with the tester's permission.

The tester's key lists 12 contradictions. Under Proofroom's facts and rules they become the 18 conflicts in
`expected.json`. The key comes from an ideal reading (`ideal_reading.json`, 52 candidate facts) run through the same
verifier and rules, and `cmd/eval_test.py` re-checks that the reading still gives exactly this key.

Four of the tester's contradictions are outside what Proofroom reads:
- Q3 revenue totals (€615,000 in the deck, €576,500 in the September update, €571,000 in the model): a quarter is
  not one month's revenue. Since 2.3.1 those lines are listed under *Not checked*.
- Gross margin, 84% in the deck vs 79% in the October update: not one of the 14 fact-sheet metrics Proofroom tracks.
- ARPA, €3,235 vs €3,355: 3.6% apart, inside the 10% tolerance of MRR ÷ customers.
- "Zero outstanding convertible debt or SAFEs" next to a SAFE row: a sentence, not a figure. The SAFE row is listed
  under *Not checked*.

Seven conflicts in the key are rule results the tester did not list:
- Two round cards: the cap table predates the Series A that the deck raises, and the round checks expect a
  pro-forma cap table.
- Five stale-fact warnings: deck figures as of October next to the November update.

Rules for this room: it was first measured with extractor 2.3.0, as one live run on production on 15 Dec, before any
change. Extractor 2.3.1 fixed what that run showed: PDF glyph codes and slide headings, quarter totals, comparison
months, and numbers in names such as "Tier-1". So H is held out for 2.3.0 only. `cmd/eval.py` reports it in every
mode (`outside_H`) and never gates the build on it.
