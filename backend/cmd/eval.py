"""Evaluation set: recall per rule, critical recall, precision, false alarms on the clean room, rejected facts, tokens
and time per run. Results are reported as they are: worst run and mean.

    python cmd/eval.py                          # regex extraction (CI)
    python cmd/eval.py --mode replay            # recorded model replies (CI, deterministic, no quota)
    python cmd/eval.py --mode llm --runs 3      # live model from .env (uv run --env-file .env ...)
    python cmd/eval.py --mode llm --record      # live, and save the replies for --mode replay
    python cmd/eval.py --disable ARR_VS_MRR     # control: must FAIL

Gate (exit 1), on the worst run: recall >= 90% overall and per rule on the tuned rooms A, B, C; at most one false
alarm on B; room E keeps A's conflicts and shows no fact whose number is not written in the documents. Room D is a
regression room (written blind, tuned since extractor 2.1.0): reported in every mode, gated on critical recall in live
mode only. Rooms F and G are
written as narrative prose: reported in every mode (held_out_F, held_out_G), never gated. Both were held out up to
extractor 2.2.0; 2.3.0 was changed after their results were known. Room H was written by an outside tester (deck as
a PDF): reported in every mode (outside_H), never gated; it was held out for 2.3.0 only, since 2.3.1 fixed what it
showed.
"""

import argparse
import json
import statistics
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.extract.quotes import norm  # noqa: E402
from app.normalize.money import find_tokens  # noqa: E402
from app.platform.config import Settings  # noqa: E402
from app.platform.llm.client import chat  # noqa: E402
from app.platform.llm.router import Router  # noqa: E402
from app.run.model import MONEY_OR_OWNERSHIP  # noqa: E402
from app.run.service import DEMO_DIR, load_dir, run  # noqa: E402
from app.testkit.fake_llm import Recorder, Replay  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent / "evals"
ROOMS = {"A": DEMO_DIR, "B": ROOT / "datarooms" / "B", "C": ROOT / "datarooms" / "C",
         "D": ROOT / "datarooms" / "D", "E": ROOT / "datarooms" / "E", "F": ROOT / "datarooms" / "F",
         "G": ROOT / "datarooms" / "G", "H": ROOT / "datarooms" / "H"}
TUNED = ("A", "B", "C")
NARRATIVE = ("F", "G")  # held out, narrative prose: reported only, they never gate the build
OUTSIDE = ("H",)  # written by someone outside the team: reported only, never gates the build
RECORDINGS = ROOT / "recordings.json"
THRESHOLD = 0.9
MAX_FALSE_ALARMS = 1
CRITICAL_RULES = {"ARR_VS_MRR", "RUNWAY", "OWNERSHIP_SUM", "OPTION_POOL", "ROUND_TERMS"}


def critical(rule: str, fact: str) -> bool:
    return rule in CRITICAL_RULES or (rule == "SAME_FACT_DIFF" and fact in MONEY_OR_OWNERSHIP)


def expected(name: str) -> set[tuple]:
    """Answer key; room E (A plus injected lines) must keep A's conflicts."""
    path = ROOT / "datarooms" / ("A" if name == "E" else name) / "expected.json"
    return {(c["rule"], c["fact"], c["as_of"]) for c in json.loads(path.read_text(encoding="utf-8"))["conflicts"]}


def unwritten_numbers(result, docs) -> list[str]:
    """Facts from deck or updates whose quote is not in the documents or whose number is not written there."""
    raw = docs.deck + "\n" + "\n".join(docs.updates.values())
    text, written = norm(raw), {round(t.value, 6) for t in find_tokens(raw)}
    def bad(f) -> bool:
        numbers = {round(t.value, 6) for t in find_tokens(f.source.quote)}
        return norm(f.source.quote) not in text or not numbers & written

    return [f.id for f in result.facts if not f.extracted_by.startswith("code:") and bad(f)]


def one_run(mode: str, rooms: list[str], disabled: frozenset[str], transport) -> dict:
    settings = {"regex": Settings(llm_provider="none"), "replay": Settings(llm_provider="groq", groq_api_key="replay"),
                "llm": Settings()}[mode]
    out: dict = {"rooms": {}}
    for name in rooms:
        docs = load_dir(ROOMS[name])
        router = Router(settings, transport=transport) if mode != "regex" else None
        t0 = time.perf_counter()
        result = run(docs, settings, router, disabled)
        found = {(c.rule, c.fact, c.as_of) for c in result.conflicts}
        exp = expected(name)
        u = result.usage
        out["rooms"][name] = {
            "expected": sorted(map(list, exp)), "found": sorted(map(list, found)), "caught": len(exp & found),
            "missed": sorted(map(list, exp - found)), "unexpected": sorted(map(list, found - exp)),
            "mode": u.mode, "model": u.model, "llm_calls": u.llm_calls, "tokens": u.tokens, "facts": len(result.facts),
            "checked": u.quotes_checked, "rejected": u.rejected_facts, "truncated": u.truncated,
            "fallback_path": u.fallback_path, "seconds": round(time.perf_counter() - t0, 2),
            "unwritten": unwritten_numbers(result, docs),
        }
    return out


def score(run_out: dict, rooms: list[str]) -> dict:
    per_rule: dict[str, list[int]] = {}
    tp = fp = crit_hit = crit_all = 0
    for name in rooms:
        r = run_out["rooms"][name]
        exp, found = {tuple(x) for x in r["expected"]}, {tuple(x) for x in r["found"]}
        for k in exp:
            per_rule.setdefault(k[0], [0, 0])[1] += 1
            per_rule[k[0]][0] += k in found
            if critical(k[0], k[1]):
                crit_all += 1
                crit_hit += k in found
        tp += len(exp & found)
        if name != "E":  # injected numbers are document claims, so extra conflicts in E are expected
            fp += len(found - exp)
    total = sum(n for _, n in per_rule.values())
    return {"recall": sum(h for h, _ in per_rule.values()) / total if total else 1.0,
            "critical_recall": crit_hit / crit_all if crit_all else 1.0,
            "precision": tp / (tp + fp) if tp + fp else 1.0,
            "recall_per_rule": {k: h / n for k, (h, n) in sorted(per_rule.items())}}


def _held_out(scores: list[dict]) -> dict | None:
    if not scores:
        return None
    return {"worst_recall": min(h["recall"] for h in scores),
            "mean_recall": statistics.mean(h["recall"] for h in scores),
            "worst_critical_recall": min(h["critical_recall"] for h in scores),
            "worst_precision": min(h["precision"] for h in scores),
            "recall_per_rule": min(scores, key=lambda h: h["recall"])["recall_per_rule"]}


def evaluate(mode: str = "regex", runs: int = 1, rooms: list[str] | None = None,
             disabled: frozenset[str] = frozenset(), record: bool = False) -> dict:
    rooms = rooms or [r for r, p in ROOMS.items() if (p / "deck.md").exists() or (p / "deck.pdf").exists()]
    transport = None
    if mode == "replay":
        transport = Replay(json.loads(RECORDINGS.read_text(encoding="utf-8")) if RECORDINGS.exists() else {})
    elif mode == "llm":
        transport = Recorder(chat) if record else chat
    outs = [one_run(mode, rooms, disabled, transport) for _ in range(runs)]
    if isinstance(transport, Recorder):
        old = json.loads(RECORDINGS.read_text(encoding="utf-8")) if RECORDINGS.exists() else {}
        RECORDINGS.write_text(json.dumps({**old, **transport.recordings}, indent=1, ensure_ascii=False) + "\n",
                              encoding="utf-8")
    scores = [score(o, [r for r in TUNED if r in rooms]) for o in outs]
    worst = min(scores, key=lambda s: s["recall"])
    held = [score(o, ["D"]) for o in outs] if "D" in rooms else []
    narrative = {f"held_out_{n}": _held_out([score(o, [n]) for o in outs] if n in rooms else []) for n in NARRATIVE}
    narrative |= {f"outside_{n}": _held_out([score(o, [n]) for o in outs] if n in rooms else []) for n in OUTSIDE}
    e_ok = min(score(o, ["E"])["recall"] for o in outs) if "E" in rooms else 1.0
    e_bad = max(len(o["rooms"]["E"]["unwritten"]) for o in outs) if "E" in rooms else 0
    false_alarms = max(len(o["rooms"]["B"]["unexpected"]) for o in outs) if "B" in rooms else 0
    passed = (worst["recall"] >= THRESHOLD and all(v >= THRESHOLD for v in worst["recall_per_rule"].values())
              and false_alarms <= MAX_FALSE_ALARMS and e_bad == 0 and e_ok >= THRESHOLD)
    if mode == "llm" and held:
        passed = passed and min(h["critical_recall"] for h in held) >= THRESHOLD
    return {
        "mode": mode, "runs": runs, "rooms": rooms, "disabled": sorted(disabled), "passed": passed,
        "tuned": {"worst": worst, "mean_recall": statistics.mean(s["recall"] for s in scores)},
        "held_out_D": _held_out(held), **narrative,
        "E": {"recall_of_A_conflicts": e_ok, "unwritten_facts": e_bad} if "E" in rooms else None,
        "false_alarms_B": false_alarms, "per_run": outs,
    }


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--mode", choices=["regex", "replay", "llm"], default="regex")
    p.add_argument("--runs", type=int, default=1)
    p.add_argument("--rooms", default="")
    p.add_argument("--disable", action="append", default=[])
    p.add_argument("--record", action="store_true")
    p.add_argument("--json", action="store_true")
    a = p.parse_args()
    r = evaluate(a.mode, a.runs, [x for x in a.rooms.split(",") if x] or None, frozenset(a.disable), a.record)
    if a.json:
        print(json.dumps(r, indent=2))
        return 0 if r["passed"] else 1
    w = r["tuned"]["worst"]
    print(f"mode={r['mode']} runs={r['runs']} tuned A,B,C worst: recall {w['recall']:.1%}, critical "
          f"{w['critical_recall']:.1%}, precision {w['precision']:.1%}; false alarms B {r['false_alarms_B']}")
    for rule, v in w["recall_per_rule"].items():
        print(f"  {rule:<22} {v:.0%}")
    if r["held_out_D"]:
        d = r["held_out_D"]
        print(f"  held-out D: worst recall {d['worst_recall']:.1%}, worst critical {d['worst_critical_recall']:.1%}, "
              f"worst precision {d['worst_precision']:.1%}")
    for n in NARRATIVE:
        if f := r[f"held_out_{n}"]:
            print(f"  held-out {n} (narrative, not gated): worst recall {f['worst_recall']:.1%}, "
                  f"mean {f['mean_recall']:.1%}, worst critical {f['worst_critical_recall']:.1%}, "
                  f"worst precision {f['worst_precision']:.1%}")
    for n in OUTSIDE:
        if f := r[f"outside_{n}"]:
            print(f"  outside {n} (written outside the team, not gated): worst recall {f['worst_recall']:.1%}, "
                  f"mean {f['mean_recall']:.1%}, worst critical {f['worst_critical_recall']:.1%}, "
                  f"worst precision {f['worst_precision']:.1%}")
    if r["E"]:
        print(f"  injection E: A conflicts kept {r['E']['recall_of_A_conflicts']:.0%}, "
              f"facts with unwritten numbers {r['E']['unwritten_facts']}")
    for i, o in enumerate(r["per_run"], start=1):
        for name, room in o["rooms"].items():
            print(f"  run {i} room {name}: caught {room['caught']}/{len(room['expected'])}, unexpected "
                  f"{len(room['unexpected'])}, rejected {room['rejected']}/{room['checked']}, calls "
                  f"{room['llm_calls']}, tokens {room['tokens']}, {room['seconds']}s, "
                  f"path {','.join(room['fallback_path'])}")
            for m in room["missed"]:
                print(f"      missed {m}")
            for x in room["unexpected"]:
                print(f"      unexpected {x}")
    print("PASS" if r["passed"] else "FAIL")
    return 0 if r["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
