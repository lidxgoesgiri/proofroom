"""Record the demo run so the demo works when every free model is at its limit.

    uv run --env-file .env python cmd/make_demo.py

Runs the demo data room once with the configured model and stores the extracted facts and usage in
app/demo/data/recorded_run.json. GET /demo recomputes conflicts and signs the run at request time, labelled
"recorded" with the date and model. Re-run before submitting, and whenever the rules or the prompt change.
"""

import json
import sys
from datetime import UTC, datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.platform.config import EXTRACTOR_VERSION, RULES_VERSION, Settings  # noqa: E402
from app.run.service import RECORDING, demo_documents, run  # noqa: E402


def main() -> int:
    result = run(demo_documents(), Settings())
    usage = result.usage.model_dump(mode="json")
    usage["recorded_at"] = datetime.now(UTC).replace(microsecond=0).isoformat()
    extracted = [f.model_dump(mode="json") for f in result.facts if not f.extracted_by.startswith("code:")]
    RECORDING.write_text(json.dumps({"rules_version": RULES_VERSION, "extractor_version": EXTRACTOR_VERSION,
                                     "usage": usage, "not_checked": result.not_checked, "facts": extracted},
                                    indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"recorded {len(extracted)} facts, mode {result.usage.mode}, model {result.usage.model}, "
          f"path {result.usage.fallback_path}, tokens {result.usage.tokens}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
