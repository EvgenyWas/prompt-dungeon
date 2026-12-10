---
status: accepted
date: 2026-12-10
---

# The model names where to go, the server finds the path

The model never emits coordinates. Movement has two actions:

- `move_to`: an entity moves to a target (a creature, an item or the exit). It ends on an item's tile, or on a free tile next to a creature or the exit.
- `step`: an entity moves 1 to 8 tiles north, south, east or west.

The server finds the path with A* around walls and occupied tiles, allows up to the full room in one turn, applies every hazard tile crossed, and returns the path tile by tile so the browser animates each step.

## Considered options

- **Raw coordinates from the model.** Turned down: small models are poor at grid arithmetic, most proposed moves would be rejected, and the player would see a character that cannot walk to a door.

## Consequences

- The proposal prompt needs no map, only the names of what is in the room.
- The layout generator must keep the targets reachable ([0016](0016-code-generates-layout-model-generates-content.md)).
- Full-room reach makes a creature move a way to trap the player, so a creature move that would cut the player off from the key or the exit is rejected.
