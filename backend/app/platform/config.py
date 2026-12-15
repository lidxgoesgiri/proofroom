import os
from dataclasses import dataclass, field

VERSION = "0.2.0"
RULES_VERSION = "1.0.0"  # semver; bump when a rule or tolerance changes (old runs then get 409)
EXTRACTOR_VERSION = "2.3.1"  # 2.3.1: PDF slide headings and glyph codes, period totals, comparison months
RUN_TTL_HOURS = 24
MAX_UPLOAD_BYTES = 4 * 1024 * 1024  # stays under Vercel's 4.5 MB body limit
RUN_DEADLINE_S = 45.0  # model calls of one run stop here, so a hanging provider cannot outlast the function

GROQ_MODELS = ["openai/gpt-oss-20b", "qwen/qwen3.8-27b"]
# Free variants (":free"): no credits needed; 20 requests/minute, 50/day per account.
# Nemotron first: the free Gemma pool is often rate-limited upstream (429), which wastes a daily request.
OPENROUTER_MODELS = ["nvidia/nemotron-3.5-super-vl:free", "google/gemma-4-31b-it:free"]


def _origins() -> list[str]:
    raw = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000")
    return [o.strip() for o in raw.split(",") if o.strip()]


@dataclass(frozen=True)
class Settings:
    groq_api_key: str = field(default_factory=lambda: os.getenv("GROQ_API_KEY", ""))
    openrouter_api_key: str = field(default_factory=lambda: os.getenv("OPENROUTER_API_KEY", ""))
    hmac_secret: str = field(default_factory=lambda: os.getenv("HMAC_SECRET", "dev-only-secret"))
    allowed_origins: list[str] = field(default_factory=_origins)
    llm_provider: str = field(default_factory=lambda: os.getenv("LLM_PROVIDER", "groq"))
    ollama_url: str = field(default_factory=lambda: os.getenv("OLLAMA_URL", "http://localhost:11434"))
    ollama_model: str = field(default_factory=lambda: os.getenv("OLLAMA_MODEL", "gpt-oss:20b"))


def get_settings() -> Settings:
    return Settings()
