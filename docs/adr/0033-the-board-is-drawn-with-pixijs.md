---
status: proposed
date: 2026-12-22
---

# The board is drawn with PixiJS, from a view computed by pure code

The browser draws the 12x8 board with PixiJS 8, used directly and not through a React binding. What to draw is worked out by pure functions that import no drawing library. PixiJS turns their result into pixels and holds no game state.

The owner chose PixiJS over Canvas 2D, which the measurements below favour on size and code. The reason is light and particles: the first version lights the room with torchlight and shows the four effects of the visual effect catalogue (`spark`, `smoke`, `flash`, `shake`), and PixiJS supplies blending, tinting and render textures for both.

## How

- **Package.** `pixi.js` 8.24.0, MIT, pinned exactly ([0019](0019-toolchain-language-and-repo-layout.md)). It is browser-only, so it joins that list in `biome.json` with a probe ([0030](0030-import-rules-are-deny-lists.md)).
- **One edge.** Only `src/app/board/pixi.ts` imports `pixi.js`. It exports `mount(host)`, which returns `draw(view, scale)` and `destroy()`. React calls these from one effect.
- **A frame is a function of its input.** Given a board, a playback step, the progress in that step and the clock, pure code returns every sprite, light and particle. No tween or emitter keeps its own state, so a new turn, a reconnect or the scrubber can cut playback at any point ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)) and nothing is left behind. The playback machine still owns the step index and its delay ([0028](0028-lifecycles-are-xstate-machines-beside-the-code-that-runs-them.md)).
- **Playback holds steps, not actions.** The machine's context is the computed steps of one turn and the current index. [0028](0028-lifecycles-are-xstate-machines-beside-the-code-that-runs-them.md) names the applied actions there, but the roll and the server effects are steps as well. On this point this record replaces 0028; the rest of 0028 stands.
- **Light falls on the room only.** The light map multiplies floors, walls and the exit. Hazards, items and creatures are drawn above it, so darkness never hides one.
- **No permanent loop.** The app draws when the view changes. `autoStart: false` is not enough for that: `Ticker.system` is also stopped, which is global to the page.
- **Loaded on demand.** The board is a dynamic import, so the landing page's text does not wait for it.

## Measured

A throwaway prototype on 2026-12-22 drew the same look and the same scripted turn (walk, offer an item, the creature reacts, the exit opens) three ways. The sizes include about 1 kB of shared frame logic. The draw times are the JavaScript part only, in headless Chrome on one Mac with the CPU slowed six times.

| | Canvas 2D | Konva 10.14.0 | PixiJS 8.24.0 |
|---|---|---|---|
| Added download, gzip | 1.9 kB | 32.8 kB | 96.2 kB |
| Its own code | 34 lines | 62 lines | 68 lines |
| Average draw per frame | 0.43 ms | 0.55 ms | 0.56 ms |
| Late frames in the turn | 0 of 199 | 0 of 199 | 0 of 199 |

- Konva and PixiJS matched Canvas 2D in all 20 screenshots compared.
- Torchlight and the four effects take PixiJS to 97.3 kB.
- Not measured: a real phone, Safari, Firefox, GPU time and battery use.

## Considered options

- **Plain Canvas 2D.** Turned down by the owner. It is about 94 kB smaller with half the drawing code, but the light and particles would be written by hand.
- **Konva.** Turned down: its strengths are shapes a user can click or drag and built-in tweens, and the board needs neither.
- **`@pixi/react`.** Turned down: it measured 44 kB more than PixiJS alone and would put playback state in a second place.
- **Phaser, KAPLAY, Excalibur, LittleJS.** Turned down: each brings its own game loop, while here the server owns the game. All four kept a frame loop running while nothing moved. Phaser measured 408.6 kB.

## Consequences

- The board adds more to the download than the rest of the app did at its 67 kB baseline ([0028](0028-lifecycles-are-xstate-machines-beside-the-code-that-runs-them.md)).
- A browser without WebGL gets no drawn board. It shows the room as a list, and the rest of the screen still works.
- `Application.init` fails in happy-dom, so unit tests cover the pure view code, and `pixi.ts` is checked in a real browser.
- After a lost WebGL context is restored, the board stays blank until the next draw, so `pixi.ts` redraws on that event.
- PixiJS builds some functions at run time. A Content Security Policy without `unsafe-eval` would need the `pixi.js/unsafe-eval` module, which is untested here. No policy is set today.
- Going back to Canvas 2D means rewriting `pixi.ts` alone, at the cost of the light and the particles.
