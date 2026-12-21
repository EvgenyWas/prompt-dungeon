---
status: accepted
date: 2026-12-21
---

# D1 holds three tables: players, access requests and runs; each run row has one writer at a time

D1 holds who may play and which runs exist. A player row is the GitHub identifier and login and nothing from GitHub besides. An access request holds the player's approval status. A run row is the registry of runs: the session actor writes it at initialisation and updates it when the run ends and when it is archived, and from the archive on only the Worker writes it. The row is a read model of the actor's state and may lag behind it; the actor's own storage is the truth while the run is alive.

## Schema

The first migration, `migrations/0001_initial.sql`, creates:

```sql
CREATE TABLE players (
  github_id INTEGER PRIMARY KEY,                    -- GitHub user id
  login     TEXT    NOT NULL                        -- refreshed at every sign-in
);

CREATE TABLE access_requests (
  github_id    INTEGER PRIMARY KEY REFERENCES players (github_id),
  status       TEXT    NOT NULL CHECK (status IN ('waiting', 'approved', 'denied', 'revoked')),
  requested_at INTEGER NOT NULL,
  decided_at   INTEGER                              -- last approve, deny or revoke
);
CREATE INDEX access_requests_by_status ON access_requests (status, requested_at);

CREATE TABLE runs (
  run_id      TEXT    PRIMARY KEY,                  -- the run identifier (0025)
  player_id   INTEGER NOT NULL REFERENCES players (github_id),
  status      TEXT    NOT NULL CHECK (status IN ('created', 'ended', 'archived')),
  outcome     TEXT    CHECK (outcome IN ('won', 'lost', 'timeout')),
  created_at  INTEGER NOT NULL,                     -- the run date for retention (0011)
  ended_at    INTEGER,
  archived_at INTEGER,
  replay_key  TEXT,                                 -- current R2 key once archived
  stats       TEXT,                                 -- JSON, shaped by the shared contract module
  held        INTEGER NOT NULL DEFAULT 0 CHECK (held IN (0, 1)),
  pinned      INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  demo        INTEGER NOT NULL DEFAULT 0 CHECK (demo IN (0, 1)),
  CHECK (demo = 0 OR pinned = 1)
);
CREATE INDEX runs_by_player ON runs (player_id, created_at);
CREATE INDEX runs_by_status ON runs (status, created_at);
CREATE UNIQUE INDEX runs_one_demo ON runs (demo) WHERE demo = 1;
```

- Times are Unix milliseconds in UTC. Flags are `0` or `1`. D1 enforces foreign keys by default (D1 docs, "Foreign keys", read 2026-12-21).
- A GitHub identifier fits a SQLite integer and a JavaScript number exactly; run identifiers are text ([0025](0025-run-identifiers-routes-and-object-naming.md)).
- The row status `created` covers the lifecycle statuses created and active ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)): the actor does not write when the player connects.

## Who writes what

| Table | Writer | When |
|---|---|---|
| `players` | Worker | Upsert of identifier and login at every sign-in ([0024](0024-sign-in-session-and-connection-authorisation.md)); nothing else, not even when the first-run notice was accepted ([0025](0025-run-identifiers-routes-and-object-naming.md)) |
| `access_requests` | Worker | Insert `waiting` on a request; set `approved`, `denied` or `revoked` with `decided_at` on the owner's action |
| `runs`, until the archive | The run's session actor, only | Insert at initialisation (`created`); update at the end (`ended`, `outcome`, `ended_at`, `held`); update at the archive (`archived`, `archived_at`, `replay_key`, `stats`, `held`); `held` at a content-check block and at an owner hold or release before the archive ([0011](0011-event-log-in-the-actor-replays-in-r2.md)); delete when a run not yet archived is deleted |
| `runs`, from the archive | Worker, only | `held` on a hold or release, with `demo` 0 on a hold; `pinned`, `demo` and `replay_key` on pin, unpin and demo; delete with the R2 objects on deletion ([0011](0011-event-log-in-the-actor-replays-in-r2.md)) |

- The actor writes its row only after the archive's R2 write has succeeded, and deletes its storage only after the row says `archived`, so the Worker never sees an archived row without a replay.
- Status moves are `waiting` to `approved` or `denied`, `approved` to `revoked`, and `denied` or `revoked` to `approved`: the owner can approve a refused visitor later (PRD 5.1). A visitor with any request row cannot request again.
- At most one run is the demo, and only a pinned run can be it; the unique index and the check hold that even if two admin actions race.

## Who reads what

- **The Worker on every request:** the caller's login and `access_requests.status` in one query ([0024](0024-sign-in-session-and-connection-authorisation.md)).
- **"Rejoin your run"** on the landing page: the caller's newest row with status `created`.
- **A visitor's own run list and deletion:** the caller's rows by `player_id`, for any signed-in visitor, approved or not ([0025](0025-run-identifiers-routes-and-object-naming.md)).
- **Live-run deletion and revocation:** the player's rows with status `created`, each ended through its actor; a revocation reads them after writing `revoked` ([0025](0025-run-identifiers-routes-and-object-naming.md)).
- **The admin run list:** every row with the player's login. Only the owner sees a login next to a run.
- **The replay index:** `GET /api/runs/<runId>`, `GET /api/replays/<runId>` and `GET /api/demo` read `status`, `held`, `pinned`, `demo`, `created_at` and `replay_key` to decide what may be shown ([0011](0011-event-log-in-the-actor-replays-in-r2.md)). None of these public routes returns `player_id` or a login.

Because the row may lag, a reader treats it as a hint about a live run: "Rejoin" may offer a run that has just ended, and the actor answers with the end screen. Every decision about a live run is made by its actor.

## Daily runs are not counted here

A player's daily runs are counted by the budget object when it reserves ([0012](0012-budget-reserve-and-settle.md)), not by counting rows. A run whose actor never initialised has no row, and it still counts as one of the player's runs that day, because the reservation counted it; only its money is released. Deleting a run, which deletes its row, never gives a run back (PRD 8.3).

## Migrations

- Migrations are numbered SQL files in `migrations/` at the repository root, the default directory, recorded by D1 in its `d1_migrations` table. A new one is created with `wrangler d1 migrations create prompt-dungeon <message>`. An applied migration is never edited; a change is a new file.
- Locally they are applied with `wrangler d1 migrations apply prompt-dungeon --local`. Tests apply the same files to their local database with `readD1Migrations` in the Vitest configuration and `applyD1Migrations` in a setup file, as the Workers testing docs show.
- In production they are applied with `wrangler d1 migrations apply prompt-dungeon --remote`, a human-only action (`AGENTS.md`). Wrangler captures a backup and rolls back a migration that fails (D1 docs, "Migrations" and Wrangler's `d1` commands, read 2026-12-21).
- Cloudflare's newer `cf` CLI uses the same migration files and table; this project stays on Wrangler ([0019](0019-toolchain-language-and-repo-layout.md)).

## Considered options

- **Approval status as a column on players.** Turned down: a request has its own time and status history, and the landing page's "no request yet" is simply no row.
- **The Worker writing the run row at creation.** Turned down: the row would exist for runs whose actor never initialised, and two writers would race while the run is live.
- **Counting daily runs from the runs table.** Turned down: a deleted run would give its run back, and a run with no row would not count at all.
- **Storing when the notice was accepted.** Turned down: PRD 8.2 allows nothing beyond the identifier and login; the flag on each run creation enforces acceptance without a record.
- **Storing the avatar for the admin page.** Turned down: only the identifier and login are kept (PRD 8.2).
- **An ORM and its migration generator.** Turned down: three tables do not justify a dependency.

## Consequences

- Nothing in D1 links a public replay to a login except the owner-only join, so a replay, the demo and a spectator view cannot leak one.
- Player rows are never deleted by the app; a sign-in leaves only an identifier and a login, and nothing records a visit, a sign-in time or the notice.
