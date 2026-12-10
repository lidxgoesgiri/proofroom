import json

from app.platform.llm.client import Completion, LLMUnavailable


class FakeTransport:
    """Stands in for Groq/Ollama. Each entry is a dict (returned as JSON), a string, or an exception to raise."""

    def __init__(self, *replies):
        self.replies = list(replies)
        self.calls: list[dict] = []

    def __call__(self, base_url, api_key, model, messages, max_tokens) -> Completion:
        self.calls.append({"model": model, "messages": messages, "max_tokens": max_tokens, "key": api_key})
        reply = self.replies.pop(0) if self.replies else LLMUnavailable("no more replies")
        if isinstance(reply, Exception):
            raise reply
        content = reply if isinstance(reply, str) else json.dumps(reply)
        return Completion(content=content, model=model, tokens=1200)
