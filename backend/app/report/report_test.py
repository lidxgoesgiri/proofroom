from app.checkpoint.model import FixItem
from app.report.service import csv_safe, fix_list_csv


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
