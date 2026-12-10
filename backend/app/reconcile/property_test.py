from hypothesis import given
from hypothesis import strategies as st

from app.normalize.money import find_tokens
from app.reconcile.engine import reconcile
from app.reconcile.reconcile_test import fact
from app.reconcile.rules import rel_diff

amounts = st.integers(min_value=1000, max_value=99_999_999)


@given(amounts)
def test_english_and_french_formats_parse_to_the_same_value(n):
    en = f"€{n:,}"
    fr = f"{n:,} €".replace(",", " ")
    assert find_tokens(en)[0].value == find_tokens(fr)[0].value == n


@given(st.lists(st.sampled_from(["financial_model.csv", "deck.md", "updates/2026-10.md"]), min_size=2,
                max_size=3, unique=True), amounts)
def test_identical_values_never_conflict(docs, n):
    assert reconcile([fact(d, "mrr", n) for d in docs]) == []


@given(amounts, amounts)
def test_rel_diff_is_symmetric_and_bounded(a, b):
    assert rel_diff(a, b) == rel_diff(b, a)
    assert 0 <= rel_diff(a, b) <= 1


@given(amounts, st.floats(min_value=0.02, max_value=0.5))
def test_money_gap_above_tolerance_always_flagged(n, gap):
    facts = [fact("financial_model.csv", "cash", n), fact("deck.md", "cash", round(n * (1 + gap)))]
    assert [c.rule for c in reconcile(facts)] == ["SAME_FACT_DIFF"]
