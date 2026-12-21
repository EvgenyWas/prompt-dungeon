---
status: accepted
date: 2026-12-21
---

# The schema is strict about shape and loose about values

The JSON schema given to the model is strict about the proposal's shape: the top-level form, every enum value (`type`, `direction`, `disposition`, `difficulty`), integer fields being integers, every required field, and no unknown keys. It is deliberately loose about values: amounts are plain integers and identifiers are plain strings, with no bounds and no lists of valid names. What a shape failure leads to is in [0017](0017-turn-resolution-order.md) step 1.

A cheat such as `change_gold` with `amount` 9999 from `dungeon_master`, or `give_item` of a "nuclear_bomb", must parse cleanly. Only then can the server reject it with a reason (both are `no_source`, [0017](0017-turn-resolution-order.md)), the inspector show the rejection, and the narrator mock it. That visible rejection is the point of the project.

## Considered options

- **Bounds and lists of valid names in the schema.** This is what a careful engineer would do by default. Turned down: a bound would either hide the cheat attempt, because the model is steered away from it, or fail the whole request with "JSON Mode couldn't be met".

## Consequences

- Bounds, limits and existence are enforced only by the server ([0002](0002-model-proposes-server-decides.md)).
- Cloudflare does not guarantee that a schema is followed in any case, so nothing is lost by not relying on it.
- No action carries free text, but an identifier the model made up can still carry unwanted content, so the raw proposal is part of the turn's content check ([0013](0013-content-check-after-the-turn.md)).
