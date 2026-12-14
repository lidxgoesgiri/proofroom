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
  line, its number is in its quote, its unit fits the fact, and the quote or slide title names the fact. Failures
  are counted in `usage.rejected_facts` and never shown.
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
- On the held-out narrative room F the free model found 10 of 16 contradictions (62.5%) and regex alone 8 (50%),
  both without a false alarm ([eval](../eval.md)). The model misses figures whose keyword sits far from the number
  or only in a slide title: it shortens the quote, and verification rejects any quote without the keyword. The
  design accepts a missed contradiction rather than show a number it cannot trace to a verbatim quote.
- On room D extractor 2.2.0 finds 18 of 19 (all 13 critical). D was used to fix extractor 2.1.0, so it measures
  regressions, not generalization. Amounts in $, £, USD, GBP or CHF are not read; their lines are listed under
  *Not checked*.
- Only the three latest investor updates are read; older ones are listed under *Not checked*.
- Months: a fact without a month in its line, slide or file name inherits the document's month, which can be wrong.
- Projections are filtered by words such as "target", "plan", "aim". A projection phrased without them could be
  read as an actual figure.
- Runs are capped at 2,000 regex candidates, 40 slides, 12 updates, 120 model rows and 500 cap-table rows.
- The evaluation data rooms were written by the team that wrote the extractor. Scores measure regressions, not
  real-world accuracy.

## Bias

- Language: number parsing supports English and French formats and month names. Other languages are not supported.
- Documents that follow the templates are read best; messy documents lead to missed facts, not wrong decisions,
  because the founder decides every value.
