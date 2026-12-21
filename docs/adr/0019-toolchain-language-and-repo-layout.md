---
status: accepted
date: 2026-12-21
---

# TypeScript in one package, built with Vite and the Cloudflare Vite plugin, tested with Vitest

All code is TypeScript in strict mode, in one npm package at the repository root. The Worker, the two Durable Object classes and the browser app are built from that package, and they share one contract module, so the action list and the wire messages are defined once ([0020](0020-one-schema-for-the-contract.md)). Vite with the Cloudflare Vite plugin builds and serves the app and the Worker. Vitest runs the tests: pure modules in Node, IO modules inside the Workers runtime through the Cloudflare Vitest plugin.

## Layout

| Path | Holds | May import |
|---|---|---|
| `src/contract/` | The **shared contract module**: the proposal and action schema, identifiers, the room manifest schema, the wire messages, and the types inferred from them; and, in `catalogues.ts`, the catalogues' identifier lists (creature sprites and item sprites as two separate lists) and the item-effect kinds as plain data, outside the proposal schema | Only the schema library |
| `src/config.ts` | The config module of named numbers ([0018](0018-rule-numbers-are-named-starting-values.md)) | Nothing |
| `src/rules/` | Pure game logic: normalisation, validation, turn resolution, dice, pathfinding, layout and placement, what each catalogue identifier does, and the fallback room pool | `src/contract/`, `src/config.ts` |
| `src/server/` | The Worker entry, the session actor and the budget object, and their thin IO edges: Workers AI, D1, R2. The fake model and transcription clients and the scripts they play are in `src/server/ai/fake/`, so the dev server can select them ([0027](0027-environments-bindings-and-secrets.md)) and `src/server/` imports nothing below it | Everything above, `agents`, platform modules |
| `src/app/` | The React single-page app and its board canvas | `src/contract/`, `src/config.ts`, the layout generator and placer of `src/rules/`, `agents` client modules, React |
| `test/fixtures/` | Fixed seeds and scripted sentences for tests | Anything, the fake clients included |

- Unit tests sit next to the module they test as `*.test.ts`. Tests that need the Workers runtime are named `*.worker.test.ts`.
- `src/rules/` imports no platform module, no `agents` module and nothing from `src/server/` or `src/app/`, so it runs and tests in plain Node. The browser draws what the server sends ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)) and imports from `src/rules/` only the layout generator and the placer, which are pure, so the replay viewer can regenerate each room's tiles ([0011](0011-event-log-in-the-actor-replays-in-r2.md)).
- One Wrangler configuration, `wrangler.jsonc`, sits at the root ([0027](0027-environments-bindings-and-secrets.md)).

## Tools

- **Language.** TypeScript with `strict` on. Types come from the schema, never written twice ([0020](0020-one-schema-for-the-contract.md)). Worker types are generated with `wrangler types` from `wrangler.jsonc`.
- **Build and dev server.** Vite with `@cloudflare/vite-plugin`. In development the Worker and its Durable Objects run in the local `workerd` runtime, and the same build produces the app's static assets and the Worker. The app is served as a single-page application (`assets.not_found_handling: "single-page-application"`). The Vite configuration also adds the `agents/vite` plugin and `tsconfig.json` extends `agents/tsconfig`: the `@callable()` decorator of the Agents SDK needs both (`agents` 0.37.1, `docs/getting-started.md`, read 2026-12-21).
- **Tests.** Vitest. Pure modules run in Node. IO modules run in `workerd` through `@cloudflare/vitest-plugin` and its `cloudflareTest()` plugin, with `remoteBindings: false` so a test never reaches a real Cloudflare resource. Workers AI has no local simulation, so the model and transcription clients are always fakes in tests.
- **Package manager.** npm, with `package-lock.json` committed. Every dependency is pinned to an exact version, `agents` above all, since the part of it the design relies on is beta ([0009](0009-voice-through-a-custom-flux-transcriber.md)). An upgrade is its own commit with its tests.
- **Scripts.** `npm run typecheck`, `npm run lint` and `npm test` are the checks run before every commit. `npm run dev` starts the local server. Formatting and lint rules are tooling, not part of this decision.
- **Node.** The version Wrangler requires, at least 22.19 on 2026-12-21.

The versions current when this was written are recorded in [stage-1-research.md](../stage-1-research.md).

## Build order notes

The stages of PRD section 10 build on each other. Whatever stage a piece lands in, these constraints hold:

- **The caps the reservation relies on come first.** The reservation is a worst case only because the turn, call, microphone and run clocks bound a run ([0012](0012-budget-reserve-and-settle.md)). They are built with the budget object, or play stays owner-only until they exist.
- **A generated room needs its check.** A manifest is ready only after its content check ([0016](0016-code-generates-layout-model-generates-content.md)), so the manifest's check ships with room generation. The per-turn check, redaction and the archive ship with the event log ([0013](0013-content-check-after-the-turn.md)).
- **No run without a signed-in player.** Every way to create a run or take the player's seat needs a player identifier ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md), [0024](0024-sign-in-session-and-connection-authorisation.md)). The sign-in of [0024](0024-sign-in-session-and-connection-authorisation.md) and the owner check exist before the first path that creates a run is deployed, and until approval exists only the owner may create a run.
- **Before the per-turn check and the archive exist.** An ended run does not wait for checks that do not exist yet: it settles as soon as every stored turn's narration has ended ([0012](0012-budget-reserve-and-settle.md)), then wipes its storage and deletes its run row as `deleteRun()` does ([0011](0011-event-log-in-the-actor-replays-in-r2.md)), keeping no transcript. Until the check exists no turn is released, so its `turns` rows stay `pending` until the wipe and a spectator receives the board but no turn text. `DELETE /api/runs/<runId>` for a run that is not archived ships with the first-run notice, since the notice promises deletion ([0025](0025-run-identifiers-routes-and-object-naming.md)).
- **Stored turns come with the voice loop.** The proposal prompt and `game.history` read the `turns` and `narrations` tables, so those tables are created with the voice loop ([0011](0011-event-log-in-the-actor-replays-in-r2.md), [0022](0022-every-model-call-has-a-deadline-and-a-token-ceiling.md), [0023](0023-session-wire-messages-and-rejoin-history.md)).

## Considered options

- **A monorepo with workspaces for the server, the app and the contract.** Turned down: three packages, three builds and three dependency lists for one owner, when one package with import rules gives the same separation.
- **JavaScript with JSDoc types.** Turned down: the contract is the centre of the project, and its types should be checked everywhere it is used.
- **The earlier Workers Vitest pool package.** Not an option any more: Cloudflare's testing page names `@cloudflare/vitest-plugin` as its successor.
- **Vite+ (`vite-plus`), which bundles Vite with lint, format, type checks and tests behind one CLI.** Not adopted: the Cloudflare Vite plugin and Vitest are enough, and one more toolchain layer must justify itself. It can be adopted later without changing the layout.
- **Wrangler alone, with a separate bundler for the app.** Turned down: two dev servers, and the app would not run against the Worker the way it runs in production.

## Consequences

- The contract module is the one place a coding agent changes to add an action or a message; the server, the app and the prompt schema follow from it.
- Pure logic has no runtime dependency, so most tests run in milliseconds without `workerd`.
- Tests never call Workers AI. A check against a real model is a human-run script outside the unit suite (`AGENTS.md`).
