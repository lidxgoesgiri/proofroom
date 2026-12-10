# AI Disclosure Statement

## Models used at runtime

| Model | Provider | Role in the agent | Plan | Calls / tokens per run |
| --- | --- | --- | --- | --- |
| `openai/gpt-oss-20b` | Groq | Copies numeric facts from deck and investor update text into JSON (fact, quote, value as written, month) | Free plan | 1 call, plus 1 retry only when a quote fails verification; capped at 2 calls and 8,000 tokens |
| `qwen/qwen3.8-27b` | Groq | Backup model, used automatically after a 429 or error | Free plan (separate quota) | Same cap |
| `mistral-small-latest` | Mistral | Same extraction role when `LLM_PROVIDER=mistral` | Free plan (to confirm on console.mistral.ai) | Same cap |
| `ministral-8b-latest` | Mistral | Backup model for the Mistral chain | Free plan (to confirm) | Same cap |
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
