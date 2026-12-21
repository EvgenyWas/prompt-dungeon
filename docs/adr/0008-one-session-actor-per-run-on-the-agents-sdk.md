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
- **Synced state holds only validated data:** the room index; the layout tiles; the hazard tiles; the exit and its obstacle state; the entities by identifier, each with its sprite identifier, position, display name, tag, disposition, health and defeated flag, and for a creature its gold and the identifiers of the items it holds; the player's status; the inventory and the key; the turn number; the run status; the last turn's applied actions, server effects, roll and timings; and the schema version. Anything synced is readable by spectators at once.
- **Server-only data** stays in the actor's SQL storage: the seed, dice state, the full event log, counters.
- **The browser animates from actions.** It plays the last turn's applied actions one by one, including each path, and then settles on the synced state.
- **Turn text travels separately.** The live transcript goes to the player on the voice socket. The locked sentence, the turn record (the sentence, the raw proposal, each verdict with its reason) and the narration stream go to the player's state socket as wire messages as they are produced, outside state sync, and to spectators after the content check ([0023](0023-session-wire-messages-and-rejoin-history.md)).
- **Browsers cannot write state.** `validateStateChange` rejects every state change that originates from a browser.

**Run lifecycle**

| Status | Entered when | Left when |
|---|---|---|
| Created | The budget reservation succeeds and the first room is ready | The player connects |
| Active | The player connects | A win, a loss or a timeout |
| Ended | The server records the outcome | The archive is written |
| Archived | The replay file and its index row exist | The replay expires or is deleted |

- The 20-minute clock is an alarm on the actor, set when the run is created. The microphone clock counts the seconds of audio the actor receives on the voice socket, and is enforced as audio arrives ([0009](0009-voice-through-a-custom-flux-transcriber.md)). The turn and model-call counters are checked before each model call.
- A run nobody connects to within 2 minutes of creation ends as a timeout and releases its whole reservation.
- A run whose player is revoked, or who ends it themselves, ends at once as a timeout.
- A run deleted while it is live ends at once and is not archived ([0011](0011-event-log-in-the-actor-replays-in-r2.md)).
- Ending a run settles its cost with the budget object ([0012](0012-budget-reserve-and-settle.md)).
- The actor's run row in D1 is the registry of runs: the actor writes it at initialisation and updates it when the run ends and when it is archived, and the Worker reads it to find a player's live run ([0026](0026-d1-schema-and-run-registry.md)).
- The player holds one seat per socket kind, state and voice. A newer socket of a kind takes its seat and the older one is closed ([0023](0023-session-wire-messages-and-rejoin-history.md)).

**Other**

- The actor stays awake during play, so a run is billed for its duration. The amount is small.
- The browser is a single-page React app, because the SDK ships React clients for state sync and voice. The board is drawn on a canvas.
