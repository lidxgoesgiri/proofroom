import json

from app.platform.llm.client import TIMEOUT_S, Completion, LLMUnavailable


class FakeTransport:
    """Stands in for the LLM. Each reply is a dict (sent as JSON), a string (sent as is) or an exception to raise.
    A reply may also be a (reply, input_tokens, output_tokens) tuple."""

    def __init__(self, *replies):
        self.replies = list(replies)
        self.calls: list[dict] = []

    def __call__(self, base_url, api_key, model, messages, max_tokens, response_format=None,
                 timeout=None) -> Completion:
        self.calls.append({"url": base_url, "model": model, "messages": messages, "max_tokens": max_tokens,
                           "key": api_key, "response_format": response_format, "timeout": timeout})
        reply = self.replies.pop(0) if self.replies else LLMUnavailable("no more replies", 503)
        tin, tout = 900, 300
        if isinstance(reply, tuple):
            reply, tin, tout = reply
        if isinstance(reply, Exception):
            raise reply
        content = reply if isinstance(reply, str) else json.dumps(reply, ensure_ascii=False)
        return Completion(content=content, model=model, tokens=tin + tout, input_tokens=tin, output_tokens=tout)


class Replay:
    """Replays recorded model replies keyed by the user message, so CI runs the LLM path without quota."""

    def __init__(self, recordings: dict[str, str]):
        self.recordings = recordings
        self.calls = 0

    def __call__(self, base_url, api_key, model, messages, max_tokens, response_format=None,
                 timeout=None) -> Completion:
        key = messages[-1]["content"]
        if key not in self.recordings:
            raise LLMUnavailable("no recording for this prompt", 503)
        self.calls += 1
        rec = self.recordings[key]
        return Completion(content=rec["content"], model=rec["model"], tokens=rec["input_tokens"] + rec["output_tokens"],
                          input_tokens=rec["input_tokens"], output_tokens=rec["output_tokens"])


class Recorder:
    """Wraps the real transport and keeps every successful reply, for Replay."""

    def __init__(self, transport):
        self.transport = transport
        self.recordings: dict[str, dict] = {}

    def __call__(self, base_url, api_key, model, messages, max_tokens, response_format=None,
                 timeout=TIMEOUT_S) -> Completion:
        out = self.transport(base_url, api_key, model, messages, max_tokens, response_format, timeout=timeout)
        self.recordings[messages[-1]["content"]] = {"model": model, "content": out.content, "input_tokens":
                                                    out.input_tokens, "output_tokens": out.output_tokens}
        return out
