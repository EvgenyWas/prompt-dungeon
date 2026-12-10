---
status: accepted
date: 2026-12-10
---

# Voice goes through the Agents SDK with a custom Flux transcriber

Microphone audio reaches the session actor through the voice module of the `agents` package (`withVoiceInput`). The actor does not use the SDK's built-in Flux transcriber. It supplies its own.

The built-in transcriber, `WorkersAIFluxSTT`, folds Flux's `EagerEndOfTurn` and `TurnResumed` events into its interim-transcript callback, so agent code cannot tell them apart from ordinary interim text. The design needs both events: for instant feedback, and for the early start if it ships ([0007](0007-one-sentence-per-turn-early-start-by-measurement.md)).

## How

- **Package.** Voice ships inside `agents` (0.23.0 and later; 0.35.1 on 2026-12-10), labelled beta. `withVoiceInput` comes from `agents/voice` and the React hook `useVoiceInput` from `agents/voice/react`. The separate `@cloudflare/voice` package is deprecated and is not used.
- **Audio.** The browser sends 16 kHz mono 16-bit PCM as binary WebSocket frames.
- **Transcriber.** The actor supplies a `Transcriber` through the `transcriber` property or `createTranscriber()`. It opens Flux with `env.AI.run("@cf/deepgram/flux", { encoding: "linear16", sample_rate: "16000", ... }, { websocket: true })`, forwards interim and final transcripts to the SDK, and raises the two early events to the actor.
- **Flux settings.** `eager_eot_threshold` (0.3 to 0.9) turns the early events on. `eot_threshold` is 0.5 to 0.9, default 0.7. `eot_timeout_ms` defaults to 5000. Starting values for stage 1: `eager_eot_threshold` 0.5 and `eot_threshold` 0.7.
- **Opt-out.** `mip_opt_out` is set, to opt out of Deepgram's model-improvement programme. Stage 1 checks that hosted Flux accepts it and whether it changes the price.
- **Connection lifetime.** The Flux stream is closed when the microphone auto-pauses and reopened on wake. Deepgram closes a Flux connection that receives no audio for 60 seconds, and an outbound socket keeps the actor awake for at most 15 minutes. Whether Cloudflare's hosting behaves like Deepgram's is measured in stage 1.
- **One speaker.** `beforeCallStart` restricts who can start sending audio.

## Considered options

- **The SDK's built-in Flux transcriber.** Turned down: it hides the early events.
- **Custom browser audio code and a hand-written socket.** Turned down: the SDK's client already captures and frames the audio.

## Consequences

- The `Transcriber` interface is exported and typed but has no how-to in the documentation, and the module is beta. It may change between versions. The `agents` version is pinned, and stage 1 proves the path before anything is built on it.

Sources are in [stage-1-research.md](../stage-1-research.md).
