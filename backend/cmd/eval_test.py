import importlib.util
from pathlib import Path

_spec = importlib.util.spec_from_file_location("proofroom_eval", Path(__file__).with_name("eval.py"))
ev = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(ev)  # type: ignore[union-attr]


def test_eval_passes_on_regex_mode():
    r = ev.evaluate()
    assert r["passed"], r
    assert r["false_alarms_clean_room"] <= ev.MAX_FALSE_ALARMS


def test_eval_can_fail_when_a_rule_is_switched_off():
    r = ev.evaluate(disabled=frozenset({"OWNERSHIP_SUM"}))
    assert not r["passed"]
    assert r["recall_per_rule"]["OWNERSHIP_SUM"] == 0
