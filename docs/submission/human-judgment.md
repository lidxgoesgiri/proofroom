# Human Judgment

Proofroom asks the founder to supply the truth, not to approve AI output. Neither the model nor the code ever says
which value is right: the answer lives in the founder's books and legal documents.

| Step | Done by | What the founder decides | Why |
| --- | --- | --- | --- |
| Read numbers from deck and updates | LLM | — | Free text is what an LLM reads well |
| Read cap table and financial model | Code | — | Structured CSV needs no AI |
| Find contradictions, recompute derived numbers | Code | — | Arithmetic must be deterministic and testable |
| Set the correct number | Founder | Value, definition and evidence | Only the founder holds the books and legal documents |
| Fix documents and send the data room | Founder | Everything | Proofroom never acts outside |

## Checkpoint rules (enforced by the backend)

1. **No default.** Conflicting values are listed side by side, sorted by document, never by likelihood.
2. **Three decision types.** Choose a found value, enter another value, or mark a *definition difference* and write
   what at least two of the numbers measure (for example gross vs net MRR). Definitions go into the fact sheet
   glossary.
3. **Evidence required.** Name the proving document (for example "Stripe export, Oct 2026") and its kind (bank,
   accounting, legal, contract, other). Evidence is listed under "Attach to the data room".
4. **Impact preview.** Before confirming, code recomputes ARR, runway, growth, ARPA or ownership with the chosen
   value, using the founder's other decisions as inputs exactly as the export does, and lists the documents to fix.
   Consistent decisions (cash €400k and burn €40k) never block each other. Contradictory ones are caught early: when
   two decisions for the same month set one document figure to values beyond its tolerance, `POST /runs/preview`
   returns them in `clashes[]`, the card shows a *Decision conflict* warning and the queue marks every card involved
   *Clash* before export. `POST /exports` still runs the same check on the server and answers HTTP 422 with every unresolved
   clash in `invalid_decisions`, next to `undecided_critical` and `missing_evidence`.
5. **Faster, not pre-filled.** Evidence the founder already typed in this run appears as one-click chips; nothing is
   filled in until they click. Decimal commas ("8,5") and thousands spaces ("42 000") are read as written. Alt+←/→
   moves between cards and Ctrl+Enter decides the open one.
6. **Critical vs warning.** Critical conflicts must be decided. Warnings may be deferred with a written reason.
7. **Gate on the server.** `POST /exports` returns HTTP 422 with the open conflict ids. The run payload is
   HMAC-signed and the server recomputes the conflicts, so the lock cannot be bypassed by editing the payload.
8. **Decision log.** Each decision records value, evidence, reason and time, and is exported as JSON.
9. **No external action.** Proofroom never edits source documents or contacts investors.
