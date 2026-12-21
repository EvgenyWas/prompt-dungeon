---
status: accepted
date: 2026-12-21
---

# One random run seed; every room, roll and pick is derived from it with SplitMix64

Each run gets one random 64-bit run seed when it is created. Every other random value in the run is derived from it: the room seeds, from which layout and placement are generated, and the dice stream, from which every d20 is drawn. The generator is SplitMix64 used as a counter-based function, so the dice state is a single stored draw counter, and a run, a room or a turn can be reproduced from stored plain data.

## How

- **The generator.** SplitMix64, the generator behind Java's `SplittableRandom` ("Fast splittable pseudorandom number generators", DOI 10.1145/2714064.2660195), in the reference C form published by Sebastiano Vigna as [splitmix64.c](https://prng.di.unimi.it/splitmix64.c). With `GAMMA = 0x9e3779b97f4a7c15` and the reference finaliser `mix64`, draw `n` (from 0) of a stream with key `k` is `mix64(k + (n + 1) x GAMMA)`, all modulo 2^64. That is exactly the `n`-th output of a SplitMix64 started at `k`, computed without stepping through the earlier ones.
- **Test vector.** The stream with key 0 starts `0xe220a8397b1dcdaf`, `0x6e789e6aa1b965f4`, `0x06c45d188009454f`. A unit test pins these three values.
- **Arithmetic.** 64-bit values are `BigInt`, reduced with `BigInt.asUintN(64, ...)` after every addition and multiplication. Seeds are stored and sent as 16-digit lowercase hexadecimal strings, never as JSON numbers or SQLite integers, which cannot hold every unsigned 64-bit value.
- **The run seed** is drawn once with `crypto.getRandomValues` when the run is created, and stored by the session actor as server-only data ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)). It is the only value in the run that does not come from a seed.
- **Derived stream keys.** From the stream keyed by the run seed: draw 0 is the dice stream's key, and draw `d` is the room seed of the room at depth `d`, for `d` from 1 to `ROOMS_PER_RUN` ([0018](0018-rule-numbers-are-named-starting-values.md)). A new kind of random choice takes the next unused draw index after the rooms; it never shares the dice stream or a room's stream. Draw `ROOMS_PER_RUN + 1` keys the fallback stream ([0016](0016-code-generates-layout-model-generates-content.md)), and draw `ROOMS_PER_RUN + 2` keys the canned-line stream.
- **Server-picked canned lines.** A canned line the server picks for a turn (for a shrug, a late or failed narration, or blocked text) is `below(k)` among the `k` lines for its reason and, for a late or failed narration, for the turn's `outcome` as well, since PRD 6.3 asks for a canned line matching the outcome. It is taken on the stream keyed by draw `turnId` of the canned-line stream, read from draw 0 for each pick. No counter is stored, and an actor that restarts picks the same line. The picked line is logged with the turn ([0011](0011-event-log-in-the-actor-replays-in-r2.md)), so a replay never picks again.
- **A uniform pick from `k` values,** `below(k)`, takes the next draw `x`, rejects it and takes another if `x >= 2^64 - (2^64 mod k)`, and returns `x mod k`. Rejected draws are consumed. There is no modulo bias.
- **The d20** is `below(20) + 1` on the dice stream. For 20, a draw is rejected only if it is among the top 16 values of 2^64, so in practice one roll consumes one draw.
- **The draw counter** is the index of the next unused draw of the dice stream. It starts at 0, is stored with the run seed in the actor's SQL storage, and is advanced by the number of draws the roll consumed in the same commit as the turn ([0017](0017-turn-resolution-order.md) step 15). A turn that draws no d20 (no check, the pre-roll test found nothing possible, an empty proposal, a shrug) leaves it unchanged. A target above 20 still draws ([0017](0017-turn-resolution-order.md)).
- **Room streams.** The layout generator and the placer read the room's stream from draw 0 each time, with a local counter that is never stored. Given the room seed and the room manifest, they produce the same tiles, the same placement and so the same identifiers ([0004](0004-proposal-shape-setup-then-check.md)); the placement order is in [0016](0016-code-generates-layout-model-generates-content.md). Item identifiers continue the run-wide counter in that order, so the stored manifests of the earlier rooms fix every `i<n>`.

## What the turn engine receives

The pure turn engine of [0017](0017-turn-resolution-order.md) takes the dice stream as an input value: the dice key and the draw counter. It returns the new draw counter with the new state. The event log keeps the draw counter at the start of each turn, in `turns.draw_start` ([0011](0011-event-log-in-the-actor-replays-in-r2.md)), and the turn record keeps the raw d20, so a stored turn can be resolved again from its starting state, its proposal and that counter, and a test supplies a fixed key and counter instead of a random one.

## Considered options

- **`Math.random` or `crypto.getRandomValues` per roll.** Turned down: neither can be seeded, so a layout could not be regenerated from a seed and a test could not fix a roll.
- **A stateful generator such as xoshiro256 or PCG, with its state serialised after each roll.** Turned down: the state is several words that must be stored and restored exactly, and a turn could not be replayed without the state before it. A counter is one integer.
- **A cryptographic counter-mode generator, such as HMAC or AES in counter mode over the run seed.** Turned down: it needs asynchronous Web Crypto calls inside the turn, which breaks the turn's rule of running with no await, and nothing here needs unpredictability beyond the secret run seed.
- **`x mod 20` on a 32-bit value.** Turned down: it favours the low faces slightly, and the rejection costs nothing measurable.
- **A separate random seed per room.** Turned down: a run would need several seeds stored and a replay would need all of them; one run seed derives the rest.

## Consequences

- Layouts, placement, identifiers and rolls are reproducible from the run seed, the stored manifests and the draw counter, so the replay stores room seeds rather than every tile it can regenerate ([0011](0011-event-log-in-the-actor-replays-in-r2.md)).
- SplitMix64 is not cryptographically secure. Rolls are unpredictable to the player only because the run seed is random and never leaves the server while the run is live; it is not synced state.
- Every test uses fixed seeds, as `AGENTS.md` requires, and the test vector above catches a wrong constant or a missing 64-bit reduction.
