"""Read the four inputs. CSVs are parsed by code; deck and updates are split into lines with stable ids."""

import csv
import io
import re
from dataclasses import dataclass

from app.extract.keywords import spans
from app.normalize.money import find_tokens, parse_number
from app.normalize.period import first_month, to_month
from app.platform.apperr import ProblemError
from app.run.model import CATALOG, Fact, Source

CAP_COLUMNS = ["holder", "holder_type", "security", "shares", "invested_eur", "as_of"]
MODEL_COLUMNS = ["month", "mrr_eur", "revenue_eur", "cash_eur", "net_burn_eur", "headcount", "paying_customers"]
SECURITIES = {"common", "preferred", "bsa air", "safe", "option", "bspce", ""}
OPTION_SECURITIES = {"option", "bspce"}  # BSPCE: the French employee option scheme
CONVERTIBLES = {"bsa air", "safe"}  # money in now, shares at the next priced round
_MODEL_FACTS = {"mrr_eur": "mrr", "revenue_eur": "revenue", "cash_eur": "cash", "net_burn_eur": "net_burn",
                "headcount": "headcount", "paying_customers": "paying_customers"}
MAX_MODEL_ROWS = 120
MAX_CAP_ROWS = 500
MAX_SLIDES = 40
MAX_UPDATES = 12
LLM_UPDATES = 3  # only the three latest updates are read; older ones go to "Not checked"
_SPACES = (" ", "\u00a0", "\u202f")  # space, no-break space, narrow no-break space


@dataclass(frozen=True)
class Line:
    id: str  # stable: deck:s3:l2, update:2026-11:l5
    doc: str
    location: str  # label shown on review cards: "Slide 3", "Line 5"
    text: str
    title: str  # slide heading, sent as context; never a source on its own
    month: str | None  # month of the slide or update, used when the line names none
    header: str = ""  # for a Markdown table row: the table's header row, so a cell gets its column's fact and unit


def column_header(line: Line, pos: int) -> str:
    """Header of the table column at character `pos` of a table row ("" outside tables)."""
    if not line.header:
        return ""
    cols = [c.strip() for c in line.header.strip().strip("|").split("|")]
    i = line.text[:pos].count("|") - (1 if line.text.lstrip().startswith("|") else 0)
    return cols[i] if 0 <= i < len(cols) else ""


def schema_error(file: str, errors: list[dict]) -> ProblemError:
    return ProblemError(400, "file-schema-invalid", "Some rows don't match the template",
                        f"{file} has {len(errors)} problem(s). Download the template and compare.", errors=errors)


def upload_error(errors: list[dict]) -> ProblemError:
    """Every problem of one upload in one answer, so the founder fixes all files in one pass."""
    files = list(dict.fromkeys(e["file"] for e in errors))
    if len(files) == 1:
        return schema_error(files[0], errors)
    return ProblemError(400, "file-schema-invalid", "Some rows don't match the template",
                        f"{len(errors)} problem(s) across {len(files)} files. Download the template and compare.",
                        errors=errors)


def decode(data: bytes, name: str) -> str:
    """UTF-8 (with or without BOM) first, then Windows-1252, which French Excel still writes."""
    for enc in ("utf-8-sig", "cp1252"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    raise schema_error(name, [{"file": name, "row": None, "column": None,
                               "problem": "File is neither UTF-8 nor Windows-1252 text"}])


def _delimiter(text: str) -> str:
    sample = text[:2048]
    try:
        return csv.Sniffer().sniff(sample, delimiters=",;\t").delimiter
    except csv.Error:
        first = sample.splitlines()[0] if sample else ""
        return max(",;\t", key=first.count)


def _rows(text: str, file: str, columns: list[str],
          limit: int) -> tuple[list[tuple[int, dict]], list[str], str, list[dict]]:
    """(rows, header, delimiter, errors). A file that is empty, misses a column or is too long has no rows to read."""
    text = text.replace("\ufeff", "").strip()
    if not text:
        return [], [], ",", [{"file": file, "row": 1, "column": None, "problem": "File is empty"}]
    delim = _delimiter(text)
    reader = csv.reader(io.StringIO(text), delimiter=delim)
    header = [h.strip() for h in next(reader)]
    missing = [c for c in columns if c not in header]
    if missing:
        return [], header, delim, [{"file": file, "row": 1, "column": c, "problem": "Missing column"} for c in missing]
    rows = [(i, {h: (v or "").strip() for h, v in zip(header, raw, strict=False)})
            for i, raw in enumerate(reader, start=2) if any(c.strip() for c in raw)]
    if len(rows) > limit:
        return [], header, delim, [{"file": file, "row": limit + 2, "column": None,
                                    "problem": f"More than {limit} rows"}]
    return rows, header, delim, []


def _number(raw: str, decimal_comma: bool, file: str, row: int, column: str, errors: list[dict]) -> float | None:
    s = raw.replace("€", "").replace("EUR", "").strip()
    for ch in _SPACES:
        s = s.replace(ch, "")
    if s == "":
        return None
    if decimal_comma and "," in s and "." not in s:
        s = s.replace(",", ".")  # ";" files come from French Excel, where "42,5" is a decimal
    try:
        return parse_number(s)
    except ValueError:
        errors.append({"file": file, "row": row, "column": column, "problem": f"Not a number: {raw!r}"})
        return None


def _col(header: list[str], column: str) -> str:
    """Spreadsheet column letters: A..Z, then AA, AB, ..."""
    n, out = header.index(column) + 1, ""
    while n:
        n, r = divmod(n - 1, 26)
        out = chr(ord("A") + r) + out
    return out


def _fact(doc: str, anchor: str, key: str, value: float, as_of: str | None, location: str, quote: str) -> Fact:
    return Fact(id=f"{doc}#{anchor}:{key}", fact=key, value=round(value, 6), unit=CATALOG[key][1],
                as_of=as_of, source=Source(doc=doc, location=location, quote=quote), extracted_by="code:csv")


def _parse_financial_model_errors(text: str, file: str) -> tuple[list[Fact], list[dict]]:
    """(facts, errors). A row with a bad month still has its amounts checked, so one upload lists every problem."""
    rows, header, delim, errors = _rows(text, file, MODEL_COLUMNS, MAX_MODEL_ROWS)
    facts: list[Fact] = []
    seen: dict[str, int] = {}
    for row_no, row in rows:
        month = to_month(row["month"])
        if not month:
            errors.append({"file": file, "row": row_no, "column": "month",
                           "problem": "Use a month like 2026-11, 11/2026 or novembre 2026"})
        elif month in seen:
            errors.append({"file": file, "row": row_no, "column": "month",
                           "problem": f"{month} already appears on row {seen[month]}"})
        else:
            seen[month] = row_no
        for column, key in _MODEL_FACTS.items():
            value = _number(row.get(column, ""), delim == ";", file, row_no, column, errors)
            if value is not None and value < 0 and column != "net_burn_eur":
                errors.append({"file": file, "row": row_no, "column": column, "problem": "Use 0 or more"})
            elif value is not None and month and seen[month] == row_no:
                ref = f"{file}!{_col(header, column)}{row_no}"
                facts.append(_fact(file, month, key, value, month, f"{ref} ({month})", row[column]))
    if not errors and not facts:
        errors.append({"file": file, "row": 2, "column": None, "problem": "No monthly rows"})
    return ([] if errors else facts), errors


def parse_financial_model(text: str, file: str = "financial_model.csv") -> list[Fact]:
    facts, errors = _parse_financial_model_errors(text, file)
    if errors:
        raise schema_error(file, errors)
    return facts


def parse_cap_table(text: str, file: str = "cap_table.csv") -> list[Fact]:
    facts, errors = _parse_cap_table_errors(text, file)
    if errors:
        raise schema_error(file, errors)
    return facts


def collect_csv_facts(financial_model: str, cap_table: str) -> tuple[list[Fact], list[dict]]:
    """Facts of both CSVs and every problem in either, so one upload reports both files at once."""
    model, model_errors = _parse_financial_model_errors(financial_model, "financial_model.csv")
    cap, cap_errors = _parse_cap_table_errors(cap_table, "cap_table.csv")
    return model + cap, model_errors + cap_errors


def _parse_cap_table_errors(text: str, file: str) -> tuple[list[Fact], list[dict]]:
    """(facts, errors) of a cap table; no facts while it has errors."""
    rows, header, delim, errors = _rows(text, file, CAP_COLUMNS, MAX_CAP_ROWS)
    holders: list[tuple[int, dict, float, float]] = []
    declared: tuple[int, float, str] | None = None
    as_of = None
    for row_no, row in rows:
        shares = _number(row["shares"], delim == ";", file, row_no, "shares", errors) or 0.0
        invested = _number(row["invested_eur"], delim == ";", file, row_no, "invested_eur", errors) or 0.0
        month = to_month(row["as_of"])
        if row["as_of"] and not month:
            errors.append({"file": file, "row": row_no, "column": "as_of", "problem": "Use a date like 2026-11-30"})
        as_of = max(filter(None, [as_of, month]), default=None)
        for column, number in (("shares", shares), ("invested_eur", invested)):
            if number < 0:
                errors.append({"file": file, "row": row_no, "column": column, "problem": "Use 0 or more"})
        if row["holder_type"].lower() == "total" or row["holder"].lower() == "total":
            if declared:
                errors.append({"file": file, "row": row_no, "column": "holder",
                               "problem": f"A second total row (the first is row {declared[0]})"})
            declared = (row_no, shares, row["shares"])
            continue
        if row["security"].lower() not in SECURITIES:
            errors.append({"file": file, "row": row_no, "column": "security",
                           "problem": "Use common, preferred, BSA AIR, SAFE, option or BSPCE"})
        holders.append((row_no, row, shares, invested))
    if errors:
        return [], errors
    total = sum(h[2] for h in holders)
    if total <= 0:
        return [], [{"file": file, "row": 2, "column": "shares", "problem": "No shares listed"}]

    def share_of(pred) -> float:
        return sum(s for _, r, s, _ in holders if pred(r)) / total * 100

    sec = lambda r: r["security"].lower()  # noqa: E731
    shares_col = _col(header, "shares")
    span = f"{file}!{shares_col}{holders[0][0]}:{shares_col}{holders[-1][0]}"
    facts = [
        _fact(file, "sum", "fully_diluted_shares", total, as_of, f"{span} (sum)", f"Sum of shares: {total:,.0f}"),
        _fact(file, "sum", "founder_ownership", share_of(lambda r: r["holder_type"].lower() == "founder"),
              as_of, f"{span} (founder rows / total)", "Founder shares divided by fully diluted shares"),
        _fact(file, "sum", "option_pool", share_of(lambda r: sec(r) in OPTION_SECURITIES), as_of,
              f"{span} (option rows / total)", "Option shares divided by fully diluted shares"),
    ]
    def latest_round(rows: list) -> list:
        latest = max((to_month(h[1]["as_of"]) or "" for h in rows), default="")
        return [h for h in rows if (to_month(h[1]["as_of"]) or "") == latest]  # earlier rounds are older

    kind = "preferred"
    round_rows = latest_round([h for h in holders if sec(h[1]) == "preferred"])
    if not round_rows:  # a French pre-seed often has only BSA AIR or SAFE money: that money is the round
        kind = "BSA AIR / SAFE"
        round_rows = latest_round([h for h in holders if sec(h[1]) in CONVERTIBLES and h[3] > 0])
    if round_rows:
        raised = sum(h[3] for h in round_rows)
        new_shares = sum(h[2] for h in round_rows)
        rows_txt = ", ".join(str(h[0]) for h in round_rows)
        facts.append(_fact(file, "round", "round_size", raised, as_of, f"{file} {kind} rows {rows_txt}",
                           f"Sum of invested_eur on {kind} rows"))
        if new_shares > 0 and kind == "preferred":  # a convertible has no share price yet
            pre = raised / new_shares * (total - new_shares)
            facts.append(_fact(file, "round", "pre_money", pre, as_of, f"{file} preferred rows {rows_txt}",
                               "Price per preferred share x shares before the round"))
    if declared:
        facts.append(_fact(file, f"row-{declared[0]}", "declared_total_shares", declared[1], as_of,
                           f"{file}!{shares_col}{declared[0]} (total row)", declared[2]))
    return facts, []


def unconverted_notes(text: str, file: str = "cap_table.csv") -> list[str]:
    """Not checked: BSA AIR or SAFE money with no shares yet. It converts at the next priced round, so the fully
    diluted percentages leave it out. Call after parse_cap_table accepted the file."""
    rows, _, delim, _ = _rows(text, file, CAP_COLUMNS, MAX_CAP_ROWS)
    out = []
    for row_no, row in rows:
        shares, invested = (_number(row[col], delim == ";", file, row_no, col, []) or 0.0
                            for col in ("shares", "invested_eur"))
        if row["security"].lower() in CONVERTIBLES and shares == 0 and invested > 0:
            out.append(f"Unconverted {row['security']} in {file} row {row_no} ({row['holder']}: €{invested:,.0f}, "
                       "0 shares listed): future dilution is not modeled")
    return out


_HTML_COMMENT = re.compile(r"<!--.*?(?:-->|$)", re.S)
_HTML_TAG = re.compile(r"</?[A-Za-z][^>]*>")
_SLIDE_RE = re.compile(r"^##\s+(Slide\s+(\d+).*)$", re.M | re.I)
_CID_RE = re.compile(r"\(cid:\d+\)")
_TABLE_RULE = re.compile(r"^\s*\|?\s*:?-{3,}")
_AS_OF_RE = re.compile(r"(?:as of|as at|au|à fin|fin)\s+", re.I)


def strip_html(text: str) -> str:
    """Hidden instructions in HTML comments or tags never reach the model."""
    return _HTML_TAG.sub("", _HTML_COMMENT.sub("", text))


def doc_month(text: str) -> str | None:
    for found in _AS_OF_RE.finditer(text):
        month = first_month(text[found.end(): found.end() + 20])
        if month:
            return month
    return first_month(text)


def deck_lines(text: str, doc: str = "deck.md") -> list[Line]:
    text = strip_html(text)
    fallback = doc_month(text)
    parts = _SLIDE_RE.split(text)  # [preamble, title, number, body, title, number, body, ...]
    slides = [("Deck header", 0, parts[0])] + [(parts[i], int(parts[i + 1]), parts[i + 2])
                                               for i in range(1, len(parts) - 2, 3)]
    if len(slides) - 1 > MAX_SLIDES:
        raise schema_error(doc, [{"file": doc, "row": None, "column": None,
                                  "problem": f"More than {MAX_SLIDES} slides"}])
    out: list[Line] = []
    for title, num, body in slides:
        month = first_month(title) or first_month(body) or fallback
        label = f"Slide {num}" if num else ("Deck" if len(slides) == 1 else "Deck header")
        rows = body.removeprefix("\n").splitlines()
        for n, (raw, header) in enumerate(zip(rows, _table_headers(rows), strict=True), start=1):  # l1 = first line
            if raw.strip() and not _TABLE_RULE.match(raw):
                out.append(Line(f"deck:s{num}:l{n}", doc, label, raw.strip(), title.strip() if num else "", month,
                                header))
    return out


def _table_headers(rows: list[str]) -> list[str]:
    """For each row, the header row of the Markdown table whose body it belongs to, else ""."""
    out, header = [], ""
    for i, raw in enumerate(rows):
        s = raw.strip()
        if _TABLE_RULE.match(raw):
            out.append("")
        elif s.startswith("|") and i + 1 < len(rows) and _TABLE_RULE.match(rows[i + 1]):
            header = s
            out.append("")
        else:
            header = header if s.startswith("|") else ""
            out.append(header)
    return out


def update_month(name: str) -> str | None:
    m = re.search(r"(20\d\d-(?:0[1-9]|1[0-2]))", name)
    return m.group(1) if m else None


def update_lines(text: str, doc: str) -> list[Line]:
    name = doc.rsplit("/", 1)[-1]
    text = strip_html(text)
    month = update_month(name) or doc_month(text)
    key = month or re.sub(r"\.md$", "", name)
    rows = text.splitlines()
    return [Line(f"update:{key}:l{n}", doc, f"Line {n}", raw.strip(), "", month, header)
            for n, (raw, header) in enumerate(zip(rows, _table_headers(rows), strict=True), start=1)
            if raw.strip() and not _TABLE_RULE.match(raw)]


def latest_updates(names: list[str]) -> tuple[list[str], list[str]]:
    """(the three latest updates, the older ones), ordered by the month in the file name."""
    ordered = sorted(names, key=lambda n: (update_month(n) or "", n))
    return ordered[-LLM_UPDATES:], ordered[:-LLM_UPDATES]


def pdf_text(data: bytes) -> tuple[str, list[int]]:
    """A PDF deck as slides, plus the page numbers without a text layer (reported under Not checked)."""
    import pdfplumber  # lazy: only needed for PDF decks

    def deck_error(problem: str) -> ProblemError:
        return schema_error("deck", [{"file": "deck", "row": None, "column": None, "problem": problem}])

    try:
        with pdfplumber.open(io.BytesIO(data)) as pdf:
            if len(pdf.pages) > MAX_SLIDES:
                raise deck_error(f"More than {MAX_SLIDES} pages")
            # a glyph without a Unicode mapping comes out as "(cid:127)": a space, or its digits become a figure
            pages = [_CID_RE.sub(" ", p.extract_text() or "") for p in pdf.pages]
    except ProblemError:
        raise
    except Exception as e:  # pdfminer raises many exception types for damaged or encrypted files
        raise deck_error("This PDF can't be read (damaged or password-protected). Export the deck as Markdown.") from e
    if not any(p.strip() for p in pages):
        raise schema_error("deck", [{"file": "deck", "row": None, "column": None,
                                     "problem": "This PDF has no text layer (scanned). Export it as Markdown."}])
    empty = [i for i, t in enumerate(pages, start=1) if not t.strip()]
    if any(_SLIDE_RE.search(t) for t in pages):  # a Markdown deck exported to PDF: its own headings, across pages
        return "\n".join(_kpi_labels(t) for t in pages), empty
    return "\n".join(f"## Slide {i}\n{_kpi_labels(t)}" for i, t in enumerate(pages, start=1)), empty


def _bare_value(line: str) -> bool:
    """One number with its unit and nothing else ("€42k", "98", "9.6 months")."""
    toks = find_tokens(line)
    rest = line.replace(toks[0].text, "", 1) if len(toks) == 1 else "x"
    return not re.search(r"[^\W\d_]", rest)


def _kpi_labels(page: str) -> str:
    """A KPI card prints its label above its value ("MRR" then "€42k"): join them into one line, "MRR: €42k", so
    the value keeps its fact name. Only one short fact label above one bare value, and never right after a bare value:
    there the label is the caption under that number ("€42k" then "MRR") and the next number is another card's.
    A missed card costs a fact; a wrong join would show a number under the wrong name."""
    rows, out, i = page.splitlines(), [], 0
    while i < len(rows):
        label, value = rows[i].strip(), rows[i + 1].strip() if i + 1 < len(rows) else ""
        caption = bool(out) and _bare_value(out[-1].strip())
        if (0 < len(label) <= 40 and not find_tokens(label) and len(spans(label)) == 1 and _bare_value(value)
                and not caption):
            out.append(f"{label}: {value}")
            i += 2
        else:
            out.append(rows[i])
            i += 1
    return "\n".join(out)
