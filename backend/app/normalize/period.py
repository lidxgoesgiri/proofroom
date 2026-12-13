"""Months in English and French, reduced to YYYY-MM."""

import re

_NAMES = {
    1: ["january", "jan", "janvier", "janv"],
    2: ["february", "feb", "février", "fevrier", "févr", "fevr"],
    3: ["march", "mar", "mars"],
    4: ["april", "apr", "avril", "avr"],
    5: ["may", "mai"],
    6: ["june", "jun", "juin"],
    7: ["july", "jul", "juillet", "juil"],
    8: ["august", "aug", "août", "aout"],
    9: ["september", "sept", "sep", "septembre"],
    10: ["october", "oct", "octobre"],
    11: ["november", "nov", "novembre"],
    12: ["december", "dec", "décembre", "decembre", "déc"],
}
_LOOKUP = {name: num for num, names in _NAMES.items() for name in names}
_ALT = "|".join(sorted(_LOOKUP, key=len, reverse=True))
MONTH_RE = re.compile(
    rf"\b(?P<name>{_ALT})\.?\s+(?P<y1>20\d\d)\b|\b(?P<y2>20\d\d)-(?P<m2>0[1-9]|1[0-2])\b"
    rf"|\b(?P<m3>0?[1-9]|1[0-2])/(?P<y3>20\d\d)\b",
    re.I,
)


def find_months(text: str) -> list[tuple[int, str]]:
    out = []
    for m in MONTH_RE.finditer(text):
        if m.group("name"):
            month, year = _LOOKUP[m.group("name").lower()], m.group("y1")
        elif m.group("y2"):
            month, year = int(m.group("m2")), m.group("y2")
        else:
            month, year = int(m.group("m3")), m.group("y3")
        out.append((m.start(), f"{year}-{month:02d}"))
    return out


def first_month(text: str) -> str | None:
    found = find_months(text)
    return found[0][1] if found else None


def to_month(value: str | None) -> str | None:
    if not value:
        return None
    m = re.match(r"^(20\d\d)-(0[1-9]|1[0-2])\b", value.strip())
    return f"{m.group(1)}-{m.group(2)}" if m else first_month(value)


def prev_month(month: str) -> str:
    y, m = int(month[:4]), int(month[5:7])
    return f"{y - 1}-12" if m == 1 else f"{y}-{m - 1:02d}"
