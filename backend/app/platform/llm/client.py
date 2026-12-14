"""Minimal OpenAI-compatible chat client. Groq, OpenRouter and Ollama all speak this protocol."""

import json
import time
from dataclasses import dataclass, field

import httpx

TIMEOUT_S = 20.0


class LLMUnavailable(Exception):
    """Quota (429), bad request, server error or timeout: the router decides whether to retry or move on."""

    def __init__(self, reason: str, status: int | None = None, retry_after: float | None = None):
        super().__init__(reason)
        self.status = status
        self.retry_after = retry_after


@dataclass(frozen=True)
class Completion:
    content: str
    model: str
    tokens: int
    input_tokens: int = 0
    output_tokens: int = 0
    headers: dict[str, str] = field(default_factory=dict)  # x-ratelimit-* only


def _seconds(value: str | None) -> float | None:
    try:
        return float(value) if value is not None else None
    except ValueError:
        return None


def chat(base_url: str, api_key: str, model: str, messages: list[dict], max_tokens: int,
         response_format: dict | None = None, timeout: float = TIMEOUT_S) -> Completion:
    body: dict = {"model": model, "messages": messages, "temperature": 0, "max_tokens": max_tokens,
                  "response_format": response_format or {"type": "json_object"}}
    if "api.groq.com" in base_url:
        body["include_reasoning"] = False
        if "gpt-oss" in model:
            body["reasoning_effort"] = "low"  # reasoning tokens count against max_tokens
    if "openrouter.ai" in base_url:
        body["reasoning"] = {"enabled": False}  # free reasoning models otherwise spend max_tokens thinking
    headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
    end = time.monotonic() + timeout
    try:
        with httpx.stream("POST", f"{base_url.rstrip('/')}/chat/completions", json=body, headers=headers,
                          timeout=timeout) as r:
            raw = b""
            for chunk in r.iter_bytes():
                raw += chunk
                # httpx times each read, not the call, and OpenRouter sends whitespace while the model works
                if time.monotonic() > end:
                    raise LLMUnavailable("timeout")
    except httpx.TimeoutException as e:
        raise LLMUnavailable("timeout") from e
    except httpx.HTTPError as e:
        raise LLMUnavailable(type(e).__name__) from e
    except UnicodeEncodeError as e:  # headers are ASCII: a pasted key with an accent or a smart quote fails here
        raise LLMUnavailable("non-ascii key" if e.encoding == "ascii" else "unencodable text") from e
    if r.status_code != 200:
        raise LLMUnavailable(str(r.status_code), r.status_code, _seconds(r.headers.get("retry-after")))
    try:
        data = json.loads(raw)
    except ValueError as e:
        raise LLMUnavailable("invalid json") from e
    try:
        content = data["choices"][0]["message"]["content"] or ""
    except (KeyError, IndexError, TypeError) as e:
        raise LLMUnavailable("malformed response") from e
    usage = data.get("usage") or {}
    return Completion(content=content, model=model, tokens=int(usage.get("total_tokens", 0)),
                      input_tokens=int(usage.get("prompt_tokens", 0)),
                      output_tokens=int(usage.get("completion_tokens", 0)),
                      headers={k: v for k, v in r.headers.items() if k.lower().startswith("x-ratelimit-")})
