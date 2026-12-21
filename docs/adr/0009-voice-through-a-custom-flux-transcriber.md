---
status: accepted
date: 2026-12-21
---

# Voice goes through the Agents SDK with a custom Flux transcriber

Microphone audio reaches the session actor through the voice module of the `agents` package (`withVoiceInput`), on a voice socket of its own. The actor does not use the SDK's built-in Flux transcriber. It supplies its own.

The built-in transcriber, `WorkersAIFluxSTT`, folds Flux's `EagerEndOfTurn` and `TurnResumed` events into its interim-transcript callback, so agent code cannot tell them apart from ordinary interim text. It also calls Flux without the gateway option and without the opt-out. The design needs the early events for two-step feedback and for the early start if either ships ([0007](0007-one-sentence-per-turn-early-start-by-measurement.md)), and needs both call options.

## How

- **Package.** `agents` is pinned at 0.37.1, the version current on 2026-12-21; voice ships in it from 0.23.0. Cloudflare's voice page labels the module beta, and the package's own `docs/voice.md` calls it experimental and says it "will break between releases". The actor class is `withVoiceInput(Agent)` from `agents/voice`, and the transcriber implements the exported types `Transcriber`, `TranscriberSession` and `TranscriberSessionOptions`. The browser uses `VoiceClient` from `agents/voice/client`, not the hook `useVoiceInput` from `agents/voice/react`: the hook has no `query` option, and the voice socket must carry `socket=voice` ([0024](0024-sign-in-session-and-connection-authorisation.md)). The deprecated `@cloudflare/voice` package is not used.
- **Audio.** The browser sends 16 kHz mono 16-bit PCM as binary WebSocket frames.
- **Two sockets.** The player's browser opens a state socket and a voice socket to the run's actor; spectators open only a state socket. The player holds one seat per kind, and a newer socket of a kind replaces the older one. What each socket carries, and the close codes, are in [0023](0023-session-wire-messages-and-rejoin-history.md).
- **One speaker.** The voice module handles `start_call` from any connection before app code runs. `beforeCallStart` returns `true` only for the run's current player voice socket, while the run is active and the microphone clock has time left. Every other `start_call` is refused, a spectator's or one sent on the player's state socket included. The SDK keeps no audio from a connection without an accepted call ([0010](0010-spectators-see-the-board-live-and-text-after-the-check.md)).
- **Transcriber.** The actor returns its own transcriber from `createTranscriber(connection)`. Each call's session opens Flux with `env.AI.run("@cf/deepgram/flux", input, { websocket: true, gateway: { id: env.AI_GATEWAY_ID } })`, where `input` is `encoding: "linear16"`, `sample_rate: "16000"`, `eot_threshold`, `eager_eot_threshold` and `mip_opt_out: "true"`, all as strings. It implements `waitUntilReady()`, resolving when the Flux socket is open and rejecting if it fails to open. It maps Flux events as in the table below, and calls `onFatalError` when the Flux socket errors or closes without being asked to.
- **Flux settings.** `eager_eot_threshold` (0.3 to 0.9) turns the early events on, and is always set so that they can be measured. `eot_threshold` is 0.5 to 0.9, default 0.7. `eot_timeout_ms` keeps its default of 5000. Starting values are in [0018](0018-rule-numbers-are-named-starting-values.md).
- **Gateway.** Flux is called with the gateway option, like every Workers AI call ([0027](0027-environments-bindings-and-secrets.md)). Cloudflare documents no example of a binding WebSocket call through a gateway, though the binding's options type allows both together, and the gateway's realtime WebSockets page lists Flux under Workers AI. Stage 1 probes the route ([stage-1-research.md](../stage-1-research.md)). If Flux cannot pass through the gateway, audio skips it and is still reserved and counted by the budget object ([0001](0001-everything-runs-on-cloudflare.md)). Audio is never stored, in the gateway log either. The Flux call sends the log header of [0012](0012-budget-reserve-and-settle.md); whether the gateway stores any payload of a realtime session is unconfirmed on 2026-12-21, and the same probe checks it. If it keeps any audio or transcript, Flux calls set `collectLog: false`, and if it still keeps audio, Flux skips the gateway as above.
- **Opt-out.** `mip_opt_out` is set on every call, as PRD 8.2 requires. Cloudflare's model page says it has pricing impacts and points to Deepgram, whose programme page names no price; Cloudflare's pricing page lists one Flux price. The budget counts that listed price, stage 1 checks the bill, and the opt-out stays whatever it costs.
- **Microphone clock.** It counts seconds of audio the actor receives: the bytes the SDK passes to the transcriber session's `feed`, divided by 32,000 (16,000 samples of 2 bytes). Audio sent before `start_call` never reaches `feed`. From `start_call` until the session is created, the SDK keeps the frames in a buffer, and a refused call discards it; when the session is created, the SDK replays that buffer through `feed`, and from then on passes every frame to `feed` at once, also before `waitUntilReady()` resolves ([stage-1-research.md](../stage-1-research.md)). The session holds what it is fed until its Flux socket is open, then sends it in order. The clock counts all audio that reaches `feed`, the replayed buffer included; if the Flux socket never opens, the count is a little high. While a call is open the browser sends all audio, silence included, because Flux needs the trailing silence to detect the end of a turn. The browser ends the call with `endCall()` after 60 seconds in which the audio level stays below the client's silence threshold (the auto-pause of PRD 5.3) and when the player mutes, and starts a new call on one tap. The server enforces the limit whatever the browser sends; at the limit the actor closes the call, and the run ends as [0008](0008-one-session-actor-per-run-on-the-agents-sdk.md) says.
- **Connection lifetime.** A Flux stream opens at `start_call` and closes at `end_call`, at a disconnect or on a fatal error. The voice module holds `keepAlive()` for the length of a call. Deepgram closes a Flux connection that receives no audio and no pings for 60 seconds; an open call always sends audio, so it never idles that long. Whether Cloudflare's hosting closes idle streams or limits their length is measured in stage 1. After a fatal error the SDK sends its `stt_connection_lost` error and returns the call to idle; the browser shows that transcription dropped (PRD 6.3), offers one tap to start a new call, and the typed input still works.

| Flux event | Transcriber session | Actor | Browser |
|---|---|---|---|
| `Update` | `onInterim(transcript)` | The SDK sends `transcript_interim` on the voice socket | Words appear; the indicator shows "hearing you" |
| `StartOfTurn` | `onSpeechStart()` | Nothing | Nothing |
| `EagerEndOfTurn` | Raised to the actor directly | With two-step feedback, sends `game.tentative_intent`; with the early start, may start the proposal call | Tentative intent |
| `TurnResumed` | Raised to the actor directly | With two-step feedback, sends `game.tentative_reverted`; aborts an early start | The tentative intent is withdrawn |
| `EndOfTurn` | `onUtterance(transcript)` | The SDK calls `onTranscript`, which queues the sentence as a turn, sends `game.turn_locked` and returns without awaiting the turn | Transcript locks, intent shows, the indicator shows "thinking" |

The indicator shows "listening" while a call is open and no interim text is pending, and "acting" while the browser plays a turn's applied actions; it shows paused when the call is idle.

## Considered options

- **The SDK's built-in Flux transcriber.** Turned down: it hides the early events and sets neither the gateway nor the opt-out.
- **The `useVoiceInput` hook.** Turned down: it cannot add the `socket` query parameter the Worker needs to tell the voice socket apart.
- **Custom browser audio code and a hand-written socket.** Turned down: the SDK's client already captures and frames the audio.
- **Withholding silence in the browser.** Turned down: Flux detects the end of a turn from the silence that follows it, so the confirmed end would come late or not at all.

## Consequences

- The `Transcriber` interface is exported and typed, and the package's docs describe a custom session's `waitUntilReady()`, but not a custom Flux mapping like this one. The module is beta and may change between versions. The `agents` version is pinned, and stage 1 proves the path before anything is built on it.
- Muting ends the call, so a muted microphone neither costs audio time nor lets Flux close an idle stream.

Sources are in [stage-1-research.md](../stage-1-research.md).
