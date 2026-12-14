"""You decide: the backend gate. Export stays locked until every critical conflict has a decision and evidence."""

from collections import Counter
from datetime import UTC, datetime

from app.checkpoint.model import ClashItem, Decision, ExportResult, PreviewRequest, PreviewResult
from app.platform.apperr import ProblemError
from app.platform.config import RULES_VERSION
from app.platform.signing import verify
from app.reconcile import impact
from app.reconcile.engine import reconcile
from app.reconcile.rules import fmt
from app.report import service as report
from app.run.model import CATALOG, Conflict, RunResult


def trusted_conflicts(run: RunResult, secret: str) -> list[Conflict]:
    """Reject tampered, expired or outdated runs, then recompute matching from the signed facts."""
    if not verify(run.model_dump(mode="json"), secret):
        raise ProblemError(400, "signature-invalid", "This result was changed",
                           "The run payload was modified or signed by another server. Run the check again.")
    if datetime.fromisoformat(run.expires_at) < datetime.now(UTC):
        raise ProblemError(400, "run-expired", "This result is older than 24 hours",
                           "Run results are valid for 24 hours. Run the check again.")
    if run.rules_version != RULES_VERSION:
        raise ProblemError(409, "rules-version-mismatch", "Proofroom was updated",
                           f"This run used rules {run.rules_version}; the server now uses {RULES_VERSION}. "
                           "Run the check again.")
    return reconcile(run.facts)


def resolved_value(conflict: Conflict, d: Decision) -> float | None:
    """The value a decision settles on, or None (definition difference, defer, invalid choice)."""
    if d.type == "choose_value":
        matches = [o for o in conflict.options if o.fact_id == d.chosen_fact]
        if d.value is not None:
            matches = [o for o in matches if abs(o.value - d.value) < 1e-6] or matches
        return matches[0].value if matches else None
    if d.type == "enter_value":
        return d.value
    return None


_PERCENT = {"founder_ownership", "option_pool"}
_SHARES = {"fully_diluted_shares", "declared_total_shares"}
_WHOLE = {"headcount", "paying_customers"}
_NON_NEGATIVE = {"mrr", "arr", "revenue", "cash", "arpa", "round_size", "pre_money", "runway_months"}


def validate_value(fact: str, value: float) -> str | None:
    """Why an entered value cannot be true for this fact, or None. Only impossible values are refused: net burn is
    negative when the company is cash-flow positive, and monthly growth can fall or pass 100%."""
    whole = float(value).is_integer()
    if fact in _PERCENT and not 0 <= value <= 100:
        return "Percentage must be between 0 and 100"
    if fact in _SHARES and (not whole or value <= 0):
        return "Must be a whole number greater than 0"
    if fact in _WHOLE and (not whole or value < 0):
        return "Must be a whole number (0 or more)"
    if fact in _NON_NEGATIVE and value < 0:
        return "Use 0 or more"
    if fact == "growth_mom" and value < -100:
        return "Growth cannot be below -100%"
    return None


def problems(conflict: Conflict, d: Decision) -> list[str]:
    out = []
    if d.type == "choose_value" and resolved_value(conflict, d) is None:
        out.append("chosen_fact is not one of the values on this card")
    if d.type == "enter_value" and d.value is None:
        out.append("value is required")
    elif d.type == "enter_value" and (msg := validate_value(conflict.fact, d.value)):
        out.append(msg)
    if d.type == "definition_difference":
        defs = {k: v for k, v in (d.definitions or {}).items() if v and v.strip()}
        if len(defs) < 2:
            out.append("write a definition for at least two of the values")
    if d.type == "defer":
        if conflict.severity == "critical":
            out.append("critical conflicts cannot be deferred")
        if not (d.reason and d.reason.strip()):
            out.append("a written reason is required to defer")
    return out


def has_evidence(d: Decision) -> bool:
    return d.type == "defer" or (d.evidence is not None and bool(d.evidence.document.strip()))


def refuse_duplicates(decisions: list[Decision]) -> None:
    """One decision per conflict: a second one would silently replace the first."""
    dups = sorted(cid for cid, n in Counter(d.conflict_id for d in decisions).items() if n > 1)
    if dups:
        raise ProblemError(400, "duplicate-decision", "Duplicate decisions",
                           f"Multiple decisions were sent for {', '.join(dups)}. Send one decision per conflict.",
                           duplicates=dups)


def gate(conflicts: list[Conflict], decisions: list[Decision]) -> dict[str, Decision]:
    refuse_duplicates(decisions)
    by_id = {c.id: c for c in conflicts}
    unknown = sorted({d.conflict_id for d in decisions} - by_id.keys())
    if unknown:
        raise ProblemError(400, "unknown-conflict", "Unknown conflict",
                           "Some decisions refer to conflicts that are not in this run.", unknown=unknown)
    latest = {d.conflict_id: d for d in decisions}
    invalid = [{"conflict_id": cid, "messages": p} for cid, d in latest.items() if (p := problems(by_id[cid], d))]
    bad = {i["conflict_id"] for i in invalid}
    undecided = [c.id for c in conflicts if c.severity == "critical" and (c.id not in latest or c.id in bad)]
    missing = [cid for cid, d in latest.items() if cid not in bad and not has_evidence(d)]
    if undecided or missing or invalid:
        left = len(set(undecided) | set(missing))
        detail = (f"Decide all critical conflicts and add evidence before export ({left} left)." if left else
                  "Some warning decisions are incomplete, for example a deferral without a reason. "
                  "Fix them, then export.")
        raise ProblemError(422, "checkpoint-incomplete", "Checkpoint incomplete", detail,
                           undecided_critical=undecided, missing_evidence=missing, invalid_decisions=invalid)
    return latest


def preview(req: PreviewRequest, secret: str) -> PreviewResult:
    conflicts = trusted_conflicts(req.run, secret)
    refuse_duplicates(req.decisions)
    conflict = next((c for c in conflicts if c.id == req.decision.conflict_id), None)
    if conflict is None:
        raise ProblemError(400, "unknown-conflict", "Unknown conflict", "This conflict is not in the run.",
                           unknown=[req.decision.conflict_id])
    entered = req.decision.value if req.decision.type == "enter_value" else None
    if entered is not None and (msg := validate_value(conflict.fact, entered)):
        raise ProblemError(400, "invalid-value", "Invalid value", msg)
    value = resolved_value(conflict, req.decision)
    known = {c.id for c in conflicts}
    others = {d.conflict_id: d for d in req.decisions if d.conflict_id in known and d.conflict_id != conflict.id}
    decided = report.overrides(conflicts, others)  # same inputs the export uses, so preview and export agree
    derived = (impact.derived_facts(req.run.facts, conflict.fact, conflict.as_of, value, decided)
               if value is not None else [])
    clashes = []  # the same check export runs, so a disagreement shows before the founder decides
    for figure, settings in report.clashes(req.run, conflicts, {**others, conflict.id: req.decision}):
        mine_first = sorted(settings, key=lambda s: s[0] != conflict.id)
        if mine_first[0][0] == conflict.id:
            clashes.append(ClashItem(conflict_ids=list(dict.fromkeys(cid for cid, _ in mine_first)), doc=figure[0],
                                     location=figure[1], fact=figure[2], message=sentence(figure, mine_first)))
    return PreviewResult(resolved_value=value, affected_facts=derived,
                         documents_to_fix=impact.documents_to_fix(req.run.facts, conflict, value, derived),
                         clashes=clashes)


def sentence(figure: report.Figure, settings: list[tuple[str, float]]) -> str:
    """One line per figure: C-07 and C-03 give deck.md (Slide 6) different values: 14.0 months vs 10.9 months."""
    by_id: dict[str, float] = {}
    for cid, value in settings:
        by_id.setdefault(cid, value)
    values = " vs ".join(fmt(v, CATALOG[figure[2]][1]) for v in dict.fromkeys(by_id.values()))
    return f"{' and '.join(by_id)} give {figure[0]} ({figure[1]}) different values: {values}."


def _disagreement(found: list[tuple[report.Figure, list[tuple[str, float]]]]) -> ProblemError:
    """Decisions that give one document figure different values must be settled before export."""
    detail = f"{sentence(*found[0])} Change one of these decisions, then export."
    if len(found) > 1:
        detail += f" {len(found) - 1} more figure(s) have the same problem."
    involved: dict[str, list[str]] = {}
    for figure, settings in found:
        text = sentence(figure, settings)
        for cid, _ in settings:
            if text not in involved.setdefault(cid, []):
                involved[cid].append(text)
    return ProblemError(422, "checkpoint-incomplete", "Decisions disagree", detail, undecided_critical=[],
                        missing_evidence=[],
                        invalid_decisions=[{"conflict_id": cid, "messages": m} for cid, m in involved.items()])


def export(run: RunResult, decisions: list[Decision], secret: str) -> ExportResult:
    conflicts = trusted_conflicts(run, secret)
    accepted = gate(conflicts, decisions)
    if found := report.clashes(run, conflicts, accepted):
        raise _disagreement(found)
    return report.build(run, conflicts, accepted)
