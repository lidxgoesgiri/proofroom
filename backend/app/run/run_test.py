import json
import logging
from datetime import UTC, datetime, timedelta

import pytest

from app.platform.apperr import ProblemError
from app.platform.config import MAX_UPLOAD_BYTES, RULES_VERSION
from app.platform.signing import sign
from app.run.ingest import parse_cap_table, parse_financial_model
from app.testkit.app import client
from app.testkit.contract import assert_matches
from app.testkit.datarooms import decide_all, upload_files

c = client()
MODEL_HEADER = "month,mrr_eur,revenue_eur,cash_eur,net_burn_eur,headcount,paying_customers\n"


def test_health_reports_mode_rules_and_models():
    r = c.get("/api/v1/health")
    assert r.status_code == 200
    assert_matches("/api/v1/health", "get", r)
    assert r.json()["rules_version"] == RULES_VERSION


# BE-08 recorded demo
def test_demo_returns_files_and_a_signed_recorded_run():
    r = c.get("/api/v1/demo")
    assert r.status_code == 200
    assert_matches("/api/v1/demo", "get", r)
    run = r.json()["recorded_run"]
    assert run["usage"]["mode"] == "recorded" and run["usage"]["recorded_at"]
    assert len(run["conflicts"]) == 22 and sum(x["severity"] == "critical" for x in run["conflicts"]) == 10
    export = c.post("/api/v1/exports", json={"run": run, "decisions": decide_all(run, warnings=True)})
    assert export.status_code == 200, "the recorded run is signed at request time, so the checkpoint accepts it"


def test_live_run_without_a_model_falls_back_to_regex_and_matches_contract():
    r = c.post("/api/v1/runs", files=upload_files())
    assert r.status_code == 200
    assert_matches("/api/v1/runs", "post", r)
    body = r.json()
    assert body["usage"]["mode"] == "regex" and body["usage"]["fallback_path"] == ["regex"]
    assert body["signature"].startswith("hmac-sha256:") and body["rules_version"] == RULES_VERSION
    assert len(body["conflicts"]) == 22


def test_conflict_cards_have_no_preselected_value_and_keep_quotes():
    body = c.post("/api/v1/runs", files=upload_files()).json()
    for conflict in body["conflicts"]:
        assert len(conflict["options"]) >= 2
        assert "chosen" not in conflict and "recommended" not in conflict
        for o in conflict["options"]:
            assert o["quote"] and o["location"]


# BE-06 French CSV
def test_french_excel_csv_semicolons_decimal_commas_cp1252_and_month_names():
    model = ("month;mrr_eur;revenue_eur;cash_eur;net_burn_eur;headcount;paying_customers\r\n"
             "novembre 2026;42 000;43 100,5;653 000;60 000;14;101\r\n"
             "11/2025;1 000;1 000;1 000;1 000;1;1\r\n").encode("cp1252")
    files = upload_files()
    files[1] = ("financial_model", ("financial_model.csv", model))
    r = c.post("/api/v1/runs", files=files)
    assert r.status_code == 200, r.json()
    facts = {(f["fact"], f["as_of"]): f for f in r.json()["facts"] if f["source"]["doc"] == "financial_model.csv"}
    assert facts[("revenue", "2026-11")]["value"] == 43100.5
    assert facts[("mrr", "2025-11")]["value"] == 1000
    assert facts[("mrr", "2026-11")]["source"]["location"].startswith("financial_model.csv!B2")


def test_bom_and_dotted_month_are_accepted():
    facts = parse_financial_model("\ufeff" + MODEL_HEADER + "nov. 2026,1,1,1,1,1,1\n")
    assert facts[0].as_of == "2026-11"


def test_all_csv_errors_come_back_at_once_with_row_column_and_problem():
    files = upload_files()
    files[1] = ("financial_model", ("financial_model.csv", MODEL_HEADER + "2026-10,42k?,1,1,1,1,1\nsoon,1,1,1,1,1,1\n"))
    r = c.post("/api/v1/runs", files=files)
    assert r.status_code == 400
    assert_matches("/api/v1/runs", "post", r)
    body = r.json()
    assert body["type"] == "/problems/file-schema-invalid"
    assert [(e["row"], e["column"]) for e in body["errors"]] == [(2, "mrr_eur"), (3, "month")]
    assert all(e["problem"] for e in body["errors"])


def test_missing_column_and_row_limits():
    files = upload_files()
    files[0] = ("cap_table", ("cap_table.csv", "holder,shares\nA,1\n"))
    r = c.post("/api/v1/runs", files=files)
    assert r.status_code == 400 and {e["column"] for e in r.json()["errors"]} >= {"security", "as_of"}
    many = "holder,holder_type,security,shares,invested_eur,as_of\n" + "a,founder,common,1,0,2026-11-30\n" * 501
    with pytest.raises(ProblemError):
        parse_cap_table(many)


# BE-10 error catalog
def test_upload_over_limit_is_413():
    files = upload_files()
    files[2] = ("deck", ("deck.md", "x" * (MAX_UPLOAD_BYTES + 10)))
    r = c.post("/api/v1/runs", files=files)
    assert r.status_code == 413 and r.json()["type"] == "/problems/payload-too-large"
    assert_matches("/api/v1/runs", "post", r)


def test_unsupported_file_type_is_415():
    files = upload_files()
    files[2] = ("deck", ("deck.pptx", b"PK\x03\x04"))
    r = c.post("/api/v1/runs", files=files)
    assert r.status_code == 415 and r.json()["type"] == "/problems/unsupported-file"
    assert_matches("/api/v1/runs", "post", r)


def test_unexpected_error_is_500_with_request_id(monkeypatch):
    from app.run import service

    monkeypatch.setattr(service, "run", lambda *a, **k: 1 / 0)
    r = client(raise_server_exceptions=False).post("/api/v1/runs", files=upload_files())
    assert r.status_code == 500 and r.json()["type"] == "/problems/internal"
    assert r.json()["request_id"]


# BE-09 signature, expiry, rules version
def _resign(run: dict, **changes) -> dict:
    run = {**run, **changes}
    run["signature"] = sign(run, "dev-only-secret")
    return run


def test_expired_run_is_400_and_other_rules_version_is_409():
    run = c.post("/api/v1/runs", files=upload_files()).json()
    old = (datetime.now(UTC) - timedelta(hours=1)).replace(microsecond=0).isoformat()
    r = c.post("/api/v1/exports", json={"run": _resign(run, expires_at=old), "decisions": []})
    assert r.status_code == 400 and r.json()["type"] == "/problems/run-expired"
    r = c.post("/api/v1/exports", json={"run": _resign(run, rules_version="0.9.0"), "decisions": []})
    assert r.status_code == 409 and r.json()["type"] == "/problems/rules-version-mismatch"
    assert_matches("/api/v1/exports", "post", r)


def test_signature_covers_expiry():
    run = c.post("/api/v1/runs", files=upload_files()).json()
    later = (datetime.now(UTC) + timedelta(days=30)).replace(microsecond=0).isoformat()
    r = c.post("/api/v1/exports", json={"run": {**run, "expires_at": later}, "decisions": []})
    assert r.status_code == 400 and r.json()["type"] == "/problems/signature-invalid"


# BE-11 logs
def test_log_line_has_stats_but_no_document_text_or_key(caplog):
    with caplog.at_level(logging.INFO, logger="proofroom"):
        c.post("/api/v1/runs", files=upload_files(), headers={"X-Groq-Key": "gsk_secret_value"})
    lines = [json.loads(r.message) for r in caplog.records if r.message.startswith("{")]
    line = next(x for x in lines if x["route"] == "POST /api/v1/runs")
    want = {"request_id", "status", "duration_ms", "stage_ms", "mode", "fallback_path", "facts", "conflicts"}
    assert want <= set(line)
    assert "gsk_secret_value" not in caplog.text and "42k MRR" not in caplog.text and "Brindille" not in caplog.text


def test_byok_header_never_echoed():
    r = c.post("/api/v1/runs", files=upload_files(), headers={"X-Groq-Key": "gsk_secret_value"})
    assert "gsk_secret_value" not in r.text


# BE-14 rate limit
def test_seventh_run_in_ten_minutes_is_429():
    for _ in range(6):
        assert c.post("/api/v1/runs", files=upload_files()).status_code == 200
    r = c.post("/api/v1/runs", files=upload_files())
    assert r.status_code == 429 and r.json()["type"] == "/problems/rate-limited"
    assert "Try again in" in r.json()["detail"]
    assert c.get("/api/v1/demo").status_code == 200, "demo and health are not rate limited"


def test_production_refuses_the_public_dev_secret(monkeypatch):
    from app.bootstrap import create_app

    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.delenv("HMAC_SECRET", raising=False)
    with pytest.raises(RuntimeError):
        create_app()
    monkeypatch.setenv("HMAC_SECRET", "x" * 32)
    assert create_app()


# Audit fixes (P0)
def test_damaged_pdf_deck_is_a_400_not_a_500():
    files = [f for f in upload_files() if f[0] != "deck"] + [("deck", ("deck.pdf", b"%PDF-1.7 not a real pdf"))]
    r = c.post("/api/v1/runs", files=files)
    assert r.status_code == 400 and r.json()["type"] == "/problems/file-schema-invalid"
    assert "can't be read" in json.dumps(r.json())


def test_signature_covers_not_checked_and_usage():
    run = c.post("/api/v1/runs", files=upload_files()).json()
    decisions = decide_all(run)
    assert c.post("/api/v1/exports", json={"run": run, "decisions": decisions}).status_code == 200
    for forged in ({**run, "not_checked": []}, {**run, "usage": {**run["usage"], "model": "forged"}}):
        r = c.post("/api/v1/exports", json={"run": forged, "decisions": decisions})
        assert r.status_code == 400 and r.json()["type"] == "/problems/signature-invalid"


def test_bspce_rows_count_in_the_option_pool():
    csv_text = ("holder,holder_type,security,shares,invested_eur,as_of\n"
                "Ana,founder,common,800,0,2026-11-30\nPool,employee,BSPCE,200,0,2026-11-30\n")
    facts = {f.fact: f.value for f in parse_cap_table(csv_text)}
    assert facts["option_pool"] == pytest.approx(20.0)


def test_readiness_report_prints_run_statistics():
    run = c.get("/api/v1/demo").json()["recorded_run"]
    md = c.post("/api/v1/exports", json={"run": run, "decisions": decide_all(run)}).json()["readiness_report_md"]
    assert "(input " in md and "Fallback path:" in md and "Recorded run from" in md


def test_the_same_wrong_figure_on_two_slides_gives_two_fixes():
    from app.run.service import demo_documents

    docs = demo_documents()
    docs = docs.model_copy(update={"deck": docs.deck + "\n## Slide 10 — Recap\n€380k ARR\n"})
    run = c.post("/api/v1/runs", files=upload_files(docs)).json()
    arr = next(x for x in run["conflicts"] if x["rule"] == "ARR_VS_MRR")
    other = next(o for o in arr["options"] if o["doc"] != "deck.md" and not o["derived"])
    decisions = [d for d in decide_all(run) if d["conflict_id"] != arr["id"]] + [{
        "conflict_id": arr["id"], "type": "choose_value", "chosen_fact": other["fact_id"], "value": other["value"],
        "evidence": {"document": "Stripe export, Oct 2026", "kind": "accounting"}}]
    fixes = c.post("/api/v1/exports", json={"run": run, "decisions": decisions}).json()["fix_list"]
    deck_arr = {f["location"] for f in fixes if f["doc"] == "deck.md" and f["fact"] == "arr"}
    assert {"Slide 3", "Slide 10"} <= deck_arr
