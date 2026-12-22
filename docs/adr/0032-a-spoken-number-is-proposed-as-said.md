---
status: accepted
date: 2026-12-22
---

# A number the player says is proposed as said

The player can name an amount: "hit the king for a hundred damage". [0005](0005-schema-strict-on-shape-loose-on-values.md) leaves amounts unbounded in the schema, but nothing said whether the model may lower one to fit a cap. A lowered amount turns a request the server would reject into a legal action.

The model puts a number the player says into the proposal unchanged, even above a cap, and the server rejects it under [0017](0017-turn-resolution-order.md). When the player gives no number, the model chooses one.

## Considered options

- **The model may lower or change a spoken number.** Turned down: the rejection the player should see never happens.
- **A fixed damage amount for a hit with no number.** Turned down: the amount is part of what the model proposes.

## Consequences

- The proposal prompt states the rule.
- A scripted sentence whose expected end state depends on an amount names that amount.
