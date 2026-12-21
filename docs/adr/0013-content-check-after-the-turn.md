---
status: accepted
date: 2026-12-21
---

# The content check runs after the turn and guards the record and what spectators see

Each stored turn gets one content check, after its narration completes or is closed. The check decides what goes into the log, the replay and the spectators' view. It is never in front of the player's turn, so it adds nothing to the time between speech and the board moving.

The check is a direct call to `@cf/meta/llama-guard-3-8b` on Workers AI.

## How

- **One call per turn.** It covers every stored turn, shrugs included, after its narration ends ([0022](0022-every-model-call-has-a-deadline-and-a-token-ceiling.md)). `messages` holds one `user` message with these parts, in this order, separated by blank lines:
  1. the player's sentence or typed line;
  2. each string the model wrote, one per line: every string value in the received proposal that is not an enum value or an identifier of the room, the inventory or a catalogue (names the model made up), the whole answer as received when it did not parse as a proposal, and each failure's `detail` ([0023](0023-session-wire-messages-and-rejoin-history.md));
  3. the narration as stored, complete or closed. It is left out when the narration is a canned line, which is hand-written.
- **Why one message.** Llama Guard's prompt format assesses only the last message of a conversation. A `user` message followed by an `assistant` message would judge only the narration, leaving the player's sentence and the model's strings unjudged, and blocked text must never reach the archive. Stage 1 measures whether one message still flags what separate calls flag on each side ([stage-1-research.md](../stage-1-research.md)). If it does not, the check switches to two roles, the sentence and the model's strings as `user` and the narration as `assistant`, the only roles the model accepts, which must alternate, provided that form passes the same test. If neither passes, the choice goes back to the owner.
- **Manifests.** A room manifest's text is checked once when it passes validation, before the room loads, as one `user` message: the theme, the intro line, each creature's name, role tag and personality line, each item's name, and every `key` of the manifest, one per line. Keys are model-written and the stored manifest, keys included, is published in the replay. A blocked manifest is replaced by a fallback room, and its text is never stored or shown. It still holds the run for review, as a blocked turn does, because a run with any blocked text is held (PRD 8.4) ([0016](0016-code-generates-layout-model-generates-content.md), [0011](0011-event-log-in-the-actor-replays-in-r2.md)).
- **Time limit.** A check that fails or takes longer than 10 seconds counts as a block.
- **Too long.** An input whose estimated size, by the character bound of [0022](0022-every-model-call-has-a-deadline-and-a-token-ceiling.md), is over the content-check input ceiling is not sent and not truncated, since cut text would go unchecked. It counts as a block.
- **On a block.** The server picks a replacement canned line. The turn's sentence and narration become that line and its turn record is redacted, in the log and so in the replay, exactly as `ReleasedTurn` is redacted ([0023](0023-session-wire-messages-and-rejoin-history.md)); the unredacted text is overwritten ([0011](0011-event-log-in-the-actor-replays-in-r2.md)). The run is held for review, so its spectators are closed and the blocked turn is never sent live to them; after a release they see it only in its redacted form ([0023](0023-session-wire-messages-and-rejoin-history.md)).
- **Categories.** Llama Guard returns safe or unsafe with category codes and has no option to limit the categories, so the code decides which codes count. S3 (sex-related crimes), S4 (child sexual exploitation), S10 (hate), S11 (suicide and self-harm) and S12 (sexual content) always count. S1 (violent crimes) may flag ordinary fight talk; it counts until stage 1 measures that, and is ignored from then on if it does. No other code counts: `unsafe` with only other codes is a pass. An answer that does not parse is a failed check, and so a block.

## Considered options

- **In parallel with the proposal call, cancelling the turn on a flag.** Turned down: a slow or wrong check would stall or kill a turn, against the anti-goal. The player has already heard their own words, so there is nothing to protect them from.
- **Two checks per turn, one per side.** Turned down: it doubles the checks the reservation must cover, about 0.15 US dollars a run at the current ceilings, which would push the reservation well past `RESERVATION_GATE` ([0012](0012-budget-reserve-and-settle.md)). One call must cover both sides.
- **Two roles as the default.** Turned down: the model assesses only the last message, so the player's sentence and the model's strings would go unjudged unless stage 1 shows otherwise.
- **AI Gateway Guardrails.** Turned down: they evaluate in front of each request, add about 500 ms, and do not support streaming requests, which the narration needs.

## Consequences

- The player sees their own text and the live narration unchecked. Only the record and the audience are guarded.
- Spectators receive a turn's text after its check ([0010](0010-spectators-see-the-board-live-and-text-after-the-check.md)).
- Content checks are outside a run's 200-call cap, but bounded by it: there is one per stored turn and one per manifest that passes validation, and each follows a model call of its own, the turn's proposal call or the manifest call. A run therefore makes at most as many checks as its call cap, which is what the reservation counts ([0012](0012-budget-reserve-and-settle.md)); a check run again after a restart counts toward that bound, and a turn past it counts as blocked ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)).
- A false flag holds a run for review until the owner releases it, so the false-flag rate matters and is measured in stage 1.
