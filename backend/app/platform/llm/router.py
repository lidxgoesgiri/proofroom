"""Fallback chain per provider: primary model, then backup model.
Groq (default), OpenRouter free models, or Ollama in local mode. Regex is the last resort (LLMUnavailable)."""

from app.platform.config import GROQ_MODELS, OPENROUTER_MODELS, Settings
from app.platform.llm.client import Completion, LLMUnavailable, chat

GROQ_URL = "https://api.groq.com/openai/v1"
OPENROUTER_URL = "https://openrouter.ai/api/v1"


class Router:
    def __init__(self, settings: Settings, byok: str | None = None, transport=chat):
        self.settings = settings
        self.byok = byok  # X-Groq-Key: a Groq key for this request only
        self.transport = transport
        self.pinned: str | None = None  # model that answered first; the retry call reuses it
        self.errors: list[str] = []

    def _chain(self) -> tuple[str, str, list[str]] | None:
        s = self.settings
        if s.llm_provider == "ollama":
            return f"{s.ollama_url}/v1", "", [s.ollama_model]
        if self.byok:
            return GROQ_URL, self.byok, GROQ_MODELS
        if s.llm_provider == "openrouter" and s.openrouter_api_key:
            return OPENROUTER_URL, s.openrouter_api_key, OPENROUTER_MODELS
        if s.llm_provider == "groq" and s.groq_api_key:
            return GROQ_URL, s.groq_api_key, GROQ_MODELS
        return None

    @property
    def mode(self) -> str:
        if self.settings.llm_provider == "ollama":
            return "ollama"
        return "llm" if self._chain() else "regex"

    def complete(self, messages: list[dict], max_tokens: int) -> Completion:
        chain = self._chain()
        if chain is None:
            raise LLMUnavailable("no LLM configured")
        url, key, models = chain
        for model in [self.pinned] if self.pinned else models:
            try:
                out = self.transport(url, key, model, messages, max_tokens)
                self.pinned = model
                return out
            except LLMUnavailable as e:
                self.errors.append(str(e))
        raise LLMUnavailable("; ".join(self.errors))
