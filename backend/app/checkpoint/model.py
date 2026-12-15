from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.run.model import RunResult

EvidenceKind = Literal["bank", "accounting", "legal", "contract", "other"]
DecisionType = Literal["choose_value", "enter_value", "definition_difference", "defer"]


class Evidence(BaseModel):
    document: str = Field(min_length=1, max_length=300)
    kind: EvidenceKind


class Decision(BaseModel):
    conflict_id: str
    type: DecisionType
    chosen_fact: str | None = None
    value: float | None = Field(default=None, allow_inf_nan=False)
    definitions: dict[str, str] | None = None  # fact id -> what that number measures
    evidence: Evidence | None = None
    reason: str | None = Field(default=None, max_length=2000)
    decided_at: datetime | None = None


class PreviewRequest(BaseModel):
    run: RunResult
    decision: Decision
    decisions: list[Decision] = Field(default_factory=list)  # the other decisions so far: inputs for derived facts


class ExportRequest(BaseModel):
    run: RunResult
    decisions: list[Decision]


class FixItem(BaseModel):
    doc: str
    location: str
    fact: str
    current: float | None
    should_be: float | None
    note: str
    conflict_id: str


class AffectedFact(BaseModel):
    fact: str
    as_of: str | None
    value: float
    unit: str
    formula: str


class ClashItem(BaseModel):
    """A document figure that this decision and another decision set to different values."""

    conflict_ids: list[str]  # this decision first
    doc: str
    location: str
    fact: str
    message: str


class PreviewResult(BaseModel):
    resolved_value: float | None
    affected_facts: list[AffectedFact]
    documents_to_fix: list[FixItem]
    clashes: list[ClashItem] = Field(default_factory=list)  # export refuses these with 422; preview warns first


class SheetRow(BaseModel):
    fact: str
    value: float | None
    unit: str
    as_of: str | None
    source: str
    evidence: str
    decision: str | None
    definitions: dict[str, str] | None = None


class DecisionLogEntry(BaseModel):
    conflict_id: str
    rule: str
    severity: str
    fact: str
    as_of: str | None
    type: str
    value: float | None
    chosen_fact: str | None
    definitions: dict[str, str] | None
    evidence: Evidence | None
    reason: str | None
    decided_at: str


class ExportResult(BaseModel):
    fact_sheet_md: str
    fact_sheet: list[SheetRow]
    readiness_report_md: str
    fix_list: list[FixItem]
    fix_list_csv: str
    decision_log: list[DecisionLogEntry]
