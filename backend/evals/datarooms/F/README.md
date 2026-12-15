Data room F is held out and written as narrative prose: compound sentences, paraphrases ("recurring monthly billing",
"comptes actifs"), fact keywords more than 40 characters from their number, keywords only in the slide title, actual
figures on the same line as a plan, English and French mixed, and a pre-seed cap table with BSA AIR money and no
preferred shares.

It measures where reading prose needs a model: about half of its 16 contradictions sit in sentences a keyword-distance
extractor cannot pair. The answer key comes from an ideal reading run through the same verifier and rules; every one
of its 31 candidate facts passes the four quote checks.

Rules for this room: it is never used to tune `app/extract/prompt.md`, `keywords.py` or `regex.py`. `cmd/eval.py`
reports it in every mode (`held_out_F`) and never gates the build on it. Extractor 2.3.0 changed the verifier and
added a regex backstop because of F's 2.2.0 misses, so F is no longer held out for 2.3.0 (see `docs/eval.md`).
