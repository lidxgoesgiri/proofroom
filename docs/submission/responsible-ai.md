# Responsible AI

## Data used

- Inputs: the founder's cap table, financial model, deck text and investor updates.
- Demo and evaluation data rooms are synthetic. The company, people and numbers are invented.

## Privacy

- No database, no file storage, no content analytics. Files are processed in memory.
- Only deck and update text is sent to the LLM. Cap table and financial model stay in the backend.
- A bring-your-own Groq key (`X-Groq-Key`) is used for one request and never logged or stored.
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
- Fallback chain: backup model, then regex extraction, so the agent keeps working when the free quota runs out.
- Rules are deterministic, unit-tested, and checked by an evaluation set that fails CI below 90% recall.

## Known limitations and failure cases

- Not a legal, tax or accounting audit. Bank statements, contracts, IP assignments, tax filings and spreadsheet
  formulas are not checked; every report says so.
- Scanned PDFs are rejected (no OCR). XLSX must be exported to CSV.
- Recall on the held-out room D was 94.7% with the model and 89.5% with regex alone for extractor 2.0.0
  ([eval](../eval.md)). Extractor 2.1.0 fixes the two causes and reaches 100% on D, but those fixes were made
  against D, so D no longer measures generalization. Amounts in $, £, USD, GBP or CHF are not read; their lines are listed under *Not checked*. With the
  1,000-token output cap per call, about a third of deck and update facts in the demo are read by the regex fallback
  rather than the model.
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
