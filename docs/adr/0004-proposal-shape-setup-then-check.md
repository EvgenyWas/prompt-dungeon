---
status: accepted
date: 2026-12-21
---

# A proposal is setup actions followed by a dice check

"Walk over to the door and pick the lock" has to walk first, take any hazard on the way, and only then roll. A flat list of actions cannot say that. So a proposal is one of three forms: empty; plain `actions`; or optional `setup` actions followed by an optional `check` with a success and a failure branch.

## Proposal forms

- **Plain:** `{ "actions": Action[] }`.
- **Nested:** `{ "setup"?: Action[], "check"?: { "difficulty": "easy"|"medium"|"hard"|"absurd", "mood": integer, "on_success": Action[], "on_failure": Action[] } }`.
- **Empty:** the received proposal has no action in any list, as in `{}`. An empty proposal means "not a command". A proposal with actions only in `on_failure` is not empty.

```json
{
  "setup": [
    { "type": "move_to", "entity": "player", "target": "exit" }
  ],
  "check": {
    "difficulty": "medium",
    "mood": 0,
    "on_success": [{ "type": "open_exit" }],
    "on_failure": []
  }
}
```

How a proposal is normalised, which actions need a roll, which may stand in `on_failure`, the caps, the order in which rules are tested and the order the server resolves a turn in are in [0017](0017-turn-resolution-order.md). Every named number is in [0018](0018-rule-numbers-are-named-starting-values.md).

## Identifiers and values

- **Identifiers.** `player`, `exit`, `c<n>` for creatures and `i<n>` for items, assigned by the server when it places the room's content. Numbers start at 1 and have no leading zeros. `c<n>` is local to the room and numbered in placement order. `i<n>` comes from a run-wide counter and is unique in the run; the two starting-kit items are `i1` and `i2`. Identifier order is numeric. A manifest's own `key` values ([0016](0016-code-generates-layout-model-generates-content.md)) are local to the manifest, are replaced by these identifiers at placement, and never appear in a proposal.
- **Display names** live only in the room manifest ([0016](0016-code-generates-layout-model-generates-content.md)).
- **No free text.** No action carries a free-text field, so every string in a proposal is an identifier or an enum value.
- **Loose values.** The schema keeps values loose: strings and integers, no bounds, no lists of names. Bounds live in rule code ([0005](0005-schema-strict-on-shape-loose-on-values.md)). The schema is defined once for server, browser and prompt ([0020](0020-one-schema-for-the-contract.md)).
- **Item effect kinds.** `heal`, `harm`, `key` and `trinket`. A `heal` item targets only the player and a `harm` item only a creature, by `HEAL_EFFECT` and `HARM_EFFECT`. A `trinket` cannot be used. Catalogue entries are content.
- **Reach.** "Next to" is orthogonal adjacency ([0006](0006-movement-by-named-target.md)). Moving a creature and `effect` need no reach: a lure or a shout works across the room.
- **Kinds.** An identifier of the wrong kind for its field is invalid.

## Actions

| `type` | Fields (type) | Validity rules of the single action |
|---|---|---|
| `move_to` | `entity` (id: player or creature), `target` (id: creature, item, exit or player) | A path exists to a free end tile: a board item's own tile, or a free tile next to a creature, the player or the exit (for the exit, the reserved exit tile); an item held by a creature counts as that creature ([0006](0006-movement-by-named-target.md)). The target is not the mover and not an inventory item |
| `step` | `entity` (id: player or creature), `direction` (`north`/`south`/`east`/`west`), `tiles` (integer) | `tiles` within `STEP_TILES_MIN..STEP_TILES_MAX`; moves as far as free tiles allow |
| `change_hp` | `entity` (id: player or creature), `by` (integer) | `by` is not 0. On a creature, `by` is negative and the player is next to it; on the player, see 0017 |
| `change_gold` | `from` (id), `to` (id), `amount` (integer) | The player is on exactly one side, a creature on the other; `amount` > 0; `from` holds it; the player is next to the creature |
| `give_item` | `item` (id), `to` (id: creature) | In the player's inventory; not the key; the player is next to the creature |
| `take_item` | `item` (id) | Not already in the inventory; on the board with the player on or next to its tile, or held by a creature next to the player; a free slot among `INVENTORY_SLOTS` unless it is the key |
| `use_item` | `item` (id), `target` (id: player or creature) | In the inventory; not the key; the effect kind fits the target; on a creature, the player is next to it |
| `set_disposition` | `entity` (id: creature), `disposition` (`hostile`/`neutral`/`friendly`) | The player is next to the creature |
| `remove_entity` | `entity` (id: creature or board item) | Not the player, the exit or the key. A creature: the player is next to it, and what it holds is removed with it. An item: it is on the board, and the player is on or next to its tile |
| `open_exit` | none | The player is next to the exit; the obstacle is cleared, as [0017](0017-turn-resolution-order.md) defines it (PRD 7.5) |
| `effect` | `name` (id from the effect catalogue), `at` (id: player, exit, creature or board item) | Cosmetic; changes no state. An `at` naming an inventory item or an item a creature holds is `invalid_value` |

`apply_curse` and `lift_curse` are reserved for the curses stage (PRD 7.2). The reason code for each failed rule, and which rule is tested first, are in 0017. Failing a reach rule is `out_of_reach`.

## Decision rule

The nested form is the default. Stage 1 measures both forms on the same model, with at least 100 sentences, at least 40 of which need a walk and then a roll. The flat form replaces the nested one only if the nested form misses the pass line of [0014](0014-models-chosen-by-bake-off.md) and the flat form passes it. The threshold is an estimate.

## Considered options

- **A flat action list with an optional check.** This was the first draft: `{ "actions": Action[], "check"?: { "difficulty", "mood", "on_failure" } }`. Turned down as the default because the walk and the roll cannot be ordered, but kept as the fallback. If adopted, it is normalised like plain, as in 0017, so the resolution order does not change.

## Consequences

- The nested form is harder for small models. Both forms go to the bake-off. If the nested one fails the pass line, the first thing to give way is `setup` ([0014](0014-models-chosen-by-bake-off.md)).
- Placement and identifiers are reproducible from the run's seeds and the stored manifests ([0021](0021-seeds-and-randomness.md)), so a replay names the same `c<n>` and `i<n>` as the live run.
