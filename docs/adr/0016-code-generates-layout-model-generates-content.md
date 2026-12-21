---
status: accepted
date: 2026-12-21
---

# Code generates a room's layout; the model generates its content

The server generates each room's walls, floor and exit from a seed. The model is asked only for the room's content, as a room manifest in a fixed JSON shape. The server validates the manifest and places everything itself.

## The manifest

One model call returns:

- a theme;
- an intro line of one or two sentences;
- one to three creatures, each with a name, a role tag, a sprite, a disposition, a line of personality, a health tier and the gold it carries;
- one to three items, each with a name, a sprite and an effect from a fixed list;
- one hazard from a catalogue;
- the exit obstacle: its kind, guard or lock, and the creature or item it refers to.

## Rules

- **Validation.** The obstacle must refer to a creature or item in the same manifest. The final room's obstacle must be a guard. Sprites are picked by identifier from the tileset's catalogue.
- **Placement.** The generator keeps a free tile next to the exit, and nothing is placed on it. The server places the content on legal tiles and guarantees a walkable path from the room's entry to every item, to a tile next to every creature, and to the tile next to the exit, treating every placed creature as blocking.
- **Generated ahead.** The next room's manifest is generated while the player is still in the current room. This is required, not optional. If it is not ready when the player crosses, a fallback manifest is used at once.
- **Fallback.** If a manifest fails validation after one retry, or its text fails the content check, the server uses a hand-written manifest from a small pool.

## Considered options

- **The model draws the tile map.** Turned down: small models produce broken or unwinnable maps, and a room could not be reproduced from a seed.
- **Hand-written rooms only.** Turned down: there would be nothing generated to show, and every run would be the same.

## Consequences

- Maps are always valid and a run is reproducible from its seeds, which keeps replays small ([0011](0011-event-log-in-the-actor-replays-in-r2.md)).
- The intro line costs no extra model call.
- A run never blocks on generation.
- When the exit opens, the player is placed on the next room's entry tile in the same step. Placement is not entering a tile, and the entry tile never holds a hazard. Every later action of that turn is rejected, and no world rule runs in either room ([0017](0017-turn-resolution-order.md)).
