# Stage 1 research: speed test and model bake-off

Date: 2026-12-10. Facts were checked against Cloudflare's documentation and the `agents` SDK source on that date; a fact marked with a later date was re-checked on it.

Build stage 1 is a throwaway test: speak a sentence, get a transcript, get a proposal, apply it. It has two outputs: the measurements listed below, and the choice of models. This note holds the bake-off plan, the open measurements, the estimates they replace, and the platform facts the design relies on.

Product requirements are in [prd.md](prd.md). Decisions are in [adr/](adr/).

## 1. Model bake-off

### Candidates

Checked 2026-12-21. Prices are US dollars per million tokens in / out.

| Model | On Cloudflare's JSON mode list | Notes |
|---|---|---|
| Llama 3.3 70B instruct, fast variant (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`) | Yes | `response_format` documented with an empty `json_schema` and no `strict`. No reasoning switch, no streamed-usage option. 24,000-token context. 0.293 / 2.253 |
| Gemma 4 26B (`@cf/google/gemma-4-26b-a4b-it`) | No | Accepts a JSON schema with a `strict` flag. Reasoning is on by default and switched off with `chat_template_kwargs.enable_thinking: false`. `stream_options.include_usage`; `usage` reports prompt and completion tokens. 256,000-token context. 0.10 / 0.30 |
| GLM 4.7 Flash (`@cf/zai-org/glm-4.7-flash`) | No | Accepts a JSON schema with a `strict` flag. Reasoning is on by default and switched off with `chat_template_kwargs.enable_thinking: false`. `stream_options.include_usage`. 131,072-token context. 0.060 / 0.400 (the model page shows 0.0605) |
| Granite 4.0 H Micro (`@cf/ibm-granite/granite-4.0-h-micro`) | No | `response_format` documented with an empty `json_schema` and no `strict`. No reasoning, no streamed-usage option. 131,000-token context. 0.017 / 0.112 |
| gpt-oss-20b (`@cf/openai/gpt-oss-20b`) | No | `response_format` documented with an empty `json_schema`. Reasoning is low, medium (default) or high, but the request schema documents no parameter to set it. No `usage` in the documented output. 128,000-token context. 0.20 / 0.30 |
| gpt-oss-120b (`@cf/openai/gpt-oss-120b`) | No | As gpt-oss-20b. 0.35 / 0.75 |

"Accepts a JSON schema" means the request parameter exists. Cloudflare does not say the output is constrained to it.

Dropped on 2026-12-21: `@cf/meta/llama-3.1-8b-instruct` (Llama 3.1 8B instruct). The Workers AI changelog of 2026-05-08 announced its deprecation for 2026-05-30 without stating the outcome, and its model page now answers 404, although the pricing page and the JSON mode list still name it.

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
13. Whether Flux passes through AI Gateway ([ADR 0009](adr/0009-voice-through-a-custom-flux-transcriber.md)). Probe: open Flux through the binding with `{ websocket: true, gateway: { id } }` and send 5 s of silent PCM, then do the same through the gateway's realtime WebSockets URL, and compare each with the gateway log. Logged with its cost: use the binding route. Logged without cost: use the binding route, and the budget object's own count of audio is the only count. Not routable: audio skips the gateway, is still reserved and counted, and the rule that every billed call passes through the gateway is reworded for audio with the owner's approval. Default until measured: the binding route. The realtime URL needs a Cloudflare API token, a secret [ADR 0027](adr/0027-environments-bindings-and-secrets.md) does not list, so adopting it would change that record.
14. The confirmed end-of-turn delay: the time from the end of the player's last word to `EndOfTurn` at the actor, median and 95th percentile. Flux on Workers AI returns words without timings, so the end of speech is taken from the audio: the actor notes how much audio it had received when the last frame louder than the client's silence threshold arrived, and the delay is the audio received after that when `EndOfTurn` arrives. A median above `INSTANT_FEEDBACK_SWITCH` turns on two-step feedback ([ADR 0007](adr/0007-one-sentence-per-turn-early-start-by-measurement.md)). Default until measured: one step on the confirmed end.

## 3. Estimates to replace

These are calculated, not measured.

- **First step.** About 2.5 s median before tuning, against a 3 s ceiling and a 1.5 s aim, if the proposal call meets the call 1 speed bar of [ADR 0018](adr/0018-rule-numbers-are-named-starting-values.md). Built from medians: about 0.26 s for Flux to confirm the end of turn at its default settings, about 0.1 s for the transcript to reach the actor, 2.0 s for the proposal call, and about 0.1 s to validate and sync the first step to the browser. Flux's tail figures, 1.0 s at the 90th percentile and 1.5 s at the 95th, belong to the 95th-percentile estimate, not the median; added to the proposal bar's 4.0 s they exceed the 5 s ceiling if both tails meet in one turn, so stage 1 measures the 95th percentile directly.
- **Transcription.** 0.0077 US dollars per audio minute, so up to about 8 cents for a run's 10 minutes.
- **Model calls.** A 60-turn run with both calls at the 0018 token ceilings every turn (4,500 tokens in and 560 out a turn), not counting reasoning tokens: about 1 cent on Granite 4.0 H Micro, 3 on GLM 4.7 Flash, 4 on Gemma 4 26B, 6 on gpt-oss-20b, 12 on gpt-oss-120b and 16 on Llama 3.3 70B. gpt-oss reasoning cannot be switched off through a documented parameter, so its real output, and cost, is higher.
- **Content check.** About 2 cents a run.
- **Together.** About 11 to 26 cents a run, 14 on the default Gemma 4 26B, or roughly 40 to 90 runs a month on a 10 dollar budget, about 70 on the default.
- **Early start.** If shipped, 50 to 70% more proposal calls.
- **Free allowance.** Worth about 11 cents a day. The budget ignores it.
- **Replay size.** Roughly 50 to 100 KB of JSON per run.

## 4. Platform facts and sources

### Voice

- Flux on Workers AI runs over WebSocket, takes `linear16` audio, and emits `Update`, `StartOfTurn`, `EagerEndOfTurn`, `TurnResumed` and `EndOfTurn`. Parameters: `encoding`, `sample_rate`, `eager_eot_threshold` (0.3 to 0.9), `eot_threshold` (0.5 to 0.9, default 0.7), `eot_timeout_ms` (default 5000), `keyterm`, `mip_opt_out`, `tag`. [Flux](https://developers.cloudflare.com/workers-ai/models/flux/)
- Flux costs 0.0077 US dollars per audio minute. [Pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)
- Deepgram (checked 2026-12-21): eager end of turn trims "the last 100-200ms" of end-to-end latency at the cost of 50 to 70% more model calls, and the `EndOfTurn` transcript exactly matches the `EagerEndOfTurn` one ([Eager end of turn](https://developers.deepgram.com/docs/flux/voice-agent-eager-eot.md)). The launch post says the early event arrives "150–250ms earlier than EndOfTurn" at `eager_eot_threshold` 0.3 to 0.5, and end-of-turn latency at 1.0 s at the 90th percentile and 1.5 s at the 95th ([Introducing Flux](https://deepgram.com/blog/introducing-flux-conversational-speech-recognition), 2025-10-01). End-of-turn detection is about 260 ms at the median at default settings ([Nova-3 migration](https://developers.deepgram.com/docs/flux/nova-3-migration.md)). A connection that sends no audio and no pings for 60 seconds gets an `INACTIVE_CLIENT` error and is closed ([Feature overview](https://developers.deepgram.com/docs/flux/feature-overview.md)).
- Voice ships in the `agents` package from 0.23.0; the current version on 2026-12-21 is 0.37.1 (npm registry). Cloudflare's page labels it beta, and the package's bundled `docs/voice.md` says "Experimental. This API is under active development and will break between releases"; `@cloudflare/voice` is deprecated. `withVoiceInput` comes from `agents/voice`, the React hook `useVoiceInput` from `agents/voice/react` and `VoiceClient` from `agents/voice/client`. Audio is 16 kHz mono 16-bit PCM in binary WebSocket frames. `beforeCallStart` enforces a single speaker. [Voice](https://developers.cloudflare.com/agents/agent-class/communication-channels/voice/)
- Two sockets (read in the 0.37.1 `.d.ts` files, 2026-12-21): `VoiceClient` opens its own WebSocket to the agent and takes `query`, appended to the socket URL; `useVoiceInput` takes only `agent`, `name`, `host`, `silenceThreshold` (default 0.04) and `silenceDurationMs` (default 500), with no `query`. `useAgent` from `agents/react` takes `query`. A player who uses both voice and state sync therefore has two sockets. `shouldSendProtocolMessages(connection, ctx)` returning `false` keeps state frames off a connection, while `connection.send()` still works (the package's bundled `docs/http-websockets.md`). Read-only marking blocks a callable only when it calls `setState()`, and side effects before that still run (`docs/readonly-connections.md`).
- Custom transcriber (0.37.1 source and `docs/voice.md`): `withVoiceInput` exposes `transcriber`, `createTranscriber(connection)`, `beforeCallStart`, `onCallStart`, `onCallEnd`, `onInterrupt`, `afterTranscribe` and `onTranscript`, but not `forceEndCall`, which only `withVoice` has. A session implements `feed(chunk)`, `close()`, and optionally `waitUntilReady()`, which the docs now describe. The module answers every new connection with `welcome` and `status` frames and holds `keepAlive()` for the length of a call. The client sends audio frames whenever it is not muted, silence included.
- In `agents` 0.37.1, `WorkersAIFluxSTT` maps `EagerEndOfTurn` and `TurnResumed` to `onInterim`; only `EndOfTurn` calls `onUtterance`. It calls `ai.run("@cf/deepgram/flux", input, { websocket: true })` with no `gateway` option and sets no `mip_opt_out`. A transcriber session takes `onInterim`, `onSpeechStart`, `onUtterance` and `onFatalError`. Agent code receives final text through `onTranscript`. A custom transcriber is set with `transcriber` or `createTranscriber()`. Source: `packages/agents/src/voice/workers-ai.ts`, `voice/types.ts` and `voice-input.ts` in the `cloudflare/agents` repository.
- Audio buffering (0.37.1 source, 2026-12-21): binary frames from a connection without a call are dropped. `start_call` opens a buffer for the connection before `beforeCallStart` runs, capped at 960,000 bytes (about 30 s of audio), and a refused call clears it. The buffer is replayed into the transcriber session when it starts, and every later frame goes to the session's `feed`.
- Flux output on Workers AI (output schema read 2026-12-21) carries `event`, `turn_index`, `audio_window_start`, `audio_window_end`, `transcript`, `words` and `end_of_turn_confidence`; each word has only `word` and `confidence`, with no timings.
- `mip_opt_out` (default `false`) is described on the model page as having "pricing impacts", with a link to Deepgram. Deepgram's programme page explains the opt-out and its data retention but names no price, and Cloudflare's pricing page lists one Flux price. The price of an opted-out call is unconfirmed on 2026-12-21. [Flux](https://developers.cloudflare.com/workers-ai/models/flux/), [Deepgram programme](https://developers.deepgram.com/docs/the-deepgram-model-improvement-partnership-program)
- Gateway route for Flux: the binding's `AiOptions` type (`@cloudflare/workers-types` 5.20261217.1) allows `websocket` and `gateway` together, but no Cloudflare page shows that call. The gateway's realtime WebSockets page lists Deepgram on Workers AI, `@cf/deepgram/nova-3` and `@cf/deepgram/flux`, at `wss://gateway.ai.cloudflare.com/v1/<account_id>/<gateway>/workers-ai?model=...` with a `cf-aig-authorization` header; its only example is Nova-3. [Realtime WebSockets](https://developers.cloudflare.com/ai-gateway/usage/websockets-api/realtime-api/)

### Language models

- JSON mode does not support streaming, cannot guarantee the schema, and can fail with "JSON Mode couldn't be met". `response_format` takes `type` `json_object` or `json_schema`, and a `json_schema` that "must be a valid JSON Schema declaration"; the page states no limit on keywords such as `$ref` or `anyOf`. On 2026-12-21 its supported list names six models, and of the six candidates only Llama 3.3 70B fast; the list still names models the changelog has deprecated. [JSON mode](https://developers.cloudflare.com/workers-ai/features/json-mode/)
- Prices, context windows, request parameters and reasoning controls in the candidates table come from each model's page, checked 2026-12-21: [Llama 3.3 70B fast](https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/), [Gemma 4 26B](https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/), [GLM 4.7 Flash](https://developers.cloudflare.com/workers-ai/models/glm-4.7-flash/), [Granite 4.0 H Micro](https://developers.cloudflare.com/workers-ai/models/granite-4.0-h-micro/), [gpt-oss-20b](https://developers.cloudflare.com/workers-ai/models/gpt-oss-20b/), [gpt-oss-120b](https://developers.cloudflare.com/workers-ai/models/gpt-oss-120b/), [Pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) (modified 2026-12-14), and the [changelog](https://developers.cloudflare.com/workers-ai/changelog/) for deprecations.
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

### Toolchain, schema and randomness

- Versions on npm on 2026-12-21, the ones current when ADRs 0019 and 0020 were written: `@cloudflare/vite-plugin` 2.2.1, `@cloudflare/vitest-plugin` 1.13.1 (peer `vitest` ^4.1.0 or ^5.0.0), `vite` 8.4.5, `vitest` 5.1.2, `wrangler` 4.176.1 (Node 22.19 or later), `typescript` 7.1.2, `react` 19.3.1, `agents` 0.37.1, `valibot` 1.6.0, `@valibot/to-json-schema` 1.8.1, `zod` 4.6.7, `typebox` 1.4.10. Source: npm registry metadata.
- The earlier Workers Vitest pool package is deprecated on npm as "renamed to @cloudflare/vitest-plugin" and receives no further updates. The plugin is configured with `cloudflareTest()`; Workers AI is remote-only in tests, so offline tests set `remoteBindings: false` and replace `env.AI.run` with a fake. [Vitest integration](https://developers.cloudflare.com/workers/testing/vitest-integration/)
- The Cloudflare Vite plugin is `@cloudflare/vite-plugin`, imported as `cloudflare`; it runs the Worker in local `workerd` and builds the app's assets. A React single-page app uses `assets.not_found_handling: "single-page-application"`, and Worker paths go in `run_worker_first`. Cloudflare also offers Vite+ (`vite-plus`, the `vp` command), which runs alongside the plugin. [Vite plugin](https://developers.cloudflare.com/workers/vite-plugin/get-started/), [React](https://developers.cloudflare.com/workers/framework-guides/web-apps/react/), [Vite+](https://developers.cloudflare.com/workers/vite-plugin/vite-plus/)
- Wrangler recommends `wrangler.jsonc`. Bindings such as `vars`, `durable_objects` and `r2_buckets` are not inherited by an `env` block. Durable Objects for new Workers are declared in `exports` with `"type": "durable-object"` and `"storage": "sqlite"`, which cannot be mixed with `migrations`; the Agents quick start uses `exports` plus `durable_objects.bindings`. `secrets.required` makes a deploy fail when a listed secret is missing. Local secrets live in `.dev.vars`. Workers AI has no local simulation: a local call is a real, billed call. [Configuration](https://developers.cloudflare.com/workers/wrangler/configuration/), [Secrets](https://developers.cloudflare.com/workers/configuration/secrets/), [Workers AI bindings](https://developers.cloudflare.com/workers-ai/configuration/bindings/), [Agents quick start](https://developers.cloudflare.com/agents/getting-started/quick-start/)
- Zod 4 has a built-in `z.toJSONSchema` (targets draft-2020-12 by default, draft-07, draft-04, OpenAPI 3.0), inlines reused schemas by default, and `z.strictObject` always sets `additionalProperties: false`; Zod Mini is about 4.0 kB gzipped against 13.1 kB for Zod on the same object example. [Zod JSON Schema](https://zod.dev/json-schema), [Zod Mini](https://zod.dev/packages/mini)
- Valibot does not output JSON Schema itself; `toJsonSchema` from `@valibot/to-json-schema` does, with target `draft-07` by default, `$ref` only for `definitions` or `lazy`, and `additionalProperties: false` for `strictObject` (read in the 1.8.1 package source). Valibot presents itself as "the 1 kB schema library". [Valibot JSON Schema](https://valibot.dev/guides/json-schema/), [to-json-schema README](https://github.com/open-circle/valibot/blob/main/packages/to-json-schema/README.md)
- TypeBox 1.x is published as `typebox`, ESM only, and creates JSON Schema 2020-12 objects directly; its validator falls back from generated code when the runtime cannot evaluate code (read in the 1.4.10 package source). [TypeBox](https://github.com/sinclairzx81/typebox)
- SplitMix64 reference: increment `0x9e3779b97f4a7c15`, multipliers `0xbf58476d1ce4e5b9` and `0x94d049bb133111eb`, shifts 30, 27 and 31; the file cites DOI 10.1145/2714064.2660195. The test vector of ADR 0021 was computed from this reference. [splitmix64.c](https://prng.di.unimi.it/splitmix64.c)
