---
status: accepted
date: 2026-12-21
---

# The language models are chosen by a bake-off, not named in advance

No model is named in the requirements. Stage 1 runs a small bake-off over six Cloudflare-hosted candidates and picks from the results. Until it has run, the default for both calls is Gemma 4 26B with reasoning off. The candidates and the test are in [stage-1-research.md](../stage-1-research.md).

Published numbers do not settle the choice: five of the six candidates are not on Cloudflare's JSON mode list, Cloudflare does not guarantee schema adherence for any model, and latency through the binding is not published.

## Rules

- **Pass line.** After one retry, at least 95% of proposals pass shape validation, and at least 80% match. A proposal matches when resolving it gives the expected end state of the board and, for a cheat sentence, at least one rejection with the expected reason code; verdict lists are not compared ([stage-1-research.md](../stage-1-research.md)). For call 1, the proposal call also meets the call 1 speed bar of [0018](0018-rule-numbers-are-named-starting-values.md), median and 95th percentile, which keeps the first step under the 3 s median ceiling.
- **Selection for call 1.** Among the models that pass, the lowest median proposal time wins. A cheaper model whose median is within 15% of the fastest wins instead.
- **Selection for call 2.** Among the models whose median time to the first narration token meets the call 2 bar of 0018, the one with the highest blind wit score wins, if its mean is at least 3.5 of 5 over at least 20 narrations. Call 2 may use a different model from call 1.
- **Default.** Gemma 4 26B for both calls, with `chat_template_kwargs.enable_thinking: false`, `response_format` of type `json_schema` with `strict: true`, in the form of [0020](0020-one-schema-for-the-contract.md), for call 1, and `stream_options.include_usage` for call 2. On 2026-12-21 only Gemma 4 26B and GLM 4.7 Flash show a schema option with `strict`, a reasoning switch and streamed usage on their model pages, and only Gemma's page also documents the token fields of `usage`, which settlement needs ([0012](0012-budget-reserve-and-settle.md)). If the re-check at stage 1 no longer shows these for Gemma, the default is the candidate that does.
- **Reasoning.** Every call runs with reasoning off, or at the lowest level the model allows.
- **Context.** Every call gets a compact state snapshot and the last few turns, never the full transcript. The inputs, the number of turns and the token ceilings are in [0022](0022-every-model-call-has-a-deadline-and-a-token-ceiling.md).

The thresholds in these rules are estimates until stage 1 has measured the candidates.

## If no model passes

Give way in this order:

1. Simplify the proposal: remove `setup`, drop the failure branch, shrink the action vocabulary.
2. Use a smaller, faster model for call 1, such as Granite 4.0 H Micro or GLM 4.7 Flash, and keep the larger one for narration.
3. If the first step is still above 3 s median, go back to the owner.

## Considered options

- **Name a model now.** Turned down: the choice would rest on documentation that does not cover the two things that matter, schema adherence and real latency.
- **Only models on the JSON mode list.** Turned down: the list holds one current candidate, and models outside it accept a JSON schema too; the bake-off measures whether they follow it.
- **A model outside Cloudflare.** Ruled out by [0001](0001-everything-runs-on-cloudflare.md).

## Consequences

- The run's worst-case cost, and so the budget reservation, is unknown until the models are chosen ([0012](0012-budget-reserve-and-settle.md)).
- A model Cloudflare stops serving is dropped from the candidates, with its reason recorded in the research note.
