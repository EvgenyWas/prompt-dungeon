---
status: accepted
date: 2026-12-10
---

# The schema is strict about shape and loose about values

The JSON schema given to the model is strict about the proposal's shape and about each action's `type`. It is deliberately loose about values: amounts are plain integers and identifiers are plain strings, with no bounds and no lists of valid names.

A cheat such as `change_gold` by 9999, or giving a "nuclear_bomb", must parse cleanly. Only then can the server reject it with a reason, the inspector show the rejection, and the narrator mock it. That visible rejection is the point of the project.

## Considered options

- **Bounds and lists of valid names in the schema.** This is what a careful engineer would do by default. Turned down: a bound would either hide the cheat attempt, because the model is steered away from it, or fail the whole request with "JSON Mode couldn't be met".

## Consequences

- Bounds, limits and existence are enforced only by the server ([0002](0002-model-proposes-server-decides.md)).
- Cloudflare does not guarantee that a schema is followed in any case, so nothing is lost by not relying on it.
- Every free-text string the model makes up can carry unwanted content, so those strings are part of the turn's content check ([0013](0013-content-check-after-the-turn.md)).
