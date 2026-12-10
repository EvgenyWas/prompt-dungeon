---
status: accepted
date: 2026-12-10
---

# The language models are chosen by a bake-off, not named in advance

No model is named in the requirements. Stage 1 runs a small bake-off over five Cloudflare-hosted candidates and picks from the results. The candidates and the test are in [stage-1-research.md](../stage-1-research.md).

Published numbers do not settle the choice: three of the five candidates are not on Cloudflare's JSON mode list, Cloudflare does not guarantee schema adherence for any model, and latency through the binding is not published.

## Rules

- **Pass line.** After one retry, at least 95% of proposals pass shape validation, at least 80% match their expected verdicts with no unexpected action dropped, and the proposal returns fast enough to keep the first step under the 3 s median ceiling.
- **Selection.** For call 1, the fastest model that passes. For call 2, the wittiest that starts quickly.
- **Reasoning.** Every call runs with reasoning off, or at the lowest level the model allows.
- **Context.** Every call gets a compact state snapshot and the last few turns, never the full transcript.

## If no model passes

Give way in this order:

1. Simplify the proposal: remove `setup`, drop the failure branch, shrink the action vocabulary.
2. Use a smaller model for call 1 and keep the larger one for narration.
3. If the first step is still above 3 s median, go back to the owner.

## Considered options

- **Name a model now.** Turned down: the choice would rest on documentation that does not cover the two things that matter, schema adherence and real latency.
- **A model outside Cloudflare.** Ruled out by [0001](0001-everything-runs-on-cloudflare.md).

## Consequences

- The run's worst-case cost, and so the budget reservation, is unknown until the models are chosen ([0012](0012-budget-reserve-and-settle.md)).
