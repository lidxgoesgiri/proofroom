from typing import Literal

from pydantic import BaseModel, Field

FactKind = Literal["money", "percent", "count", "months"]

# key -> (kind, unit, structural). Structural facts describe the company today and are compared
# without matching months; time-series facts are compared month by month.
CATALOG: dict[str, tuple[FactKind, str, bool]] = {
    "mrr": ("money", "EUR/month", False),
    "arr": ("money", "EUR/year", False),
    "revenue": ("money", "EUR/month", False),
    "cash": ("money", "EUR", False),
    "net_burn": ("money", "EUR/month", False),
    "runway_months": ("months", "months", False),
    "headcount": ("count", "people", False),
    "paying_customers": ("count", "customers", False),
    "growth_mom": ("percent", "%", False),
    "round_size": ("money", "EUR", True),
    "pre_money": ("money", "EUR", True),
    "founder_ownership": ("percent", "%", True),
    "option_pool": ("percent", "%", True),
    "fully_diluted_shares": ("count", "shares", True),
    # Helper keys, not on the fact sheet: ARPA feeds REVENUE_VS_CUSTOMERS, the declared total feeds
    # OWNERSHIP_SUM.
    "arpa": ("money", "EUR/month", False),
    "declared_total_shares": ("count", "shares", True),
}
SHEET_KEYS = [k for k in CATALOG if k not in ("arpa", "declared_total_shares")]
MONEY_OR_OWNERSHIP = {k for k, (kind, _, _) in CATALOG.items() if kind == "money"} | {
    "founder_ownership", "option_pool", "fully_diluted_shares"}


class Source(BaseModel):
    doc: str
    location: str
    quote: str
    line_id: str | None = None  # deck:s3:l2, update:2026-11:l5; None for CSV cells


class Fact(BaseModel):
    id: str
    fact: str
    value: float
    unit: str
    as_of: str | None = None
    source: Source
    extracted_by: str


class Option(BaseModel):
    """One of the conflicting values shown side by side on a review card."""

    fact_id: str
    doc: str
    location: str
    quote: str
    value: float
    derived: bool = False
    formula: str | None = None


class Conflict(BaseModel):
    id: str
    rule: str
    severity: Literal["critical", "warning"]
    fact: str
    unit: str
    as_of: str | None = None
    facts: list[str]
    options: list[Option]
    detail: str


class Usage(BaseModel):
    mode: Literal["llm", "ollama", "regex", "recorded"]
    model: str | None = None
    llm_calls: int = 0
    tokens: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    quotes_checked: int = 0  # candidate facts that went through verification
    quotes_rejected: int = 0  # same as rejected_facts; kept for older clients
    rejected_facts: int = 0
    truncated: bool = False
    fallback_path: list[str] = Field(default_factory=list)
    stage_ms: dict[str, int] = Field(default_factory=dict)
    duration_ms: int = 0
    recorded_at: str | None = None


class RunResult(BaseModel):
    run_id: str
    created_at: str
    expires_at: str
    rules_version: str
    extractor_version: str
    facts: list[Fact]
    conflicts: list[Conflict]
    not_checked: list[str]
    usage: Usage
    signature: str = ""


class Documents(BaseModel):
    """Raw text of the four inputs, as uploaded or as served by GET /demo."""

    cap_table: str
    financial_model: str
    deck: str
    deck_name: str = "deck.md"
    updates: dict[str, str] = Field(default_factory=dict)  # file name -> markdown


class DemoResponse(BaseModel):
    files: Documents
    recorded_run: RunResult


NOT_CHECKED = [
    "Bank statements",
    "Customer contracts and revenue recognition",
    "IP assignments and employment contracts",
    "Tax and social filings",
    "Shareholder agreements and legal terms",
    "Spreadsheet formulas (only exported CSV values are read)",
]
