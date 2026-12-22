# Game screen design

Date: 2026-12-22. Status: waiting for the owner's approval.

## Intent

The game screen has two jobs. It has to be fun to look at while a sarcastic narrator reacts to what the player says, and it has to show that the server, not the model, decides what happens (PRD 2 and 5.6). The dungeon comes first; the inspector stays quiet until it has something worth seeing.

The mood is **dark but deadpan**: a dungeon that takes itself seriously, so the sarcasm lands by contrast.

**Prototype.** The look is in a throwaway project outside this repo, `prompt-dungeon-ui-prototypes`, next to it. Run `pnpm dev` there and open `http://localhost:5199`; it opens on the final look. Its code is not a starting point for `src/`. This document and the ADRs win wherever they differ from it.

## Goals

- The full desktop screen of PRD 5.6, for playing.
- The phone screen for spectators. Replays and the landing demo reuse its parts.
- A turn plays as visible steps, and can be cut short at any moment.
- Every catalogue identifier has a picture.

## Not in this work

- Live wiring. This work ends at the finished screen fed by fixture data. Sockets, and the connection, turn view, microphone and screen machines of ADR 0028, come with the session actor in build stage 2.
- The landing, sign-in, notice and admin pages, and the end screen.
- The scrubber. Playback is built so it can be added (build stage 5).
- Microphone capture and permission prompts. This work shows the microphone's state only.
- Curses and playing on a phone (optional stages).

## What would make it a failure

- Darkness, a name tag or an effect hides something the player has to act on.
- The screen suggests something the server did not do.
- A spectator sees text, or a hint that the player is speaking, before the content check.
- The board keeps the phone busy while nothing moves.

## Approaches

**Look.** Four looks of the same screen were built. The owner chose **Cartridge**, then asked for it darker.

| Look | For | Against |
|---|---|---|
| Torchlit (0x72) | Best atmosphere | Few creatures and items |
| Ledger (Kenney Tiny) | The narrator as a bored bureaucrat; most creatures | No walk frames |
| **Cartridge (Ninja Adventure)** | Real walking in four directions, most items, handheld-RPG windows | Bright, so it is darkened here |
| Woodcut (Kenney Tiny) | Most striking | Colour cannot help tell things apart |

**Renderer.** The same turn was built in Canvas 2D, Konva and PixiJS. The owner chose **PixiJS**, for torchlight and particles. The measurements and the trade-off are in [ADR 0033](../../adr/0033-the-board-is-drawn-with-pixijs.md), the art in [ADR 0034](../../adr/0034-art-is-ninja-adventure-with-a-few-drawn-sprites.md).

## Decided by the owner

1. Dungeon first. The inspector starts open but quiet, and lights up on a rejection or a roll.
2. The Cartridge look, darkened.
3. PixiJS, with torchlight and particles for the four effects in the first version.
4. One main art set, with the gaps filled by a few hand-drawn sprites.
5. The roll has its moment: the result waits for the board, the timings do not (see "When the result shows").
6. Earlier turns are read in the inspector.
7. A name tag shows the items a creature carries, but not its gold.
8. On a phone the board shows a number and a disposition icon per creature, with the rest in a list. PRD 5.6 is changed to allow it.

Everything below that is not in an ADR or the PRD is a proposal that this document's approval settles.

## Desktop screen

```
+--------------------------------+ +----------------+
| ######----  12/16   o 12  2/5  | | Under the hood |
+--------------------------------+ | timeline       |
|                                | | roll           |
|          board, 12 x 8         | | verdicts       |
|      name tags over it         | | raw proposal   |
+--------------------------------+ |                |
[ ][ ][ ][ ][ ][ ]  [key]          +----------------+
+---------------------------------------------------+
| (face)  The narrator's words                      |
+---------------------------------------------------+
| Listening   what the player said    Mute   Type   |
+---------------------------------------------------+
```

- **Board scale** on a desktop is the largest whole number of device pixels per art pixel that fits, never below 2 CSS pixels per art pixel. The board shrinks before text is cut.
- **Smallest supported window:** 1280x680. The longest allowed texts must fit there; past that the page scrolls. The prototype does not meet this yet.
- **Status:** health bar with its number, gold, and "Room 2 of 5". "Unchanged" shows beside the gold when the turn's record has a rejected `change_gold` and no applied one, and that turn is still the board's `lastTurn`.
- **Inventory:** six slots, and a separate place for the key. An item's name shows on hover, on keyboard focus and on tap. Items on the board show their name the same way, since the player has to say it.
- **Narrator:** a portrait and the text.
  - The room's intro line shows when the new room appears, for players and spectators alike. It follows the narration of the turn that opened the exit, in the same box.
  - Narration types out. When the next turn's board starts to move, the rest of it appears at once (PRD 5.3).
  - Waiting lines appear here while a turn resolves, for the player only.
- **Microphone state:** the labels and their order come from ADR 0009: hearing you, acting, thinking, listening, paused.
- **Player's line:** the interim transcript with a caret, then the locked sentence. "Type instead" swaps the line for a text field of at most 200 characters. Mute and the text field stay reachable at all times.
- **First-turn help:** the three example sentences of PRD 5.2 sit beside the microphone state until the first turn.

### Name tags

- Each creature has a tag with its name, role tag, disposition and health, and a small icon for each item it carries.
- Health is drawn as one pip per point left. The synced state holds no maximum, so none is shown.
- A creature's gold is not shown. It is still in the synced state, so this is a matter of play, not a secret.
- Disposition is always an **icon and a colour**: a triangle for hostile, a square for neutral, a heart for friendly.
- A tag tries eight places around its creature and takes the one that covers least. The exit and its reserved tile weigh most, then other creatures, then items. A thin line joins the tag to its creature when they are apart.
- A tag moves only when a playback step ends, not during a walk.
- A defeated creature lies on its side, greyed. Its tag says "defeated" in place of disposition and health.

### Inspector

It shows everything PRD 5.9 lists. The timeline, roll, verdicts and changed-field count are in view. The raw proposal, model names, early start, failures and retries sit behind "Raw proposal" and "Calls". It has a control to close it, and the browser remembers that choice.

- **Earlier turns:** "Previous" and "Next" step through the turns the browser holds, each with its sentence, narration and verdicts. After a reload that is the released history of ADR 0023. A new turn returns the inspector to the latest one. The board does not move; that is the scrubber's job.
- **Changed fields** are counted when a state arrives, by comparing it with the one before, and kept by `turnId`. A turn that came from history has no count, so none is shown.
- **A shrug** has no turn number and no verdicts. It shows as "No turn: the model gave no usable answer", with its failures.
- **A blocked turn** shows its replacement text and "Text removed by the content check". Its verdicts keep the action's type, the outcome and the reason, and it has no raw proposal.

### When the result shows

| Shows at once | Waits for the roll step, or for the last step when nothing was rolled |
|---|---|
| The timeline and the raw proposal | Roll, verdicts, changed fields, "unchanged", narration |

- Text that arrives early is held, then typed out from its start.
- A turn cut short by the next one shows its whole result at once.
- A turn that moves nothing, such as a rejected cheat, has no steps, so nothing waits.
- On a long walk this can start the narration up to about 2 s later than it arrived. The inspector still reports the time the first word arrived, which is what PRD 5.7 measures the model by.

## Phone screen for spectators

- One column: status, board, creature list, narrator, the player's last released sentence, inspector strip.
- The board fills the width, in whole device pixels per art pixel. The narrowest supported phone is 360 CSS pixels wide.
- Full tags do not fit, so each creature has a number and its disposition icon on the board, and a list below gives name, role, disposition, health and carried items.
- The strip shows one line, such as "Turn 7: 3 applied, 1 rejected", or "No turn" for a shrug. A tap opens the inspector as a sheet, which closes by its button, Escape or the back gesture.
- The board and the room's intro are live. The sentence, narration and inspector stay on the last released turn, with the line "Something just happened. The words follow once they are checked."
- A spectator never sees a microphone state.
- A spectator on a desktop gets the desktop screen without the microphone state, Mute, typing, first-turn help and waiting lines, under the same text rules.

## Board

### Layers, back to front

1. Floors, walls and the exit.
2. The light map, which multiplies layer 1.
3. Hazards, then items, then creatures and the player sorted by row.
4. Particles, and the item being handed over.
5. HTML: name tags.

### Light

- The player carries a warm light. The exit has a weak one that grows when it opens. Each creature has a faint cool one.
- Light has five flat steps, so its edge stays pixel art. It does not flicker.
- Light follows what is on the board and carries no hidden information.

### Effects

Each lasts 600 ms and is centred on its target.

| Effect | Shows | With reduced motion |
|---|---|---|
| `spark` | Bright particles fly outward | One still burst |
| `smoke` | Grey-blue puffs rise and fade | One still puff |
| `flash` | One soft swell of light, never repeated | A steady glow |
| `shake` | The board moves sideways by at most 2 art pixels | Nothing moves; the inspector still lists it |

Two small cues reuse these parts: a short red burst when something loses health, and a green one when the player heals. A heart rises when a creature turns friendly.

## Playback

- The board plays `lastTurn` from the synced state. It never animates from `record.actions`, which are for the inspector (ADR 0023).
- A pure function turns the applied actions and server effects, in `seq` order, into steps:

| Step | Starting length |
|---|---|
| One tile of a path | 170 ms |
| An item changes hands or is used | 450 ms |
| A health, gold or disposition change, an attack or a defeat | 450 ms |
| A creature or item leaves the board | 450 ms |
| The dice roll: the number appears over the player | 700 ms |
| A visual effect | 600 ms |
| The exit opens, or the room changes | 500 ms |

- Lengths are named values in `src/config.ts`.
- A move of zero tiles makes no step. The roll sits between the setup actions and the branch that was taken.
- The playback machine holds the computed steps and the current index. This refines ADR 0028, which names the applied actions as its context, because server effects are steps too. The step type is declared beside the machine, since `src/app/machines/` may not import from the rest of the app; the code that receives the state computes the steps and sends them in the machine event.
- A hazard effect plays when its path reaches that tile (`pathIndex`), not after the walk.
- During playback the status bar, inventory and tags show the values of the current step, so they never run ahead of the board.
- After the last step the screen shows the synced state exactly, whatever the steps added up to.
- The playback rules of ADR 0008 hold: a new turn cuts the old one short; the first state after a connect is shown as it is; the same `lastTurn` does not replay; a room change waits for the turn that caused it; the end of a run waits for the last turn to finish.
- **Instant feedback:** on `game.turn_locked` the player's character turns to face the viewer and a small "..." rises above it. It does not wait for the proposal. It ends when the turn starts to play, shrugs, comes back empty, is replaced or is dropped. Only the player gets this message, so a spectator never sees it. The tentative form is left out while `TWO_STEP_FEEDBACK` is off.
- **Reduced motion:** the character jumps from tile to tile, idle frames stop and particles stand still. Step lengths stay the same, so the order of events can still be followed. The system setting decides, and a change applies at once.

## Look

| Use | Colour |
|---|---|
| Page | `#0d1020` |
| Window | `#171a36` |
| Window frame | `#cfd6f2` |
| Text; quiet text | `#ffffff`; `#a3aed6` |
| Accent | `#ffd866` |
| Hostile; neutral; friendly | `#ff8d7d`; `#ffd866`; `#7fd6ff` |
| Rejected; applied | `#ff9d8f`; `#8fe3a4` |
| Lines and outlines only, never text | `#6672b4` |

Every text colour has a contrast of at least 7.5 to 1 on the window colour. Red, yellow and blue were chosen over red, yellow and green because the second set fails in simulated colour blindness.

| Use | Font | Sizes |
|---|---|---|
| Narrator, status, player's line | Monogram extended | 32 px |
| Long or small narration | Jersey 10 | 18.667 px |
| Inspector | Pixel Operator Mono | 16 px |
| Name tags | Tiny5 | 16 px |

Pixel fonts are used only at these sizes, where their pixels line up. Letters a font lacks fall back to the system's monospace font.

## Accessibility

- The board has a text equivalent: a visually hidden list of the player, creatures, items, hazards and exit with their positions. It also becomes the visible fallback when WebGL is missing.
- Narration is announced once, when complete, not chunk by chunk.
- Every control works from the keyboard, with a visible focus ring. No single-letter shortcuts.
- Nothing flashes more than once per effect.

## Sprite catalogues

The first nine identifiers in each list are already in `src/contract/catalogues.ts` and stay. The rest are new. Each picture was checked by eye; where the pack has no exact match, the nearest one is used (`rat` is its hamster). The longer lists add about 540 characters to the room prompt, inside the 4,500 that ADR 0022 allows for all of it; that record's largest-prompt test covers this. "Ninja Adventure sprite" is the name in the prototype's index of the pack.

### Creatures (45)

| Identifier | Ninja Adventure sprite | | Identifier | Ninja Adventure sprite |
|---|---|---|---|---|
| `goblin` | char.GreenPig | | `demon` | char.DemonRed |
| `skeleton` | char.Skeleton | | `toadstool` | monster.Mushroom |
| `rat` | animal.Hamster | | `snake` | monster.Snake |
| `bat` | monster.BlueBat | | `dragon` | monster.Dragon |
| `spider` | monster.SpiderRed | | `cyclops` | monster.Cyclope |
| `slime` | monster.Slime4 | | `floating_eye` | monster.Eye |
| `orc` | monster.Beast2 | | `octopus` | monster.Octopus |
| `ghost` | monster.Spirit | | `bear` | monster.Bear |
| `wizard` | char.NinjaMageBlack | | `owl` | monster.Owl |
| `knight` | char.KnightGold | | `raccoon` | monster.Racoon |
| `guard` | char.SamuraiRed | | `mole` | monster.Mole |
| `villager` | char.Villager | | `frog` | animal.Frog |
| `child` | char.Boy | | `cat` | animal.CatOrange |
| `cook` | char.OldMan | | `dog` | animal.Dog |
| `old_man` | char.Master | | `chicken` | animal.Chicken.White |
| `noble` | char.Noble | | `pig` | animal.Pig.Pink |
| `princess` | char.Princess | | `cow` | animal.Cow.White |
| `monk` | char.Monk | | `parrot` | animal.Parrot.Red |
| `merchant` | char.Sultan | | `living_flame` | monster.Flam |
| `inspector` | char.Inspector | | `flying_skull` | monster.Skull |
| `vampire` | char.Vampire | | `haunted_lantern` | monster.LanternRed |
| `hunter` | char.Hunter | | `robot` | char.RobotGrey |
| | | | `statue` | char.Statue |

The player is `char.Knight` and is not in the catalogue. The narrator's portrait reuses `char.Vampire`.

### Items (41)

| Identifier | Ninja Adventure sprite | | Identifier | Ninja Adventure sprite |
|---|---|---|---|---|
| `potion` | LifePot | | `crown` | TiaraGold |
| `dagger` | weapon.Sai | | `mirror` | Mirror |
| `key` | GoldKey | | `hourglass` | Hourglass |
| `scroll` | ScrollEmpty | | `cup` | GoldCup |
| `bread` | drawn | | `fish` | Fish |
| `torch` | drawn | | `meat` | Meat |
| `gem` | GemRed | | `sushi` | Sushi |
| `bone` | weapon.Bone | | `cookie` | FortuneCookie |
| `mushroom` | drawn | | `honey` | Honey |
| `croissant` | drawn | | `milk` | MilkPot |
| `sword` | Sword | | `bomb` | Bomb |
| `axe` | weapon.Axe | | `shovel` | Shovel |
| `hammer` | weapon.Hammer | | `fishing_rod` | weapon.FishingRod |
| `bow` | weapon.Bow | | `top_hat` | HatTopDark |
| `shield` | Shield | | `glasses` | Glasses |
| `wand` | weapon.MagicWand | | `bandage` | Bandage |
| `book` | Book | | `flute` | PanFlute |
| `letter` | Letter | | `feather` | feather |
| `dice` | Dice20 | | `clover` | Clover |
| `ring` | RingJewelGold | | `boots` | Boots |
| | | | `rock` | Rock |

No coin or money bag: gold is a number, and a gold item would suggest otherwise. A sprite never decides what an item does; its effect does.

### Hazards (3, unchanged)

`spikes` (hazard.spikes_up), `fire` (hazard.flame_small, animated), `acid` (drawn).

The identifiers as plain lists, new ones only:

```
creatures: knight guard villager child cook old_man noble princess monk merchant inspector vampire
  hunter demon toadstool snake dragon cyclops floating_eye octopus bear owl raccoon mole frog cat dog
  chicken pig cow parrot living_flame flying_skull haunted_lantern robot statue
items: croissant sword axe hammer bow shield wand book letter dice ring crown mirror hourglass cup
  fish meat sushi cookie honey milk bomb shovel fishing_rod top_hat glasses bandage flute feather
  clover boots rock
```

## Parts of the code

| Path | Holds |
|---|---|
| `src/contract/catalogues.ts` | The longer identifier lists |
| `src/app/machines/playback.ts` | The playback machine of ADR 0028 |
| `src/app/board/` | Pure: steps, the board at a step, what to draw, light, particles, tag placement. Edge: `pixi.ts`. React: the board component |
| `src/app/screen/` | Status, inventory, narrator, player's line, microphone state, inspector, and the desktop and phone layouts |
| `src/app/art/` | The sheet, its index, the identifier-to-sprite map, fonts and licences |
| `tools/art/` | The sheet builder and the chosen source sprites |

The screen's input is one plain view model, built from the contract's `SyncedState`, the wire messages of ADR 0023 (with `TurnRecord`, `ReleasedTurn` and `HistoryEntry`), and the interim transcript. ADRs 0008 and 0023 define these types, but they are not in `src/contract/` yet, so adding them comes first.

This is the first browser machine, so it also brings `@xstate/react` and the lint rule for `src/app/machines/` that ADR 0028 describes.

## How it is checked

- **Unit tests, offline:** every playback rule of ADR 0008, step order including a hazard in the middle of a walk, the board at each step, when the result shows, reduced motion, tag placement with the longest names, a sprite for every catalogue identifier, and no microphone state or unreleased text in a spectator's view.
- **By hand, in a browser:** a development-only page shows the screen with fixture states: mid-sentence, a rejected cheat, longest texts, defeated creature, lock room, creature carrying an item, shrug, blocked turn, spectator waiting. It is left out of the production build.
- **Before the ADRs are accepted:** play one turn in current Chrome, Edge, Firefox and Safari, on one iPhone and on one Android phone.

## Left to the builder

- Exact spacing, the four drawn items and the acid tile, and the wording of waiting lines.
- Particle counts and light radii, starting from the prototype's.
- How the sheet is packed.
