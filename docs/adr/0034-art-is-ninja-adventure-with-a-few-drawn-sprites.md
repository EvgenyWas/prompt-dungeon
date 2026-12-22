---
status: proposed
date: 2026-12-22
---

# The art is the CC0 Ninja Adventure set, darkened, with a few sprites drawn for the game

Every sprite comes from one pack, [Ninja Adventure](https://pixel-boy.itch.io/ninja-adventure-asset-pack) by Pixel-boy and AAA, except the few it lacks, which are drawn for this repo and also released as CC0. Sprites are 16x16 pixels.

## How

- **Licence.** The pack's page says its assets are released under CC0, and `LICENSE.txt` in the archive is the full CC0 1.0 text. Both were read on 2026-12-21. The licence text is committed next to the art. Credit is not required; the README gives it anyway.
- **Drawn here.** `croissant`, `bread`, `torch`, `mushroom` and the `acid` hazard.
- **Darker by tint.** Floors and walls are tinted and lit when drawn ([0033](0033-the-board-is-drawn-with-pixijs.md)). Characters and items keep their original colours, so they stand out.
- **One sheet.** `tools/art/build.py` packs the chosen sprites into one PNG and one JSON index. The chosen source sprites, the script and its output are all committed. Neither the app build nor CI runs the script. It is Python with Pillow, a deliberate exception to the TypeScript rule of [0019](0019-toolchain-language-and-repo-layout.md): Node cannot decode a PNG without a new dependency. It also adds `tools/art/` and `src/app/art/` to that record's layout.
- **Identifiers name what the picture shows**, or the nearest thing the pack has: `rat` is its hamster. The app maps each catalogue identifier to a sprite. The pack's own names never leave that map, because several are misleading: its `Mouse` looks like an acorn. A test fails if an identifier has no sprite.
- **Catalogues only grow**, since replays hold their identifiers ([0011](0011-event-log-in-the-actor-replays-in-r2.md), [0020](0020-one-schema-for-the-contract.md)). The picture behind an identifier may improve, but must stay the same kind of thing.
- **Fonts.** Monogram extended and Pixel Operator Mono (CC0), Jersey 10 and Tiny5 (SIL Open Font License 1.1), each committed with its licence. The CC0 requirement of the PRD covers the art, not the fonts.

## Considered options

- **Kenney Tiny Dungeon, Tiny Town and Tiny Creatures (CC0).** The widest choice, with about 190 creatures. Turned down: it has no animation frames, so characters would hop between tiles.
- **0x72 DungeonTileset II.** The best dungeon mood. Turned down: about 23 creatures, few items besides weapons, and a CC0 statement on its page only, with no licence file.
- **Dungeon Crawl Stone Soup tiles (CC0).** Turned down: 32 pixels, no animation, and a dated look.
- **Several packs mixed.** Turned down: outlines and palettes differ, and each pack is one more licence to track.

## Consequences

- People and monsters have four walk frames in each of four directions. Animals have two frames in one direction.
- The pack is Japanese in flavour. Its ninjas are left out, but some of it still shows: the `guard` wears a straw hat.
- Not every monster has a defeated frame, so a defeated creature is drawn lying on its side and greyed.
- A new catalogue entry needs a sprite in the pack or a new drawing.
