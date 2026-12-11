# Answer key (facilitator only)

Do not share with testers. These are the contradictions planted in each room, taken from the evaluation set
(`backend/evals/datarooms/A/expected.json` for room 1, `backend/evals/datarooms/D/expected.json` for room 2), with the
values the deployed app reports. A manual finding counts when it names the fact, the month (if any) and at least one of
the values below.

Rules: `SAME_FACT_DIFF` the same figure differs across documents; `ARR_VS_MRR` ARR against 12 × MRR; `RUNWAY` runway
against cash ÷ net burn; `OWNERSHIP_SUM` cap table rows against the total row; `OPTION_POOL` and `ROUND_TERMS` deck
against cap table; `REVENUE_VS_CUSTOMERS` ARPA against MRR ÷ customers; `GROWTH_IMPLIED` stated growth against the MRR
change; `STALE_FACT` a deck figure that a newer update supersedes.

## Room 1

| # | Fact | Month | Rule | Severity | What disagrees | Listed by Proofroom |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Founder ownership | — | `SAME_FACT_DIFF` | critical | 66.7% (cap_table.csv, cap_table.csv!D2:D7 (founder rows / total)) vs 66.7% (deck.md, Slide 7) vs 68.0% (updates/2026-11.md, Line 13) | yes |
| 2 | MRR | Sep 2026 | `SAME_FACT_DIFF` | critical | €38,900 (financial_model.csv, financial_model.csv!B10 (2026-09)) vs €36,300 (deck.md, Slide 8) vs €38,900 (updates/2026-09.md, Line 6) | yes |
| 3 | Net burn | Oct 2026 | `SAME_FACT_DIFF` | critical | €60,000 (financial_model.csv, financial_model.csv!E11 (2026-10)) vs €60,000 (deck.md, Slide 6) vs €62,000 (updates/2026-10.md, Line 8) | yes |
| 4 | Revenue | Sep 2026 | `SAME_FACT_DIFF` | critical | €40,000 (financial_model.csv, financial_model.csv!C10 (2026-09)) vs €41,000 (updates/2026-09.md, Line 7) | yes |
| 5 | Revenue | Nov 2026 | `SAME_FACT_DIFF` | critical | €45,600 (financial_model.csv, financial_model.csv!C12 (2026-11)) vs €46,800 (updates/2026-11.md, Line 6) | yes |
| 6 | ARR | Oct 2026 | `ARR_VS_MRR` | critical | €380,000 (deck.md, Slide 3) vs €504,000 (updates/2026-10.md, Line 5). Derived check: €380,000 (deck.md, Slide 3) vs 12 × MRR €42,000 = €504,000 | yes |
| 7 | Runway | Oct 2026 | `RUNWAY` | critical | 14.0 months (deck.md, Slide 6) vs 11.0 months (updates/2026-10.md, Line 9). Derived check: 14.0 months (deck.md, Slide 6) vs cash €653,000 ÷ net burn €60,000 = 10.9 months | yes |
| 8 | Fully diluted shares | Nov 2026 | `OWNERSHIP_SUM` | critical | Holder rows sum to 12,000,000 shares but the total row says 12,100,000: ownership adds up to 99.17% | yes |
| 9 | Option pool | — | `OPTION_POOL` | critical | 12.0% (deck.md, Slide 7) vs cap table 10.0% | yes |
| 10 | Pre-money valuation | — | `ROUND_TERMS` | critical | €8,000,000 (deck.md, Slide 7) vs cap table €7,500,000 | yes |
| 11 | Headcount | Oct 2026 | `SAME_FACT_DIFF` | warning | 14 (financial_model.csv, financial_model.csv!F11 (2026-10)) vs 15 (deck.md, Slide 5) vs 14 (updates/2026-10.md, Line 10) | yes |
| 12 | Paying customers | Oct 2026 | `SAME_FACT_DIFF` | warning | 101 (financial_model.csv, financial_model.csv!G11 (2026-10)) vs 98 (deck.md, Slide 3) vs 101 (updates/2026-10.md, Line 7) | yes |
| 13 | ARPA | Sep 2026 | `REVENUE_VS_CUSTOMERS` | warning | €480 (updates/2026-09.md, Line 9) vs MRR €38,900 ÷ 95 paying customers = €409 per account | yes |
| 14 | MoM growth | Oct 2026 | `GROWTH_IMPLIED` | warning | 8.0% (deck.md, Slide 3) vs 12.0% (updates/2026-10.md, Line 6). Derived check: 12.0% (updates/2026-10.md, Line 6) vs MRR €42,000 vs €38,900 the month before = 8.0% | yes |
| 15 | ARR | Nov 2026 | `STALE_FACT` | warning | Deck shows €380,000 as of 2026-10; the latest update (updates/2026-11.md) shows €534,000 as of 2026-11 | yes |
| 16 | Cash in bank | Nov 2026 | `STALE_FACT` | warning | Deck shows €653,000 as of 2026-10; the latest update (updates/2026-11.md) shows €593,000 as of 2026-11 | yes |
| 17 | MoM growth | Nov 2026 | `STALE_FACT` | warning | Deck shows 8.0% as of 2026-10; the latest update (updates/2026-11.md) shows 6.0% as of 2026-11 | yes |
| 18 | Headcount | Nov 2026 | `STALE_FACT` | warning | Deck shows 15 as of 2026-10; the latest update (updates/2026-11.md) shows 14 as of 2026-11 | yes |
| 19 | MRR | Nov 2026 | `STALE_FACT` | warning | Deck shows €42,000 as of 2026-10; the latest update (updates/2026-11.md) shows €44,500 as of 2026-11 | yes |
| 20 | Net burn | Nov 2026 | `STALE_FACT` | warning | Deck shows €60,000 as of 2026-10; the latest update (updates/2026-11.md) shows €61,000 as of 2026-11 | yes |
| 21 | Paying customers | Nov 2026 | `STALE_FACT` | warning | Deck shows 98 as of 2026-10; the latest update (updates/2026-11.md) shows 106 as of 2026-11 | yes |
| 22 | Runway | Nov 2026 | `STALE_FACT` | warning | Deck shows 14.0 months as of 2026-10; the latest update (updates/2026-11.md) shows 10.0 months as of 2026-11 | yes |

22 planted contradictions (10 critical).

## Room 2

| # | Fact | Month | Rule | Severity | What disagrees | Listed by Proofroom |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Cash in bank | Sep 2026 | `SAME_FACT_DIFF` | critical | €1,798,000 (financial_model.csv, financial_model.csv!D10 (2026-09)) vs €1,950,000 (updates/2026-09.md, Line 9) | yes |
| 2 | Founder ownership | — | `SAME_FACT_DIFF` | critical | 65.2% (cap_table.csv, cap_table.csv!D2:D7 (founder rows / total)) vs 72.0% (deck.md, Slide 8) vs 65.2% (updates/2026-11.md, Line 18) | yes |
| 3 | MRR | Oct 2026 | `SAME_FACT_DIFF` | critical | €92,600 (financial_model.csv, financial_model.csv!B11 (2026-10)) vs €95,400 (updates/2026-10.md, Line 7) | yes |
| 4 | Net burn | Jul 2026 | `SAME_FACT_DIFF` | critical | €135,000 (financial_model.csv, financial_model.csv!E8 (2026-07)) vs €150,000 (deck.md, Slide 6) | yes |
| 5 | Revenue | Nov 2026 | `SAME_FACT_DIFF` | critical | €97,912 (financial_model.csv, financial_model.csv!C12 (2026-11)) vs €104,500 (updates/2026-11.md, Line 11) | yes |
| 6 | ARR | Oct 2026 | `ARR_VS_MRR` | critical | €1,300,000 (updates/2026-10.md, Line 8) vs 12 × MRR €92,600 = €1,111,200 | yes |
| 7 | ARR | Nov 2026 | `ARR_VS_MRR` | critical | €1,400,000 (deck.md, Slide 4) vs €1,170,000 (updates/2026-11.md, Line 10). Derived check: €1,400,000 (deck.md, Slide 4) vs 12 × MRR €97,200 = €1,166,400 | yes |
| 8 | Runway | Oct 2026 | `RUNWAY` | critical | 16.0 months (updates/2026-10.md, Line 13) vs cash €1,678,000 ÷ net burn €120,000 = 14.0 months | yes |
| 9 | Runway | Nov 2026 | `RUNWAY` | critical | 18.0 months (deck.md, Slide 6) vs 12.0 months (updates/2026-11.md, Line 15). Derived check: 18.0 months (deck.md, Slide 6) vs cash €1,548,000 ÷ net burn €130,000 = 11.9 months | yes |
| 10 | Fully diluted shares | Nov 2026 | `OWNERSHIP_SUM` | critical | Holder rows sum to 9,200,000 shares but the total row says 9,250,000: ownership adds up to 99.46% | yes |
| 11 | Option pool | — | `OPTION_POOL` | critical | 15.0% (deck.md, Slide 8) vs cap table 10.9% | yes |
| 12 | Pre-money valuation | — | `ROUND_TERMS` | critical | €12,000,000 (deck.md, Slide 8) vs cap table €14,800,000 | yes |
| 13 | Headcount | Nov 2026 | `SAME_FACT_DIFF` | warning | 33 (financial_model.csv, financial_model.csv!F12 (2026-11)) vs 35 (deck.md, Slide 7) vs 33 (updates/2026-11.md, Line 16) | yes |
| 14 | Paying customers | Sep 2026 | `SAME_FACT_DIFF` | warning | 163 (financial_model.csv, financial_model.csv!G10 (2026-09)) vs 158 (updates/2026-09.md, Line 7) | yes |
| 15 | ARPA | Oct 2026 | `REVENUE_VS_CUSTOMERS` | warning | €620 (updates/2026-10.md, Line 11) vs MRR €92,600 ÷ 170 paying customers = €545 per account | yes |
| 16 | MoM growth | Jul 2026 | `GROWTH_IMPLIED` | warning | 10.0% (deck.md, Slide 5) vs MRR €80,200 vs €76,400 the month before = 5.0% | yes |
| 17 | MoM growth | Sep 2026 | `GROWTH_IMPLIED` | warning | 9.0% (updates/2026-09.md, Line 5) vs MRR €88,200 vs €84,000 the month before = 5.0% | yes |
| 18 | Net burn | Nov 2026 | `STALE_FACT` | warning | Deck shows €120,000 as of 2026-10; the latest update (updates/2026-11.md) shows €130,000 as of 2026-11 | yes |
| 19 | MRR | Aug 2026 | `SAME_FACT_DIFF` | critical | €84,000 (financial_model.csv, row 2026-08) vs €86,000 (deck.md, Slide 5, MRR history table, Aug 2026 row) | no (missed in the 11 Dec 2026 live run) |

19 planted contradictions (13 critical).
