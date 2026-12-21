---
status: accepted
date: 2026-12-21
---

# One session actor per run, on the Agents SDK with its built-in state sync

Each run is one Durable Object built with the Agents SDK. It owns the run's state, runs the turns, validates, rolls and logs. State reaches browsers through the SDK's built-in state sync. One Worker with static assets serves the single-page app, handles sign-in, routes each run to its actor, and serves replays.

The SDK was chosen because it already ships state sync, voice transport, read-only connections and React clients, and learning it is part of the project's purpose.

## Considered options

- **Custom patch messages.** Sending only what changed would be smaller on the wire. Turned down: the state is small, and it is code the SDK already makes unnecessary.
- **A bare Durable Object.** Turned down: sync, voice and connection handling would all be written by hand.

## Consequences

**State sync**

- The SDK sends the whole state on every change. The browser works out what changed for the inspector's "fields changed" count.
- **Synced state holds only validated data:** the room index; the layout tiles; the hazard tiles; the exit and its obstacle, with whether it is cleared ([0017](0017-turn-resolution-order.md)); the entities by identifier, each with its sprite identifier, position, display name, tag, disposition, health and defeated flag, and for a creature its gold and the identifiers of the items it holds; the player's status; the inventory and the key; the turn number; the run status; the last turn's applied actions, server effects, roll and timings; and the schema version. Anything synced is readable by spectators at once.
- **Server-only data** stays in the actor's SQL storage: the seed, dice state, the full event log, counters.
- **The browser animates from actions.** It plays the last turn's applied actions one by one, including each path, and then settles on the synced state.
- **Turn text travels separately.** The live transcript goes to the player on the voice socket. The locked sentence, the turn record (the sentence, the raw proposal, each verdict with its reason) and the narration stream go to the player's state socket as wire messages as they are produced, outside state sync, and to spectators after the content check ([0023](0023-session-wire-messages-and-rejoin-history.md)).
- **Browsers cannot write state.** `validateStateChange` rejects every state change that originates from a browser.

**Run lifecycle**

| Status | Entered when | Left when |
|---|---|---|
| Created | The actor's initialisation succeeds (creation order step 3) | The player's state socket first connects, or a clock or an end action ends the run |
| Active | The player connects | A win, a loss or a timeout |
| Ended | The server records the outcome. A turn still resolving at an immediate end is abandoned as a shrug; a queued sentence is dropped | The archive is written. Until then the actor serves the end screen on every socket: `game.run_ended` and the released history ([0010](0010-spectators-see-the-board-live-and-text-after-the-check.md)) |
| Archived | The replay file exists and the run row says `archived` | The replay expires or is deleted. The actor keeps only its `archived` marker and closes every socket with `4410` ([0011](0011-event-log-in-the-actor-replays-in-r2.md), [0025](0025-run-identifiers-routes-and-object-naming.md)) |

**Creation order.** `POST /api/runs` ([0025](0025-run-identifiers-routes-and-object-naming.md)) runs these steps in order:

1. **The Worker checks and mints.** It checks the session, the approval and the notice flag ([0024](0024-sign-in-session-and-connection-authorisation.md), [0025](0025-run-identifiers-routes-and-object-naming.md)) and mints the run identifier. Nothing is stored yet.
2. **The Worker reserves.** It calls `reserve(runId, playerId)` on the budget object ([0012](0012-budget-reserve-and-settle.md)). A refusal answers `409` with its reason, and no actor is touched. From here on the run counts as one of the player's runs that day.
3. **The Worker initialises the actor.** It calls `init(runId, playerId)` by RPC on the actor named by the run identifier, obtained with `getAgentByName`; `init` is an `async` method, so the Agent's lifecycle starts before it runs. The actor:
   1. returns at once if it is already initialised with the same run identifier and player, and throws `already_initialised` if with others;
   2. draws the run seed ([0021](0021-seeds-and-randomness.md)) and stores, in its SQL storage, the run identifier, the player's GitHub identifier, the creation time, the run seed, the draw counter and the item counter, the clock counters (counted turns, model calls made and booked, microphone seconds) and the cost so far, all at 0, and the run status `created`;
   3. places room 1, always a fallback room, with its layout from room seed 1 ([0016](0016-code-generates-layout-model-generates-content.md)), puts the player on its entry tile with `PLAYER_MAX_HP`, `STARTING_GOLD` and `STARTING_KIT` ([0018](0018-rule-numbers-are-named-starting-values.md)), and sets the synced state;
   4. schedules the never-connected timer and the run clock (below), and stores their schedule identifiers;
   5. inserts its run row with status `created` ([0026](0026-d1-schema-and-run-registry.md)). If the insert fails, it deletes all its storage and schedules, so that it is uninitialised again, and throws `init_failed`.

   It makes no model call, so initialisation never waits on a model.
4. **If initialisation fails,** because `init` throws or the RPC fails, the Worker calls `release(runId)` at once and answers `503` `init_failed`. The money returns; the daily run stays counted. If the release fails too, the reservation's expiry releases it, since an uninitialised actor answers `not_initialised` ([0012](0012-budget-reserve-and-settle.md)). An actor that a crash left with storage but no row ends at its never-connected timer, and nobody holds its identifier.
5. **On success** the Worker answers `201` with the run identifier.
6. **The player connects.** When the player's state socket first connects, the actor cancels the never-connected timer, sets the status `active`, and starts room 2's manifest call if the call ceiling fits it ([0016](0016-code-generates-layout-model-generates-content.md)).

Before step 3 completes there is no run status: the actor refuses everything and there is no row ([0025](0025-run-identifiers-routes-and-object-naming.md)). Step 3 leaves the run `created` and step 6 makes it `active`.

**Clocks.** Each clock is counted by the actor and ends the run as a timeout with the `cause` of [0023](0023-session-wire-messages-and-rejoin-history.md).

| Clock | Counts | Checked | Ends the run | `cause` |
|---|---|---|---|---|
| Counted turns | Counted turns ([0017](0017-turn-resolution-order.md) step 4), from 0 at initialisation | At each turn boundary | At that turn boundary, when the count reaches 60 | `turns` |
| Model calls (the call ceiling) | Every model call when it starts: proposal attempts and retries, discarded early starts, narrations, and manifest attempts and retries. Content checks are not counted ([0013](0013-content-check-after-the-turn.md)) | At each turn boundary | At that turn boundary, when fewer than `CALLS_RESERVED_PER_TURN` of the 200 calls are left | `model_calls` |
| Microphone | Seconds of audio the actor receives ([0009](0009-voice-through-a-custom-flux-transcriber.md)) | As each chunk of audio arrives | At once, at 10 minutes; the actor closes the call | `microphone` |
| Run clock | Time since initialisation | A scheduled callback at the creation time plus 20 minutes | At once | `run_clock` |
| Never connected | Time since initialisation, until the player's state socket first connects | A scheduled callback after `NEVER_CONNECTED` | At once | `never_connected` |

- **Turn boundary.** A turn reaches its boundary when its state is committed and its narration call, if any, has started, or when it shrugs, comes back empty or is abandoned. The turn and call clocks are checked there, before the next sentence leaves the queue. A run ended at a boundary keeps the turn that reached the limit: the 60th counted turn is applied and narrated like any other. A sentence still waiting in the queue is dropped without a record. A win or a loss at the same boundary is the run's outcome instead.
- **Calls left** are 200 less the calls made and the calls booked. A turn books `CALLS_RESERVED_PER_TURN` calls when it starts resolving, each of its calls uses one, and the unused ones return at its boundary. An early start needs one more call left ([0007](0007-one-sentence-per-turn-early-start-by-measurement.md)). A manifest call starts only if `1 + MANIFEST_RETRIES` plus `CALLS_RESERVED_PER_TURN` calls are left, and books `1 + MANIFEST_RETRIES`; otherwise that room is a fallback room ([0016](0016-code-generates-layout-model-generates-content.md)). So a sentence that reaches a boundary always has the calls for its proposal, one retry and its narration.
- **Immediate ends** (the microphone, the run clock, never connected, and an end by the player, the owner, a revocation or a deletion) land between turns as the atomicity rule of [0017](0017-turn-resolution-order.md) says, never inside one.
- **Ending.** The actor records the outcome, sets the status `ended`, cancels its schedules, abandons a manifest call in flight and sends `game.run_ended` ([0023](0023-session-wire-messages-and-rejoin-history.md)). Once every stored turn's narration has ended and its content check has finished, with no turn left `pending` ([0011](0011-event-log-in-the-actor-replays-in-r2.md)), it settles its cost with the budget object ([0012](0012-budget-reserve-and-settle.md)) and then writes the archive, in the steps of [0011](0011-event-log-in-the-actor-replays-in-r2.md). A never-connected run made no model call, so it settles at zero.
- **Timers.** The run clock and the never-connected timer use the Agent scheduler: `this.schedule(when, callbackName)`, with a `Date` for the run clock and a delay in seconds for the other, and `this.cancelSchedule(id)` to cancel. Schedules persist in the actor's SQLite storage and survive eviction. A callback that fires after the run has ended does nothing. The actor never calls `ctx.storage.setAlarm()` or overrides `alarm()`, because the Agent's lifecycle owns the object's single alarm and shares it among schedules and `keepAlive` (`agents` 0.37.1, `docs/scheduling.md` and `docs/agent-class.md`). Every model call runs inside `this.keepAliveWhile()`, so the actor is not evicted while waiting on one; the per-call deadlines of [0022](0022-every-model-call-has-a-deadline-and-a-token-ceiling.md) are in-memory timers inside that work.
- **The budget object asks at expiry.** `spendReport()` on the actor returns `{ costMicros }`, the cost so far, and throws `not_initialised` on an actor that is not initialised ([0012](0012-budget-reserve-and-settle.md)).
- A run whose player is revoked, or who ends it themselves, ends at once as a timeout.
- A run deleted while it is live ends at once and is not archived ([0011](0011-event-log-in-the-actor-replays-in-r2.md)).
- Ending a run settles its cost with the budget object ([0012](0012-budget-reserve-and-settle.md)).
- The actor's run row in D1 is the registry of runs: the actor writes it at initialisation and updates it when the run ends and when it is archived, and the Worker reads it to find a player's live run ([0026](0026-d1-schema-and-run-registry.md)).
- The player holds one seat per socket kind, state and voice. A newer socket of a kind takes its seat and the older one is closed ([0023](0023-session-wire-messages-and-rejoin-history.md)).

**Other**

- The actor stays awake during play, so a run is billed for its duration. The amount is small.
- The browser is a single-page React app, because the SDK ships React clients for state sync and voice. The board is drawn on a canvas.
