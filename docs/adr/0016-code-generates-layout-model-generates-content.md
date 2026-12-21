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

Every named number is in [0018](0018-rule-numbers-are-named-starting-values.md); the seeds and the draws are in [0021](0021-seeds-and-randomness.md).

- **Layout.** The room is `GRID_WIDTH` x `GRID_HEIGHT` tiles, generated from the room seed. It has one **entry tile**, a floor tile where the player is placed on arrival, and one exit. The exit is a wall tile whose only floor neighbour is the **reserved exit tile**. The Manhattan distance from the entry tile to the reserved exit tile is at least `MIN_ENTRY_EXIT_DISTANCE`. In the empty room every floor tile is reachable from the entry tile.
- **Validation.** A manifest is checked against its schema ([0020](0020-one-schema-for-the-contract.md)) and then these rules; a manifest that breaks any of them fails validation.
  - `CREATURES_PER_ROOM` creatures and `ITEMS_PER_ROOM` items.
  - Every name at most `NAME_MAX_CHARS` characters, and the intro line at most `INTRO_MAX_CHARS`.
  - Each creature's gold within `CREATURE_GOLD_MIN..CREATURE_GOLD_MAX`.
  - Sprites, the hazard, item effects and health tiers are picked by identifier from their catalogues.
  - The obstacle refers to a creature or item in the same manifest. A guard's disposition is hostile. A lock's item has the effect kind `key`, and no other item does. The final room's obstacle is a guard.
  - Fallback rooms are hand-written manifests and pass the same validator; a test runs it over the whole pool.
- **Placement.** The server places the content in a fixed order, each on a tile drawn uniformly from the tiles legal at that moment with the room's stream: first the `HAZARD_TILES` hazard tiles, then the creatures in manifest order, then the board items in manifest order. Creature identifiers `c<n>` follow that order, and item identifiers continue the run's counter in it ([0004](0004-proposal-shape-setup-then-check.md)), so the same seed and manifest give the same room.
  - The entry tile and the reserved exit tile never hold a hazard, a creature or an item. No two placed things share a tile.
  - The guard stands within `GUARD_RADIUS` (Manhattan) of the reserved exit tile.
  - A tile is legal only if, with every placed creature blocking as in [0006](0006-movement-by-named-target.md), the player can still walk from the entry tile to the reserved exit tile, to every board item's tile, and to a free tile next to every creature. Hazards do not block.
  - If no legal tile remains for something, the layout is generated again from the next draws of the same stream, so the result still depends only on the room seed and the manifest.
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
