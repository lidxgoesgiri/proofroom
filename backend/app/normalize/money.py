"""Number, money and percent parsing. Handles €, EUR, k/M/Mio and French formats ("42 000 €", "42,5 %")."""

import re
from dataclasses import dataclass

_SP = "   "  # space, no-break space, narrow no-break space (French thousands)
_NUM = rf"\d{{1,3}}(?:[{_SP}.,]\d{{3}})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?"
_SCALE = r"k€|K€|M€|Mio|mio|millions?|bn|Md|k|K|M"
_FOREIGN_PRE = r"US\$|\$|USD|£|GBP|CHF"
# A minus counts only when it touches the number or its currency: "-5%", "−€10k"; a Markdown bullet "- €42k" does not.
TOKEN_RE = re.compile(
    rf"(?P<sign>(?<![\w.,])[-−–](?=[€$£\dEUGC]))?(?P<pre>€|EUR|{_FOREIGN_PRE})?[{_SP}]?(?P<num>{_NUM})(?![\d])"
    rf"[{_SP}]?(?P<scale>(?:{_SCALE})(?![a-zA-Z]))?"
    rf"[{_SP}]?(?P<post>€|EUR\b|euros?\b|USD\b|GBP\b|CHF\b|\$|£|%|mois\b|months?\b)?"
)
_FOREIGN_POST = ("usd", "gbp", "chf", "$", "£")
_SCALES = {"k": 1e3, "K": 1e3, "k€": 1e3, "K€": 1e3, "M": 1e6, "M€": 1e6, "Mio": 1e6, "mio": 1e6,
           "million": 1e6, "millions": 1e6, "bn": 1e9, "Md": 1e9}
_ANNUAL_RE = re.compile(r"^\s*(?:/\s?(?:yr|year|an)\b|per year|a year|par an|annual|annuel|ARR\b)", re.I)
_MONTHLY_RE = re.compile(r"^\s*(?:/\s?(?:mo|month|mois)\b|per month|a month|par mois|monthly|mensuel)", re.I)


@dataclass(frozen=True)
class Token:
    start: int
    end: int
    text: str
    value: float
    currency: bool
    percent: bool
    months: bool
    scaled: bool
    period: str | None  # "year", "month" or None when the text gives no hint
    foreign: bool = False  # $, £, USD, GBP or CHF: not euros, so never read as a money fact


def parse_number(num: str, scaled: bool = False) -> float:
    s = num
    for ch in _SP:
        s = s.replace(ch, "")
    has_c, has_d = "," in s, "." in s
    if has_c and has_d:
        dec = "," if s.rfind(",") > s.rfind(".") else "."
        s = s.replace("." if dec == "," else ",", "").replace(dec, ".")
    elif has_c:
        s = s.replace(",", "") if re.fullmatch(r"\d{1,3}(,\d{3})+", s) else s.replace(",", ".")
    elif has_d and not scaled and re.fullmatch(r"\d{1,3}(\.\d{3})+", s):
        s = s.replace(".", "")  # "42.000" is French thousands; "1.5M" stays decimal
    return float(s)


def find_tokens(text: str) -> list[Token]:
    out: list[Token] = []
    for m in TOKEN_RE.finditer(text):
        scale = m.group("scale")
        pre = m.group("pre") or ""
        post = (m.group("post") or "").lower()
        sign = -1 if m.group("sign") else 1
        value = sign * parse_number(m.group("num"), scaled=bool(scale)) * _SCALES.get(scale or "", 1)
        tail = text[m.end(): m.end() + 14]
        period = "year" if _ANNUAL_RE.match(tail) else "month" if _MONTHLY_RE.match(tail) else None
        out.append(Token(
            start=m.start("sign") if m.group("sign") else m.start("pre") if pre else m.start("num"),
            end=m.end(),
            text=m.group(0).strip(),
            value=value,
            currency=pre in ("€", "EUR") or post in ("€", "eur", "euro", "euros") or "€" in (scale or ""),
            percent=post == "%",
            months=post in ("mois", "month", "months"),
            scaled=bool(scale),
            period=period,
            foreign=pre not in ("", "€", "EUR") or post in _FOREIGN_POST,
        ))
    return out


def parse_value_text(value_text: str, kind: str) -> float | None:
    """Normalize a value string copied from a document (used for LLM output)."""
    toks = find_tokens(value_text)
    if not toks:
        return None
    t = toks[0]
    if kind == "percent" and not t.percent and t.value <= 1:
        return round(t.value * 100, 6)  # "0.18" means 18%
    return t.value
