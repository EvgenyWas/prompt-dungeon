---
status: accepted
date: 2026-12-10
---

# The model proposes, the server decides

The language model never changes the game state. It returns a proposal: typed actions from a fixed list. The server validates each action, rolls the dice, applies what passes, and ends the run. This is the contract the whole project is built to demonstrate, and it is why an invited cheat cannot change the board.

## How the server validates

The server takes the proposal's actions one at a time. Each is validated against the state the previous one left, then applied or rejected. It checks, in this order:

1. **Shape.** The proposal matches the schema.
2. **References.** Every entity, item and sprite named exists.
3. **Rules.** Walls and bounds, reach and adjacency, inventory capacity, health and gold limits, the source rule, caps on how much one turn can change, one room transition per turn.
4. **Size.** A maximum number of actions per turn.

An invalid action is dropped and recorded with its reason. The valid ones still apply.

## What the server does on its own

- **Dice.** The server rolls. For a gated action, or any action aimed at a creature, it adds the check if the model left it out: the proposed actions become the success branch and the failure branch is empty. It sets the minimum difficulty for gated actions.
- **World rules.** After each counted turn it applies the fixed world rules, whatever the model proposed.
- **Endings.** It records a win, a loss or a timeout from the state. The model has no action that ends a run.
- **Failures.** A proposal call that fails or returns an unusable shape gets one retry, with the error fed back to the model. If that fails too, the turn is a "shrug" and nothing changes.

## Considered options

- **The model returns the new state.** Turned down: nothing would stand between a persuaded model and the board.
- **The model rolls the dice or reports the outcome.** Turned down: the odds would be whatever the player talked the model into.
- **The server judges whether an idea is plausible.** Turned down: that needs language understanding the server does not have. Plausibility is the model's judgement; the odds and the preconditions are the server's.

## Consequences

- Every rejection has a reason, and the inspector shows it.
- The contract is defined once and used by both the server and the browser.
- The server needs no memory of how the player earned something. It checks the state, not the story.
