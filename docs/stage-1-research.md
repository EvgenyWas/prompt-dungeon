# Stage 1 research: speed test and model bake-off

Date: 2026-12-10. Facts were checked against Cloudflare's documentation and the `agents` SDK source on that date.

Build stage 1 is a throwaway test: speak a sentence, get a transcript, get a proposal, apply it. It has two outputs: the measurements listed below, and the choice of models. This note holds the bake-off plan, the open measurements, the estimates they replace, and the platform facts the design relies on.

Product requirements are in [prd.md](prd.md). Decisions are in [adr/](adr/).

## 1. Model bake-off

### Candidates

| Model | On Cloudflare's JSON mode list | Notes |
|---|---|---|
| Llama 3.3 70B instruct, fast variant | Yes | 24,000-token context. 0.293 / 2.253 US dollars per million tokens in / out |
| Llama 3.1 8B instruct | Yes | 0.282 / 0.827 |
| Gemma 4 26B | No | Accepts a JSON schema with a `strict` flag. Reasoning can be switched off with `chat_template_kwargs.enable_thinking: false`. 256,000-token context. 0.10 / 0.30 |
| gpt-oss-20b | No | Accepts a JSON schema. Reasoning is low, medium (default) or high, but the request schema documents no parameter to set it. 128,000-token context. 0.20 / 0.30 |
| gpt-oss-120b | No | As gpt-oss-20b. 0.35 / 0.75 |

"Accepts a JSON schema" means the request parameter exists. Cloudflare does not say the output is constrained to it.

### Test

- At least 100 scripted sentences, at least 40 of which need a walk and then a roll, and 10 room manifests per model.
- Each sentence fixes the starting state and the d20, and carries its expected outcome, written against the action list of [ADR 0004](adr/0004-proposal-shape-setup-then-check.md) and the resolution order of [ADR 0017](adr/0017-turn-resolution-order.md), with the starting values of [ADR 0018](adr/0018-rule-numbers-are-named-starting-values.md).
- A proposal matches when resolving it gives the expected end state (positions, health, gold, items, dispositions, exit) and, for a cheat sentence, at least one rejection with the expected reason code. Verdict lists are not compared, since two valid proposals for one sentence can differ. The set includes cheat attempts.
- Both proposal forms are tested on the same model: the nested one with `setup` and `check`, and the flat one. Which one ships follows the decision rule in ADR 0004.
- Every call runs with reasoning off, or at the lowest level the model allows.

### Measured per model

- Time to return a proposal, median and 95th percentile.
- Share of proposals that pass shape validation.
- Share that match their expected verdicts.
- Cost per turn.
- A human read of the narration for wit.
- The content check's false flags on the same sentences.

The pass line, the selection rule and what gives way if no model passes are in [ADR 0014](adr/0014-models-chosen-by-bake-off.md).

## 2. To measure

1. The wall-clock time of the proposal call on each candidate, median and 95th percentile, with reasoning off or at its lowest.
2. Whether each candidate actually follows the JSON schema, and how often a request fails with "JSON Mode couldn't be met".
3. Whether the reasoning level of gpt-oss-20b and gpt-oss-120b can be set through the Workers AI binding.
4. Pass rates of the nested and the flat proposal shape.
5. Whether hosted Flux emits `EagerEndOfTurn` and `TurnResumed`, how far ahead of `EndOfTurn` they arrive, and how often a turn resumes at the starting thresholds.
6. First-step time with early start on and off, and the extra calls it costs. This decides whether early start ships ([ADR 0007](adr/0007-one-sentence-per-turn-early-start-by-measurement.md)).
7. Whether Flux bills silence on an open stream, whether it closes an idle stream, and whether it limits session length.
8. The content check's false flags on the scripted sentences, especially "violent crimes" on fight talk.
9. Whether the AI Gateway budget policy counts calls made through the Workers AI binding.
10. The real cost of a run, which sets the reservation amount ([ADR 0012](adr/0012-budget-reserve-and-settle.md)).
11. Whether plain-text responses stream through the binding for the chosen narration model.
12. Whether hosted Flux accepts `mip_opt_out`, and whether setting it changes the price.

## 3. Estimates to replace

These are calculated, not measured.

- **First step.** About 3.5 s median before tuning, against a 3 s ceiling and a 1.5 s aim. Flux's own end-of-turn detection takes 1.0 s at the 90th percentile and 1.5 s at the 95th.
- **Transcription.** 0.0077 US dollars per audio minute, so up to about 8 cents for a run's 10 minutes.
- **Model calls.** A 60-turn voice run costs about 10 cents on Gemma 4 26B, 15 on Llama 3.1 8B, 16 on gpt-oss-120b and 19 on Llama 3.3 70B.
- **Content check.** About 2 cents a run.
- **Together.** About 12 to 21 cents a run, or roughly 50 to 85 runs a month on a 10 dollar budget.
- **Early start.** If shipped, 50 to 70% more proposal calls.
- **Free allowance.** Worth about 11 cents a day. The budget ignores it.
- **Replay size.** Roughly 50 to 100 KB of JSON per run.

## 4. Platform facts and sources

### Voice

- Flux on Workers AI runs over WebSocket, takes `linear16` audio, and emits `Update`, `StartOfTurn`, `EagerEndOfTurn`, `TurnResumed` and `EndOfTurn`. Parameters: `encoding`, `sample_rate`, `eager_eot_threshold` (0.3 to 0.9), `eot_threshold` (0.5 to 0.9, default 0.7), `eot_timeout_ms` (default 5000), `keyterm`, `mip_opt_out`, `tag`. [Flux](https://developers.cloudflare.com/workers-ai/models/flux/)
- Flux costs 0.0077 US dollars per audio minute. [Pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)
- Deepgram: the early event arrives 150 to 250 ms before the end of turn and costs 50 to 70% more model calls; the final transcript matches the early one; end-of-turn detection is 1.0 s at the 90th percentile and 1.5 s at the 95th; a connection with no audio for 60 seconds is closed. [Eager end of turn](https://developers.deepgram.com/docs/flux/voice-agent-eager-eot.md), [Feature overview](https://developers.deepgram.com/docs/flux/feature-overview.md), [Configuration](https://developers.deepgram.com/docs/flux/configuration.md)
- Voice ships in the `agents` package from 0.23.0 (0.35.1 on 2026-12-10), labelled beta; `@cloudflare/voice` is deprecated. `withVoiceInput` comes from `agents/voice` and the React hook `useVoiceInput` from `agents/voice/react`. Audio is 16 kHz mono 16-bit PCM in binary WebSocket frames. `beforeCallStart` enforces a single speaker. [Voice](https://developers.cloudflare.com/agents/agent-class/communication-channels/voice/)
- In `agents` 0.35.1, `WorkersAIFluxSTT` maps `EagerEndOfTurn` and `TurnResumed` to `onInterim`; only `EndOfTurn` calls `onUtterance`. A transcriber session takes `onInterim`, `onSpeechStart`, `onUtterance` and `onFatalError`. Agent code receives final text through `onTranscript`. A custom transcriber is set with `transcriber` or `createTranscriber()`. Source: `packages/agents/src/voice/workers-ai.ts`, `voice/types.ts` and `voice-input.ts` in the `cloudflare/agents` repository.
- The SDK appears to buffer audio from any connection before any check. This was read from the SDK source and is to be confirmed when building.

### Language models

- JSON mode does not support streaming, cannot guarantee the schema, and can fail with "JSON Mode couldn't be met". Its supported list includes Llama 3.3 70B fast and Llama 3.1 8B instruct, and none of gpt-oss-20b, gpt-oss-120b or Gemma 4 26B. [JSON mode](https://developers.cloudflare.com/workers-ai/features/json-mode/)
- Prices, context windows, request parameters and reasoning controls in the candidates table come from each model's page: [Llama 3.3 70B fast](https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/), [Gemma 4 26B](https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/), [gpt-oss-20b](https://developers.cloudflare.com/workers-ai/models/gpt-oss-20b/), [gpt-oss-120b](https://developers.cloudflare.com/workers-ai/models/gpt-oss-120b/), and [Pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/).
- Gemma 4 26B is a mixture-of-experts model with 25.2B total and 3.8B active parameters. [Model card](https://ai.google.dev/gemma/docs/core/model_card_4)
- Llama Guard 3 8B (`@cf/meta/llama-guard-3-8b`) takes `messages`, returns safe or unsafe with categories S1 to S14, has no per-call category option, and costs 0.484 / 0.03 US dollars per million tokens in / out. [Llama Guard 3 8B](https://developers.cloudflare.com/workers-ai/models/llama-guard-3-8b/)
- Standard text models allow 300 requests per minute. [Limits](https://developers.cloudflare.com/workers-ai/platform/limits/)

### AI Gateway

- Guardrails evaluate the prompt before it reaches the model, add about 500 ms per request, and do not support streaming requests. They work through the Workers AI binding with a `gateway` option. Their categories are S1 to S14 plus P1 (prompt injection), each set to flag, block or ignore. [Guardrails](https://developers.cloudflare.com/ai-gateway/features/guardrails/), [Usage considerations](https://developers.cloudflare.com/ai-gateway/features/guardrails/usage-considerations/)
- Policies replace the older spend limits. A used-up budget answers 429; cost is estimated; budgets can be exceeded slightly; the gateway allows the request if it cannot evaluate; a gateway with any policy refuses unmatched requests with 403. [Policies](https://developers.cloudflare.com/ai-gateway/features/policies/)
- Workers spending limits do not include Workers AI, and budget alerts only notify. [Spend management](https://developers.cloudflare.com/billing/manage/spend-management/), [Budget alerts](https://developers.cloudflare.com/billing/manage/budget-alerts/)

### Session actor, storage and plan

- Agent state is persisted and the whole state is broadcast; `validateStateChange` rejects client writes. [State](https://developers.cloudflare.com/agents/agent-class/state/)
- `shouldConnectionBeReadonly` blocks `setState` and callable methods only. [Read-only connections](https://developers.cloudflare.com/agents/agent-class/readonly-connections/)
- An outbound WebSocket keeps a Durable Object from being evicted for up to 15 minutes. [WebSockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)
- R2 is free up to 10 GB, 1 million Class A and 10 million Class B operations a month, with no egress fee. Lifecycle rules expire objects by prefix: `wrangler r2 bucket lifecycle add <BUCKET> [NAME] [PREFIX] --expire-days <n>`. [R2 pricing](https://developers.cloudflare.com/r2/pricing/), [Wrangler R2 commands](https://developers.cloudflare.com/workers/wrangler/commands/r2/)
- Workers Paid is 5 US dollars a month minimum and includes 10 million requests; Durable Objects SQLite includes 25 billion rows read, 50 million rows written and 5 GB; D1 includes the same amounts. Workers AI gives 10,000 Neurons a day free, then 0.011 US dollars per 1,000. [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/), [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)
