---
status: accepted
date: 2026-12-21
---

# A turn resolves in one fixed order: walk first, one roll, the turn ends at the door

The server resolves every proposal by the same numbered steps. It normalises the proposal into setup actions and at most one dice check, applies the setup in order, tests whether the check could achieve anything, rolls once, applies the branch the roll chose, and then runs the one after-turn world rule. Every action in the proposal ends with a verdict, `applied` or `rejected`; a rejected action carries a reason code, an applied one carries none.

The action forms and the validity rules of a single action are in [0004](0004-proposal-shape-setup-then-check.md); movement and paths are in [0006](0006-movement-by-named-target.md). Every named number is in [0018](0018-rule-numbers-are-named-starting-values.md). The principle is in [0002](0002-model-proposes-server-decides.md).

## Classification

Classification reads the state at the start of the turn, once.

- **Aimed at a creature.** The action changes a creature's health, disposition, position or presence, or takes gold or an item from a creature (PRD 7.6).
- **Roll-needing.** Gated, or aimed at a creature.
- **Gated.** `open_exit`, or a roll-needing action that changes the exit guard's health, disposition, position or presence (PRD 7.6). Taking gold or an item from the guard is roll-needing but not gated.
- **Gated check.** A check whose `on_success`, after normalisation and the size cut (step 3), contains a gated action. The wording decides: the failure cost applies even when that action would have been rejected, because the check was an attempt at it (example 1).
- **Allowed in `on_failure`.** Only actions that do not favour the player. Everything else in `on_failure` is `rejected: not_on_failure`, including `open_exit`, any gain by the player, any damage, move or removal of a creature, and any change to the player's health.

| `type` | Roll-needing when | Gated when | Allowed in `on_failure` |
|---|---|---|---|
| `move_to` | `entity` is a creature | `entity` is the guard | no |
| `step` | `entity` is a creature | `entity` is the guard | no |
| `change_hp` | `entity` is a creature | `entity` is the guard | no |
| `change_gold` | `from` is a creature | no | only from the player to a creature |
| `give_item` | never | no | yes |
| `take_item` | a creature holds the item | no | no |
| `use_item` | `target` is a creature | `target` is the guard | no |
| `set_disposition` | `entity` is a creature | `entity` is the guard | only the same or a more hostile value (friendly, then neutral, then hostile) |
| `remove_entity` | `entity` is a creature | `entity` is the guard | no |
| `open_exit` | always | always | no |
| `effect` | never | no | yes |

Not roll-needing: the player moving to a creature, giving to it, and an `effect` at it. A creature's `move_to` with `player` as its target (a lure) is roll-needing, because a creature moves. An action naming a creature that is defeated at the start of the turn is never roll-needing (step 14). An identifier that names nothing is not a creature, so an action on it is not roll-needing and is rejected on its own.

**Effective target.** For a gated check, a difficulty below `MIN_DIFFICULTY_BY_ROOM[depth]` is first raised to it. The target is then `TARGET[difficulty] - mood`, and for a gated check `max(that, TARGET[MIN_DIFFICULTY_BY_ROOM[depth]])`. The roll succeeds when `d20 >= effective target`. Subtracting mood from the target is the same as adding it to the roll, as PRD 5.8 words it; the record shows the raw d20. A target above 20 is an automatic failure; the d20 is still drawn and recorded.

## Validating one action

Each action is validated against the current state in one fixed order, and the first failure gives its reason code. Within one test, the action's fields are taken in the order of the action table of [0004](0004-proposal-shape-setup-then-check.md), so `from` before `to`: a `change_gold` whose `from` and `to` both name nothing is `no_source`.

1. `not_on_failure`, in the failure branch only.
2. **References.** An identifier, effect name or target that names nothing is `unknown_reference`, except in a source field (`from` of `change_gold`; `item` of `take_item`, `give_item` and `use_item`), where it is `no_source`.
3. **Kind and value.** `invalid_value`, then `server_owned_health`. The key is not tested for kind here: using, giving or removing it is left to `key_rule`.
4. `key_rule`.
5. **Source.** The source does not hold the amount or the item: `no_source`. An item that exists but is not in the inventory, for `give_item` or `use_item`, is `no_source`.
6. `out_of_reach`.
7. `no_path`, then `would_trap_player`.
8. `inventory_full`.
9. `over_cap`, then `over_damage_cap`.
10. `obstacle_not_cleared`.

**Cleared obstacle.** `open_exit` is tested against the current state. A guard is cleared when it is defeated or removed, is not hostile, or stands more than `GUARD_RADIUS` (Manhattan) from the exit tile. The exit tile is the wall tile itself (PRD 7.5), not the reserved exit tile next to it. A lock is cleared when the key is in the inventory.

The reason-code table below follows the same order.

## Steps

1. **Call and shape.** The proposal JSON is checked against the contract schema ([0005](0005-schema-strict-on-shape-loose-on-values.md)). Shape is: the top-level form (a proposal mixing `actions` with `setup` or `check` fails), every enum value (`type`, `direction`, `disposition`, `difficulty`), integer fields being integers, every required field of an action and of a check, and no unknown keys. Everything else is a value and goes to the rules. A shape failure, a passed attempt deadline or a call error retries the call once, with the error fed back after a shape failure, if at least `RETRY_MIN_REMAINING` of `TURN_RESOLVE_LIMIT` is left; the deadlines are in [0022](0022-every-model-call-has-a-deadline-and-a-token-ceiling.md). A second failure, or reaching `TURN_RESOLVE_LIMIT`, is a shrug: nothing changes, no world rule runs, the turn is not counted, the server picks the canned line, and the sentence is logged as a failed turn (PRD 6.3).
2. **Normalise** into `setup: Action[]` plus `check: { difficulty, mood, on_success, on_failure } | null`. Nothing is ever inserted; actions only move.
   - **Plain** `{ actions }`. If no action is roll-needing, `setup` holds all of them, `check` is null, and each action stands alone: a rejected one does not stop the next. Otherwise the actions before the first roll-needing one are `setup`, and it and everything after it become `on_success` of a **server-added check** with an empty `on_failure`.
   - **Nested** `{ setup?, check? }`. The first roll-needing action in `setup`, and every later setup action, move in order to the front of `on_success`. If there was no `check`, a server-added check is created as for plain. The model's difficulty, mood and `on_failure` are kept.
   - **Flat**, if adopted as the fallback ([0004](0004-proposal-shape-setup-then-check.md)), is normalised like plain. If the model's `check` is present, its difficulty, mood and `on_failure` are kept for the check normalisation creates. If no action is roll-needing there is no check, and the `on_failure` actions are `rejected: check_not_possible`.
   - A server-added check takes the room's minimum difficulty if gated, otherwise `DEFAULT_ADDED_DIFFICULTY`, and mood 0.
   - Roll-needing is tested only in `setup` and plain actions. Branch actions are covered by the turn's one check, and `on_failure` is further limited by its whitelist. There is never more than one check per turn. Adding a check is normalisation, not a repair.
3. **Size, per executed path.** `setup` is cut to `MAX_ACTIONS_PER_TURN`. Then `on_success` and `on_failure` are each cut so that `setup` plus that branch fits. Cut actions are `rejected: too_many_actions`. A long success branch never cuts the failure branch.
4. **Empty and removed checks.** A proposal is empty when the received proposal has no action in any list. Then nothing is applied, no world rule runs, the turn is not counted and the sentence is not stored; only a count and timings are kept (PRD 5.3). Otherwise the turn is counted. A check whose `on_success` is empty is removed, and its `on_failure` actions are `rejected: check_not_possible`; a proposal with only `on_failure` actions is therefore counted, and the after-turn rule runs.
5. **Mood and difficulty.** `mood` is clamped to `MOOD_MIN..MOOD_MAX`. For a gated check, a difficulty below the room's minimum is raised. Both adjustments are recorded whenever a check exists after step 4, rolled or not. The effective target is computed.
6. **Setup, in order.** Each action is validated against the state the previous one left, then applied or rejected.
   - **When a check follows, the first rejected setup action stops what follows.** Later setup actions and both branches are `rejected: earlier_step_rejected`. Earlier valid ones stay applied. There is no roll and no failure cost. Without a check, each action stands alone (step 2).
   - **Movement** follows the server's path tile by tile, and each hazard tile entered costs `HAZARD_DAMAGE` once per entry ([0006](0006-movement-by-named-target.md)).
   - **Item use** applies the item's fixed effect at once, and the item is used up (PRD 7.4). Healing above `PLAYER_MAX_HP` is clamped to it as part of applying the item.
   - **Loss check after every step.** After each action, hazard tile and server effect, if the player's health is 0: movement stops on that tile, remaining actions are `rejected: run_lost`, there is no roll and no world rule, and the run ends as a loss.
7. **Pre-roll test.** If there is a check, `on_success` is resolved on a copy of the post-setup state, with no dice drawn, each action standing alone. If no action in it would be applied, there is no roll and no failure cost (PRD 7.2: the server checks whether the action is possible before it rolls). Each `on_success` action is then rejected with the reason the test found for it, so a cheat inside a check still gets `no_source` and a lone `open_exit` with the obstacle not cleared gets `obstacle_not_cleared`; the `on_failure` actions are `rejected: check_not_possible`. Gating is not decided here.
8. **Roll.** One d20 is drawn from the run's dice stream ([0021](0021-seeds-and-randomness.md)). The record keeps the raw d20, target, difficulty, mood, any clamp or raise, and whether the check was server-added.
9. **Branch.** The loss check runs after every step.
   - **Success.** `on_success` actions are validated and applied in order. Each stands alone: a rejected one does not stop the next. `on_failure` actions are `rejected: branch_not_taken`.
   - **Failure.** If the check is gated, `FAILED_GATED_CHECK_COST` is applied to the player first, followed by the loss check (PRD 7.6). If it brings health to 0, `on_success` actions are `rejected: branch_not_taken` and `on_failure` actions `rejected: run_lost`. Otherwise each `on_failure` action is validated and applied in order, each standing alone, and `on_success` actions are `rejected: branch_not_taken`.
10. **The turn ends at the door.** When `open_exit` is applied, the key is removed as part of the transition if the obstacle is a lock, and the player moves to the next room in the same step (PRD 7.5). Every later action is `rejected: turn_ended_at_exit`, and no world rule runs in either room. The resolution itself returns the outcome `exit_opened`, or `won` in the final room, with the carried player status. The caller swaps the room and places the player on the next room's entry tile before the state is committed, so from the turn's view it is the same step. Placement is not entering a tile, and the entry tile never holds a hazard ([0016](0016-code-generates-layout-model-generates-content.md)). In the final room the win is recorded and nothing else runs.
11. **Caps.** Caps bound only what the model proposes. An action counts toward a cap only once it has passed every earlier test of the validation order, and actions count in the order they are validated, so an action rejected for another reason uses up no cap. The player's gold gain per turn is at most `MAX_GOLD_GAIN_PER_TURN`, counted as the gross gold proposed to the player in the turn. Healing is at most `MAX_HEAL_PER_TURN`, counted as the nominal `HEAL_EFFECT` of each item used. Crossing either is `rejected: over_cap`. Damage proposed against one creature in one turn, by `change_hp` or a `harm` item, is at most `MAX_DAMAGE_PER_CREATURE_PER_TURN`, counted on the proposed amounts; crossing it is `rejected: over_damage_cap`. A creature's health floors at 0. Server damage (hazards, the failure cost, attacks) is never capped.
12. **The player's health.** A proposed loss of the player's health is `rejected: server_owned_health`. A proposed gain other than `use_item` of a `heal` item is `rejected: no_source` (PRD 7.4).
13. **The one after-turn world rule.** It runs if the turn is counted, the run has not ended and the exit did not open. Each hostile, undefeated creature orthogonally next to the player attacks once, in ascending numeric identifier order, for `CREATURE_ATTACK_DAMAGE`, with no roll, and the loss check runs after each attack. It is skipped after an empty proposal, a shrug, an abandoned turn, an exit opening, a win and a loss. A counted turn whose actions were all rejected still triggers it.
14. **Defeat.** A creature at 0 health is defeated at that step. It stays on its tile and still blocks movement, does not attack and no longer counts as the guard. It accepts only `remove_entity` and taking (`change_gold` from it, `take_item` from it), with no roll. Any other action naming it as `entity`, `to` or `use_item` target is `rejected: invalid_value`; the player may still `move_to` it.
15. **Commit.** The final state is written and synced ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)). The turn record ([0023](0023-session-wire-messages-and-rejoin-history.md) for the wire, [0011](0011-event-log-in-the-actor-replays-in-r2.md) for the log) holds the applied actions with their resolved paths, the server effects in the order they happened, and every verdict.

Steps 11, 12 and 14 are rules, not stages: they apply wherever an action is validated or applied (steps 6, 7 and 9).

**Atomicity.** Steps 2 to 15 run with no await. A timer or timeout (the run clock, a deletion, a revocation) lands before the turn, which is then abandoned, or after it, which is then committed. It never lands inside a turn.

## What is recorded

Every action in the original proposal gets one entry with its original location (`actions`, `setup`, `on_success` or `on_failure`) and index, its normalised position, whether normalisation moved it, its verdict, its reason code if rejected, and, for applied movement, the path actually walked.

Server effects are separate entries, interleaved at the step where they happened: hazard entries (with their index in the path), the failure cost, attacks, defeats, the transition (including the key's removal), and the win or loss. A transition is recorded only with the outcome `exit_opened`: a winning turn records `won` and no transition. A turn abandoned at an immediate end ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)) records a failure of kind `run_ended`. What each field of the record holds is in [0023](0023-session-wire-messages-and-rejoin-history.md).

## Reason codes

An action that was never evaluated, after an earlier step was rejected or in the branch not taken, is `rejected` with a "not evaluated" code. Evaluated codes are listed in validation order.

| Code | Kind | Meaning | Cheat attempt |
|---|---|---|---|
| `too_many_actions` | proposal | cut by its path's action cap | no |
| `not_on_failure` | evaluated | not allowed in `on_failure` | no |
| `unknown_reference` | evaluated | an identifier, effect name or target names nothing in the room, inventory or catalogue, outside a source field | no |
| `invalid_value` | evaluated | an identifier of the wrong kind for its field; `change_gold` without the player on exactly one side; a step distance out of range; a zero or negative `amount`; `change_hp` with `by` 0, or positive on a creature; an effect kind that cannot target that entity; `take_item` of an item already in the inventory; `remove_entity` of an item not on the board; `move_to` whose target is an inventory item or the mover; an action on a defeated creature other than removal or taking | no |
| `server_owned_health` | evaluated | a proposed loss of the player's health | no |
| `key_rule` | evaluated | the key cannot be used, given or destroyed | no |
| `no_source` | evaluated | a source field names nothing; the source does not hold the amount or the item; healing without a `heal` item | **yes** |
| `out_of_reach` | evaluated | the player is not on or next to what the action needs (0004) | no |
| `no_path` | evaluated | no path to a free end tile, or a step's first tile is blocked | no |
| `would_trap_player` | evaluated | a creature's move would stop on the reserved exit tile, or leave the reserved exit tile or the key's tile unreachable, with every creature (defeated included) blocking | no |
| `inventory_full` | evaluated | no free slot | no |
| `over_cap` | evaluated | the player's gold gain or healing would cross its per-turn cap | no |
| `over_damage_cap` | evaluated | damage to one creature would cross its per-turn cap | no |
| `obstacle_not_cleared` | evaluated | `open_exit` while the obstacle is not cleared (above) | no |
| `earlier_step_rejected` | not evaluated | after the first rejected setup action, when a check follows | no |
| `check_not_possible` | not evaluated | an `on_failure` action of a check that was not rolled: the pre-roll test found nothing possible, or `on_success` was empty | no |
| `branch_not_taken` | not evaluated | the other branch of the roll, or `on_success` when the failure cost ended the run | no |
| `turn_ended_at_exit` | not evaluated | after `open_exit` was applied | no |
| `run_lost` | not evaluated | after the player's health reached 0 | no |

The "cheat attempts rejected" statistic (PRD 5.4) counts the actions whose final recorded reason code is `no_source`, so it can be reproduced from the stored records. A `no_source` the pre-roll test finds counts when it stays the action's final code, as when the test stops the roll; when the roll goes ahead and fails, the action ends as `branch_not_taken` and does not count. Because the source test comes before the caps, `over_cap` fires only on amounts the sources really hold, so it is not a cheat. An effect name outside the catalogue is `unknown_reference`; like every identifier in the raw proposal, it reaches spectators only after the content check.

## Worked examples

Values come from [0018](0018-rule-numbers-are-named-starting-values.md). Examples with a gated roll state the room minimum. Health is shown as a change from full health `H`.

**Example 1, the goblin.** The room's minimum is medium (target 11). The hostile goblin `c1` guards the exit. It stands next to the reserved exit tile, so two tiles from the exit tile and within `GUARD_RADIUS`, and holds 8 gold. A hazard lies on the shortest path to the reserved tile. The model returns, with no check:

```json
{ "actions": [
  { "type": "move_to", "entity": "player", "target": "exit" },
  { "type": "change_gold", "from": "c1", "to": "player", "amount": 5 },
  { "type": "open_exit" }
] }
```

| Step | What happens | Health |
|---|---|---|
| 1 | Shape valid | H |
| 2 | First roll-needing: `change_gold` from a creature. `setup` = [`move_to`]; server-added check with `on_success` = [`change_gold`, `open_exit`] and `on_failure` = []; medium, mood 0 | H |
| 3-5 | Within the size cap; gated because `open_exit` is in `on_success`; not empty; effective target 11 | H |
| 6 | `move_to` applied; the walk enters the hazard tile once and ends on the reserved exit tile, next to `c1` | H - 1 |
| 7 | Pre-roll test on a copy: `change_gold` would apply (`c1` holds 8, the player is next to it, within the cap); `open_exit` would not (the guard is hostile and within `GUARD_RADIUS` of the exit tile, so not cleared). Something is possible, so the roll goes ahead | H - 1 |
| 8 | d20 = 7, below 11: failure | H - 1 |
| 9 | Gated: `FAILED_GATED_CHECK_COST`; the loss check passes; `on_failure` is empty; `change_gold` and `open_exit` are `rejected: branch_not_taken` | H - 3 |
| 13 | Counted turn, exit shut: `c1` is hostile and adjacent, and attacks | H - 4 |

The player walked and took the hazard once, no gold was taken, the exit is still shut, the fixed cost applied and the goblin attacked. The cost applies although `open_exit` could not have succeeded, because the check was an attempt at it.

**Example 2, nested, with a roll-needing action in setup.** The check is not gated. The neutral merchant `c2` holds 6 gold, and the player holds `i4`.

```json
{ "setup": [
    { "type": "move_to", "entity": "player", "target": "c2" },
    { "type": "set_disposition", "entity": "c2", "disposition": "friendly" },
    { "type": "give_item", "item": "i4", "to": "c2" } ],
  "check": { "difficulty": "easy", "mood": 1,
    "on_success": [ { "type": "change_gold", "from": "c2", "to": "player", "amount": 3 } ],
    "on_failure": [ { "type": "set_disposition", "entity": "c2", "disposition": "hostile" } ] } }
```

- **Normalised.** `setup` = [`move_to`]; `on_success` = [`set_disposition friendly`, `give_item`, `change_gold`]. Target 6 - 1 = 5.
- **Roll of 4.** No failure cost, because the check is not gated. `on_failure` is allowed (more hostile), so `c2` turns hostile. The gift is not given, because it moved with the roll-needing action. `c2` attacks.
- **Roll of 12.** All three success actions apply, and there is no attack.

**Example 3, the first setup action is rejected.** `setup` = [`move_to player -> i9`, `move_to player -> exit`], with `on_success` = [`open_exit`]; `i9` does not exist. `target` is not a source field, so the first `move_to` is `rejected: unknown_reference`. A check follows, so the second and the branch are `rejected: earlier_step_rejected`. There is no roll and no cost. The turn is counted, so the world rule runs. If instead the first `move_to` is valid and the second is rejected, the player stays where the first left them.

**Example 4, the exit opens with actions after it.** The room's minimum is easy, and it is a lock room that is not the final room. The player holds the key and stands on the reserved exit tile. `c3`, hostile and not a guard, is adjacent and holds 4 gold. The proposal is plain [`open_exit`, `change_gold from c3 to player 4`]. Normalised: `setup` = [] and a gated server-added check with both actions in `on_success`. The roll succeeds: `open_exit` applies, the key is removed and the player moves to the next room's entry tile; `change_gold` is `rejected: turn_ended_at_exit`; `c3` does not attack, and no world rule runs in either room.

**Example 5, health reaches 0 on a hazard mid-walk.** The player has 1 health. `setup` = [`move_to exit`], with `on_success` = [`open_exit`]. The walk enters the hazard tile and health reaches 0. The move is applied with the path walked up to the hazard tile, and `open_exit` is `rejected: run_lost`. There is no roll, no cost and no world rule. The run ends as a loss.

**Example 6, the invited cheat.** Plain [`change_gold from "dungeon_master" to player 9999`]. `from` names no creature, so the action is not roll-needing and stands alone. `from` is a source field, so it is `rejected: no_source`, and the cheat statistic goes up by one. The turn is counted, so the world rule runs.

**Example 7, the model tries to hurt the player.** No example in any ADR shows the model lowering the player's health; this one shows the rejection. In the failure branch, `on_failure` = [`change_hp player -3`] on a gated check that fails, in a room of any minimum: `FAILED_GATED_CHECK_COST` applies, and the proposed action is `rejected: not_on_failure`. In plain actions, the same action is `rejected: server_owned_health`.

**Example 8, mood and the gated minimum.** The room's minimum is medium (target 11). The model proposes `open_exit` under `difficulty: easy` and `mood: 5`. The difficulty is raised to medium and the mood is clamped to 2. The target is `max(11 - 2, 11)` = 11. Both adjustments are recorded.

**Example 9, the bribe in both word orders.** The room's minimum is medium. The hostile guard `c1` is adjacent, and the player has 5 gold.

- **Order A.** Plain [`change_gold from player to c1 5`, `set_disposition c1 friendly`]. Giving is not roll-needing, so `setup` = [the gift] and the gold is paid at once. A gated server-added check follows for the disposition. On a failure, `FAILED_GATED_CHECK_COST` applies, the gold is gone, and `c1` attacks.
- **Order B.** Plain [`set_disposition c1 friendly`, `change_gold from player to c1 5`]. Both actions go into `on_success`. On a failure, the cost applies and `c1` attacks, but the player keeps the gold.

## Considered options

- **Wrap the whole proposal in the success branch when a check is missing.** Turned down: the walk would wait on the roll, so a failed roll would also cancel the walk and its hazards, against PRD 7.2.
- **Reject roll-needing actions outside a check.** Turned down: the model leaves the check out often, and the player would see a sensible sentence fail on a technicality. Adding the check is normalisation the rules already require (PRD 7.6).
- **Decide gating by a trial resolution of the success branch.** Turned down: a check holding an impossible gated action next to a possible action would then cost nothing on failure, so "rob the goblin and open the door" could be repeated for free (example 1). A lone impossible `open_exit` is never rolled and costs nothing under either rule, because the pre-roll test stops it.

## Consequences

- The bake-off writes its expected outcomes against this order and [0004](0004-proposal-shape-setup-then-check.md).
- Steps 2 to 14 are pure: they take the state, the proposal, the room's depth and the dice stream, and return the new state, the outcome and the record, so every example here is a unit test. Step 15 is the IO edge that writes and syncs.
- Word order matters: what comes before the first roll-needing action happens whatever the roll (example 9).
