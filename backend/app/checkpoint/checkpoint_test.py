import copy

from app.testkit.app import client
from app.testkit.contract import assert_matches
from app.testkit.datarooms import decide_all, upload_files

c = client()


def _run() -> dict:
    r = c.post("/api/v1/runs", files=upload_files())
    assert r.status_code == 200
    return r.json()


def test_export_blocked_with_one_undecided_critical():
    run = _run()
    decisions = decide_all(run)
    dropped = decisions.pop(0)["conflict_id"]
    r = c.post("/api/v1/exports", json={"run": run, "decisions": decisions})
    assert r.status_code == 422
    assert r.headers["content-type"].startswith("application/problem+json")
    assert r.json()["undecided_critical"] == [dropped]
    assert_matches("/api/v1/exports", "post", r)


def test_export_passes_with_all_decisions_and_evidence():
    run = _run()
    r = c.post("/api/v1/exports", json={"run": run, "decisions": decide_all(run, warnings=True)})
    assert r.status_code == 200, r.json()
    body = r.json()
    assert_matches("/api/v1/exports", "post", r)
    assert "# Fact sheet" in body["fact_sheet_md"]
    assert "## Not checked" in body["readiness_report_md"]
    assert len(body["decision_log"]) == len(run["conflicts"])
    assert body["fix_list"], "choosing the first value leaves other documents to fix"


def test_tampered_run_is_rejected():
    run = _run()
    forged = copy.deepcopy(run)
    forged["conflicts"] = []  # try to skip the gate by dropping conflicts
    r = c.post("/api/v1/exports", json={"run": forged, "decisions": []})
    assert r.status_code == 400
    assert r.json()["type"] == "/problems/signature-invalid"
    assert_matches("/api/v1/exports", "post", r)


def test_tampered_fact_value_is_rejected():
    run = _run()
    run["facts"][0]["value"] += 1
    assert c.post("/api/v1/exports", json={"run": run, "decisions": decide_all(run)}).status_code == 400


def test_missing_evidence_blocks_export():
    run = _run()
    decisions = decide_all(run)
    decisions[0]["evidence"] = None
    r = c.post("/api/v1/exports", json={"run": run, "decisions": decisions})
    assert r.status_code == 422
    assert r.json()["missing_evidence"] == [decisions[0]["conflict_id"]]


def test_critical_cannot_be_deferred_and_chosen_value_must_exist():
    run = _run()
    decisions = decide_all(run)
    decisions[0] = {"conflict_id": decisions[0]["conflict_id"], "type": "defer", "reason": "later"}
    decisions[1]["chosen_fact"] = "made-up#fact:mrr"
    r = c.post("/api/v1/exports", json={"run": run, "decisions": decisions})
    assert r.status_code == 422
    assert {i["conflict_id"] for i in r.json()["invalid_decisions"]} == {decisions[0]["conflict_id"],
                                                                         decisions[1]["conflict_id"]}


def test_unknown_conflict_is_400():
    run = _run()
    r = c.post("/api/v1/exports", json={"run": run, "decisions": decide_all(run) + [
        {"conflict_id": "C-99", "type": "enter_value", "value": 1,
         "evidence": {"document": "x", "kind": "other"}}]})
    assert r.status_code == 400


def test_definition_difference_needs_two_definitions_and_lands_in_glossary():
    run = _run()
    decisions = decide_all(run)
    target = next(x for x in run["conflicts"] if x["rule"] == "SAME_FACT_DIFF" and x["fact"] == "revenue")
    d = next(x for x in decisions if x["conflict_id"] == target["id"])
    d.update(type="definition_difference", chosen_fact=None,
             definitions={target["options"][0]["fact_id"]: "Invoiced revenue"})
    assert c.post("/api/v1/exports", json={"run": run, "decisions": decisions}).status_code == 422
    d["definitions"][target["options"][1]["fact_id"]] = "Cash collected"
    r = c.post("/api/v1/exports", json={"run": run, "decisions": decisions})
    assert r.status_code == 200


def test_preview_arr_decision_lists_documents_to_fix():
    run = _run()
    arr = next(x for x in run["conflicts"] if x["rule"] == "ARR_VS_MRR")
    derived = next(o for o in arr["options"] if o["derived"])
    r = c.post("/api/v1/runs/preview", json={"run": run, "decision": {
        "conflict_id": arr["id"], "type": "choose_value", "chosen_fact": derived["fact_id"],
        "value": derived["value"]}})
    assert r.status_code == 200
    assert_matches("/api/v1/runs/preview", "post", r)
    body = r.json()
    assert body["resolved_value"] == 504000
    assert any(f["doc"] == "deck.md" and f["should_be"] == 504000 for f in body["documents_to_fix"])
