---
status: accepted, revisited after the stage 1 bake-off
date: 2026-12-10
---

# A proposal is setup actions followed by a dice check

"Walk over to the door and pick the lock" has to walk first, take any hazard on the way, and only then roll. A flat list of actions cannot say that. So a proposal is one of three shapes: empty; plain `actions` with no dice; or optional `setup` actions followed by a `check` with a success and a failure branch.

A sketch, not the final schema:

```json
{
  "setup": [
    { "type": "move_to", "entity": "player", "target": "exit" }
  ],
  "check": {
    "difficulty": "medium",
    "mood": 0,
    "on_success": [{ "type": "open_exit" }],
    "on_failure": [{ "type": "change_hp", "entity": "player", "by": -2 }]
  }
}
```

- **Setup runs first.** The server applies `setup`, including every hazard tile crossed. Only then does it check the preconditions of the check and roll.
- **A rejected setup stops the check.** If any setup action is rejected, the dice are not rolled and both branches are dropped, each recorded with the reason.
- **Mood.** `mood` is the narrator's bias, an integer from -2 to +2 added to the roll.
- **Empty.** An empty proposal means "not a command". Nothing is applied or stored.

Action types: `move_to`, `step`, change health, change gold, give or take an item, use an item, change a creature's disposition, remove an entity, open the exit, play a one-shot visual effect. The curses stage adds apply a curse and lift a curse. The final list and schema are left to the builder.

## Considered options

- **A flat action list with an optional check.** This was the first draft. Turned down as the default because the walk and the roll cannot be ordered, but kept as the fallback.

## Consequences

- The nested shape is harder for small models. Both shapes go to the bake-off. If the nested one fails the pass line, the first thing to give way is `setup` ([0014](0014-models-chosen-by-bake-off.md)).
