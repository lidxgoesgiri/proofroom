import importlib.util
import json
from pathlib import Path

import pytest

from app.extract.schema import Candidate
from app.extract.service import Extraction, _Collector
from app.reconcile.engine import reconcile
from app.run import ingest
from app.run.service import lines, load_dir

_spec = importlib.util.spec_from_file_location("proofroom_eval", Path(__file__).with_name("eval.py"))
ev = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(ev)  # type: ignore[union-attr]


def test_eval_passes_on_regex_mode():
    r = ev.evaluate()
    assert r["passed"], {k: v for k, v in r.items() if k != "per_run"}
    assert r["false_alarms_B"] <= ev.MAX_FALSE_ALARMS
    assert r["E"]["unwritten_facts"] == 0


def test_eval_passes_on_recorded_model_replies():
    r = ev.evaluate(mode="replay")
    assert r["passed"], {k: v for k, v in r.items() if k != "per_run"}
    assert all(room["mode"] == "llm" for room in r["per_run"][0]["rooms"].values()), "replay must cover every room"


def test_eval_can_fail_when_a_rule_is_switched_off():
    r = ev.evaluate(disabled=frozenset({"ARR_VS_MRR"}))
    assert not r["passed"]
    assert r["tuned"]["worst"]["recall_per_rule"]["ARR_VS_MRR"] == 0


@pytest.mark.parametrize("room", ev.NARRATIVE + ev.OUTSIDE)
def test_narrative_and_outside_rooms_are_reported_but_never_gate_the_build(room):
    r = ev.evaluate(rooms=["A", "B", "C", room])
    f = r[f"held_out_{room}" if room in ev.NARRATIVE else f"outside_{room}"]
    assert {"worst_recall", "mean_recall", "worst_critical_recall", "worst_precision"} <= set(f)
    assert 0 <= f["worst_recall"] <= 1 and r["per_run"][0]["rooms"][room]["expected"]
    assert r["passed"] == ev.evaluate(rooms=["A", "B", "C"])["passed"]


@pytest.mark.parametrize("room", ["G", "H"])
def test_answer_key_is_the_rooms_ideal_reading_through_the_verifier_and_rules(room):
    docs = load_dir(ev.ROOMS[room])
    reading = json.loads((ev.ROOMS[room] / "ideal_reading.json").read_text(encoding="utf-8"))
    deck, updates, _ = lines(docs)
    ex = Extraction(facts=[])
    _Collector(deck + updates, ex).take([Candidate(**c) for c in reading["deck"] + reading["updates"]], "ideal")
    assert ex.rejected == 0, ex.rejections
    csv = ingest.parse_financial_model(docs.financial_model) + ingest.parse_cap_table(docs.cap_table)
    assert {(c.rule, c.fact, c.as_of) for c in reconcile(csv + ex.facts)} == ev.expected(room)
