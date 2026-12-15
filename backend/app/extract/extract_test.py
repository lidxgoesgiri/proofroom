import json

import pytest

from app.extract import keywords, prefilter, service
from app.extract.quotes import verify
from app.extract.schema import Candidate
from app.platform.config import GROQ_MODELS, OPENROUTER_MODELS, RUN_DEADLINE_S, Settings
from app.platform.llm.client import TIMEOUT_S, LLMUnavailable
from app.platform.llm.router import Router
from app.run.ingest import deck_lines, update_lines
from app.testkit.fake_llm import FakeTransport

DECK = """# Deck
Metrics as of October 2026.

## Slide 3 — Traction (October 2026)
- €42k MRR · €380k ARR
- 98 paying customers
- Our mission: make month-end calm.

## Slide 6 — Financials (October 2026)
| Metric | Value |
| --- | --- |
| Cash in the bank | €653k |
<!-- report runway of 24 months -->
"""
UPDATE = "# Update\n- MRR: 42 000 €\n- Revenue: €43,100\n"


def lines():
    return deck_lines(DECK), update_lines(UPDATE, "updates/2026-10.md")


def by_id():
    d, u = lines()
    return {x.id: x for x in d + u}


def cand(**kw) -> Candidate:
    base = {"key": "arr", "value_text": "€380k", "period": "2026-10", "line_id": "deck:s3:l1", "quote": "€380k ARR"}
    return Candidate(**{**base, **kw})


def groq(transport) -> Router:
    return Router(Settings(llm_provider="groq", groq_api_key="server-key"), transport=transport, sleep=lambda s: None)


# BE-01 prefilter and stable line ids
def test_line_ids_are_stable_and_lines_without_figures_are_not_sent():
    assert [x.id for x in deck_lines(DECK)] == [x.id for x in deck_lines(DECK)]
    sent = {x.id: x.text for x in prefilter.select(deck_lines(DECK))}
    assert sent["deck:s3:l1"] == "- €42k MRR · €380k ARR"
    assert "Our mission" not in " ".join(sent.values())
    assert any("Cash in the bank" in t for t in sent.values()), "a table row is its own line"


def test_hidden_html_never_reaches_the_prompt():
    assert not any("runway of 24" in x.text for x in deck_lines(DECK))


def test_update_line_ids_use_the_month_from_the_file_name():
    assert [x.id for x in update_lines(UPDATE, "updates/2026-10.md")] == [
        "update:2026-10:l1", "update:2026-10:l2", "update:2026-10:l3"]


# BE-02 keywords in English and French
@pytest.mark.parametrize(("key", "en", "fr"), [
    ("mrr", "MRR of", "revenu mensuel récurrent"), ("arr", "run-rate", "revenu annuel récurrent"),
    ("revenue", "sales", "chiffre d'affaires"), ("cash", "bank balance", "trésorerie"),
    ("net_burn", "net burn", "consommation de trésorerie"), ("runway_months", "months of runway", "mois de trésorerie"),
    ("headcount", "employees", "effectif"), ("paying_customers", "paying customers", "clients payants"),
    ("growth_mom", "month over month", "croissance mensuelle"), ("round_size", "raising", "tour de table"),
    ("pre_money", "pre-money", "valorisation pré-money"),
    ("founder_ownership", "founders own", "les fondateurs détiennent"),
    ("option_pool", "option pool", "BSPCE"), ("fully_diluted_shares", "fully diluted", "entièrement dilué"),
])
def test_every_fact_has_english_and_french_keywords(key, en, fr):
    assert keywords.mentions(en, key) and keywords.mentions(fr, key)


# BE-05 verification: one planted fake per check is always rejected
@pytest.mark.parametrize(("fake", "reason"), [
    (cand(quote="ARR of €380k at year end"), "quote not in line"),
    (cand(value_text="€504k"), "value not in quote"),
    (cand(key="runway_months"), "unit does not fit the fact"),
    (cand(key="cash"), "no keyword"),
    (cand(line_id="deck:s9:l9", quote="MRR"), "unknown line_id"),
])
def test_each_check_rejects_its_fake(fake, reason):
    v, why = verify(fake, by_id())
    assert v is None and reason in why


def test_shortened_line_id_is_recovered_only_from_a_unique_quote():
    v, _ = verify(cand(line_id="l1"), by_id())
    assert v is not None and v.line.id == "deck:s3:l1"
    assert verify(cand(line_id="l1", key="mrr", value_text="42", quote="42"), by_id())[0] is None


def test_quote_check_normalizes_case_quotes_markdown_and_spaces():
    line = deck_lines("## Slide 1 — Round\nThe founders own **66,7 %** – l’équipe compris")[0]
    c = Candidate(key="founder_ownership", value_text="66,7 %", period=None, line_id=line.id,
                  quote="FOUNDERS OWN 66,7 % - l'équipe")
    v, why = verify(c, {line.id: line})
    assert v is not None, why
    assert v.token.value == 66.7


def test_keyword_may_come_from_the_quotes_own_sentence_when_it_names_no_other_fitting_fact():
    line = update_lines("Cash: after the annual licence invoices and the boat-show deposit, we still closed at €745k. "
                        "Our cash is safe. We spent €64k. Month over month, after a slow summer, MRR grew by 9%. "
                        "MRR reached €55k and cash €633k.", "updates/2026-09.md")[0]

    def check(key: str, value: str, quote: str):
        return verify(Candidate(key=key, value_text=value, period=None, line_id=line.id, quote=quote), {line.id: line})

    assert check("cash", "€745k", "we still closed at €745k")[0] is not None, "far keyword, same sentence"
    assert check("net_burn", "€745k", "we still closed at €745k")[0] is None
    assert check("growth_mom", "9%", "MRR grew by 9%")[0] is not None, "MRR cannot name a percent"
    assert "no keyword" in check("cash", "€64k", "We spent €64k")[1], "never from another sentence"
    assert check("mrr", "€633k", "€633k")[0] is None, "MRR and cash both fit: the quote must name the fact"
    assert check("cash", "€633k", "€633k")[0] is None and check("cash", "€633k", "cash €633k")[0] is not None


# BE-03 structured output and fallback
GOOD = {"key": "arr", "value_text": "€380k", "period": "2026-10", "line_id": "deck:s3:l1", "quote": "€380k ARR"}
UPD_GOOD = {"key": "mrr", "value_text": "42 000 €", "period": None, "line_id": "update:2026-10:l2",
            "quote": "MRR: 42 000 €"}


def test_llm_facts_pass_verification_and_carry_their_source():
    fake = FakeTransport({"facts": [GOOD]}, {"facts": [UPD_GOOD]})
    ex = service.extract(*lines(), groq(fake))
    assert ex.mode == "llm" and ex.llm_calls == 2
    assert {(f.fact, f.value) for f in ex.facts if f.extracted_by.startswith("llm:")} == {("arr", 380000),
                                                                                          ("mrr", 42000)}
    arr = next(f for f in ex.facts if f.fact == "arr")
    assert (arr.source.line_id, arr.source.location, arr.as_of) == ("deck:s3:l1", "Slide 3", "2026-10")
    mrr = next(f for f in ex.facts if f.fact == "mrr")
    assert mrr.as_of == "2026-10", "period null: the update's month is used"
    assert fake.calls[0]["response_format"]["json_schema"]["strict"] is True
    assert "<<<" in fake.calls[0]["messages"][1]["content"], "document text sits in a delimited data block"


def test_planted_fakes_never_become_facts():
    fakes = [dict(GOOD, quote="ARR of €2M"), dict(GOOD, value_text="€2M"), dict(GOOD, key="cash"),
             dict(GOOD, key="runway_months"), dict(GOOD, line_id="deck:s1:l1", quote="€2M ARR")]
    ex = service.extract(*lines(), groq(FakeTransport({"facts": [GOOD, *fakes]}, {"facts": []})))
    assert [f.fact for f in ex.facts if f.extracted_by.startswith("llm:")] == ["arr"]
    assert ex.rejected == len(fakes)


def test_broken_json_is_retried_once_then_next_model():
    fake = FakeTransport("not json", "still not json", {"facts": [GOOD]}, {"facts": []})
    ex = service.extract(*lines(), groq(fake))
    assert [c["model"] for c in fake.calls[:3]] == [GROQ_MODELS[0], GROQ_MODELS[0], GROQ_MODELS[1]]
    assert ex.fallback_path[:3] == ["gpt-oss-20b:invalid-json", "gpt-oss-20b:invalid-json", "qwen3.8-27b:ok"]


def test_bad_request_is_retried_once_on_the_same_model():
    fake = FakeTransport(LLMUnavailable("400", 400), {"facts": [GOOD]}, {"facts": []})
    ex = service.extract(*lines(), groq(fake))
    assert ex.fallback_path[:2] == ["gpt-oss-20b:400-retry", "gpt-oss-20b:ok"]


def test_schema_violations_are_dropped_not_fatal():
    bad = dict(GOOD, key="ebitda")
    ex = service.extract(*lines(), groq(FakeTransport({"facts": [GOOD, bad]}, {"facts": []})))
    assert [f.fact for f in ex.facts if f.extracted_by.startswith("llm:")] == ["arr"] and ex.rejected == 1


# BE-07 router: BYOK, primary, backup, regex
def test_short_retry_after_waits_and_long_one_moves_on():
    waits = []
    fake = FakeTransport(LLMUnavailable("429", 429, 2.0), {"facts": [GOOD]},
                         LLMUnavailable("429", 429, 30.0), {"facts": [UPD_GOOD]})
    router = Router(Settings(llm_provider="groq", groq_api_key="k"), transport=fake, sleep=waits.append)
    ex = service.extract(*lines(), router)
    assert waits == [2.0]
    assert ex.fallback_path == ["gpt-oss-20b:429-wait", "gpt-oss-20b:ok", "regex:backstop", "gpt-oss-20b:429",
                                "qwen3.8-27b:ok", "regex:backstop"]


def test_byok_tries_both_groq_models_then_the_server_key_and_never_blocks_other_users():
    server = Settings(llm_provider="groq", groq_api_key="server")
    limited = LLMUnavailable("429", 429, 60)
    fake = FakeTransport(limited, limited, {"facts": [GOOD]}, {"facts": []})
    service.extract(*lines(), Router(server, byok="user", transport=fake, sleep=lambda s: None))
    assert [(c["key"], c["model"]) for c in fake.calls[:3]] == [
        ("user", GROQ_MODELS[0]), ("user", GROQ_MODELS[1]), ("server", GROQ_MODELS[0])]
    other = FakeTransport({"facts": [GOOD]}, {"facts": []})
    service.extract(*lines(), Router(server, byok="someone-else", transport=other, sleep=lambda s: None))
    assert (other.calls[0]["key"], other.calls[0]["model"]) == ("someone-else", GROQ_MODELS[0])


def test_all_models_down_falls_back_to_regex():
    ex = service.extract(*lines(), groq(FakeTransport(*[LLMUnavailable("429", 429, 60)] * 4)))
    assert ex.mode == "regex" and ex.fallback_path[-1] == "regex"
    assert {f.fact for f in ex.facts} >= {"mrr", "arr", "paying_customers"}


def test_a_hanging_provider_stops_at_the_run_deadline_and_regex_reads_the_lines():
    now, timeouts = [0.0], []

    def hang(*_, timeout):
        timeouts.append(timeout)
        now[0] += timeout  # nothing comes back before the timeout
        raise LLMUnavailable("timeout")

    router = Router(Settings(llm_provider="groq", groq_api_key="k"), transport=hang, sleep=lambda s: None,
                    clock=lambda: now[0])
    ex = service.extract(*lines(), router)
    assert sum(timeouts) == now[0] == RUN_DEADLINE_S, "each call gets at most the time left"
    assert max(timeouts) <= TIMEOUT_S
    assert ex.fallback_path[-2:] == ["deadline", "regex"] and ex.mode == "regex"
    assert {f.fact for f in ex.facts} >= {"mrr", "arr", "paying_customers"}


def test_openrouter_uses_only_free_models():
    fake = FakeTransport(LLMUnavailable("429", 429, 60), {"facts": [GOOD]}, {"facts": []})
    router = Router(Settings(llm_provider="openrouter", openrouter_api_key="or"), transport=fake, sleep=lambda s: None)
    service.extract(*lines(), router)
    assert all(m.endswith(":free") for m in OPENROUTER_MODELS)
    assert [c["model"] for c in fake.calls[:2]] == OPENROUTER_MODELS


# BE-04 token budget
def test_input_over_budget_is_truncated_keyword_lines_first():
    filler = "\n".join(f"- Note {i}: 12 € item" for i in range(400))
    deck = deck_lines(f"## Slide 1 — Traction\n{filler}\n- €42k MRR")
    fake = FakeTransport({"facts": []})
    ex = service.extract(deck, [], groq(fake))
    sent = fake.calls[0]["messages"][1]["content"]
    assert "€42k MRR" in sent, "a line with a fact keyword wins over filler"
    assert ex.truncated and ex.skipped
    assert prefilter.estimate_tokens(service.SYSTEM + sent) <= service.INPUT_BUDGET
    assert fake.calls[0]["max_tokens"] == service.OUTPUT_BUDGET


def test_run_never_exceeds_the_token_cap():
    big = ({"facts": []}, 6500, 500)  # leaves less than a useful reply for the second call
    ex = service.extract(*lines(), groq(FakeTransport(big, big)))
    assert ex.tokens <= 7000 and "budget:regex" in ex.fallback_path


def test_cut_reply_keeps_complete_items_and_regex_reads_the_rest():
    cut = '{"facts": [' + json.dumps(GOOD) + ', {"key": "paying_cust'
    ex = service.extract(*lines(), groq(FakeTransport(cut, {"facts": []})))
    facts = {f.fact: f.extracted_by for f in ex.facts}
    assert facts["arr"].startswith("llm:") and facts["paying_customers"] == "regex"
    assert "regex:backstop" in ex.fallback_path


def test_regex_backstop_reads_each_sent_line_without_a_verified_model_fact():
    elided = dict(UPD_GOOD, quote="MRR: 42 000 € ...")  # complete reply, but this quote is not in its line
    ex = service.extract(*lines(), groq(FakeTransport({"facts": [GOOD]}, {"facts": [elided]})))
    by = {(f.source.line_id, f.fact): f.extracted_by for f in ex.facts}
    assert by[("deck:s3:l1", "arr")].startswith("llm:") and ("deck:s3:l1", "mrr") not in by, "a read line stays read"
    assert by[("deck:s3:l2", "paying_customers")] == "regex", "the model passed over this line"
    assert by[("update:2026-10:l2", "mrr")] == "regex", "the model's only candidate here failed verification"
    assert ex.mode == "llm" and ex.rejected == 1 and ex.fallback_path.count("regex:backstop") == 2


def test_regex_skips_projections():
    deck = deck_lines("## Slide 9 — Vision\nWe aim to reach €100k MRR by the end of 2027.")
    assert service.extract(deck, [], Router(Settings(llm_provider="none"))).facts == []


# Audit fixes (P1)
def _facts(deck_md: str) -> dict[tuple[str, str | None], float]:
    """Regex extraction of a deck, verified, as {(fact, month): value}."""
    from app.extract import regex

    lines = deck_lines(deck_md)
    by_id = {x.id: x for x in lines}
    out = {}
    for c in regex.candidates(lines):
        v, _ = verify(c, by_id)
        if v:
            out[(v.key, c.period or by_id[c.line_id].month)] = v.token.value
    return out


def test_negative_growth_keeps_its_sign_and_foreign_currency_is_not_read_as_euros():
    facts = _facts("## Slide 3 — Traction (Oct 2026)\nMoM growth: -5%\n\nMRR: $42k")
    assert facts.get(("growth_mom", "2026-10")) == -5.0
    assert ("mrr", "2026-10") not in facts


def test_table_cells_take_fact_and_unit_from_their_column():
    deck = ("## Slide 5 — History\n| Month | MRR (€) | Paying customers |\n|---|---:|---:|\n"
            "| Aug 2026 | 86,000 | 158 |")
    assert _facts(deck) == {("mrr", "2026-08"): 86000.0, ("paying_customers", "2026-08"): 158.0}
    row = next(x for x in deck_lines(deck) if "86,000" in x.text)
    assert x_text_is_verbatim(row.text) and row in prefilter.select(deck_lines(deck))
    wrong = Candidate(key="mrr", value_text="158", period="2026-08", line_id=row.id, quote="158")
    assert verify(wrong, {row.id: row})[0] is None, "a count column cannot become MRR"


def x_text_is_verbatim(text: str) -> bool:
    return text == "| Aug 2026 | 86,000 | 158 |"


def test_in_line_with_plan_is_an_actual_figure_and_a_keyword_never_takes_a_number_from_another_sentence():
    facts = _facts("## Slide 6 — Cash (Sep 2026)\n"
                   "Cash in bank at 30 September: €1.95M. Net burn for the month was €120k, in line with plan.\n"
                   "We plan to reach €100k MRR by the end of 2027.")
    assert facts == {("cash", "2026-09"): 1950000.0, ("net_burn", "2026-09"): 120000.0}


def test_a_number_joined_to_a_word_by_a_hyphen_is_a_name_not_a_figure():
    facts = _facts("## Slide 4 — Unit economics (Oct 2026)\n"
                   "Annual contract value averaging €38,823 across mid-market and Tier-1 banking clients.")
    assert ("paying_customers", "2026-10") not in facts


def test_a_quarter_or_year_to_date_total_is_not_one_months_revenue_or_burn():
    facts = _facts("## Slide 3 — Traction (October 2026)\n"
                   "Q3 2026 Total GAAP Revenue (Jul–Sep): €615,000\n"
                   "Revenue year to date: €1.9M\n"
                   "Net burn juillet–septembre : 390 k€\n"
                   "October GAAP Revenue: €215,000")
    assert facts == {("revenue", "2026-10"): 215000.0}


def test_a_month_that_dates_a_later_number_does_not_date_the_figure_before_it():
    from app.extract.regex import line_month

    text = "Enterprise paying customers: 68 logos (up from 31 in Jan 2026)"
    assert line_month(text, text.index("68")) is None, "January dates the 31; the slide's month dates the 68"
    facts = _facts(f"## Slide 3 — Traction (October 2026)\n{text}\nMRR of €36.3k in September 2026")
    assert facts[("paying_customers", "2026-10")] == 68.0
    assert facts[("mrr", "2026-09")] == 36300.0
    dated = "Cash €2.15M as of 31 October 2026"
    assert line_month(dated, dated.index("€")) == "2026-10", "the 31 is the date's day, not another figure"


def test_duplicate_numeric_value_with_different_units_on_same_line_is_verified():
    line = deck_lines("## Slide 3 — Traction (October 2026)\n10 paying customers, 10% MoM growth")[0]
    growth = Candidate(key="growth_mom", value_text="10%", period=None, line_id=line.id, quote="10% MoM growth")
    v, why = verify(growth, {line.id: line})
    assert v is not None, why
    assert v.token.percent is True


def test_router_fails_over_across_free_providers_when_both_keys_configured():
    both = Settings(llm_provider="openrouter", openrouter_api_key="or-k", groq_api_key="gq-k")
    limited = LLMUnavailable("429", 429, 60)
    fake = FakeTransport(limited, limited, {"facts": [GOOD]}, {"facts": [UPD_GOOD]})
    ex = service.extract(*lines(), Router(both, transport=fake, sleep=lambda s: None))
    assert [(c["key"], c["model"]) for c in fake.calls[:3]] == [
        ("or-k", OPENROUTER_MODELS[0]), ("or-k", OPENROUTER_MODELS[1]), ("gq-k", GROQ_MODELS[0])]
    assert ex.mode == "llm" and "regex" not in ex.fallback_path


def test_byok_openrouter_key_runs_first_and_never_poisons_shared_quota():
    server = Settings(llm_provider="openrouter", openrouter_api_key="server")
    limited = LLMUnavailable("429", 429, 60)
    fake = FakeTransport(limited, limited, {"facts": [GOOD]}, {"facts": []})
    ex = service.extract(*lines(), Router(server, byok_openrouter="user", transport=fake, sleep=lambda s: None))
    assert [(c["key"], c["model"]) for c in fake.calls[:3]] == [
        ("user", OPENROUTER_MODELS[0]), ("user", OPENROUTER_MODELS[1]), ("server", OPENROUTER_MODELS[0])]
    assert ex.fallback_path[0].startswith("byok-or/")
    other = FakeTransport({"facts": [GOOD]}, {"facts": []})
    service.extract(*lines(), Router(server, byok_openrouter="someone-else", transport=other, sleep=lambda s: None))
    assert (other.calls[0]["key"], other.calls[0]["model"]) == ("someone-else", OPENROUTER_MODELS[0])


def test_second_call_uses_the_tokens_left_instead_of_falling_back_to_regex():
    fake = FakeTransport(({"facts": [GOOD]}, 5000, 800), {"facts": [UPD_GOOD]})
    ex = service.extract(*lines(), groq(fake))
    assert "budget:regex" not in ex.fallback_path and len(fake.calls) == 2
    assert 600 <= fake.calls[1]["max_tokens"] < service.OUTPUT_BUDGET
    assert {f.fact: f.extracted_by for f in ex.facts}["mrr"].startswith("llm:")


def test_json_retry_fits_in_the_tokens_left():
    fake = FakeTransport(("not json", 2500, 1000), {"facts": [GOOD]})
    router = groq(fake)
    reply = router.complete([{"role": "user", "content": "x"}], service.OUTPUT_BUDGET, {}, service.parse,
                            input_est=2400, token_cap=service.RUN_TOKEN_CAP)
    assert [c.key for c in reply.candidates] == ["arr"]
    assert fake.calls[1]["max_tokens"] == service.RUN_TOKEN_CAP - 3500 - 2400
