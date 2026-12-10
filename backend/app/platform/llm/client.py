"""Minimal OpenAI-compatible chat client. Groq, OpenRouter and Ollama all speak this protocol."""

from dataclasses import dataclass

import httpx


class LLMUnavailable(Exception):
    """Quota (429), server error, timeout or bad output: the caller moves to the next option."""


@dataclass(frozen=True)
class Completion:
    content: str
    model: str
    tokens: int


def chat(base_url: str, api_key: str, model: str, messages: list[dict], max_tokens: int,
         timeout: float = 40.0) -> Completion:
    body: dict = {
        "model": model,
        "messages": messages,
        "temperature": 0,
        "max_tokens": max_tokens,
        "response_format": {"type": "json_object"},
    }
    if "gpt-oss" in model:
        body["reasoning_effort"] = "low"  # keeps hidden reasoning tokens inside the per-run budget
    if "openrouter.ai" in base_url:
        body["reasoning"] = {"enabled": False}  # free reasoning models otherwise spend max_tokens thinking, empty reply
    headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
    try:
        r = httpx.post(f"{base_url.rstrip('/')}/chat/completions", json=body, headers=headers, timeout=timeout)
    except httpx.HTTPError as e:
        raise LLMUnavailable(f"{model}: {type(e).__name__}") from e
    if r.status_code != 200:
        raise LLMUnavailable(f"{model}: HTTP {r.status_code}")
    data = r.json()
    try:
        content = data["choices"][0]["message"]["content"] or ""
    except (KeyError, IndexError) as e:
        raise LLMUnavailable(f"{model}: malformed response") from e
    return Completion(content=content, model=model, tokens=int(data.get("usage", {}).get("total_tokens", 0)))
