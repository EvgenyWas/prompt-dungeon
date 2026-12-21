---
status: accepted
date: 2026-12-21
---

# Import rules deny folder edges and environment-bound packages; other packages are free

Each folder's Biome override lists what that folder must not reach, instead of listing the only things it may. A package that runs anywhere needs no configuration; a package that belongs to one environment is listed once, in the folders that must not load it.

This replaces the import rule of [0019](0019-toolchain-language-and-repo-layout.md) and the import rule of [0029](0029-es-toolkit-for-general-utilities.md). The rest of both records stands.

## Why

[0019](0019-toolchain-language-and-repo-layout.md) banned every specifier (`"*"`, `"**"`) in a folder and re-allowed a list. That list named internal folders and packages together, so each new library needed an entry in every folder that could use it, although a pure library such as `valibot` or `es-toolkit` is safe everywhere. The boundaries exist for two reasons, and a package list serves neither:

- **The layering.** `src/rules/` must run in plain Node, the app must not import the server, and the contract and config sit at the bottom.
- **The environment split.** React and the `agents` client modules run in the browser; `agents`, `cloudflare:*` and `node:*` run in the Worker. A wrong one breaks the build or the bundle.

## How

For every folder, one pattern denies the internal folders the table of [0019](0019-toolchain-language-and-repo-layout.md) does not list for it, and any path that climbs with `../`:

| Folder | Denied |
|---|---|
| `src/contract/` | `#config`, `#rules/**`, `#server/**`, `#app/**` |
| `src/config.ts` | `#contract/**`, `#rules/**`, `#server/**`, `#app/**` |
| `src/rules/` | `#server/**`, `#app/**` |
| `src/app/` | `#server/**`, and `#rules/**` except `layout.ts` and `place.ts` |
| `src/server/` | `#app/**` |

Two more patterns deny environment-bound packages where they do not belong:

- **Browser-only** (`react`, `react-dom` and their subpaths, `agents/client`, `agents/react`, `agents/voice/client`, `agents/voice/react`): denied in `src/contract/`, `src/config.ts`, `src/rules/` and `src/server/`.
- **Worker-only** (`agents`, `agents/**`, `cloudflare:*`, `node:*`): denied in `src/contract/`, `src/config.ts`, `src/rules/` and `src/app/`. The app keeps the four `agents` client modules.

The random-helper ban and the named-import rule of [0029](0029-es-toolkit-for-general-utilities.md) apply in every folder unchanged. A new environment-bound package is added to one of the two lists in `biome.json`, with a probe in `test/boundaries.test.ts`; a new pure package needs neither.

## Considered options

- **Keep the allow-lists.** Turned down: the maintenance grows with the number of libraries and protects nothing a deny-list does not.
- **Keep the contract and `src/config.ts` strict.** Not chosen: the owner asked for deny-lists, and one rule for every folder is simpler. Both stay free of other folders of the repo.
- **A second boundary tool (dependency-cruiser, `eslint-plugin-boundaries`).** Turned down: it adds a linter next to Biome for a rule Biome can express.
- **One package per folder in a workspace.** Already turned down in [0019](0019-toolchain-language-and-repo-layout.md).

## Consequences

- `src/contract/` is no longer limited to the schema library, and `src/config.ts` no longer imports nothing from outside the repo. A dependency added there is checked by the pull request that adds it, as `AGENTS.md` asks of every dependency. Each folder's own text in [0019](0019-toolchain-language-and-repo-layout.md) still says what belongs in it.
- `src/rules/` stays pure by two other checks as well: its tests run in plain Node, where a platform import fails to load, and the split TypeScript configs refuse the DOM and Worker globals outside their own folders.
- A new package that is tied to one environment and is not listed is not caught until that environment's build or tests fail. Add it to the list when it is introduced.
- The `package.json` `imports` aliases are unchanged.
