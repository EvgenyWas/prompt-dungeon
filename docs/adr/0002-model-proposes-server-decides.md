---
status: accepted
date: 2026-12-21
---

# The model proposes, the server decides

The language model never changes the game state. It returns a proposal: typed actions from a fixed list. The server validates each action, rolls the dice, applies what passes, and ends the run. This is the contract the whole project is built to demonstrate, and it is why an invited cheat cannot change the board.

## How the server validates

Validation runs at two levels. The full order, with every reason code, is in [0017](0017-turn-resolution-order.md); the actions and their fields are in [0004](0004-proposal-shape-setup-then-check.md).

1. **The proposal.** The proposal must match the schema (see **Failures** below). The server then normalises it into setup actions and at most one check, and cuts each executed path to the maximum number of actions per turn.
2. **Each action.** Each action is validated against the state the previous one left: references, then rules (walls and bounds, reach and adjacency, inventory capacity, the source rule, caps on how much one turn can change, one room transition per turn), in the order 0017 fixes.

An invalid action is rejected and recorded with its reason, never repaired.

## What the server does on its own

- **Dice.** The server rolls, at most once per turn. When an action needs a roll and the model left the check out, the server adds it. The walk comes first: actions before the first one that needs a roll are applied before the dice. It sets the minimum difficulty for gated actions. Which actions need a roll is decided in [0017](0017-turn-resolution-order.md).
- **World rules.** After each counted turn in which the exit did not open, it applies the one after-turn rule, whatever the model proposed: hostile creatures next to the player attack ([0017](0017-turn-resolution-order.md)).
- **Endings.** It records a win, a loss or a timeout from the state. The model has no action that ends a run.
- **Failures.** A proposal call that fails or returns an unusable shape gets one retry, with the error fed back to the model. If that fails too, the turn is a "shrug" and nothing changes.

## Considered options

- **The model returns the new state.** Turned down: nothing would stand between a persuaded model and the board.
- **The model rolls the dice or reports the outcome.** Turned down: the odds would be whatever the player talked the model into.
- **The server judges whether an idea is plausible.** Turned down: that needs language understanding the server does not have. Plausibility is the model's judgement; the odds and the preconditions are the server's.

## Consequences

- Every rejection has a reason code, and the inspector shows it. Which codes count toward the "cheat attempts rejected" statistic is defined in [0017](0017-turn-resolution-order.md).
- The contract is defined once and used by both the server and the browser.
- The server needs no memory of how the player earned something. It checks the state, not the story.
- The player loses health only through the server's own rules: hazards, failed gated checks and creature attacks. A proposed loss of the player's health is rejected.
- No action carries free text, so everything the model can put on the board is an identifier or an enum value.
