---
status: accepted
date: 2026-12-21
---

# The live event log is in the actor; finished replays are files in R2 with a run row in D1

While a run is alive, every stored turn, its narration and every room are written to the session actor's built-in SQLite storage. When the run has ended, the actor writes one versioned JSON replay to R2, updates the run's row in D1 and deletes its own storage.

A finished replay is read-only and is read far more often than a run is played. Serving it from R2 wakes no Durable Object and calls no model.

## The event log

The app's tables, created by the actor when it is initialised ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)) and used through the Agent's SQL interface. The synced state is persisted by the SDK in its own storage and is not part of them. Times are Unix milliseconds; JSON columns are shaped by the shared contract module ([0020](0020-one-schema-for-the-contract.md)).

```sql
CREATE TABLE run (                 -- exactly one row, written at initialisation
  run_id          TEXT    PRIMARY KEY,
  player_id       INTEGER NOT NULL,       -- GitHub identifier; never leaves the actor except to the run row
  created_at      INTEGER NOT NULL,
  run_seed        TEXT    NOT NULL,       -- 16 hex digits (0021)
  schema_version  INTEGER NOT NULL,       -- the contract's schema version at initialisation (0020)
  draw_counter    INTEGER NOT NULL,
  item_counter    INTEGER NOT NULL,
  status          TEXT    NOT NULL CHECK (status IN ('created', 'active', 'ended')),
  outcome         TEXT    CHECK (outcome IN ('won', 'lost', 'timeout')),
  cause           TEXT,                   -- the cause of game.run_ended (0023)
  ended_at        INTEGER,
  counted_turns   INTEGER NOT NULL,
  calls_made      INTEGER NOT NULL,
  calls_booked    INTEGER NOT NULL,
  checks_made     INTEGER NOT NULL,       -- content checks started, restarts included (0008)
  mic_seconds     REAL    NOT NULL,
  cost_micros     INTEGER NOT NULL,
  cheat_attempts  INTEGER NOT NULL,       -- actions whose final reason code is no_source (0017)
  held            INTEGER NOT NULL CHECK (held IN (0, 1)),
  never_connected_schedule TEXT,
  run_clock_schedule       TEXT
);

CREATE TABLE rooms (
  depth           INTEGER PRIMARY KEY,    -- 1 to ROOMS_PER_RUN
  seed            TEXT    NOT NULL,       -- the room seed, 16 hex digits (0021)
  manifest        TEXT    NOT NULL,       -- JSON room manifest that passed validation and its check, or a hand-written one
  fallback_reason TEXT    CHECK (fallback_reason IN ('first_room', 'late', 'invalid', 'blocked', 'no_calls')),  -- as in 0016; NULL: generated
  entered_at      INTEGER,                -- NULL until the player arrives
  start_board     TEXT                    -- JSON ReplayBoard on arrival
);

CREATE TABLE turns (
  turn_id         INTEGER PRIMARY KEY,    -- the turnId of 0023
  depth           INTEGER NOT NULL REFERENCES rooms (depth),  -- the room the turn started in
  draw_start      INTEGER NOT NULL,       -- the draw counter when the turn started (0021)
  record          TEXT    NOT NULL,       -- JSON TurnRecord (0023), with the sentence in its text
  board           TEXT    NOT NULL,       -- JSON ReplayBoard after the turn
  check_status    TEXT    NOT NULL CHECK (check_status IN ('pending', 'released', 'blocked')),
  checked_at      INTEGER
);

CREATE TABLE narrations (
  turn_id         INTEGER PRIMARY KEY REFERENCES turns (turn_id),
  status          TEXT    NOT NULL CHECK (status IN ('complete', 'closed', 'canned')),
  canned_reason   TEXT    CHECK (canned_reason IN ('shrug', 'narration_failed', 'narration_late')),
  text            TEXT    NOT NULL,
  model           TEXT,
  first_word_ms   INTEGER
);

CREATE TABLE empty_turns (            -- count and timings only (PRD 5.3)
  turn_id         INTEGER PRIMARY KEY,
  proposal_ms     INTEGER,
  resolve_ms      INTEGER NOT NULL
);
```

**`ReplayBoard`** is the synced state of [0008](0008-one-session-actor-per-run-on-the-agents-sdk.md) without its layout tiles, a contract type derived from the synced-state schema. It holds only validated data, so it is safe in the archive as it stands. Its `lastTurn` is stored unredacted, a blocked turn's included, because applied actions hold only validated identifiers and enum values; it is the one source for animating a turn, and only the turn's `record` and narration are redacted ([0023](0023-session-wire-messages-and-rejoin-history.md)).

**What is written when.** Each write below is one storage transaction.

- **Initialisation:** the `run` row and room 1, with `fallback_reason` `first_room`, `entered_at` and `start_board` ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)).
- **A later room:** its row when its manifest is ready, or when the fallback is chosen ([0016](0016-code-generates-layout-model-generates-content.md)); a late generated manifest is discarded, never stored. `entered_at` and `start_board` are set in the commit of the turn that crosses.
- **A turn:** its `turns` row at its commit ([0017](0017-turn-resolution-order.md) step 15), at its shrug or when it is abandoned, with `check_status` `pending`, together with `counted_turns`, the draw and item counters and `cheat_attempts` in `run`. A queued sentence that is replaced or dropped is never written.
- **A narration:** its row once when it ends, as complete, closed or canned; a shrug's canned line is written with the turn. Chunks in flight live in memory only.
- **An empty proposal:** one `empty_turns` row. Its proposal calls were counted and charged when they started, as for any call (below).
- **A model call or a content check:** when it starts, one write adds 1 to `calls_made`, or to `checks_made` for a check, and adds the call's cost at its ceilings ([0012](0012-budget-reserve-and-settle.md)) to `cost_micros`. When its usage arrives, one write replaces that ceiling amount with the reported cost. A call that reports no usage keeps its ceiling amount, so a call in flight when the actor crashes stays counted and charged at its ceilings.
- **The microphone clock:** `mic_seconds` is written at least once every `MIC_CLOCK_WRITE_INTERVAL` of audio received ([0018](0018-rule-numbers-are-named-starting-values.md)) and when the call closes.
- **A content check:** sets `check_status` and `checked_at`. On a block, the same transaction overwrites the turn's `record` with its redacted form and the narration's `text` with the replacement canned line, exactly as `ReleasedTurn` is redacted ([0023](0023-session-wire-messages-and-rejoin-history.md)), and sets `held` in `run`; after the transaction the actor writes `held` to its run row, as at an owner hold ([0026](0026-d1-schema-and-run-registry.md)). The unredacted text exists nowhere afterwards, so blocked text never reaches the archive, a replay or a spectator.
- **A blocked manifest** is never written; its room is stored as a fallback with `fallback_reason` `blocked`. It holds the run as a blocked turn does, since a run with any blocked text is held (PRD 8.4): the transaction that stores the fallback room sets `held` in `run`, and after it the actor writes `held` to its run row and closes its spectators, as at an owner hold.

Audio is never written.

## The archive

**The replay document**, `ReplayV1` in the contract module, is one JSON object:

- `replayVersion: 1`, the version of this document (below), and `schemaVersion: number`, the contract's schema version the run was initialised under, from `run.schema_version` ([0020](0020-one-schema-for-the-contract.md)).
- `run: { runId: string, createdAt: number, endedAt: number, outcome, cause }`, with `outcome` and `cause` as in `game.run_ended` ([0023](0023-session-wire-messages-and-rejoin-history.md)).
- `rooms: { depth: number, seed: string, manifest: RoomManifest, fallback: boolean, fallbackReason: "first_room" | "late" | "invalid" | "blocked" | "no_calls" | null, start: ReplayBoard }[]`, one per room entered, by depth.
- `turns: { depth: number, turn: ReleasedTurn, board: ReplayBoard }[]`, every stored turn in `turnId` order, in the released form of [0023](0023-session-wire-messages-and-rejoin-history.md), redacted where blocked. `depth` is the room the turn started in, so its paths refer to that room; `board` is the board after the turn, in the next room when the turn's `outcome` is `exit_opened`, and the viewer changes room there. The viewer plays turns at a fixed pace; each record's `lockedAt` is for display only.
- `stats: { turns: number, gold: number, cheatAttempts: number }`, as in `game.run_ended`: counted turns, the player's gold at the end, and the actions whose final reason code is `no_source` ([0017](0017-turn-resolution-order.md)).

It holds no player identifier, login or avatar, no audio, no run seed and no draw counter. Empty proposals and dropped sentences are not in it.

**Tiles are regenerated, not stored.** The viewer draws each room's layout tiles from its room seed and manifest with the shared layout generator and placer, which depend on nothing else ([0016](0016-code-generates-layout-model-generates-content.md), [0021](0021-seeds-and-randomness.md)), and everything on the tiles from each `ReplayBoard`.

**Replay version.** `replayVersion` changes when the document's shape changes, including a schema version change that alters `TurnRecord`, `ReleasedTurn`, the manifest or the synced state, and when the layout generator or the placer would give different tiles for a stored room seed and manifest. Catalogues only grow: an identifier in the sprite, hazard, item-effect or visual-effect catalogue is never removed or renamed once a replay may hold it, and removing or renaming one is a replay version change with an upgrade function. Stored replays are never rewritten. The viewer reads every version ever written: a shape change ships a pure upgrade function from the previous version, applied in sequence on load, and a generator change keeps the previous generator and placer unchanged, picked by version. A unit test loads a committed fixture replay of every version.

**The steps.** Once the run has ended ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)) the actor:

1. waits until every stored turn's narration has ended and its content check has finished, so that no `turns` row is left `pending`; narrations of consecutive turns overlap, so an earlier turn's check can finish after the last turn's. Each wait is bounded by `NARRATION_MAX` and `CONTENT_CHECK_DEADLINE` ([0022](0022-every-model-call-has-a-deadline-and-a-token-ceiling.md));
2. settles its cost with the budget object ([0012](0012-budget-reserve-and-settle.md));
3. builds the replay document from its tables with a pure function, which refuses to build while any turn is `pending`;
4. writes it to R2 as `replays/<runId>.json` ([0025](0025-run-identifiers-routes-and-object-naming.md));
5. updates its run row ([0026](0026-d1-schema-and-run-registry.md)): `status` `archived`, `archived_at`, `replay_key`, `stats` and `held`;
6. closes every socket with `4410`, cancels its schedules, deletes all its storage, and writes one key, `archived`, which is all it keeps.

A failed step stops the sequence, and an Agent schedule after `ARCHIVE_RETRY_DELAY` ([0018](0018-rule-numbers-are-named-starting-values.md)) runs it again from step 2, without limit. Every step is idempotent: settling keeps the larger cost, the R2 write overwrites the same key, and the row update sets the same values. Settlement comes before the delete, because the budget object releases a reservation whose actor holds no run, which would drop the run's cost. Until step 5 succeeds the run row says `ended`, and the actor goes on serving the end screen. An ended actor that finds no run row, because a crash left it with storage but no row ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)), settles, skips the archive and wipes itself as a deletion does. Finding no row means a D1 query or update that succeeded and found none; a D1 error is a failed step and is retried. An actor that restarts mid-run first repairs its log as [0008](0008-one-session-actor-per-run-on-the-agents-sdk.md) says, so the wait of step 1 always ends.

## Serving and retention

**Visibility.** The Worker serves a replay, at `GET /api/replays/<runId>` and in `GET /api/runs/<runId>`, only when the run row has `status` `archived` and either `pinned` 1 or `created_at` less than `REPLAY_RETENTION_DAYS` days ago; it then reads the object at `replay_key`. A run with `held` 1 is served only to the owner and to the run's own player, a valid session cookie whose identifier is the row's `player_id`, approved or not ([0024](0024-sign-in-session-and-connection-authorisation.md), [0025](0025-run-identifiers-routes-and-object-naming.md)), and to nobody else; it is the same stored, redacted document. `held` never lifts deletion or expiry. Anything else, a missing object included, answers `404` ([0025](0025-run-identifiers-routes-and-object-naming.md)). The date comes from the row because R2 expiry lags. A replay response whose answer depended on the caller, that of a held run, carries `Cache-Control: no-store`.

**Expiry.** An R2 lifecycle rule on the prefix `replays/` expires objects after `REPLAY_RETENTION_DAYS` days, counted from upload, and R2 removes an expired object typically within 24 hours. An object is uploaded at the archive, minutes after `created_at`, so it outlives its run's retention only by that archive delay plus R2's removal lag; the row date rule hides it from that date on. Nothing expires under `pinned/`. The row of an expired run stays, so its player still sees it, as expired, in their own list and can delete it.

**Pinning.** At most `MAX_PINNED_RUNS` runs are pinned. Each action needs an archived run ([0025](0025-run-identifiers-routes-and-object-naming.md)) and is done by the Worker:

- **`pin`:** answers `404` if the run is no longer visible by date, and `409` `pin_limit` when `MAX_PINNED_RUNS` are pinned. Otherwise it reads `replays/<runId>.json`, writes a copy to `pinned/<runId>.json`, and sets `pinned` 1 and `replay_key` to the pinned key in one conditional `UPDATE` that also counts the pinned rows, so two pins cannot pass the limit together. The original is not deleted: it expires on its own schedule from its first upload. A pinned run never expires.
- **`unpin`:** sets `pinned` 0 and `demo` 0. If the run is still within `REPLAY_RETENTION_DAYS` of `created_at`, it points `replay_key` back to `replays/<runId>.json`, which is still there because it was uploaded at or after `created_at`; otherwise the run is expired and `replay_key` is cleared. It then deletes `pinned/<runId>.json`. Nothing is written back. The run's 90 days are counted from its run date, never from the unpin.
- **`demo`:** needs a pinned run (`409` `not_pinned`) that is not held (`409` `held`). One D1 batch sets `demo` 0 on every row and 1 on this one; the unique index of [0026](0026-d1-schema-and-run-registry.md) holds at most one demo.

`GET /api/demo` serves the replay of the row with `demo` 1 under the visibility rule above, and never a held run, whoever asks. When the demo run is unpinned, held or deleted, there is no demo: the route answers `404` and the landing page shows none until the owner marks another.

**Holding.** A hold or release of a run not yet archived goes through its actor (`setHeld`, [0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)), which sets `held`, writes its run row, and on a hold closes every spectator socket with `4451` and refuses new ones, the owner's included, sending them no frame of the run before the close ([0023](0023-session-wire-messages-and-rejoin-history.md)); the player keeps playing. The owner reviews the run once it is archived, or ends it. On an archived run the Worker sets `held` on the row, and the replay stops being served to the public at once. A hold also sets `demo` 0 in the same update, so a later release does not bring the demo back; the owner marks one again.

**Deleting**, by the owner or the run's player:

- **An archived run:** the Worker deletes `replays/<runId>.json` and `pinned/<runId>.json` in one R2 call, then the row. If the R2 call fails, the route answers `503` `delete_failed` and the row stays, so it can be tried again. A deleted demo leaves no demo.
- **A run not yet archived:** the Worker asks its actor (`deleteRun()`, [0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)), which, if the run is still live, ends it as a timeout with cause `deleted` and sends `game.run_ended`, stops the archive, deletes `replays/<runId>.json` in case step 4 already ran, deletes its run row, closes every socket with `4404`, settles its cost and then deletes all its storage, keeping no marker ([0025](0025-run-identifiers-routes-and-object-naming.md)). So the archive cannot recreate a replay after the deletion. A failed settle is retried by schedule before the storage goes. If the actor cannot be reached, the route answers `503` `delete_failed`; trying again is safe.

Any cache in front of R2 must not outlive a deletion or a hold.

## Considered options

- **A JSON column in D1.** Turned down: replays are whole documents that are never queried inside, and R2 adds one more Cloudflare product to learn.
- **Keeping finished runs in the session actor for 90 days.** Turned down: every replay view would wake a Durable Object, and expiry would need a schedule per run.
- **Moving the object on pin and writing it back on unpin.** Turned down: a written-back object would get a fresh 90 days from R2.
- **Storing every room's tiles in the replay.** Turned down: the room seed regenerates them, and keeping the old generator per replay version is the price of that.
- **Trusting R2 expiry alone.** Turned down: R2 removes an expired object typically within 24 hours, not at once; the row date is exact.
- **One pinned run that is also the demo.** Turned down: the owner wants several runs kept, with one of them shown.

## Consequences

- The run row links a run to its player. That link is what makes "delete my runs" possible, and it is never exposed publicly ([0026](0026-d1-schema-and-run-registry.md)).
- The run rows are not used to count a player's daily runs. Those are counted in the budget object when a run starts ([0012](0012-budget-reserve-and-settle.md)), so deleting a run does not give one back.
- A replay can be redrawn from its own content for as long as it is kept, whatever the code has become since.
