"""Evaluation set: recall per rule, precision, false alarms on the clean data room.

    python cmd/eval.py                 # regex extraction, what CI runs
    python cmd/eval.py --llm           # use the configured LLM chain (needs GROQ_API_KEY or Ollama)
    python cmd/eval.py --disable RUNWAY  # control: CI must fail when a rule is switched off

Exit code 1 when overall recall or any rule's recall is below 90%, or the clean room raises more than one alarm.
"""

import argparse
import json
import sys
import time
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.platform.config import Settings  # noqa: E402
from app.run.service import DEMO_DIR, load_dir, run  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent / "evals" / "datarooms"
THRESHOLD = 0.9
MAX_FALSE_ALARMS = 1


def _key(c) -> tuple:
    return (c["rule"], c["fact"], c["as_of"])


def evaluate(use_llm: bool = False, disabled: frozenset[str] = frozenset()) -> dict:
    settings = Settings() if use_llm else Settings(llm_provider="none")
    rooms = {"A": DEMO_DIR, "B": ROOT / "B", "C": ROOT / "C"}
    expected_all: Counter = Counter()
    hit_all: Counter = Counter()
    report = {"rooms": {}, "disabled": sorted(disabled), "mode": None}
    tp = fp = 0
    for name, path in rooms.items():
        expected = {_key(c) for c in json.loads((ROOT / name / "expected.json").read_text())["conflicts"]}
        t0 = time.perf_counter()
        result = run(load_dir(path), settings, use_cache=False, disabled=disabled)
        found = {(c.rule, c.fact, c.as_of) for c in result.conflicts}
        report["mode"] = result.usage.mode
        for rule, *_ in expected:
            expected_all[rule] += 1
        for k in expected & found:
            hit_all[k[0]] += 1
        tp += len(expected & found)
        fp += len(found - expected)
        report["rooms"][name] = {
            "expected": len(expected), "found": len(found), "caught": len(expected & found),
            "missed": sorted(map(list, expected - found)), "unexpected": sorted(map(list, found - expected)),
            "llm_calls": result.usage.llm_calls, "tokens": result.usage.tokens,
            "quotes_checked": result.usage.quotes_checked, "quotes_rejected": result.usage.quotes_rejected,
            "seconds": round(time.perf_counter() - t0, 3),
        }
    per_rule = {r: hit_all[r] / n for r, n in sorted(expected_all.items())}
    total = sum(expected_all.values())
    report["recall"] = sum(hit_all.values()) / total if total else 1.0
    report["precision"] = tp / (tp + fp) if tp + fp else 1.0
    report["recall_per_rule"] = per_rule
    report["false_alarms_clean_room"] = report["rooms"]["B"]["found"]
    report["passed"] = (report["recall"] >= THRESHOLD and all(v >= THRESHOLD for v in per_rule.values())
                        and report["false_alarms_clean_room"] <= MAX_FALSE_ALARMS)
    return report


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--llm", action="store_true")
    p.add_argument("--disable", action="append", default=[])
    p.add_argument("--json", action="store_true")
    args = p.parse_args()
    r = evaluate(args.llm, frozenset(args.disable))
    if args.json:
        print(json.dumps(r, indent=2))
    else:
        print(f"mode={r['mode']} recall={r['recall']:.1%} precision={r['precision']:.1%} "
              f"false_alarms(B)={r['false_alarms_clean_room']}")
        for rule, v in r["recall_per_rule"].items():
            print(f"  {rule:<22} {v:.0%}")
        for name, room in r["rooms"].items():
            print(f"  room {name}: caught {room['caught']}/{room['expected']}, unexpected {len(room['unexpected'])}, "
                  f"calls {room['llm_calls']}, tokens {room['tokens']}, {room['seconds']}s")
            for m in room["missed"]:
                print(f"    missed {m}")
            for u in room["unexpected"]:
                print(f"    unexpected {u}")
        print("PASS" if r["passed"] else "FAIL")
    return 0 if r["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
