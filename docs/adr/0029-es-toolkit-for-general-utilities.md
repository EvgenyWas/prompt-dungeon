---
status: accepted (import rule superseded by 0030)
date: 2026-12-21
---

# es-toolkit supplies the general utilities, and its random helpers are banned

`es-toolkit` is a dependency of the whole package, and any folder may import it: `src/contract/`, `src/config.ts`, `src/rules/`, `src/app/` and `src/server/`. Its random helpers are the one exception, because they cannot be seeded.

## How

- **Package.** `es-toolkit` 1.54.0, pinned exactly ([0019](0019-toolchain-language-and-repo-layout.md)). Its `package.json` declares `sideEffects: false`, so a bundler keeps only the functions a file imports. Nothing imports it yet, so it adds nothing to either bundle today.
- **Import rule.** This record extends the "May import" column of [0019](0019-toolchain-language-and-repo-layout.md) with `es-toolkit` and its subpaths (`es-toolkit/array`, `es-toolkit/compat` and the rest) for every folder, and `src/contract/` and `src/config.ts` keep every other restriction they had. Each Biome override gains `!es-toolkit` and `!es-toolkit/**` in its allow list, and each message names it.
- **No random helpers.** `random`, `randomInt`, `sample`, `sampleSize` and `shuffle` draw from `Math.random`, which cannot be seeded, so a roll, a layout or a pick made with one could not be reproduced from the run seed ([0021](0021-seeds-and-randomness.md)). The same Biome overrides refuse those names from any `es-toolkit` path. Every random choice goes through the seeded stream of `src/rules/`.
- **Named imports only.** Biome matches the imported name, so `import * as t from "es-toolkit"` and a default import would hide `t.shuffle` from the rule. Both are refused for `es-toolkit` paths too.
- **Probes.** `test/boundaries.test.ts` proves each of the above: es-toolkit allowed in each folder with a name that is not on the ban list, and refused for each banned name, for a namespace import and for a default import.
- **Platform first.** `AGENTS.md` still asks for a platform feature before a dependency. `structuredClone`, `Object.groupBy`, `toSorted` and the other built-ins stay the first choice, and es-toolkit is for what they do not cover.

## Considered options

- **Hand-written helpers, with no dependency.** Turned down: the owner chose a library, and each hand-written helper would need its own tests.
- **Allow it only in some folders.** Turned down: the owner asked for it to be usable anywhere, and a per-folder list is one more thing to keep in step with the import table.
- **Allow it with no random ban.** Turned down: the ban costs one lint pattern, and one `shuffle` call in the rules would silently break replay and every seeded test.

## Consequences

- A second `Math.random` source is not stopped: a bare `Math.random()` call, or another library's random helper, is not caught by this rule. Biome has no built-in rule for it, so the seed discipline of [0021](0021-seeds-and-randomness.md) rests on review there.
- `knip` or any dead-code check added later will flag the dependency until something imports it.
- An upgrade of `es-toolkit` is its own commit with the boundary tests, since a new minor may add another random helper to the ban list.
