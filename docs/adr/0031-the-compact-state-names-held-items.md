---
status: accepted
date: 2026-12-22
---

# The compact state names the items creatures hold

[0022](0022-every-model-call-has-a-deadline-and-a-token-ceiling.md) lists what the compact state holds: each creature with the identifiers of the items it holds, and each board item with its name, effect kind and position. A held item therefore has no name, so for "take the goblin's ring" the model cannot tell which identifier is the ring.

The compact state lists every item in the room, held ones too, with its identifier, name and effect kind. A board item also has its position. A held item has none, and its holder lists its identifier.

The key takes no inventory slot, so 0022's inventory does not cover it. Once the player holds it, the player's part of the compact state lists it by identifier and name.

## Considered options

- **Identifiers only, as 0022 says.** Turned down: the model has to guess whenever a creature holds more than one item, or one sentence could mean a held item or a board item.

## Consequences

- The largest compact state grows by one short entry for each held item, inside the input ceiling.
- The rest of 0022 stands.
