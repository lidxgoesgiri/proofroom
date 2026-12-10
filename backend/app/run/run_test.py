from app.platform.config import MAX_UPLOAD_BYTES
from app.testkit.app import client
from app.testkit.contract import assert_matches
from app.testkit.datarooms import upload_files

c = client()


def test_health_and_demo_match_contract():
    for path in ("/api/v1/health", "/api/v1/demo"):
        r = c.get(path)
        assert r.status_code == 200
        assert_matches(path, "get", r)


def test_demo_run_uses_cache_and_matches_contract():
    r = c.post("/api/v1/runs", files=upload_files())
    assert r.status_code == 200
    assert_matches("/api/v1/runs", "post", r)
    body = r.json()
    assert body["usage"]["mode"] == "cache"
    assert body["signature"].startswith("hmac-sha256:")
    assert len(body["conflicts"]) == 22
    assert sum(x["severity"] == "critical" for x in body["conflicts"]) == 10


def test_conflict_cards_have_no_preselected_value_and_keep_quotes():
    body = c.post("/api/v1/runs", files=upload_files()).json()
    for conflict in body["conflicts"]:
        assert len(conflict["options"]) >= 2
        assert "chosen" not in conflict and "recommended" not in conflict
        for o in conflict["options"]:
            assert o["quote"] and o["location"]


def test_bad_csv_points_to_row_and_column():
    files = upload_files()
    files[1] = ("financial_model", ("financial_model.csv",
                                    "month,mrr_eur,revenue_eur,cash_eur,net_burn_eur,headcount,paying_customers\n"
                                    "2026-10,42k?,1,1,1,1,1\n"))
    r = c.post("/api/v1/runs", files=files)
    assert r.status_code == 400
    assert_matches("/api/v1/runs", "post", r)
    err = r.json()["errors"][0]
    assert (err["row"], err["column"]) == (2, "mrr_eur")


def test_missing_column_is_400():
    files = upload_files()
    files[0] = ("cap_table", ("cap_table.csv", "holder,shares\nA,1\n"))
    r = c.post("/api/v1/runs", files=files)
    assert r.status_code == 400
    assert {e["column"] for e in r.json()["errors"]} >= {"security", "as_of"}


def test_upload_over_limit_is_413():
    files = upload_files()
    files[2] = ("deck", ("deck.md", "x" * (MAX_UPLOAD_BYTES + 10)))
    r = c.post("/api/v1/runs", files=files)
    assert r.status_code == 413
    assert_matches("/api/v1/runs", "post", r)


def test_byok_header_never_echoed():
    r = c.post("/api/v1/runs", files=upload_files(), headers={"X-Groq-Key": "gsk_secret_value"})
    assert "gsk_secret_value" not in r.text


def test_production_refuses_the_public_dev_secret(monkeypatch):
    import pytest

    from app.bootstrap import create_app

    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.delenv("HMAC_SECRET", raising=False)
    with pytest.raises(RuntimeError):
        create_app()
    monkeypatch.setenv("HMAC_SECRET", "x" * 32)
    assert create_app()
