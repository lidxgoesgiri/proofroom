# AI Disclosure Statement

## Models used at runtime

| Model | Provider | Role in the agent | Plan | Calls / tokens per run |
| --- | --- | --- | --- | --- |
| `openai/gpt-oss-20b` | Groq | Copies numeric facts from the numeric lines of the deck and the three latest investor updates into strict JSON (fact key, value as written, month, line id, quote) | Free plan | 2 calls (deck, updates), each at most 2,500 input and 2,000 output tokens, at most 7,500 per run |
| `qwen/qwen3.8-27b` | Groq | Backup model, used automatically after a 429 or error | Free plan (separate quota) | Same cap |
| `nvidia/nemotron-3.5-super-vl:free` | OpenRouter | Same extraction role when `LLM_PROVIDER=openrouter` (reasoning disabled); used for the measured evaluation and the recorded demo | Free model variant; no credits purchased (50 requests/day) | Measured 15 Dec, extractor 2.3.0: 2 calls, 2,859–6,111 tokens, median run 21 s ([eval](../eval.md)) |
| `google/gemma-4-31b-it:free` | OpenRouter | Backup model for the OpenRouter chain | Free model variant, open-weight; no credits purchased | Same cap |
| `gpt-oss-20b` | Ollama (local) | Local mode for confidential data rooms | Open-weight | Same cap; not measured with this model (a 1B local model on a laptop CPU timed out, see [eval](../eval.md)) |
| none (regex) | Backend code | Fallback extraction when no LLM is reachable, and a backstop that reads the sent lines the model gave no verified figure for | — | 0 |

When the server has keys for both Groq and OpenRouter, the provider that is not primary is the next step after the
primary's two models, before regex. A founder can send their own Groq (`X-Groq-Key`) or OpenRouter (`X-OpenRouter-Key`)
key for one run; it is tried first, never stored or logged, and only free OpenRouter models are called with it.

Every run reports `usage.mode`, `usage.model`, `usage.llm_calls`, `usage.input_tokens`, `usage.output_tokens` and
`usage.fallback_path`, and the readiness report prints them. The demo shows a recorded run (`usage.mode = "recorded"`,
with its date and model) and makes no call; *Run live* calls the model.

## What the model does not do

- It never sees the cap table or financial model.
- It never computes, converts or compares numbers; code does that.
- It never recommends which value is correct.

## Tools used to build the project

_To be completed by the team before submission: list every AI tool used while writing code or designing the
workflow, as the challenge rules require._
