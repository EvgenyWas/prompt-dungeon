---
status: accepted (compact state items and key superseded by 0031)
date: 2026-12-21
---

# Every model call has a deadline, a retry rule, a token ceiling and a canned fallback

A run makes four kinds of model call: the proposal, the narration, the room manifest and the content check. Each has a fixed deadline, a fixed retry rule, an input and an output token ceiling, a fixed list of prompt inputs, and a fallback that applies when the deadline passes. Only the proposal call sits inside a turn, and its deadlines fit inside `TURN_RESOLVE_LIMIT`. The other three run outside the turn and never delay the board. Every named number is in [0018](0018-rule-numbers-are-named-starting-values.md).

## The calls

| Call | Starts | Deadline | Retry | Ceilings in / out | When the deadline passes |
|---|---|---|---|---|---|
| Proposal | When the turn starts resolving ([0017](0017-turn-resolution-order.md) step 1) | `PROPOSAL_ATTEMPT_DEADLINE` from the start of each attempt, and `TURN_RESOLVE_LIMIT` from the turn's start | Once, after a shape failure, a passed deadline or a call error, and only if at least `RETRY_MIN_REMAINING` of `TURN_RESOLVE_LIMIT` is left. The retry's deadline is the smaller of `PROPOSAL_ATTEMPT_DEADLINE` and the time left in the turn | Proposal ceilings | A shrug: nothing changes, the turn is not counted, and the server picks the canned line ([0017](0017-turn-resolution-order.md) step 1) |
| Narration | Right after a counted turn is committed ([0017](0017-turn-resolution-order.md) step 15) | The first token by `NARRATION_FIRST_WORD`, and the end by `NARRATION_MAX`, both from the commit | Never | Narration ceilings | No first token in time: the call is abandoned and the server picks a canned line, reason `narration_late`. Past `NARRATION_MAX`: the stream is closed and the text so far is kept, status `closed` ([0023](0023-session-wire-messages-and-rejoin-history.md)) |
| Room manifest | As [0016](0016-code-generates-layout-model-generates-content.md) says, when the call ceiling fits it | `MANIFEST_ATTEMPT_DEADLINE` from the start of each attempt, and the player crossing into the room, whichever comes first | `MANIFEST_RETRIES` times, after a validation failure, a passed deadline or a call error, while the player has not crossed | Manifest ceilings | The room is a fallback room, with the `fallback_reason` of [0016](0016-code-generates-layout-model-generates-content.md), and a late answer is discarded |
| Content check | After a stored turn's narration ends, or after a manifest passes validation | `CONTENT_CHECK_DEADLINE` from its start | Never | Content-check ceilings | It counts as a block ([0013](0013-content-check-after-the-turn.md)) |

- **Call errors.** An error from Workers AI or from AI Gateway, including a gateway `403` or `429` ([0012](0012-budget-reserve-and-settle.md)), is treated as the call failing at that moment. For the narration, an error before the first token gives a canned line with reason `narration_failed`; an error after it closes the stream with the text so far.
- **Late answers.** An attempt past its deadline is abandoned. Its answer, if one arrives later, is discarded and never logged as the turn's proposal (PRD 6.2).
- **No narration** is made for an empty proposal or a shrug: the empty one gets nothing, and the shrug gets its canned line ([0023](0023-session-wire-messages-and-rejoin-history.md)).
- **Counting.** Every attempt counts as one model call against the run's call ceiling when it starts, abandoned or not; content checks do not ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)). An attempt that reports no usage is settled at its ceilings ([0012](0012-budget-reserve-and-settle.md)).

## How the proposal fits inside the turn

The turn's clock starts at the lock, or when a queued sentence leaves the queue (PRD 6.2). Steps 2 to 15 of [0017](0017-turn-resolution-order.md) run with no await after the answer arrives.

- A first attempt that hangs is abandoned at `PROPOSAL_ATTEMPT_DEADLINE`, 4.5 s, which leaves 5.5 s, more than `RETRY_MIN_REMAINING`. The retry starts at once with a 4.5 s deadline and ends by 9.0 s, leaving about 1 s for resolution and the commit.
- A first attempt that fails at a moment when less than `RETRY_MIN_REMAINING` is left starts no retry: the turn shrugs at once, without waiting for `TURN_RESOLVE_LIMIT`.
- A retry started later is cut at `TURN_RESOLVE_LIMIT`, so the turn never resolves past 10 s. An early start's answer, when used, counts as the first attempt ([0007](0007-one-sentence-per-turn-early-start-by-measurement.md)).

## Prompt inputs

Each prompt is built by a pure function from plain data, so a unit test fixes its inputs and checks its output. Every call passes `{ gateway: { id: env.AI_GATEWAY_ID } }` ([0027](0027-environments-bindings-and-secrets.md)) and the log header of [0012](0012-budget-reserve-and-settle.md), runs with reasoning off or at its lowest ([0014](0014-models-chosen-by-bake-off.md)), and passes its output ceiling as the model's output-token limit: `max_completion_tokens`, or `max_tokens` where the model has only that, so reasoning tokens count inside it.

- **Compact state.** The room's depth and theme; the player's position, health, gold and inventory (identifier, display name, effect kind); each creature by identifier with its display name, tag, personality line, disposition, health, gold, the identifiers of the items it holds, its defeated flag and its position; each board item by identifier with its name, effect kind and position; the hazard tiles; the exit's position and its obstacle and whether it is cleared ([0017](0017-turn-resolution-order.md)). Wall tiles are not sent: movement is by named target or by direction, and the server finds the path ([0006](0006-movement-by-named-target.md)).
- **Proposal.** A fixed system message: the narrator's role, the action list and the rules the model must respect, in words. Then the compact state; the last `RECENT_TURNS_IN_PROMPT` stored turns, each as its sentence, its applied and rejected actions with reason codes, and its roll; and the sentence. The proposal schema goes in `response_format` ([0020](0020-one-schema-for-the-contract.md)). On a retry after a shape failure, the previous answer and its validation issues are appended, cut together to `RETRY_FEEDBACK_MAX_CHARS`.
- **Narration.** A fixed system message: the narrator's voice and the length limit of about 60 words (PRD 5.8). Then the compact state after the turn; the last `RECENT_TURNS_IN_PROMPT` stored turns as sentence and narration; and this turn: the sentence, the applied actions, the rejected actions with their reason codes, the server effects, the roll and the outcome. The reply is streamed plain text with `stream: true` and `stream_options.include_usage: true`.
- **Room manifest.** A fixed system message: the manifest rules of [0016](0016-code-generates-layout-model-generates-content.md) in words, and the catalogue identifiers. Then the depth, whether it is the final room, and the themes of the rooms already in the run, so that rooms vary. No player text goes in, so nothing a player says can steer a room's content. The manifest schema goes in `response_format`. It uses the model chosen for the proposal call, since that is the one chosen for following a schema ([0014](0014-models-chosen-by-bake-off.md)).
- **Content check.** What it covers and how the text is sent are in [0013](0013-content-check-after-the-turn.md).

**Input ceilings are kept by construction.** A prompt's length in characters is at most `PROMPT_CHARS_PER_TOKEN` times its call's input ceiling. If a built prompt is longer, the oldest recent turns are dropped first. A content-check input has no recent turns to drop; [0013](0013-content-check-after-the-turn.md) says what happens when it is too long. A unit test builds the largest prompt each call can have (every count at its maximum, every name, theme and tag at `NAME_MAX_CHARS`, every personality line at `PERSONALITY_MAX_CHARS`, a sentence of `LINE_MAX_CHARS`, the longest narration), and the proposal also in its retry form with `RETRY_FEEDBACK_MAX_CHARS` of feedback, and checks that each fits.

## Considered options

- **One deadline for the whole turn, with none per attempt.** Turned down: a first attempt that hangs would use all 10 seconds and leave no time for the retry PRD 6.3 promises.
- **Retrying the narration.** Turned down: a second narration would start after the first-word limit had passed, and the canned line already covers the gap.
- **Counting input tokens with each model's tokenizer.** Turned down: it would ship every candidate's tokenizer in the Worker. A character bound is enough for a ceiling, and settlement uses the token counts the model reports.
- **The full transcript in every prompt.** Turned down: input would grow with the run and break the ceilings ([0014](0014-models-chosen-by-bake-off.md)).

## Consequences

- The ceilings fix each call's worst-case cost, and so the reservation ([0012](0012-budget-reserve-and-settle.md)). Stage 1 replaces them by measurement.
- No call can hold a turn longer than `TURN_RESOLVE_LIMIT`, or a narration longer than `NARRATION_MAX`, so a turn never hangs (PRD 4.3).
- Every deadline is an in-memory timer inside the actor's kept-alive work, not a scheduled task ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)).
