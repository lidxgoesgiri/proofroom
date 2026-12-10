"""Read the four inputs. CSVs are parsed by code; deck and updates are split into sections for extraction."""

import csv
import io
import re
from dataclasses import dataclass

from app.normalize.money import parse_number
from app.normalize.period import to_month
from app.platform.apperr import ProblemError
from app.run.model import CATALOG, Fact, Source

CAP_COLUMNS = ["holder", "holder_type", "security", "shares", "invested_eur", "as_of"]
MODEL_COLUMNS = ["month", "mrr_eur", "revenue_eur", "cash_eur", "net_burn_eur", "headcount", "paying_customers"]
SECURITIES = {"common", "preferred", "bsa air", "safe", "option", ""}
_MODEL_FACTS = {"mrr_eur": "mrr", "revenue_eur": "revenue", "cash_eur": "cash", "net_burn_eur": "net_burn",
                "headcount": "headcount", "paying_customers": "paying_customers"}


@dataclass(frozen=True)
class Section:
    doc: str
    location: str
    text: str


def _schema_error(file: str, errors: list[dict]) -> ProblemError:
    return ProblemError(400, "invalid-file", "File does not match the template",
                        f"{file} has {len(errors)} problem(s). Download the template and compare.",
                        errors=errors)


def _rows(text: str, file: str, columns: list[str]) -> list[tuple[int, dict[str, str], str]]:
    lines = text.replace("﻿", "").strip().splitlines()
    if not lines:
        raise _schema_error(file, [{"file": file, "row": 1, "column": None, "message": "File is empty"}])
    reader = csv.DictReader(io.StringIO("\n".join(lines)))
    header = [h.strip() for h in (reader.fieldnames or [])]
    missing = [c for c in columns if c not in header]
    if missing:
        raise _schema_error(file, [{"file": file, "row": 1, "column": c, "message": "Missing column"}
                                   for c in missing])
    reader.fieldnames = header
    return [(i, {k: (v or "").strip() for k, v in row.items() if k}, lines[i - 1])
            for i, row in enumerate(reader, start=2)]


def _number(raw: str, file: str, row: int, column: str, errors: list[dict]) -> float | None:
    if raw == "":
        return None
    try:
        return parse_number(raw.replace("€", "").strip())
    except ValueError:
        errors.append({"file": file, "row": row, "column": column, "message": f"Not a number: {raw!r}"})
        return None


def _fact(doc: str, anchor: str, key: str, value: float, as_of: str | None, location: str, quote: str) -> Fact:
    return Fact(id=f"{doc}#{anchor}:{key}", fact=key, value=round(value, 6), unit=CATALOG[key][1],
                as_of=as_of, source=Source(doc=doc, location=location, quote=quote), extracted_by="code:csv")


def parse_financial_model(text: str, file: str = "financial_model.csv") -> list[Fact]:
    errors: list[dict] = []
    facts: list[Fact] = []
    for row_no, row, line in _rows(text, file, MODEL_COLUMNS):
        month = to_month(row["month"])
        if not month:
            errors.append({"file": file, "row": row_no, "column": "month", "message": "Use YYYY-MM"})
            continue
        for column, key in _MODEL_FACTS.items():
            value = _number(row.get(column, ""), file, row_no, column, errors)
            if value is not None:
                facts.append(_fact(file, month, key, value, month, f"Row {row_no} ({month})", line))
    if errors:
        raise _schema_error(file, errors)
    if not facts:
        raise _schema_error(file, [{"file": file, "row": 2, "column": None, "message": "No monthly rows"}])
    return facts


def parse_cap_table(text: str, file: str = "cap_table.csv") -> list[Fact]:
    errors: list[dict] = []
    holders: list[tuple[int, dict, float, float]] = []
    declared: tuple[int, float, str] | None = None
    as_of = None
    for row_no, row, line in _rows(text, file, CAP_COLUMNS):
        shares = _number(row["shares"], file, row_no, "shares", errors) or 0.0
        invested = _number(row["invested_eur"], file, row_no, "invested_eur", errors) or 0.0
        as_of = max(filter(None, [as_of, to_month(row["as_of"])]), default=None)
        if row["holder_type"].lower() == "total" or row["holder"].lower() == "total":
            declared = (row_no, shares, line)
            continue
        if row["security"].lower() not in SECURITIES:
            errors.append({"file": file, "row": row_no, "column": "security",
                           "message": "Use common, preferred, BSA AIR, SAFE or option"})
        holders.append((row_no, row, shares, invested))
    if errors:
        raise _schema_error(file, errors)
    total = sum(h[2] for h in holders)
    if total <= 0:
        raise _schema_error(file, [{"file": file, "row": 2, "column": "shares", "message": "No shares listed"}])

    def share_of(pred) -> float:
        return sum(s for _, r, s, _ in holders if pred(r)) / total * 100

    sec = lambda r: r["security"].lower()  # noqa: E731
    n = len(holders)
    facts = [
        _fact(file, "sum", "fully_diluted_shares", total, as_of, f"Rows 2-{n + 1} (sum)",
              f"Sum of shares: {total:,.0f}"),
        _fact(file, "sum", "founder_ownership", share_of(lambda r: r["holder_type"].lower() == "founder"),
              as_of, "Founder rows / total", "Founder shares divided by fully diluted shares"),
        _fact(file, "sum", "option_pool", share_of(lambda r: sec(r) == "option"), as_of,
              "Option rows / total", "Option shares divided by fully diluted shares"),
    ]
    round_rows = [h for h in holders if sec(h[1]) == "preferred"]
    if round_rows:
        raised = sum(h[3] for h in round_rows)
        new_shares = sum(h[2] for h in round_rows)
        rows = ", ".join(str(h[0]) for h in round_rows)
        facts.append(_fact(file, "round", "round_size", raised, as_of, f"Preferred rows {rows}",
                           "Sum of invested_eur on preferred rows"))
        if new_shares > 0:
            pre = raised / new_shares * (total - new_shares)
            facts.append(_fact(file, "round", "pre_money", pre, as_of, f"Preferred rows {rows}",
                               "Price per preferred share x shares before the round"))
    if declared:
        facts.append(_fact(file, f"row-{declared[0]}", "declared_total_shares", declared[1], as_of,
                           f"Row {declared[0]} (total)", declared[2]))
    return facts


_SLIDE_RE = re.compile(r"^##\s+(Slide\s+\d+.*)$", re.M | re.I)


def deck_sections(text: str, doc: str = "deck.md") -> list[Section]:
    parts = _SLIDE_RE.split(text)
    if len(parts) == 1:
        return [Section(doc, "Deck", text)]
    out = [Section(doc, "Deck header", parts[0])] if parts[0].strip() else []
    for i in range(1, len(parts), 2):
        title = parts[i].strip()
        label = re.match(r"Slide\s+\d+", title, re.I).group(0).title()  # type: ignore[union-attr]
        out.append(Section(doc, label, f"{title}\n{parts[i + 1]}"))
    return out


def update_sections(text: str, doc: str) -> list[Section]:
    return [Section(doc, f"Line {i}", line) for i, line in enumerate(text.splitlines(), start=1)
            if line.strip()]


def pdf_text(data: bytes) -> str:
    import pdfplumber  # lazy: only needed for PDF decks

    with pdfplumber.open(io.BytesIO(data)) as pdf:
        pages = [p.extract_text() or "" for p in pdf.pages]
    if not any(p.strip() for p in pages):
        raise ProblemError(400, "invalid-file", "PDF has no text",
                           "This PDF looks scanned. Export the deck as Markdown or a text PDF.")
    return "\n".join(f"## Slide {i}\n{t}" for i, t in enumerate(pages, start=1))
