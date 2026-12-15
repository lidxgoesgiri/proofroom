# AI Disclosure Statement

## Models used at runtime

| Model | Provider | Role in the agent | Plan | Calls / tokens per run |
| --- | --- | --- | --- | --- |
| `openai/gpt-oss-20b` | Groq | Copies numeric facts from the numeric lines of the deck and the three latest investor updates into strict JSON (fact key, value as written, month, line id, quote) | Free plan | 2 calls (deck, updates), each at most 2,500 input and 2,000 output tokens, at most 7,500 per run |
| `qwen/qwen3.8-27b` | Groq | Backup model, used automatically after a 429 or error | Free plan (separate quota) | Same cap |
| `nvidia/nemotron-3.5-super-vl:free` | OpenRouter | Same extraction role when `LLM_PROVIDER=openrouter` (reasoning disabled); used for the measured evaluation and the recorded demo | Free model variant; no credits purchased (50 requests/day) | Measured 14 Dec, extractor 2.2.0: 2 calls, 2,856–6,109 tokens, median run under 20 s ([eval](../eval.md)) |
| `google/gemma-4-31b-it:free` | OpenRouter | Backup model for the OpenRouter chain | Free model variant, open-weight; no credits purchased | Same cap |
| `gpt-oss:20b` | Ollama (local) | Local mode for confidential data rooms | Open-weight | Same cap; not measured with this model (a 1B local model on a laptop CPU timed out, see [eval](../eval.md)) |
| none (regex) | Backend code | Fallback extraction when no LLM is reachable | — | 0 |

When the server has keys for both Groq and OpenRouter, the provider that is not primary is the next step after the
primary's two models, before regex. A founder can send their own Groq (`X-Groq-Key`) or OpenRouter (`X-OpenRouter-Key`)
key for one run; it is tried first, never stored or logged, and only free OpenRouter models are called with it.
The deployed API runs with `LLM_PROVIDER=openrouter` and keys for both providers, so a live run tries Nemotron, then
Gemma, then Groq's two models, then regex; [`/api/v1/health`](https://proofroom-api.vercel.app/api/v1/health) lists
these four model steps and whether each is at its limit.

Every run reports `usage.mode`, `usage.model`, `usage.llm_calls`, `usage.input_tokens`, `usage.output_tokens` and
`usage.fallback_path`, and the readiness report prints them. The demo shows a recorded run (`usage.mode = "recorded"`,
with its date and model) and makes no call; *Run live* calls the model.

## What the model does not do

- It never sees the cap table or financial model.
- It never computes, converts or compares numbers; code does that.
- It never recommends which value is correct.

## Tools used to build the project

Building Proofroom was AI-assisted, which the challenge allows when declared. These tools are not part of the agent:
they never run in Proofroom and never see a founder's data room. Only the free runtime models above do.

| Tool | Provider and model | Role in building Proofroom | Plan | Human oversight |
| --- | --- | --- | --- | --- |
| Claude Code (CLI and desktop app) | Anthropic, Claude Opus 5.5 (`claude-opus-5-5`) | Coding assistant: wrote and refactored backend, frontend and test code; ran the test suites, evaluations, Lighthouse audits and production checks; drafted documentation, including this statement | Paid Anthropic plan (Claude Code has no free tier) | The team reviewed the changes and merged them through pull requests |
| Google Antigravity | Google Gemini (`gemini-4-neon-xhigh`, `gemini-4-hydrogen-tiered-high`, as recorded in the local logs) | Planning and review: implementation plans, QA and UX audits of the running app through its browser agent, the QA bug-fix plan and the pre-submission checklist | **Team to confirm:** free individual plan or a paid Google AI plan | The team decided which findings to fix |
| OpenAI Codex | OpenAI (`gpt-6-luna`, as recorded in the local session logs) | **Team to confirm** (7 sessions in this repository, on 13 and 15 Dec 2026) | **Team to confirm** | **Team to confirm** |

No AI tool decides anything about the product. The two student team members own the product design, the
architecture decisions, manual verification, the time-saved pilot and the final approval of all code and
documentation.
