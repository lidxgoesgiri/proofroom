"""Fallback chain: the user's own key (X-Groq-Key, X-OpenRouter-Key), the server key of the primary provider, then the
other free provider when the server has keys for both. The caller falls back to regex when every step fails or the run
deadline passes. Groq is the default provider; OpenRouter free models and local Ollama are alternatives."""

import re
import time
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from app.platform.config import GROQ_MODELS, OPENROUTER_MODELS, RUN_DEADLINE_S, Settings
from app.platform.llm.client import TIMEOUT_S, Completion, LLMUnavailable, chat

GROQ_URL = "https://api.groq.com/openai/v1"
OPENROUTER_URL = "https://openrouter.ai/api/v1"
MAX_WAIT_S = 5.0  # a 429 with a longer retry-after moves straight to the next step
CALL_TOKENS = 4500  # one call at most: 2,500 in + 2,000 out
MIN_OUTPUT = 600  # a reply budget below this cannot hold a useful list of facts: regex reads the lines instead

# shortcut: per-instance memory of steps at their limit (step label -> epoch when usable again; BYOK and server
# keys have separate quotas, so the label, not the model, is the key); best effort on
# serverless. Move to a shared store if instances multiply.
_LIMITED: dict[str, float] = {}


@dataclass(frozen=True)
class Step:
    url: str
    key: str
    model: str
    label: str  # shown in usage.fallback_path; never the key


def _float(value: str | None) -> float | None:
    try:
        return float(value) if value is not None else None
    except ValueError:
        return None


def _duration(value: str | None) -> float | None:
    """Groq reset headers look like "7.66s", "2m59.56s" or "1h2m"."""
    if not value:
        return None
    parts = re.findall(r"([\d.]+)(ms|h|m|s)", value)
    if not parts:
        return _float(value)
    scale = {"h": 3600, "m": 60, "s": 1, "ms": 0.001}
    return sum(float(n) * scale[u] for n, u in parts)


def model_status(labels: list[str], now: float | None = None) -> list[dict]:
    now = time.time() if now is None else now

    def reset(m: str) -> str | None:
        until = _LIMITED.get(m, 0)
        return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(until)) if until > now else None

    return [{"model": m, "status": "limited" if reset(m) else "ok", "reset_at": reset(m)} for m in labels]


class Router:
    def __init__(self, settings: Settings, byok: str | None = None, byok_openrouter: str | None = None,
                 transport=chat, sleep=time.sleep, clock=time.monotonic):
        self.settings = settings
        self.byok = byok  # X-Groq-Key: a Groq key for this request only
        self.byok_openrouter = byok_openrouter  # X-OpenRouter-Key: an OpenRouter key for this request only
        self.transport = transport
        self.sleep = sleep
        self.clock = clock
        self.deadline = clock() + RUN_DEADLINE_S  # one router per run: every call of the run shares this
        self.path: list[str] = []
        self.calls = self.input_tokens = self.output_tokens = 0
        self.model: str | None = None  # last model that answered

    def steps(self) -> list[Step]:
        s = self.settings
        if s.llm_provider == "ollama":
            return [Step(f"{s.ollama_url}/v1", "", s.ollama_model, f"ollama/{s.ollama_model}")]
        def groq(key: str, prefix: str = "") -> list[Step]:
            return [Step(GROQ_URL, key, m, prefix + m.split("/")[-1]) for m in GROQ_MODELS] if key else []

        def openrouter(key: str, prefix: str = "") -> list[Step]:
            return [Step(OPENROUTER_URL, key, m, prefix + m.split("/")[-1]) for m in OPENROUTER_MODELS] if key else []

        out = groq(self.byok or "", "byok/") + openrouter(self.byok_openrouter or "", "byok-or/")
        servers = {"groq": groq(s.groq_api_key), "openrouter": openrouter(s.openrouter_api_key)}
        primary = servers.get(s.llm_provider, [])
        backup = [step for name, steps in servers.items() if name != s.llm_provider for step in steps]
        return out + primary + (backup if primary else [])

    @property
    def mode(self) -> str:
        if not self.steps():
            return "regex"
        return "ollama" if self.settings.llm_provider == "ollama" else "llm"

    @property
    def tokens(self) -> int:
        return self.input_tokens + self.output_tokens

    def _note_quota(self, step: Step, out: Completion) -> None:
        remaining = _float(out.headers.get("x-ratelimit-remaining-tokens"))
        reset = _duration(out.headers.get("x-ratelimit-reset-tokens"))
        if remaining is not None and remaining < CALL_TOKENS and reset and not step.label.startswith("byok"):
            _LIMITED[step.label] = time.time() + reset

    def complete(self, messages: list[dict], max_tokens: int, response_format: dict, parse: Callable[[str], Any],
                 input_est: int = 0, token_cap: int | None = None) -> Any:
        """Parsed reply from the first step that answers with valid JSON. Invalid JSON or a 400 is retried once on
        the same model; a 429 waits only when retry-after is 5 s or less. Each call gets at most the time left before
        the run deadline; after it, no step is tried."""
        for step in self.steps():
            if _LIMITED.get(step.label, 0) > time.time():
                self.path.append(f"{step.label}:limited")
                continue
            for attempt in (1, 2):
                # the reply gets what the run cap leaves, so a second call or a retry never pushes past it
                budget = max_tokens if token_cap is None else min(max_tokens, token_cap - self.tokens - input_est)
                if budget < min(MIN_OUTPUT, max_tokens):
                    self.path.append("budget")
                    raise LLMUnavailable("token budget reached")
                left = self.deadline - self.clock()
                if left <= 0:
                    self.path.append("deadline")
                    raise LLMUnavailable("run deadline reached")
                try:
                    out = self.transport(step.url, step.key, step.model, messages, budget, response_format,
                                         timeout=min(TIMEOUT_S, left))
                except LLMUnavailable as e:
                    if e.status == 429:
                        wait = e.retry_after
                        if wait is not None and wait <= MAX_WAIT_S and attempt == 1:
                            self.path.append(f"{step.label}:429-wait")
                            self.sleep(wait)
                            continue
                        if not step.label.startswith("byok"):  # one user's key never blocks another user's
                            _LIMITED[step.label] = time.time() + (wait or 60)
                        self.path.append(f"{step.label}:429")
                    elif e.status == 400 and attempt == 1:
                        self.path.append(f"{step.label}:400-retry")
                        continue
                    else:
                        self.path.append(f"{step.label}:{e}")
                    break
                self.calls += 1
                self.input_tokens += out.input_tokens or out.tokens
                self.output_tokens += out.output_tokens
                self._note_quota(step, out)
                try:
                    parsed = parse(out.content)
                except ValueError:
                    self.path.append(f"{step.label}:invalid-json")
                    if attempt == 1:
                        continue
                    break
                self.path.append(f"{step.label}:ok")
                self.model = step.model
                return parsed
        raise LLMUnavailable("every model step failed")
