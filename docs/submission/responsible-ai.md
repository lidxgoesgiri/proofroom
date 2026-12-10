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

- Every LLM quote must appear verbatim in the source section, otherwise the fact is dropped (one retry).
- The model only copies `value_text`; code parses and converts it.
- Fallback chain: backup model, then regex extraction, so the agent keeps working when the free quota runs out.
- Rules are deterministic, unit-tested, and checked by an evaluation set that fails CI below 90% recall.

## Known limitations and failure cases

- Not a legal, tax or accounting audit. Bank statements, contracts, IP assignments, tax filings and spreadsheet
  formulas are not checked; every report says so.
- Scanned PDFs are rejected (no OCR). XLSX must be exported to CSV.
- Regex extraction depends on labels near numbers ("MRR", "runway"). Unusual phrasing can be missed; the LLM path
  exists for that, but its accuracy has not been measured yet with a real key.
- Months: a fact without a month in its line, slide or file name inherits the document's month, which can be wrong.
- Projections are filtered by words such as "target", "plan", "aim". A projection phrased without them could be
  read as an actual figure.
- Runs are capped at 2,000 extracted facts to bound processing time on junk input.
- The evaluation data rooms were written by the team that wrote the extractor. Scores measure regressions, not
  real-world accuracy.

## Bias

- Language: number parsing supports English and French formats and month names. Other languages are not supported.
- Documents that follow the templates are read best; messy documents lead to missed facts, not wrong decisions,
  because the founder decides every value.
