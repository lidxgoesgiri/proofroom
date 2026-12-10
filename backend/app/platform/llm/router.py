"""Fallback chain: Groq gpt-oss-20b, then the backup Groq model; Ollama in local mode. Regex is the caller's
last resort when this raises LLMUnavailable."""

from collections.abc import Callable

from app.platform.config import GROQ_MODELS, Settings
from app.platform.llm.client import Completion, LLMUnavailable, chat

GROQ_URL = "https://api.groq.com/openai/v1"

Chat = Callable[[list[dict], int], Completion]


class Router:
    def __init__(self, settings: Settings, byok: str | None = None, transport=chat):
        self.settings = settings
        self.byok = byok
        self.transport = transport
        self.pinned: str | None = None  # model that answered first; the retry call reuses it
        self.errors: list[str] = []

    @property
    def mode(self) -> str:
        if self.settings.llm_provider == "ollama":
            return "ollama"
        return "llm" if (self.byok or self.settings.groq_api_key) else "regex"

    def complete(self, messages: list[dict], max_tokens: int) -> Completion:
        if self.mode == "regex":
            raise LLMUnavailable("no LLM configured")
        if self.mode == "ollama":
            return self.transport(f"{self.settings.ollama_url}/v1", "", self.settings.ollama_model,
                                  messages, max_tokens)
        key = self.byok or self.settings.groq_api_key
        models = [self.pinned] if self.pinned else GROQ_MODELS
        for model in models:
            try:
                out = self.transport(GROQ_URL, key, model, messages, max_tokens)
                self.pinned = model
                return out
            except LLMUnavailable as e:
                self.errors.append(str(e))
        raise LLMUnavailable("; ".join(self.errors))
