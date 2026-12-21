---
status: accepted
date: 2026-12-21
---

# The model names where to go, the server finds the path

The model never emits coordinates. Movement has two actions, with their fields in [0004](0004-proposal-shape-setup-then-check.md):

- `move_to`: an entity moves to a target (a creature, an item, the exit, or the player). It ends on a board item's own tile, or on a free tile next to a creature, the player or the exit; an item held by a creature counts as that creature.
- `step`: an entity moves `STEP_TILES_MIN` to `STEP_TILES_MAX` tiles north, south, east or west ([0018](0018-rule-numbers-are-named-starting-values.md)).

The server finds the path with a breadth-first search, allows up to the full room in one turn, and returns the path tile by tile so the browser animates each step.

## Rules

- **Coordinates.** A position is `[x, y]`, zero-based, with the origin at the top-left tile; `x` grows to the east and `y` to the south, so `north` is `y - 1`. A `path` lists the tiles entered, in order, without the start tile, and a `pathIndex` is an index into that list. The synced state ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)) and the turn record ([0023](0023-session-wire-messages-and-rejoin-history.md)) use this form.
- **Adjacency** is orthogonal. "Within two tiles" means a Manhattan distance of at most 2.
- **Blocking.** Walls, the exit tile, the player and every creature, defeated ones included, block movement. Items and hazards do not.
- **End tiles.** For an item on the board, its own tile. For a creature or the player, any free tile next to it. For the exit, the reserved exit tile ([0016](0016-code-generates-layout-model-generates-content.md)). An item held by a creature counts as that creature.
- **Deterministic paths.** The search expands orthogonal neighbours in the order north, east, south, west; the path to the first end tile reached wins. Hazards do not change the path. A mover already on an end tile gets an empty path and the move is applied with zero tiles.
- **No path.** A `move_to` with no path to a free end tile, or a `step` whose first tile is blocked, is rejected `no_path`. Otherwise a `step` goes as far as free tiles allow.
- **Hazards on entry.** Each tile entered that holds a hazard costs `HAZARD_DAMAGE` to whoever enters it, player or creature, once per entry. Standing on a hazard, or starting a move on one, costs nothing.
- **Where a mover stops.** Before applying a move, the server computes where the mover actually stops: its end tile, or the hazard tile where its health reaches 0. The move is applied with the path actually walked. A creature that reaches 0 health on a hazard is defeated there.
- **No trapping.** A creature's `move_to` or `step` is rejected `would_trap_player` if the tile where it stops is the reserved exit tile, or leaves the reserved exit tile or the key's tile unreachable for the player, counting every creature, defeated ones included, as blocking.

## Considered options

- **Raw coordinates from the model.** Turned down: small models are poor at grid arithmetic, most proposed moves would be rejected, and the player would see a character that cannot walk to a door.
- **A\* with a tie-break.** Turned down: neighbour order alone does not fix which of several equal-cost paths or end tiles A\* picks, so two correct implementations could walk different tiles and take different hazard damage. On a board this small a breadth-first search is as cheap.

## Consequences

- The proposal prompt needs no map, only the names of what is in the room.
- The layout generator must keep the targets reachable ([0016](0016-code-generates-layout-model-generates-content.md)).
- Where movement sits in the turn, and what happens when the player's health reaches 0 mid-walk, is in [0017](0017-turn-resolution-order.md).
