---
status: accepted
date: 2026-12-21
---

# Two model calls per turn: propose, then narrate

A turn makes two model calls. Call 1 returns the proposal as JSON. The server then validates, rolls and applies. Call 2 receives what the player said, what was applied, what was rejected and why, and the roll, and returns the narrator's reply as streamed plain text.

Two facts force the split:

- Workers AI JSON mode does not support streaming, so a single JSON response cannot carry prose that types out as it is produced.
- The server rolls the dice after the model answers, so prose written in the same request would be written before the outcome is known.

## Considered options

- **One call that returns the proposal with a success line and a failure line.** Turned down: the narration could not react to rejected actions or to the world rules, and nothing would stream.
- **One call with the narration written before the dice.** Turned down: the narrator would describe things that then do not happen, which is exactly what the project claims to prevent.

## Consequences

- Call 1 is the only model call between the player's sentence and the board moving. Call 2 never delays the next sentence.
- The two calls may use different models: the fastest that passes for call 1, the wittiest that starts quickly for call 2 ([0014](0014-models-chosen-by-bake-off.md)).
- Narration is stored as its own record linked to its turn, because it completes later ([0011](0011-event-log-in-the-actor-replays-in-r2.md)).
- The turn's content check runs after call 2 completes or is closed ([0013](0013-content-check-after-the-turn.md)).
- Every canned line that stands in for a narration, for a shrug, a late narration or a failed one, is picked by the server from a stream of the run seed, among the lines for its reason and, for a late or failed narration, the turn's outcome ([0021](0021-seeds-and-randomness.md)), and logged with the turn as its narration, reason included ([0011](0011-event-log-in-the-actor-replays-in-r2.md), [0023](0023-session-wire-messages-and-rejoin-history.md)). Waiting lines shown while a turn resolves are picked by the browser and never logged.
