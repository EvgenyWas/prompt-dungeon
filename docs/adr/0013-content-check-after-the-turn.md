---
status: accepted
date: 2026-12-10
---

# The content check runs after the turn and guards only the record

Each stored turn gets one content check, after its narration completes or is closed. The check decides what goes into the log, the replay and the spectators' view. It is never in front of the player's turn, so it adds nothing to the time between speech and the board moving.

The check is a direct call to `@cf/meta/llama-guard-3-8b` on Workers AI.

## How

- **One call per turn.** It covers the player's sentence, the narration, and every free-text string in the proposal (identifiers the model made up).
- **Manifests.** A room manifest's text is checked once when it is generated, before the room loads. A blocked manifest is replaced by a fallback.
- **Time limit.** A check that fails or takes longer than 10 seconds counts as a block.
- **On a block.** The turn's text is replaced by a canned line in the log, the replay and what spectators receive, and the run is held for review.
- **Categories.** Llama Guard returns safe or unsafe with category codes and has no option to limit the categories, so the code decides which codes count. S3 (sex-related crimes), S4 (child sexual exploitation), S10 (hate), S11 (suicide and self-harm) and S12 (sexual content) always count. S1 (violent crimes) may flag ordinary fight talk; stage 1 measures that, and S1 is ignored if it does.

## Considered options

- **In parallel with the proposal call, cancelling the turn on a flag.** Turned down: a slow or wrong check would stall or kill a turn, against the anti-goal. The player has already heard their own words, so there is nothing to protect them from.
- **AI Gateway Guardrails.** Turned down: they evaluate in front of each request, add about 500 ms, and do not support streaming requests, which the narration needs.

## Consequences

- The player sees their own text and the live narration unchecked. Only the record and the audience are guarded.
- Spectators receive a turn's text after its check ([0010](0010-spectators-see-the-board-live-and-text-after-the-check.md)).
- Content checks are outside a run's 200-call cap, but bounded by it: there is one per stored turn and one per manifest that passes validation, and each follows a model call of its own, the turn's proposal call or the manifest call. A run therefore makes at most as many checks as its call cap, which is what the reservation counts ([0012](0012-budget-reserve-and-settle.md)).
- A false flag holds a run for review until the owner releases it, so the false-flag rate matters and is measured in stage 1.
