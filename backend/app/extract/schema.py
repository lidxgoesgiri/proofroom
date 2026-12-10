"""Structured output for the extraction call: strict JSON schema for the model, Pydantic for our own re-check."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.run.model import CATALOG

FactKey = Literal[tuple(k for k in CATALOG if k != "declared_total_shares")]  # type: ignore[valid-type]
KEYS = list(FactKey.__args__)  # type: ignore[attr-defined]


class Candidate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    key: FactKey  # type: ignore[valid-type]
    value_text: str = Field(min_length=1, max_length=40)
    period: str | None = Field(pattern=r"^20\d\d-(0[1-9]|1[0-2])$")
    line_id: str = Field(min_length=1, max_length=40)
    quote: str = Field(min_length=1, max_length=200)


class Reply(BaseModel):
    model_config = ConfigDict(extra="forbid")

    facts: list[Candidate]


RESPONSE_FORMAT = {
    "type": "json_schema",
    "json_schema": {
        "name": "facts",
        "strict": True,
        "schema": {
            "type": "object",
            "additionalProperties": False,
            "required": ["facts"],
            "properties": {"facts": {"type": "array", "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["key", "value_text", "period", "line_id", "quote"],
                "properties": {
                    "key": {"type": "string", "enum": KEYS},
                    "value_text": {"type": "string"},
                    "period": {"type": ["string", "null"]},
                    "line_id": {"type": "string"},
                    "quote": {"type": "string"},
                },
            }}},
        },
    },
}
