"""Rebuild the demo extraction cache so the demo keeps working when the free LLM quota is gone.

    python cmd/make_demo.py          # uses the configured chain (Groq if GROQ_API_KEY is set, else regex)
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.platform.config import Settings  # noqa: E402
from app.run.service import CACHE_FILE, demo_documents, digest, run  # noqa: E402


def main() -> int:
    docs = demo_documents()
    result = run(docs, Settings(), use_cache=False)
    extracted = [f.model_dump(mode="json") for f in result.facts if not f.extracted_by.startswith("code:")]
    CACHE_FILE.write_text(json.dumps({"digest": digest(docs), "mode": result.usage.mode, "model": result.usage.model,
                                      "facts": extracted}, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {len(extracted)} facts ({result.usage.mode}) to {CACHE_FILE}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
