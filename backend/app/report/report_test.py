from app.checkpoint.model import FixItem
from app.report.service import csv_safe, fix_list_csv
from app.testkit.app import client
from app.testkit.datarooms import decide_all, upload_files


def test_csv_cells_cannot_start_a_formula():
    for bad in ("=HYPERLINK(\"x\")", "+1", "-2", "@SUM(A1)"):
        assert csv_safe(bad).startswith("'")
    assert csv_safe("deck.md") == "deck.md"


def test_fix_list_csv_escapes_notes():
    item = FixItem(doc="deck.md", location="Slide 3", fact="arr", current=380000, should_be=504000,
                   note="=cmd|' /C calc'!A0", conflict_id="C-01")
    out = fix_list_csv([item])
    assert "'=cmd" in out
    assert out.splitlines()[0] == "doc,location,fact,current,should_be,note,conflict_id"


def test_markdown_exports_escape_raw_html_while_json_stays_raw():
    c = client()
    run = c.post("/api/v1/runs", files=upload_files()).json()
    script, bold = "<script>alert(2)</script>", "<b>Stripe</b> ```js"
    decisions = decide_all(run, warnings=True)
    for d in decisions:
        d["reason"] = script
        if d.get("evidence"):
            d["evidence"]["document"] = bold
    r = c.post("/api/v1/exports", json={"run": run, "decisions": decisions})
    assert r.status_code == 200, r.json()
    body = r.json()
    for md in (body["fact_sheet_md"], body["readiness_report_md"]):
        assert "<script>" not in md and "<b>" not in md and "```" not in md
    assert "&lt;b&gt;Stripe&lt;/b&gt; \\`\\`\\`js (accounting)" in body["fact_sheet_md"]
    assert "deferred: &lt;script&gt;alert(2)&lt;/script&gt;" in body["readiness_report_md"]
    assert (body["decision_log"][0]["reason"], body["decision_log"][0]["evidence"]["document"]) == (script, bold)
