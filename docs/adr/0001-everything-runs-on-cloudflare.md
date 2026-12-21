---
status: accepted
date: 2026-12-21
---

# Everything runs on Cloudflare, including the models

The project exists to learn the Cloudflare developer platform end to end. So every part runs there: the page, the session, storage, live transcription, the language model and the content check. Leaving Cloudflare's hosted models is not done without going back to the owner.

## Considered options

- **A frontier model through an outside API for the proposal call.** It would follow a strict schema more reliably and might be faster. Turned down: it defeats the purpose, and it weakens the claim the project makes. A contract that holds with a small, fallible model is the stronger demonstration.
- **An outside speech-to-text service.** Turned down for the same reason. Deepgram Flux is available on Workers AI.

## Consequences

- The candidate models are small open models. They fail a strict schema more often, and Cloudflare does not guarantee that a schema is followed. The server validates everything regardless ([0002](0002-model-proposes-server-decides.md)), and failures are played as in-character moments.
- The voice module of the Agents SDK is labelled beta ([0009](0009-voice-through-a-custom-flux-transcriber.md)).
- Every model and transcription call is meant to pass through AI Gateway, but no Cloudflare page shows a Flux WebSocket call made through the binding with a gateway. Stage 1 probes it. If Flux cannot pass through the gateway, audio skips it and is still reserved and counted by the budget object ([0012](0012-budget-reserve-and-settle.md)), and the rule that every billed call passes through the gateway is reworded for audio, with the owner's approval.
- Cloudflare has no automatic spending stop that covers Workers AI, so the project keeps its own ([0012](0012-budget-reserve-and-settle.md)).
