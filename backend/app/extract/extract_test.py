from app.extract import service
from app.platform.config import OPENROUTER_MODELS, Settings
from app.platform.llm.client import LLMUnavailable
from app.platform.llm.router import Router
from app.run.ingest import Section
from app.testkit.fake_llm import FakeTransport

SECTIONS = [
    Section("deck.md", "Slide 3", "Traction (October 2026)\n- €42k MRR · €380k ARR\n- 98 paying customers"),
    Section("updates/2026-10.md", "Line 4", "- MRR: 42 000 €"),
]
GOOD = {"fact": "arr", "doc": "deck.md", "location": "Slide 3", "quote": "€380k ARR", "value_text": "€380k",
        "as_of": "2026-10"}
FAKE = {"fact": "mrr", "doc": "deck.md", "location": "Slide 3", "quote": "MRR of €45k", "value_text": "€45k",
        "as_of": "2026-10"}


def _router(transport) -> Router:
    return Router(Settings(groq_api_key="test", llm_provider="groq"), transport=transport)


def test_llm_facts_need_verbatim_quotes_and_code_converts_values():
    fake = FakeTransport({"facts": [GOOD, FAKE]}, {"facts": []})
    ex = service.extract(SECTIONS, _router(fake))
    assert ex.mode == "llm" and ex.model == "openai/gpt-oss-20b"
    assert [(f.fact, f.value) for f in ex.facts] == [("arr", 380000)]
    assert ex.quotes_checked == 2 and ex.quotes_rejected == 1
    assert ex.llm_calls == 2, "one retry for the rejected quote"
    assert ex.facts[0].source.quote == "€380k ARR"


def test_retry_can_recover_a_rejected_quote():
    fixed = dict(FAKE, quote="€42k MRR", value_text="€42k")
    ex = service.extract(SECTIONS, _router(FakeTransport({"facts": [FAKE]}, {"facts": [fixed]})))
    assert [(f.fact, f.value) for f in ex.facts] == [("mrr", 42000)]
    assert ex.quotes_rejected == 0


def test_never_more_than_two_calls():
    fake = FakeTransport({"facts": [FAKE]}, {"facts": [FAKE]}, {"facts": [GOOD]})
    ex = service.extract(SECTIONS, _router(fake))
    assert len(fake.calls) == 2
    assert ex.mode == "regex", "no verified fact at all -> regex fallback"


def test_quota_error_moves_to_backup_model_then_regex():
    fake = FakeTransport(LLMUnavailable("HTTP 429"), {"facts": [GOOD]})
    ex = service.extract(SECTIONS, _router(fake))
    assert [c["model"] for c in fake.calls] == ["openai/gpt-oss-20b", "qwen/qwen3.8-27b"]
    assert ex.model == "qwen/qwen3.8-27b"

    down = FakeTransport(LLMUnavailable("HTTP 429"), LLMUnavailable("HTTP 429"))
    ex = service.extract(SECTIONS, _router(down))
    assert ex.mode == "regex" and {f.fact for f in ex.facts} >= {"mrr", "arr", "paying_customers"}


def test_malformed_json_falls_back_to_regex():
    ex = service.extract(SECTIONS, _router(FakeTransport("not json")))
    assert ex.mode == "regex"


def test_percent_written_as_fraction_is_normalized():
    s = [Section("deck.md", "Slide 7", "Option pool: 0.12 of fully diluted")]
    item = {"fact": "option_pool", "doc": "deck.md", "location": "Slide 7", "quote": "Option pool: 0.12",
            "value_text": "0.12", "as_of": None}
    ex = service.extract(s, _router(FakeTransport({"facts": [item]})))
    assert ex.facts[0].value == 12


def test_too_long_documents_skip_the_llm():
    big = [Section("deck.md", "Slide 1", "MRR €1k " * 6000)]
    fake = FakeTransport({"facts": []})
    ex = service.extract(big, _router(fake))
    assert ex.mode == "regex" and not fake.calls


def test_byok_key_is_used_for_the_request():
    fake = FakeTransport({"facts": [GOOD]})
    router = Router(Settings(groq_api_key="", llm_provider="groq"), byok="user-key", transport=fake)
    service.extract(SECTIONS, router)
    assert fake.calls[0]["key"] == "user-key"


def test_regex_skips_projections():
    s = [Section("deck.md", "Slide 9", "We aim to reach €100k MRR by the end of 2027.")]
    ex = service.extract(s, Router(Settings(llm_provider="none")))
    assert ex.facts == []


def test_openrouter_provider_uses_free_models_with_backup():
    fake = FakeTransport(LLMUnavailable("HTTP 429"), {"facts": [GOOD]})
    router = Router(Settings(llm_provider="openrouter", openrouter_api_key="or-key"), transport=fake)
    ex = service.extract(SECTIONS, router)
    assert [c["model"] for c in fake.calls] == OPENROUTER_MODELS
    assert all(m.endswith(":free") for m in OPENROUTER_MODELS), "runtime must stay on free models"
    assert {c["key"] for c in fake.calls} == {"or-key"}
    assert ex.mode == "llm" and ex.model == OPENROUTER_MODELS[1]


def test_provider_without_its_key_falls_back_to_regex():
    assert Router(Settings(llm_provider="openrouter", openrouter_api_key="", groq_api_key="g")).mode == "regex"
    assert Router(Settings(llm_provider="groq", groq_api_key="", openrouter_api_key="o")).mode == "regex"


def test_truncated_reply_keeps_complete_items():
    cut = '{"facts": [' + __import__("json").dumps(GOOD) + ', {"fact": "mrr", "doc": "deck.md", "quo'
    ex = service.extract(SECTIONS, _router(FakeTransport(cut)))
    assert ex.mode == "llm" and [(f.fact, f.value) for f in ex.facts] == [("arr", 380000)]


def test_retry_is_skipped_when_it_would_exceed_the_token_budget():
    class Big(FakeTransport):
        def __call__(self, *a):
            out = super().__call__(*a)
            return type(out)(out.content, out.model, 7900)

    fake = Big({"facts": [GOOD, FAKE]}, {"facts": []})
    ex = service.extract(SECTIONS, _router(fake))
    assert len(fake.calls) == 1 and ex.tokens <= 8000
