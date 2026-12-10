"""Check live responses against api/openapi.yaml, the source of truth."""

from functools import cache
from pathlib import Path

import yaml
from jsonschema import Draft202012Validator

CONTRACT = Path(__file__).resolve().parents[3] / "api" / "openapi.yaml"


@cache
def spec() -> dict:
    return yaml.safe_load(CONTRACT.read_text(encoding="utf-8"))


def assert_matches(path: str, method: str, response) -> None:
    op = spec()["paths"][path][method]
    declared = op["responses"].get(str(response.status_code))
    assert declared, f"{method.upper()} {path} returned undeclared status {response.status_code}"
    media = response.headers["content-type"].split(";")[0]
    assert media in declared["content"], f"{media} not declared for {response.status_code}"
    schema = {**declared["content"][media]["schema"], "components": spec()["components"]}
    errors = sorted(Draft202012Validator(schema).iter_errors(response.json()), key=lambda e: list(e.path))
    assert not errors, "; ".join(f"{list(e.path)}: {e.message}" for e in errors[:5])
