# AI Disclosure Statement

## Models used at runtime

| Model | Provider | Role in the agent | Plan | Calls / tokens per run |
| --- | --- | --- | --- | --- |
| `openai/gpt-oss-20b` | Groq | Copies numeric facts from the numeric lines of the deck and the three latest investor updates into strict JSON (fact key, value as written, month, line id, quote) | Free plan | 2 calls (deck, updates), each at most 2,500 input and 2,000 output tokens, at most 7,500 per run |
| `qwen/qwen3.8-27b` | Groq | Backup model, used automatically after a 429 or error | Free plan (separate quota) | Same cap |
| `nvidia/nemotron-3.5-super-vl:free` | OpenRouter | Same extraction role when `LLM_PROVIDER=openrouter` (reasoning disabled); used for the measured evaluation and the recorded demo | Free model variant; no credits purchased (50 requests/day) | Measured 15 Dec, extractor 2.3.0: 2 calls, 2,859–6,111 tokens, median run 21 s; room H, extractor 2.3.1, 16 Dec: 2 calls, 6,213 tokens, 32 s ([eval](../eval.md)) |
| `google/gemma-4-31b-it:free` | OpenRouter | Backup model for the OpenRouter chain | Free model variant, open-weight; no credits purchased | Same cap |
| `gpt-oss:20b` | Ollama (local) | Local mode for confidential data rooms | Open-weight | Same cap; not measured with this model. The evaluation ran local mode with Ollama `deepseek-coder` 1B on a laptop CPU instead: 11 of 12 calls hit the 20-second timeout and fell back to regex ([eval](../eval.md)) |
| none (regex) | Backend code | Fallback extraction when no LLM is reachable, and a backstop that reads the sent lines the model gave no verified figure for | — | 0 |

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
they never run in Proofroom and never see a founder's documents. At runtime only the free models above read them, and
only the numeric lines of the deck and investor updates.

| Tool | Provider and model | Role in building Proofroom | Plan | Human oversight |
| --- | --- | --- | --- | --- |
| Claude Code (CLI and desktop app) | Anthropic, Claude Opus 5.5 (`claude-opus-5-5`) | Coding assistant: wrote and refactored backend, frontend and test code; ran the test suites, evaluations, Lighthouse audits and production checks; drafted documentation, including this statement; opened pull requests, and merged them when a team member asked | Paid Anthropic plan | A team member approved every merge into `main` |
| Google Antigravity | Google Gemini (`gemini-4-neon-xhigh`, `gemini-4-hydrogen-tiered-high` and a Flash model, as recorded in the local logs) | Planning and review: implementation plans, QA and UX audits of the running app through its browser agent, the QA bug-fix plan and the pre-submission checklist | Google AI Pro (paid subscription) | Its plans and findings reached the code only through pull requests a team member approved |

No other AI tool was used to build the Proofroom application; the tools used for the demo video are listed below. AI
tools proposed, wrote and checked changes; the two student team members chose the product and its architecture,
approved every merge, and own manual verification, the time-saved pilot and the final approval of all code and
documentation.

## Demo video

The demo video was made outside the app. None of these tools runs in Proofroom or sees a founder's documents: they
only processed the video's own narration and a screen recording of the fictional Brindille SAS demo.

| Tool | Model or method | Role in the video | Where it ran |
| --- | --- | --- | --- |
| Kokoro TTS | Kokoro-82M v1.0 (open-weight), voice `af_heart` | English narration | Locally |
| Whisper | `whisper-small.en` (open-weight) | Checked the narration against the script and timed each caption word | Locally |
| Background music | A procedural synthesizer script, no AI model | Music bed under the narration | Locally |

The narration script and the edit were prepared with the coding assistant listed above.
