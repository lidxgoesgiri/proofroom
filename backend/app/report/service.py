"""Fact sheet, readiness report, fix list and decision log. Built only after the gate passes."""

import csv
import io
from datetime import UTC, datetime
from itertools import combinations

from app.checkpoint.model import Decision, DecisionLogEntry, ExportResult, FixItem, SheetRow
from app.reconcile import impact
from app.reconcile.rules import MODEL, Index, fmt
from app.run.model import CATALOG, SHEET_KEYS, Conflict, Fact, RunResult

DISCLAIMER = ("Proofroom checks that numbers agree across the documents you uploaded. It is not a legal, tax or "
              "accounting audit, and it does not verify numbers against bank statements or contracts.")
_SOURCE_RANK = {"financial_model.csv": 0, "cap_table.csv": 1}


def _latest_month(facts: list[Fact]) -> str | None:
    return max((f.as_of for f in facts if f.as_of), default=None)


def _resolved(conflict: Conflict, d: Decision) -> float | None:
    from app.checkpoint.service import resolved_value  # local: avoids a cycle with checkpoint.service

    return resolved_value(conflict, d)


def fact_sheet(run: RunResult, conflicts: list[Conflict], decisions: dict[str, Decision]) -> list[SheetRow]:
    rows = []
    for key in SHEET_KEYS:
        facts = [f for f in run.facts if f.fact == key]
        unit = CATALOG[key][1]
        if not facts:
            rows.append(SheetRow(fact=key, value=None, unit=unit, as_of=None, source="Not found in any document",
                                 evidence="—", decision=None))
            continue
        structural = CATALOG[key][2]
        month = None if structural else _latest_month(facts)
        here = facts if structural else [f for f in facts if f.as_of == month]
        cards = [c for c in conflicts if c.fact == key and (structural or c.as_of == month)]
        cards.sort(key=lambda c: c.severity != "critical")
        decided = next(((c, decisions[c.id]) for c in cards if c.id in decisions), None)
        if decided and decided[1].type != "defer":
            c, d = decided
            ev = f"{d.evidence.document} ({d.evidence.kind})" if d.evidence else "—"
            src = next((o for o in c.options if o.fact_id == d.chosen_fact), None)
            rows.append(SheetRow(
                fact=key, value=_resolved(c, d), unit=unit, as_of=month or c.as_of or _latest_month(here),
                source="Definition difference (see glossary)" if d.type == "definition_difference" else
                f"{src.doc}, {src.location}" if src else "Entered by founder", evidence=ev,
                decision=f"{c.id} ({d.type})",
                definitions=d.definitions if d.type == "definition_difference" else None))
            continue
        best = sorted(here, key=lambda f: (_SOURCE_RANK.get(f.source.doc, 2), f.id))[0]
        if cards:
            state = f"Open: {', '.join(c.id for c in cards)} not decided" if not decided else \
                f"Deferred: {decided[0].id}"
        else:
            docs = sorted({f.source.doc for f in here})
            state = f"Consistent across {len(docs)} document(s)"
        rows.append(SheetRow(fact=key, value=best.value, unit=unit, as_of=month or best.as_of,
                             source=f"{best.source.doc}, {best.source.location}", evidence=state, decision=None))
    return rows


def overrides(conflicts: list[Conflict], decisions: dict[str, Decision]) -> dict[tuple[str, str | None], float]:
    """(fact, month) -> decided value, the inputs derived facts use before the financial model.
    Conflicts come critical first, so a critical card's value wins over a warning's for the same fact and month."""
    out: dict[tuple[str, str | None], float] = {}
    for c in conflicts:
        value = _resolved(c, decisions[c.id]) if c.id in decisions else None
        if value is not None:
            out.setdefault((c.fact, c.as_of), value)
    for (fact, month), value in list(out.items()):
        if fact == "arr":  # a decided ARR fixes that month's MRR, unless MRR itself was decided
            out.setdefault(("mrr", month), value / 12)
    return out


def _all_fixes(run: RunResult, conflicts: list[Conflict], decisions: dict[str, Decision]) -> list[FixItem]:
    """Every document change each decision implies, given the others; fix_list keeps one per figure."""
    out: list[FixItem] = []
    decided = overrides(conflicts, decisions)
    for c in conflicts:
        d = decisions.get(c.id)
        if not d or d.type == "defer":
            continue
        if d.type == "definition_difference":
            for o in c.options:
                definition = (d.definitions or {}).get(o.fact_id)
                if definition and not o.derived:
                    out.append(FixItem(doc=o.doc, location=o.location, fact=c.fact, current=o.value, should_be=None,
                                       note=f"Label the figure with its definition: {definition}", conflict_id=c.id))
            continue
        value = _resolved(c, d)
        derived = impact.derived_facts(run.facts, c.fact, c.as_of, value, decided) if value is not None else []
        out.extend(impact.documents_to_fix(run.facts, c, value, derived))
    return out


Figure = tuple[str, str, str, float]  # doc, location, fact, value the document states today


def _settings(run: RunResult, conflicts: list[Conflict],
              decisions: dict[str, Decision]) -> dict[Figure, list[tuple[str, int, str, float]]]:
    """Every value a decision gives a document figure, as (month, rank, conflict id, value).

    Rank 0: the figure is on the decided card. Rank 1: the value is recomputed from the decision.
    """
    def month(fact: str, as_of: str | None) -> str:
        return "" if CATALOG[fact][2] else as_of or ""  # cap table facts have no month to compare

    ix = Index(run.facts)
    decided = overrides(conflicts, decisions)
    out: dict[Figure, list[tuple[str, int, str, float]]] = {}
    for c in conflicts:
        value = _resolved(c, decisions[c.id]) if c.id in decisions else None
        if value is None:
            continue
        for o in c.options:
            if not o.derived:
                out.setdefault((o.doc, o.location, c.fact, o.value), []).append(
                    (month(c.fact, c.as_of), 0, c.id, value))
        for a in impact.derived_facts(run.facts, c.fact, c.as_of, value, decided):
            for f in impact.figures(ix, a.fact, a.as_of):
                if f.source.doc != MODEL:
                    out.setdefault((f.source.doc, f.source.location, f.fact, f.value), []).append(
                        (month(a.fact, a.as_of), 1, c.id, a.value))
    return out


def _newest(settings: list[tuple[str, int, str, float]]) -> list[tuple[str, float]]:
    """(conflict id, value) of the newest month, the decided card first: a newer month updates a stale figure."""
    latest = max(m for m, *_ in settings)
    return [(cid, v) for m, _, cid, v in sorted(settings, key=lambda s: (s[1], s[2])) if m == latest]


def clashes(run: RunResult, conflicts: list[Conflict],
            decisions: dict[str, Decision]) -> list[tuple[Figure, list[tuple[str, float]]]]:
    """Document figures that decisions for the same month set to values beyond the figure's tolerance."""
    found = []
    for figure, settings in sorted(_settings(run, conflicts, decisions).items()):
        newest = _newest(settings)
        if any(impact.disagree(figure[2], a[1], b[1]) for a, b in combinations(newest, 2)):
            found.append((figure, newest))
    return found


def fix_list(run: RunResult, conflicts: list[Conflict], decisions: dict[str, Decision]) -> list[FixItem]:
    """One instruction per document figure, from the decision that settles it (export blocks real clashes)."""
    owner = {figure: _newest(s)[0][0] for figure, s in _settings(run, conflicts, decisions).items()}
    out = [f for f in _all_fixes(run, conflicts, decisions)
           if f.should_be is None or owner.get((f.doc, f.location, f.fact, f.current), f.conflict_id) == f.conflict_id]
    return sorted(out, key=lambda f: (f.doc, f.location, f.conflict_id))


def csv_safe(cell: object) -> str:
    text = "" if cell is None else str(cell)
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text  # blocks formula injection


def fix_list_csv(items: list[FixItem]) -> str:
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(["doc", "location", "fact", "current", "should_be", "note", "conflict_id"])
    for i in items:
        w.writerow([csv_safe(v) for v in (i.doc, i.location, i.fact, i.current, i.should_be, i.note, i.conflict_id)])
    return buf.getvalue()


def decision_log(conflicts: list[Conflict], decisions: dict[str, Decision]) -> list[DecisionLogEntry]:
    out = []
    for c in conflicts:
        d = decisions.get(c.id)
        if not d:
            continue
        when = (d.decided_at or datetime.now(UTC)).isoformat()
        out.append(DecisionLogEntry(conflict_id=c.id, rule=c.rule, severity=c.severity, fact=c.fact, as_of=c.as_of,
                                    type=d.type, value=_resolved(c, d), chosen_fact=d.chosen_fact,
                                    definitions=d.definitions, evidence=d.evidence, reason=d.reason, decided_at=when))
    return out


def _value(row: SheetRow) -> str:
    return "—" if row.value is None else fmt(row.value, row.unit)


_MD_ESCAPES = str.maketrans({"&": "&amp;", "<": "&lt;", ">": "&gt;", "`": "\\`", "\r": " ", "\n": " "})


def _md_text(text: object) -> str:
    """Founder or document text inside Markdown: raw HTML and code fences stay text, and one line stays one line.
    Only the .md exports are escaped; decision_log keeps the text exactly as typed."""
    return str(text).translate(_MD_ESCAPES)


def _md_cell(text: object) -> str:
    return _md_text(text).replace("|", "\\|")


def glossary(conflicts: list[Conflict], decisions: dict[str, Decision]) -> list[tuple[str, str | None, str, str]]:
    """(fact, month, fact id, meaning) for every definition-difference decision, whatever its month."""
    by_id = {c.id: c for c in conflicts}
    return [(by_id[cid].fact, by_id[cid].as_of, k, v) for cid, d in decisions.items()
            if cid in by_id and d.type == "definition_difference" and d.definitions for k, v in d.definitions.items()]


def fact_sheet_md(rows: list[SheetRow], terms: list[tuple[str, str | None, str, str]]) -> str:
    lines = ["# Fact sheet", "", "| Fact | Value | As of | Source | Evidence | Decision |",
             "| --- | --- | --- | --- | --- | --- |"]
    for r in rows:
        lines.append("| " + " | ".join(_md_cell(x) for x in (
            r.fact, _value(r), r.as_of or "—", r.source, r.evidence, r.decision or "—")) + " |")
    if terms:
        lines += ["", "## Glossary", ""] + [f"- **{f}**{f' {m}' if m else ''} ({_md_cell(k)}): {_md_cell(v)}"
                                             for f, m, k, v in terms]
    return "\n".join(lines) + "\n"


def readiness_md(run: RunResult, conflicts: list[Conflict], decisions: dict[str, Decision],
                 fixes: list[FixItem]) -> str:
    crit = [c for c in conflicts if c.severity == "critical"]
    warn = [c for c in conflicts if c.severity == "warning"]
    deferred = [c for c in warn if c.id in decisions and decisions[c.id].type == "defer"]
    open_warn = [c for c in warn if c.id not in decisions]
    evidence = sorted({f"{d.evidence.document} ({d.evidence.kind})" for d in decisions.values() if d.evidence})
    u = run.usage
    lines = [
        "# Data room readiness report", "",
        f"Run `{run.run_id}` · {len(run.facts)} facts read · {len(conflicts)} conflicts "
        f"({len(crit)} critical, {len(warn)} warnings)", "",
        "## Status", "",
        f"- Critical conflicts decided with evidence: {len(crit)} of {len(crit)}",
        f"- Warnings decided: {len(warn) - len(deferred) - len(open_warn)} · deferred: {len(deferred)} · "
        f"open: {len(open_warn)}",
        f"- Document fixes to make before sharing: {len(fixes)}", "",
        "## Conflicts and decisions", "",
        "| ID | Rule | Severity | Fact | Month | Decision |", "| --- | --- | --- | --- | --- | --- |",
    ]
    for c in conflicts:
        d = decisions.get(c.id)
        what = "open" if not d else d.type if d.type != "defer" else f"deferred: {d.reason}"
        lines.append("| " + " | ".join(_md_cell(x) for x in (
            c.id, c.rule, c.severity, c.fact, c.as_of or "—", what)) + " |")
    lines += ["", "## Fixes per document", ""]
    by_doc: dict[str, list[FixItem]] = {}
    for f in fixes:
        by_doc.setdefault(f.doc, []).append(f)
    for doc, items in by_doc.items():
        lines.append(f"### {_md_text(doc)}")
        lines += [f"- {_md_text(i.location)}: {_md_text(i.note)} ({i.conflict_id})" for i in items]
        lines.append("")
    if not by_doc:
        lines += ["No document changes needed.", ""]
    lines += ["## Attach to the data room", ""] + ([f"- {_md_text(e)}" for e in evidence] or ["- No evidence listed"])
    lines += ["", "## Not checked", ""] + [f"- {_md_text(n)}" for n in run.not_checked]
    lines += ["", "## Run statistics", "",
              f"- Extraction mode: {u.mode}" + (f" ({u.model})" if u.model else ""),
              f"- LLM calls: {u.llm_calls} · tokens: {u.tokens} (input {u.input_tokens}, output {u.output_tokens})",
              f"- Quotes checked: {u.quotes_checked} · rejected: {u.quotes_rejected}",
              f"- Fallback path: {' > '.join(u.fallback_path) or 'none'}"]
    if u.recorded_at:
        lines.append(f"- Recorded run from {u.recorded_at}")
    if u.truncated:
        lines.append("- Some lines were over the per-call token budget and are listed under Not checked")
    lines += ["",
              f"_{DISCLAIMER}_", ""]
    return "\n".join(lines)


def build(run: RunResult, conflicts: list[Conflict], decisions: dict[str, Decision]) -> ExportResult:
    sheet = fact_sheet(run, conflicts, decisions)
    fixes = fix_list(run, conflicts, decisions)
    return ExportResult(fact_sheet_md=fact_sheet_md(sheet, glossary(conflicts, decisions)), fact_sheet=sheet,
                        readiness_report_md=readiness_md(run, conflicts, decisions, fixes), fix_list=fixes,
                        fix_list_csv=fix_list_csv(fixes), decision_log=decision_log(conflicts, decisions))
