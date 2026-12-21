---
status: accepted
date: 2026-12-21
---

# One sentence per turn, and an early start only if measurement demands it

A turn is one finished sentence. The proposal call starts when Flux confirms the end of the sentence (`EndOfTurn`), and nothing is ever applied before that. The instant feedback, the transcript locking and the character showing intent, happens on the same confirmed end.

Flux also emits an earlier "probably finished" event (`EagerEndOfTurn`), and `TurnResumed` when the player keeps talking. Starting the proposal call on the early event, and discarding the call if the turn resumes, is called the early start. It is not adopted up front. Deepgram's documentation says the early event trims "the last 100-200ms" of end-to-end latency at the cost of 50 to 70% more model calls, and that the confirmed transcript exactly matches the early one.

## Rules

- **Instant feedback, one step.** On `EndOfTurn` the actor sends `game.turn_locked` ([0023](0023-session-wire-messages-and-rejoin-history.md)), and the browser locks the transcript and shows intent at once. This is the default.
- **Two-step feedback.** If stage 1 measures a median end-of-turn delay above `INSTANT_FEEDBACK_SWITCH` ([0018](0018-rule-numbers-are-named-starting-values.md)), `TWO_STEP_FEEDBACK` is turned on. Then `EagerEndOfTurn` sends `game.tentative_intent`, and the browser shows the transcript as tentatively finished and the character's intent as tentative; `TurnResumed` sends `game.tentative_reverted`, and both are withdrawn. `EndOfTurn` locks as in the one-step form. Neither early event makes a model call unless the early start ships.
- **Early start.** `EARLY_START` is off. It is turned on only if stage 1 finds, with the chosen models, a first-step median above `EARLY_START_CEILING` with it off, at or below that ceiling with it on, and a worst-case run that stays within its 200 model calls. When on, `EagerEndOfTurn` starts the proposal call only if no turn is resolving or waiting, and at least 4 of the run's model calls remain (the early call plus `CALLS_RESERVED_PER_TURN`). `TurnResumed` aborts the call and discards any answer. On `EndOfTurn` the early answer is used if the confirmed transcript equals the early one; otherwise it is discarded and a new call starts. The turn's resolve clock starts at `EndOfTurn` either way.

## Considered options

- **Acting on each clause while the player is still talking.** Turned down for now: actions would have to be undone when the sentence changes direction. Kept as a later idea.
- **A second, faster model path for simple commands.** Turned down: it means two contracts and a router to maintain.
- **Early start always on.** Turned down until measured: it costs more calls against a small budget, for a gain that may not be needed.
- **Instant feedback always on the early event.** Turned down as the default: the feedback would sometimes be withdrawn, and Deepgram reports the confirmed end at about 260 ms at the median with default settings, inside the 0.5 s target. Kept as the two-step form for when measurement says otherwise.

## Consequences

- A sentence that ends while the previous turn is resolving waits in a queue of one. A newer sentence replaces the waiting one.
- The early events must reach the session actor whether or not either option ships, which is why the transcriber is custom ([0009](0009-voice-through-a-custom-flux-transcriber.md)).
- Discarded early starts count toward a run's 200 model calls and are shown in the inspector.
