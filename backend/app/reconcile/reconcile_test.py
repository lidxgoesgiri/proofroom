import pytest

from app.reconcile.engine import reconcile
from app.run.model import CATALOG, Fact, Source


def fact(doc: str, key: str, value: float, as_of: str | None = "2026-10", loc: str = "x") -> Fact:
    return Fact(id=f"{doc}#{loc}:{key}", fact=key, value=value, unit=CATALOG[key][1], as_of=as_of,
                source=Source(doc=doc, location=loc, quote=f"{key} {value}"), extracted_by="test")


M, D, U, CAP = "financial_model.csv", "deck.md", "updates/2026-10.md", "cap_table.csv"


def rules(facts):
    return [(c.rule, c.severity, c.fact) for c in reconcile(facts)]


def test_same_fact_tolerance_money_one_percent():
    assert rules([fact(M, "mrr", 42000), fact(D, "mrr", 42400)]) == []
    assert rules([fact(M, "mrr", 42000), fact(D, "mrr", 42500)]) == [("SAME_FACT_DIFF", "critical", "mrr")]


def test_same_fact_counts_any_difference_is_warning():
    assert rules([fact(M, "headcount", 14), fact(D, "headcount", 15)]) == [("SAME_FACT_DIFF", "warning", "headcount")]


def test_different_months_are_not_compared():
    assert rules([fact(M, "mrr", 42000), fact(D, "mrr", 30000, as_of="2026-05")]) == []


def test_arr_vs_mrr_five_percent():
    assert rules([fact(M, "mrr", 42000), fact(D, "arr", 504000 * 0.96)]) == []
    assert rules([fact(M, "mrr", 42000), fact(D, "arr", 380000)]) == [("ARR_VS_MRR", "critical", "arr")]


def test_runway_one_month():
    base = [fact(M, "cash", 600000), fact(M, "net_burn", 60000)]
    assert rules(base + [fact(D, "runway_months", 11)]) == []
    assert rules(base + [fact(D, "runway_months", 11.5)]) == [("RUNWAY", "critical", "runway_months")]


def test_runway_uses_same_document_without_a_model():
    facts = [fact(D, "cash", 600000), fact(D, "net_burn", 60000), fact(D, "runway_months", 18)]
    assert rules(facts) == [("RUNWAY", "critical", "runway_months")]


def test_ownership_sum():
    ok = [fact(CAP, "fully_diluted_shares", 1000, None), fact(CAP, "declared_total_shares", 1000, None)]
    bad = [fact(CAP, "fully_diluted_shares", 1000, None), fact(CAP, "declared_total_shares", 1010, None)]
    assert rules(ok) == []
    assert rules(bad) == [("OWNERSHIP_SUM", "critical", "fully_diluted_shares")]


def test_option_pool_half_point():
    assert rules([fact(CAP, "option_pool", 10, None), fact(D, "option_pool", 10.4)]) == []
    assert rules([fact(CAP, "option_pool", 10, None), fact(D, "option_pool", 12)]) == [
        ("OPTION_POOL", "critical", "option_pool")]


def test_round_terms():
    assert rules([fact(CAP, "pre_money", 7.5e6, None), fact(D, "pre_money", 8e6)]) == [
        ("ROUND_TERMS", "critical", "pre_money")]


def test_revenue_vs_customers_ten_percent():
    base = [fact(M, "mrr", 40000), fact(M, "paying_customers", 100)]
    assert rules(base + [fact(D, "arpa", 430)]) == []
    assert rules(base + [fact(D, "arpa", 480)]) == [("REVENUE_VS_CUSTOMERS", "warning", "arpa")]


def test_growth_implied_three_points():
    base = [fact(M, "mrr", 40000, "2026-09"), fact(M, "mrr", 44000, "2026-10")]
    assert rules(base + [fact(D, "growth_mom", 12)]) == []
    assert rules(base + [fact(D, "growth_mom", 14)]) == [("GROWTH_IMPLIED", "warning", "growth_mom")]


def test_stale_fact():
    old = fact(D, "cash", 650000, "2026-10")
    new = fact("updates/2026-11.md", "cash", 590000, "2026-11")
    assert rules([old, new]) == [("STALE_FACT", "warning", "cash")]
    assert rules([old, fact("updates/2026-11.md", "cash", 650000, "2026-11")]) == []


def test_stated_and_derived_clash_is_one_card():
    facts = [fact(M, "mrr", 42000), fact(D, "arr", 380000), fact(U, "arr", 504000)]
    (c,) = reconcile(facts)
    assert c.rule == "ARR_VS_MRR"
    assert {o.doc for o in c.options} == {D, U, M}
    assert sum(o.derived for o in c.options) == 1


def test_options_sorted_by_document_never_by_likelihood():
    facts = [fact(U, "mrr", 1), fact(D, "mrr", 2), fact(M, "mrr", 3)]
    (c,) = reconcile(facts)
    assert [o.doc for o in c.options] == [M, D, U]


@pytest.mark.parametrize("disabled", ["ARR_VS_MRR"])
def test_disabled_rule_is_skipped(disabled):
    assert reconcile([fact(M, "mrr", 42000), fact(D, "arr", 380000)], frozenset({disabled})) == []


def test_ids_are_deterministic():
    facts = [fact(M, "mrr", 42000), fact(D, "arr", 380000), fact(M, "headcount", 4), fact(D, "headcount", 5)]
    assert [c.id for c in reconcile(facts)] == [c.id for c in reconcile(list(facts))] == ["C-01", "C-02"]
