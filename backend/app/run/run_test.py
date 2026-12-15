import json
import logging
from datetime import UTC, datetime, timedelta

import pytest

from app.platform.apperr import ProblemError
from app.platform.config import MAX_UPLOAD_BYTES, RULES_VERSION
from app.platform.llm.client import LLMUnavailable as LLMUnavailableError
from app.platform.llm.router import Router
from app.platform.signing import sign
from app.run.ingest import parse_cap_table, parse_financial_model
from app.testkit.app import client
from app.testkit.contract import assert_matches
from app.testkit.datarooms import decide_all, upload_files
from app.testkit.fake_llm import FakeTransport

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
def test_log_line_has_stats_but_no_document_text_or_key(caplog, monkeypatch):
    from app.run import handler

    monkeypatch.setattr(handler, "Router", lambda s, **kw: Router(s, transport=FakeTransport(), **kw))  # offline
    with caplog.at_level(logging.INFO, logger="proofroom"):
        c.post("/api/v1/runs", files=upload_files(),
               headers={"X-Groq-Key": "gsk_secret_value", "X-OpenRouter-Key": "sk-or-secret-value"})
    lines = [json.loads(r.message) for r in caplog.records if r.message.startswith("{")]
    line = next(x for x in lines if x["route"] == "POST /api/v1/runs")
    want = {"request_id", "status", "duration_ms", "stage_ms", "mode", "fallback_path", "facts", "conflicts"}
    assert want <= set(line)
    assert "gsk_secret_value" not in caplog.text and "42k MRR" not in caplog.text and "Brindille" not in caplog.text
    assert "sk-or-secret-value" not in caplog.text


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
    assert [o["location"] for o in arr["options"] if o["doc"] == "deck.md"] == ["Slide 3"], "numbers sort as numbers"
    other = next(o for o in arr["options"] if o["doc"] != "deck.md" and not o["derived"])
    decisions = [d for d in decide_all(run) if d["conflict_id"] != arr["id"]] + [{
        "conflict_id": arr["id"], "type": "choose_value", "chosen_fact": other["fact_id"], "value": other["value"],
        "evidence": {"document": "Stripe export, Oct 2026", "kind": "accounting"}}]
    fixes = c.post("/api/v1/exports", json={"run": run, "decisions": decisions}).json()["fix_list"]
    deck_arr = {f["location"] for f in fixes if f["doc"] == "deck.md" and f["fact"] == "arr"}
    assert {"Slide 3", "Slide 10"} <= deck_arr


# Implementation plan: validation and hardening
def _model_csv(*rows: str) -> str:
    return MODEL_HEADER + "".join(r + "\n" for r in rows)


@pytest.mark.parametrize("rows, problem", [
    (["2026-13,1,1,1,1,1,1"], "Use a month"),
    (["2026-10,1,1,1,1,1,1", "2026-10,2,2,2,2,2,2"], "already appears on row 2"),
    (["2026-10,-5,1,1,1,1,1"], "Use 0 or more"),
])
def test_financial_model_rejects_bad_months_duplicates_and_negative_amounts(rows, problem):
    with pytest.raises(ProblemError) as err:
        parse_financial_model(_model_csv(*rows))
    assert problem in json.dumps(err.value.extra)


def test_negative_net_burn_is_allowed():
    facts = {f.fact: f.value for f in parse_financial_model(_model_csv("2026-10,10,10,100,-5,1,1"))}
    assert facts["net_burn"] == -5


CAP_HEADER = "holder,holder_type,security,shares,invested_eur,as_of\n"


def test_cap_table_rejects_negative_shares_and_a_second_total_row():
    for body, problem in (("Ana,founder,common,-10,0,2026-11-30\n", "Use 0 or more"),
                          ("Ana,founder,common,10,0,2026-11-30\nTotal,total,,10,,2026-11-30\nTotal,total,,10,,2026-11-30\n",
                           "A second total row")):
        with pytest.raises(ProblemError) as err:
            parse_cap_table(CAP_HEADER + body)
        assert problem in json.dumps(err.value.extra)


def test_round_terms_come_from_the_latest_preferred_round():
    csv_text = CAP_HEADER + ("Ana,founder,common,700,0,2026-11-30\nSeed fund,investor,preferred,100,100000,2025-03-31\n"
                             "A fund,investor,preferred,200,400000,2026-11-30\n")
    facts = {f.fact: f.value for f in parse_cap_table(csv_text)}
    assert facts["round_size"] == 400000 and facts["pre_money"] == pytest.approx(400000 / 200 * 800)


def test_column_letters_continue_past_z():
    from app.run.ingest import _col

    header = [f"c{i}" for i in range(30)]
    assert (_col(header, "c0"), _col(header, "c25"), _col(header, "c26"), _col(header, "c27")) == ("A", "Z", "AA", "AB")


def test_two_updates_with_the_same_name_are_rejected():
    files = upload_files() + [("updates", ("2026-10.md", "MRR €1k"))]
    r = c.post("/api/v1/runs", files=files)
    assert r.status_code == 400 and "same file name" in json.dumps(r.json())


def test_amounts_in_another_currency_are_listed_under_not_checked():
    from app.run.service import demo_documents

    docs = demo_documents()
    docs = docs.model_copy(update={"deck": docs.deck + "\n## Slide 11 — US\nUS MRR: $12k\n"})
    run = c.post("/api/v1/runs", files=upload_files(docs)).json()
    assert any("are not read" in n and "Slide 11" in n for n in run["not_checked"])


def test_negative_burn_in_a_preview_gives_no_runway():
    run = c.get("/api/v1/demo").json()["recorded_run"]
    burn = next(x for x in run["conflicts"] if x["fact"] == "net_burn" and x["rule"] == "SAME_FACT_DIFF")
    decision = {"conflict_id": burn["id"], "type": "enter_value", "value": -10000,
                "evidence": {"document": "Bank export", "kind": "bank"}}
    r = c.post("/api/v1/runs/preview", json={"run": run, "decision": decision})
    assert r.status_code == 200 and not any(a["fact"] == "runway_months" for a in r.json()["affected_facts"])


def test_a_decision_value_must_be_a_finite_number():
    run = c.get("/api/v1/demo").json()["recorded_run"]
    cid = run["conflicts"][0]["id"]
    body = json.dumps({"run": run, "decision": {"conflict_id": cid, "type": "enter_value", "value": float("nan")}})
    r = c.post("/api/v1/runs/preview", content=body, headers={"content-type": "application/json"})
    assert r.status_code in (400, 422)


def test_warning_problems_do_not_say_zero_left_and_old_definitions_reach_the_glossary():
    run = c.get("/api/v1/demo").json()["recorded_run"]
    warning = next(x for x in run["conflicts"] if x["severity"] == "warning")
    r = c.post("/api/v1/exports", json={"run": run, "decisions": decide_all(run) + [
        {"conflict_id": warning["id"], "type": "defer"}]})
    assert r.status_code == 422 and "0 left" not in r.json()["detail"]
    mrr = next(x for x in run["conflicts"] if x["fact"] == "mrr" and x["as_of"] == "2026-09")
    defs = {o["fact_id"]: f"meaning {i}" for i, o in enumerate(mrr["options"])}
    decisions = [d for d in decide_all(run) if d["conflict_id"] != mrr["id"]] + [{
        "conflict_id": mrr["id"], "type": "definition_difference", "definitions": defs,
        "evidence": {"document": "Billing export", "kind": "accounting"}}]
    sheet = c.post("/api/v1/exports", json={"run": run, "decisions": decisions}).json()["fact_sheet_md"]
    assert "## Glossary" in sheet and "**mrr** 2026-09" in sheet


def test_api_responses_carry_security_headers():
    h = c.get("/api/v1/health").headers
    assert (h["x-content-type-options"], h["x-frame-options"], h["cache-control"]) == ("nosniff", "DENY", "no-store")


def test_forwarding_headers_count_only_on_vercel(monkeypatch):
    from starlette.requests import Request

    from app.platform.ratelimit import _client

    req = Request({"type": "http", "headers": [(b"x-forwarded-for", b"203.0.113.7")], "client": ("10.0.0.1", 1)})
    monkeypatch.delenv("VERCEL", raising=False)
    assert _client(req) == "10.0.0.1"
    monkeypatch.setenv("VERCEL", "1")
    assert _client(req) == "203.0.113.7"


def test_hosted_deployments_refuse_the_dev_secret(monkeypatch):
    from app.bootstrap import create_app

    monkeypatch.setenv("RENDER", "true")
    monkeypatch.setenv("HMAC_SECRET", "short")
    with pytest.raises(RuntimeError):
        create_app()


def test_a_200_that_is_not_json_falls_back(monkeypatch):
    from contextlib import nullcontext

    import httpx

    from app.platform.llm import client as llm_client

    monkeypatch.setattr(llm_client.httpx, "stream",
                        lambda *a, **k: nullcontext(httpx.Response(200, text="<html>busy</html>")))
    with pytest.raises(LLMUnavailableError, match="invalid json"):
        llm_client.chat("https://api.example.test/v1", "k", "m", [{"role": "user", "content": "x"}], 10)


def test_a_reply_that_trickles_whitespace_still_stops_at_the_call_timeout():
    """OpenRouter sends whitespace while a non-streaming call runs, so httpx's per-read timeout never fires."""
    import threading
    import time
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

    from app.platform.llm import client as llm_client

    class Trickle(BaseHTTPRequestHandler):
        def do_POST(self):
            self.rfile.read(int(self.headers["Content-Length"]))
            self.send_response(200)
            self.end_headers()
            try:
                for _ in range(100):
                    self.wfile.write(b" ")
                    self.wfile.flush()
                    time.sleep(0.05)
            except OSError:  # the client hung up
                pass

        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Trickle)
    threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True).start()
    try:
        start = time.monotonic()
        with pytest.raises(LLMUnavailableError, match="timeout"):
            llm_client.chat(f"http://127.0.0.1:{server.server_port}/v1", "", "m", [{"role": "user", "content": "x"}],
                            10, timeout=0.3)
        assert time.monotonic() - start < 2
    finally:
        server.shutdown()


def test_text_that_cannot_be_encoded_fails_the_step_before_any_request():
    from app.platform.llm import client as llm_client

    with pytest.raises(LLMUnavailableError, match="unencodable text"):  # a lone surrogate, as a broken PDF can give
        llm_client.chat("https://api.example.test/v1", "", "m", [{"role": "user", "content": "\ud800"}], 10)


def test_a_byok_key_with_a_non_ascii_character_falls_back_instead_of_a_500():
    r = c.post("/api/v1/runs", files=upload_files(), headers={"X-Groq-Key": "gsk_clé".encode("latin-1")})
    assert r.status_code == 200, r.json()
    usage = r.json()["usage"]
    assert usage["mode"] == "regex"
    assert usage["fallback_path"][:3] == ["byok/gpt-oss-20b:non-ascii key", "byok/qwen3.8-27b:non-ascii key", "regex"]


def test_real_pdf_deck_upload_extracts_facts_including_multiline_kpi():
    from app.testkit.pdf import text_pdf

    deck = text_pdf([["Traction (October 2026)", "MRR", "€42k", "ARR: €380k"]])
    files = [f for f in upload_files() if f[0] not in ("deck", "updates")] + [("deck", ("deck.pdf", deck))]
    r = c.post("/api/v1/runs", files=files)
    assert r.status_code == 200, r.json()
    body = r.json()
    assert ("mrr", 42000) in {(f["fact"], f["value"]) for f in body["facts"] if f["source"]["doc"] == "deck.pdf"}, \
        "the KPI card's label sits on the line above its value"
    arr = next(x for x in body["conflicts"] if x["rule"] == "ARR_VS_MRR")
    assert any(o["doc"] == "deck.pdf" and o["value"] == 380000 for o in arr["options"])


BSA_AIR_CAP = ("holder,holder_type,security,shares,invested_eur,as_of\n"
               "Léa Durand,founder,common,800000,0,2026-11-30\nMarc Petit,founder,common,800000,0,2026-11-30\n"
               "BSPCE pool,pool,BSPCE,200000,0,2026-11-30\nBusiness angels,investor,BSA AIR,0,500000,2026-11-30\n")


def test_bsa_air_only_cap_table_emits_round_size_and_dilution_note():
    files = [("cap_table", ("cap_table.csv", BSA_AIR_CAP)), upload_files()[1],
             ("deck", ("deck.md", "# Deck\n\n## Slide 7 — The round\n- Raising €750k pre-seed\n"))]
    r = c.post("/api/v1/runs", files=files)
    assert r.status_code == 200, r.json()
    body = r.json()
    rounds = [x for x in body["conflicts"] if x["rule"] == "ROUND_TERMS" and x["fact"] == "round_size"]
    assert [sorted(o["value"] for o in x["options"]) for x in rounds] == [[500000, 750000]]
    assert any("Unconverted BSA AIR" in n and "500,000" in n for n in body["not_checked"])


def test_round_terms_card_says_the_cap_table_must_include_the_round_being_raised():
    files = [("cap_table", ("cap_table.csv", BSA_AIR_CAP)), upload_files()[1],
             ("deck", ("deck.md", "# Deck\n\n## Slide 7 — The round\n- Raising €750k pre-seed\n"))]
    body = c.post("/api/v1/runs", files=files).json()
    card = next(x for x in body["conflicts"] if x["rule"] == "ROUND_TERMS")
    assert "pro-forma" in card["detail"], "a cap table from before the round shows the previous round"


def test_a_quarter_total_that_is_not_compared_is_listed_under_not_checked():
    deck = "# Deck\n\n## Slide 3 — Traction (October 2026)\n- Q3 2026 Total GAAP Revenue (Jul–Sep): €615,000\n"
    files = [f for f in upload_files() if f[0] not in ("deck", "updates")] + [("deck", ("deck.md", deck))]
    body = c.post("/api/v1/runs", files=files).json()
    notes = [n for n in body["not_checked"] if "615,000" in n]
    assert len(notes) == 1 and "not compared" in notes[0] and "Slide 3" in notes[0]
    assert not any(f["value"] == 615000 for f in body["facts"]), "a quarter's revenue is not one month's"


def test_demo_cap_table_lists_unconverted_bsa_air_in_not_checked():
    live = c.post("/api/v1/runs", files=upload_files()).json()
    recorded = c.get("/api/v1/demo").json()["recorded_run"]
    for run in (live, recorded):
        notes = [n for n in run["not_checked"] if "Kestrel Ventures" in n]
        assert len(notes) == 1 and "BSA AIR" in notes[0] and "250,000" in notes[0]


def test_pdf_kpi_labels_join_only_a_lone_label_above_a_lone_value():
    from app.run.ingest import pdf_text
    from app.testkit.pdf import text_pdf

    above, _ = pdf_text(text_pdf([["MRR", "€42k", "ARR", "€380k"]]))
    assert "MRR: €42k" in above and "ARR: €380k" in above
    below, _ = pdf_text(text_pdf([["€42k", "MRR", "€380k", "ARR"]]))  # caption under its number
    assert ":" not in below, "a caption under a number must not take the next card's number"
    tiles, _ = pdf_text(text_pdf([["MRR ARR Customers", "€42k €380k 98"]]))  # tiles side by side
    assert ":" not in tiles


def test_a_data_room_folder_may_hold_its_deck_as_a_pdf(tmp_path):
    from app.run.service import DEMO_DIR, load_dir
    from app.testkit.pdf import text_pdf

    for name in ("cap_table.csv", "financial_model.csv"):
        (tmp_path / name).write_text((DEMO_DIR / name).read_text(encoding="utf-8"), encoding="utf-8")
    (tmp_path / "deck.pdf").write_bytes(text_pdf([["## Slide 3 — Traction (October 2026)", "MRR: €42k"]]))
    docs = load_dir(tmp_path)
    assert docs.deck_name == "deck.pdf" and "MRR: €42k" in docs.deck and docs.updates == {}


def test_pdf_glyph_codes_never_become_numbers():
    from app.run.ingest import pdf_text
    from app.testkit.pdf import text_pdf

    # pdfminer prints a glyph it cannot map to Unicode, often a bullet, as "(cid:127)"
    text, _ = pdf_text(text_pdf([["(cid:127) Founders hold 62.5%", "(cid:127) Cash: €2,150,000"]]))
    assert "cid" not in text and "127" not in text
    assert "Founders hold 62.5%" in text and "Cash: €2,150,000" in text


def test_pdf_with_its_own_slide_headings_keeps_them_across_page_breaks():
    from app.run.ingest import deck_lines, pdf_text
    from app.testkit.pdf import text_pdf

    # a Markdown deck exported to PDF: three slides on page 1, and slide 3 goes on over page 2
    deck, _ = pdf_text(text_pdf([["## Slide 1 — Summary", "Verisense", "## Slide 2 — Market", "Cloud spend",
                                  "## Slide 3 — The round"], ["Founders hold 62.5%"]]))
    labels = {line.text: line.location for line in deck_lines(deck, "deck.pdf")}
    assert labels["Founders hold 62.5%"] == "Slide 3"
    assert labels["Cloud spend"] == "Slide 2"


def test_upload_reports_all_file_and_row_column_errors_at_once():
    files = upload_files()
    files[0] = ("cap_table", ("cap_table.csv", "holder,shares\nAna,10\n"))  # four template columns missing
    files[1] = ("financial_model", ("financial_model.csv", _model_csv("2026-13,abc,-5,x,1,1,1")))
    r = c.post("/api/v1/runs", files=files)
    assert r.status_code == 400, r.json()
    assert_matches("/api/v1/runs", "post", r)
    body = r.json()
    found = {(e["file"], e["row"], e["column"]) for e in body["errors"]}
    assert {("cap_table.csv", 1, c) for c in ("holder_type", "security", "invested_eur", "as_of")} <= found
    assert {("financial_model.csv", 2, c) for c in ("month", "mrr_eur", "revenue_eur", "cash_eur")} <= found
    assert body["detail"] == f"{len(body['errors'])} problem(s) across 2 files. Download the template and compare."
