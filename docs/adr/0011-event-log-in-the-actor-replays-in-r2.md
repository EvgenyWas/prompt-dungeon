---
status: accepted
date: 2026-12-21
---

# The live event log is in the actor; finished replays are files in R2 with a D1 index

While a run is alive, every turn is appended to the session actor's built-in SQLite storage. When the run ends, the log is written out as one JSON file in R2, the run's row in D1 is updated, and the actor deletes its own storage.

A finished replay is read-only and is read far more often than a run is played. Serving it from R2 wakes no Durable Object and calls no model.

## The event log

Each turn appends one record: turn number, the transcript or typed line, raw proposal, each action's verdict and reason, the roll, applied actions with resolved paths, timings for every stage, model names, retry count, and a snapshot of the synced state after the turn. Narration is stored as its own record linked to its turn, because it completes later.

A turn's text sits in the live log from the moment it is produced until its content check. If the check blocks it, the text is overwritten there with the replacement. Blocked text never reaches the archive, a replay or a spectator. An empty proposal stores only a count and timings.

## The archive

A replay is one JSON document: run metadata, room seeds and layouts, and the ordered turns from the event log. It never contains audio, and it does not contain the player's GitHub login.

When a run ends, the actor:

1. waits for the last turn's content check, which is bounded by its 10-second limit;
2. writes the replay to R2 as `replays/<runId>.json`;
3. updates the run's row in D1 ([0026](0026-d1-schema-and-run-registry.md)): status archived, the archive time, the R2 key, statistics and the held-for-review flag;
4. only after both succeed, deletes its own storage. A failure is retried from an alarm.

## Serving and retention

- Replay links, the end-screen scrubber and the landing demo read the JSON from R2 through the Worker.
- An R2 lifecycle rule deletes objects under `replays/` after 90 days. A pinned run is copied to a `pinned/` prefix that the rule does not cover. An index row whose object is gone is treated as expired.
- A run held for review is not served to the public.
- Deleting a run, by the owner or by its player, deletes every copy of the object, including one under `pinned/`, and the row. A deleted pinned run stops being the demo. Any caching in front of R2 must not outlive a deletion or a hold.
- A run deleted while it is live is ended first. It skips the R2 and D1 writes, settles its cost, and deletes its storage, so the archive steps cannot recreate a replay after the deletion.

## Considered options

- **A JSON column in D1.** Turned down: replays are whole documents that are never queried inside, and R2 adds one more Cloudflare product to learn.
- **Keeping finished runs in the session actor for 90 days.** Turned down: every replay view would wake a Durable Object, and expiry would need an alarm per run.

## Consequences

- The index row links a run to its player. That link is what makes "delete my runs" possible, and it is never exposed publicly.
- The index is not used to count a player's daily runs. Those are counted in the budget object when a run starts ([0012](0012-budget-reserve-and-settle.md)), so deleting a run does not give one back.
