# AI Disclosure Statement

## Models used at runtime

| Model | Provider | Role in the agent | Plan | Calls / tokens per run |
| --- | --- | --- | --- | --- |
| `openai/gpt-oss-20b` | Groq | Copies numeric facts from deck and investor update text into JSON (fact, quote, value as written, month) | Free plan | 1 call, plus 1 retry only when a quote fails verification; capped at 2 calls and 8,000 tokens |
| `qwen/qwen3.8-27b` | Groq | Backup model, used automatically after a 429 or error | Free plan (separate quota) | Same cap |
| `nvidia/nemotron-3.5-super-vl:free` | OpenRouter | Same extraction role when `LLM_PROVIDER=openrouter` (reasoning disabled) | Free model variant; no credits purchased (50 requests/day) | Measured: 1 call, 2,165–4,806 tokens per run |
| `google/gemma-4-31b-it:free` | OpenRouter | Backup model for the OpenRouter chain | Free model variant, open-weight; no credits purchased | Same cap |
| `gpt-oss-20b` | Ollama (local) | Local mode for confidential data rooms | Open-weight | Same cap |
| none (regex) | Backend code | Fallback extraction when no LLM is reachable | — | 0 |

Every run reports `usage.mode`, `usage.model`, `usage.llm_calls` and `usage.tokens`, and the readiness report prints
them. The cached demo run uses 0 calls.

## What the model does not do

- It never sees the cap table or financial model.
- It never computes, converts or compares numbers; code does that.
- It never recommends which value is correct.

## Tools used to build the project

_To be completed by the team before submission: list every AI tool used while writing code or designing the
workflow, as the challenge rules require._
