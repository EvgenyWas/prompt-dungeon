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
- one to three items, each with a name, a sprite, an effect from a fixed list and, optionally, the creature that holds it, referred to as the exit obstacle refers to a creature;
- one hazard from a catalogue;
- the exit obstacle: its kind, guard or lock, and the creature or item it refers to.

**`RoomManifest`**, in the contract module, in TypeScript notation, every object strict:

- `theme: string`, `intro: string`, `hazard: string`.
- `creatures: { key: string, name: string, tag: string, sprite: string, disposition: "hostile" | "neutral" | "friendly", personality: string, tier: string, gold: number }[]`, where `tag` is the role tag, `tier` the health tier and `gold` an integer.
- `items: { key: string, name: string, sprite: string, effect: string, holder?: string }[]`.
- `obstacle: { kind: "guard" | "lock", ref: string }`.

A `key` is a string local to the manifest and unique in it; `holder` and `ref` name a `key` of the same manifest. At placement each creature and item gets its identifier ([0004](0004-proposal-shape-setup-then-check.md)); keys never reach a proposal or the synced state, but stay in the stored manifest, which the replay publishes, so they are checked with the manifest's text ([0013](0013-content-check-after-the-turn.md)). `sprite`, `effect`, `hazard` and `tier` are catalogue identifiers, checked by validation, not by the schema ([0020](0020-one-schema-for-the-contract.md)). The theme and the intro are free text.

## Rules

Every named number is in [0018](0018-rule-numbers-are-named-starting-values.md); the seeds and the draws are in [0021](0021-seeds-and-randomness.md).

- **Layout.** The room is `GRID_WIDTH` x `GRID_HEIGHT` tiles, generated from the room seed. It has one **entry tile**, a floor tile where the player is placed on arrival, and one exit. The exit is a wall tile whose only floor neighbour is the **reserved exit tile**. The Manhattan distance from the entry tile to the reserved exit tile is at least `MIN_ENTRY_EXIT_DISTANCE`. In the empty room every floor tile is reachable from the entry tile. Within these constraints the wall pattern, and where the entry and the exit sit, are the generator's own choice; the first implementation's generator is that of replay version 1, and a later change to it follows the replay-version rule of [0011](0011-event-log-in-the-actor-replays-in-r2.md).
- **Validation.** A manifest is checked against its schema ([0020](0020-one-schema-for-the-contract.md)) and then these rules; a manifest that breaks any of them fails validation.
  - `CREATURES_PER_ROOM` creatures and `ITEMS_PER_ROOM` items.
  - Every name, every key, the theme and every role tag at most `NAME_MAX_CHARS` characters, every personality line at most `PERSONALITY_MAX_CHARS`, and the intro line at most `INTRO_MAX_CHARS`.
  - Keys are unique in the manifest.
  - Each creature's gold within `CREATURE_GOLD_MIN..CREATURE_GOLD_MAX`.
  - Sprites, the hazard, item effects and health tiers are picked by identifier from their catalogues. Creatures and items have separate sprite catalogues: a creature names a creature sprite and an item an item sprite, and an identifier from the other catalogue makes the manifest invalid.
  - The obstacle's `ref` names a creature for a guard and an item for a lock. A guard's disposition is hostile. A lock's item has the effect kind `key`, and no other item does, so in a guard room no item has it. An item's holder is a creature of the same manifest. The key has no holder: it is always placed on the board (PRD 7.5). The final room's obstacle is a guard, and its tier is `FINAL_GUARDIAN_TIER`.
  - Fallback rooms are hand-written manifests and pass the same validator; a test runs it over the whole pool.
- **Placement.** The server places the content in a fixed order, each on a tile drawn uniformly from the tiles legal at that moment with the room's stream, as `below(k)` ([0021](0021-seeds-and-randomness.md)) over the `k` legal tiles listed in row order, `y` ascending then `x` ascending, so every implementation picks the same tile: first the `HAZARD_TILES` hazard tiles, then the creatures in manifest order, then the board items in manifest order. Creature identifiers `c<n>` follow that order, and item identifiers continue the run's counter in it ([0004](0004-proposal-shape-setup-then-check.md)), so the same seed and manifest give the same room. A held item takes no tile: it goes to its creature's items, and takes its identifier after the board items, in manifest order.
  - The entry tile and the reserved exit tile never hold a hazard, a creature or an item. No two placed things share a tile.
  - The guard stands within `GUARD_RADIUS` (Manhattan) of the exit tile, the wall tile itself (PRD 7.5), so it blocks the exit from the moment the room loads ([0017](0017-turn-resolution-order.md)). A tile farther away is not legal for it, so when no tile within the radius is legal, the rule below generates the layout again.
  - A tile is legal only if, with every placed creature blocking as in [0006](0006-movement-by-named-target.md), the player can still walk from the entry tile to the reserved exit tile, to every board item's tile, and to a free tile next to every creature. Hazards do not block.
  - If no legal tile remains for something, the layout is generated again from the next draws of the same stream, so the result still depends only on the room seed and the manifest.
- **Room 1 is always a fallback room,** placed when the actor is initialised, so a run starts without waiting for a model ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)).
- **Generated ahead.** Every later room's manifest is generated while the player is still in the room before it. This is required, not optional. Room 2's manifest call starts when the player's state socket first connects, and room `d + 1`'s when the player enters room `d`, up to `ROOMS_PER_RUN`. The call is made only if, with its `MANIFEST_RETRIES` retries, at least `CALLS_RESERVED_PER_TURN` of the run's calls would still be left after it ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)); otherwise that room is a fallback room, decided at that moment. A manifest is ready once it has passed validation and its content check. If it is not ready when the player crosses, a fallback manifest is used at once and a late answer is discarded. Deadlines and prompt inputs are in [0022](0022-every-model-call-has-a-deadline-and-a-token-ceiling.md).
- **Fallback.** If a manifest still fails validation after `MANIFEST_RETRIES` retries, its text fails the content check, or the call was not made, the server uses a hand-written manifest from a small pool. The fallback for depth `d` is the uniform pick `below(k)` ([0021](0021-seeds-and-randomness.md)) among the `k` pool entries that are valid at that depth (for the final room, those whose obstacle is a guard of `FINAL_GUARDIAN_TIER`), taken on the stream keyed by draw `d` of the fallback stream, whose own key is draw `ROOMS_PER_RUN + 1` of the run-seed stream. The same run seed therefore gives the same fallback rooms. Hand-written text needs no content check.
- **Fallback reason.** Each room's row records why it is a fallback ([0011](0011-event-log-in-the-actor-replays-in-r2.md)): `first_room` for room 1; `no_calls` when the call was not made; `blocked` when the manifest's content check blocked it, which also holds the run ([0013](0013-content-check-after-the-turn.md)); `invalid` when the last attempt returned an answer that failed validation; and `late` for anything else that left no ready manifest at the crossing, passed deadlines and call errors included. A generated room has none.

## Considered options

- **The model draws the tile map.** Turned down: small models produce broken or unwinnable maps, and a room could not be reproduced from a seed.
- **Hand-written rooms only.** Turned down: there would be nothing generated to show, and every run would be the same.

## Consequences

- Maps are always valid and a run is reproducible from its seeds, which keeps replays small ([0011](0011-event-log-in-the-actor-replays-in-r2.md)).
- The intro line costs no extra model call.
- A run never blocks on generation.
- When the exit opens, the player is placed on the next room's entry tile in the same step. Placement is not entering a tile, and the entry tile never holds a hazard. Every later action of that turn is rejected, and no world rule runs in either room ([0017](0017-turn-resolution-order.md)).
