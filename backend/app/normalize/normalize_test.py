import pytest

from app.normalize.money import find_tokens, parse_number, parse_value_text
from app.normalize.period import find_months, prev_month, to_month


@pytest.mark.parametrize(
    ("text", "value"),
    [
        ("€42,000", 42000),
        ("42 000 €", 42000),
        ("42 000 €", 42000),
        ("€380k", 380000),
        ("1.5M€", 1_500_000),
        ("€1,5 Mio", 1_500_000),
        ("593 k€", 593000),
        ("42,5 %", 42.5),
        ("18%", 18),
        ("€41.000", 41000),
        ("12,100,000", 12_100_000),
    ],
)
def test_token_values(text, value):
    toks = find_tokens(text)
    assert toks, text
    assert toks[0].value == pytest.approx(value)


def test_token_flags():
    money, pct, months = find_tokens("€42k MRR, 8% MoM, runway 14 months")
    assert money.currency and money.scaled
    assert pct.percent and pct.value == 8
    assert months.months and months.value == 14


def test_year_and_number_not_merged():
    values = [t.value for t in find_tokens("October 2026, 98 customers")]
    assert values == [2026, 98]


def test_period_hint():
    (tok,) = find_tokens("revenue €504k/yr")
    assert tok.period == "year"
    (tok,) = find_tokens("burn of 60 000 € par mois")
    assert tok.period == "month"


def test_percent_forms_equal():
    assert parse_value_text("18%", "percent") == parse_value_text("18 %", "percent") == 18
    assert parse_value_text("0.18", "percent") == pytest.approx(18)


def test_parse_number_ambiguity():
    assert parse_number("42,5") == 42.5
    assert parse_number("1.5", scaled=True) == 1.5


def test_months():
    assert [m for _, m in find_months("Octobre 2026 and Sept 2026, 2026-11, 03/2026")] == [
        "2026-10", "2026-09", "2026-11", "2026-03"]
    assert to_month("2026-11-30") == "2026-11"
    assert prev_month("2026-01") == "2025-12"
