Data room G is held out and written as narrative prose in the style of room F, for another company: Amarre SAS,
berth booking and harbour-office software for French marinas. English and French are mixed; fact keywords sit up to
128 characters from their number or only in the slide title; an ARR is annualised from a summer month; actual figures
share a line with a plan or a target; the cap table has a seed round in preferred shares on top of a 2024 pre-seed
round, also in preferred shares.

Its 15 contradictions cover all nine rules. The answer key (`expected.json`) comes from an ideal reading
(`ideal_reading.json`) run through the same verifier and rules: all 27 candidate facts pass the four quote checks, and
`cmd/eval_test.py` re-checks that the reading still gives exactly this key. One contradiction sits on a line with no
unit and no fact keyword (the team slide), which the prefilter never sends to a model.

Rules for this room: it was written after extractor 2.2.0 and measured with it (regex, and the live free model three
times, recorded) before any extractor change. It is never used to tune `app/extract/prompt.md`, `keywords.py` or
`regex.py`. `cmd/eval.py` reports it in every mode (`held_out_G`) and never gates the build on it. Extractor 2.3.0
changed the verifier and added a regex backstop after G's 2.2.0 results were known, so G is held out for 2.2.0 only;
measuring the next extractor change fairly needs a new room.
