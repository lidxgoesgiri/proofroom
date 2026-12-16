# Responsible AI

## Data used

- Inputs: the founder's cap table, financial model, deck text and investor updates.
- Demo and evaluation data rooms are synthetic. The company, people and numbers are invented.

## Privacy

- No database, no file storage, no content analytics. Files are processed in memory.
- Only deck and update text is sent to the LLM. Cap table and financial model stay in the backend.
- A bring-your-own Groq or OpenRouter key (`X-Groq-Key`, `X-OpenRouter-Key`) is used for one request and never
  logged or stored. A rate limit on one founder's key never blocks the shared server quota.
- Groq does not retain inference data by default; enable Zero Data Retention in Groq Data Controls. OpenRouter free models are an alternative provider. Their upstream providers may log or train on
  prompts (OpenRouter privacy settings decide which providers are allowed); prefer Groq or Ollama for real data rooms. For confidential
  data rooms, run in local mode with Ollama so no text leaves the machine.

## Reliability safeguards

- Every candidate fact, from the model or from regex, passes four checks before it is shown: its quote is in its
  line, its number is in its quote, its unit fits the fact, and the quote or slide title names the fact. Revenue or
  burn stated as a total over several months (Q3, year to date, Jul–Sep) is never taken as one month's figure;
  totals are not compared, and each such line is listed under *Not checked*.
  Failures are counted in `usage.rejected_facts` and never shown.
- The model only copies `value_text`; code parses and converts it.
- Prompt injection: deck and update text is untrusted input. HTML comments and tags are stripped before anything is
  sent, the text sits in a delimited data block, the output is a strict schema, and verification means a number that
  is not written in the documents cannot become a fact. Room E of the evaluation tests this.
- Fallback chain: backup model, then the other free provider when the server has keys for both, then regex
  extraction, so the agent keeps working when a free quota runs out.
- Rules are deterministic, unit-tested, and checked by an evaluation set that fails CI below 90% recall.

## Known limitations and failure cases

- Not a legal, tax or accounting audit. Bank statements, contracts, IP assignments, tax filings and spreadsheet
  formulas are not checked; every report says so.
- Scanned PDFs are rejected (no OCR). XLSX must be exported to CSV. In a text PDF, a short label printed above its
  value (a KPI card) is read as one line; multi-column slides can still be read out of order.
- Convertible instruments: BSA AIR or SAFE money with no shares yet is listed under *Not checked*. Dilution after
  conversion is not modeled, so founder ownership "after the round" can legitimately differ from the cap table.
- On the narrative rooms F and G, extractor 2.3.0 with the free model finds 13 of 16 and 14 of 15 contradictions,
  every critical one, and regex alone 8 and 11, all without a false alarm ([eval](../eval.md)). It still misses
  quotes the model shortens with "...", which are not verbatim, and figures on a line with neither a unit nor a fact
  keyword, which are never read. F's misses chose the 2.3.0 changes, which were finished after G's first results
  were known, so neither room measures unseen prose any more. The design accepts a missed contradiction rather than
  show a number it cannot trace to a verbatim quote.
- On room D extractor 2.3.0 finds all 19 contradictions, 13 of them critical (2.2.0 found 18, every critical one
  among them). D was used to fix extractor 2.1.0, so it measures regressions, not generalization. Amounts in $, £,
  USD, GBP or CHF are not read; their lines are listed under *Not checked*.
- Only the three latest investor updates are read; older ones are listed under *Not checked*.
- Months: a fact without a month in its line, slide or file name inherits the document's month, which can be wrong.
- Projections are filtered by words such as "target", "plan", "aim". A projection phrased without them could be
  read as an actual figure.
- Runs are capped at 2,000 regex candidates, 40 slides, 12 updates, 120 model rows and 500 cap-table rows.
- Rooms A–G were written by the team that wrote the extractor, so their scores measure regressions, not real-world
  accuracy. Room H is the only one written by an outside tester, who also wrote its answer key. Proofroom found 7 of
  its 12 contradictions on first contact and 8 with extractor 2.3.1 ([eval](../eval.md)).
- Out of scope, as room H showed: totals over several months (listed under *Not checked*), metrics outside
  Proofroom's 14 fact-sheet metrics (gross margin, NDR, ACV, CAC payback), a stated ARPA within 10% of MRR ÷
  customers, and claims written as sentences, such as "no outstanding SAFEs" next to a SAFE in the cap table.
- The round checks compare the deck with the cap table's latest round, so a cap table from before the round being
  raised shows the previous round. Cards say so; a pro-forma cap table avoids it.

## Bias

- Language: number parsing supports English and French formats and month names. Other languages are not supported.
- Documents that follow the templates are read best; messy documents lead to missed facts, not wrong decisions,
  because the founder decides every value.
