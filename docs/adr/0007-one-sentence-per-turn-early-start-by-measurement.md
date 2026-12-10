---
status: accepted, early start decided in stage 1
date: 2026-12-10
---

# One sentence per turn, and an early start only if measurement demands it

A turn is one finished sentence. The proposal call starts when Flux confirms the end of the sentence (`EndOfTurn`), and nothing is ever applied before that.

Flux also emits an earlier "probably finished" event (`EagerEndOfTurn`). Starting the proposal call on it, and discarding the call if the player keeps talking (`TurnResumed`), is called the early start. It is not adopted up front. Stage 1 measures the first step with it on and off, and it ships only if it is needed to stay under the 3 s median ceiling. Deepgram puts the gain at 150 to 250 ms for 50 to 70% more model calls.

## Considered options

- **Acting on each clause while the player is still talking.** Turned down for now: actions would have to be undone when the sentence changes direction. Kept as a later idea.
- **A second, faster model path for simple commands.** Turned down: it means two contracts and a router to maintain.
- **Early start always on.** Turned down until measured: it costs more calls against a small budget, for a gain that may not be needed.

## Consequences

- The early event may still drive the instant feedback (the transcript locks, the character shows intent) at no model cost.
- A sentence that ends while the previous turn is resolving waits in a queue of one. A newer sentence replaces the waiting one.
- The early events must reach the session actor whether or not the early start ships, which is why the transcriber is custom ([0009](0009-voice-through-a-custom-flux-transcriber.md)).
- Discarded early starts count toward a run's 200 model calls and are shown in the inspector.
