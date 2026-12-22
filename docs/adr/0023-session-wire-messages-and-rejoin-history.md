---
status: accepted
date: 2026-12-21
---

# Turn text travels as typed wire messages on the state socket; spectators get it only after the content check

Everything the session actor tells a browser about a turn, other than the board, is a **wire message**: one JSON text frame on the state socket, one member of a discriminated union in the shared contract module ([0020](0020-one-schema-for-the-contract.md)). The board travels through state sync ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)) and the live transcript through the voice protocol of the `agents` SDK ([0009](0009-voice-through-a-custom-flux-transcriber.md)). A browser sends a typed line by calling one method. The player receives turn text as it is produced; a spectator receives it only after the turn's content check, with blocked text replaced ([0010](0010-spectators-see-the-board-live-and-text-after-the-check.md), [0013](0013-content-check-after-the-turn.md)). On connect, the player gets the released history plus their own unreleased text, and a spectator the released history only.

## The two sockets

| Socket | Opened with | Carries |
|---|---|---|
| State socket (`?socket=state`), player and spectators | `useAgent` from `agents/react`, with `query: { socket: "state" }` | State sync frames, the wire messages below, and calls to `sayLine` |
| Voice socket (`?socket=voice`), player only | `VoiceClient` from `agents/voice/client`, with `query: { socket: "voice" }` | The SDK's voice protocol only: binary PCM and the call messages in, call status, the interim transcript and voice errors out |

- How the Worker authorises each socket and how the actor tells player from spectator is in [0024](0024-sign-in-session-and-connection-authorisation.md).
- The actor's `shouldSendProtocolMessages` returns `false` for a voice socket, so no state frame goes there. The actor never sends a wire message on a voice socket, and ignores any text frame on it that is not part of the voice protocol.
- The voice module answers every new connection with its `welcome` and `status` frames, state sockets included. The app ignores every frame on the state socket whose `type` does not start with `game.`, apart from the SDK's own state and call frames.
- **A refused state socket gets no run data.** `shouldSendProtocolMessages` also returns `false` for a state socket the actor is going to refuse: a new spectator of a held run (`4451`), a spectator past the cap (`4429`), and any socket to an actor that is not initialised (`4404`) or is archived (`4410`). The Agent sends its state frame and its other protocol frames to a new connection before the class's `onConnect` runs, unless that method returned `false` for it ([stage-1-research.md](../stage-1-research.md)), so closing in `onConnect` alone would show a held run's board. The method is synchronous and gets the upgrade request, so it decides from the same headers and storage as `onConnect`, which then closes the socket with its code. The voice module's `welcome` and `status` frames still precede the close; they carry no run data. A Worker test opens each refused socket and asserts that those two voice frames are the only frames it ever receives, before the close or after it.

## Server to client

Every wire message is a JSON object whose `type` starts with `game.`. Every message about a turn carries that turn's `turnId`.

| `type` | Player | Spectator | Sent when |
|---|---|---|---|
| (voice protocol) `transcript_interim` | live, voice socket | never | Flux sends interim text ([0009](0009-voice-through-a-custom-flux-transcriber.md)) |
| `game.hello` | on connect | on connect | First, on every new state socket |
| `game.history` | on connect: released, plus own unreleased | on connect: released only, a blocked turn in its redacted form | Right after `game.hello` |
| `game.tentative_intent`, `game.tentative_reverted` | live, only with two-step feedback | never | Flux's early "probably finished" event, and its retraction ([0007](0007-one-sentence-per-turn-early-start-by-measurement.md)) |
| `game.turn_locked` | live | never | The end of a sentence is confirmed, or a typed line is accepted |
| `game.turn_record` | live | never | The turn is committed or abandoned ([0017](0017-turn-resolution-order.md) step 15) |
| `game.narration_chunk`, `game.narration_end` | live | never | Narration streams, and ends |
| `game.canned_line` | live | never | The server picks a canned line in place of narration |
| `game.turn_released` | never | after the content check passes; never for a blocked turn, since spectators are closed with `4451` instead | The turn's content check finishes |
| `game.room_intro` | live | live | A room is entered; its text was checked before it loaded |
| `game.run_ended` | live | live | The server records the outcome |

**Fields.** Types are TypeScript notation; every object is strict.

- `game.hello`: `schemaVersion: number`, `seat: "player" | "spectator"`, `runStatus: "created" | "active" | "ended"`; the player's first connect makes the run `active` before its `game.hello` is sent, so that one says `active` ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)).
- `game.history`: `entries: HistoryEntry[]`, oldest first (below).
- `game.tentative_intent`: `text: string`, the transcript of the early event. `game.tentative_reverted`: no fields.
- `game.turn_locked`: `turnId: number`, `source: "voice" | "typed"`, `text: string`, `queued: boolean`, `replaces: number | null` (the `turnId` of a waiting sentence this one replaced).
- `game.turn_record`: `record: TurnRecord`.
- `game.narration_chunk`: `turnId`, `seq: number` (0, 1, 2 and so on per turn), `text: string`.
- `game.canned_line`: `turnId`, `reason: "shrug" | "narration_failed" | "narration_late"`, `text: string`.
- `game.narration_end`: `turnId`, `status: "complete" | "closed" | "canned"`, `model: string | null`, `firstWordMs: number | null`.
- `game.turn_released`: `turn: ReleasedTurn`.
- `game.room_intro`: `depth: number` (1 to `ROOMS_PER_RUN`), `text: string`.
- `game.run_ended`: `outcome: "won" | "lost" | "timeout"`, where every cause but `won` and `lost` has outcome `timeout`; `cause: "won" | "lost" | "turns" | "microphone" | "run_clock" | "model_calls" | "never_connected" | "ended_by_player" | "ended_by_owner" | "revoked" | "deleted"`, `stats: { turns: number, gold: number, cheatAttempts: number }`, with `cheatAttempts` counted as [0017](0017-turn-resolution-order.md) says.

**`TurnRecord`** is the wire form of the turn record of [0017](0017-turn-resolution-order.md), which defines every verdict, reason code and server effect; nothing here redefines them.

- `turnId: number`: assigned at the lock, from 1, for every locked sentence or typed line; a replaced waiting sentence uses one up. After a restart the next one is one more than the largest stored ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)), so the identifier of a lost or replaced sentence may be used again. `turnNumber: number | null`: the counted-turn number, `null` when not counted.
- `source`, `text`: as in `game.turn_locked`. `lockedAt: number`: when the turn locked, in Unix milliseconds. The replay viewer plays turns at a fixed pace and uses it for display only.
- `outcome: "resolved" | "exit_opened" | "won" | "lost" | "shrug" | "empty"`.
- `proposal: string | null`: the model's last answer exactly as received, `null` when no answer came.
- `actions: { seq, location: "actions" | "setup" | "on_success" | "on_failure", index, position: number | null, moved: boolean, action: object, verdict: "applied" | "rejected", reason: ReasonCode | null, path: [number, number][] | null }[]`, one entry per action of the original proposal. `location` and `index` place it in the proposal as received. `position` is its index in the concatenation of `setup`, `on_success` and `on_failure` after normalisation and the size cut, and `null` for an action the cut rejected. `moved` is true when normalisation put it in a different list from its `location`, a plain action counting as `setup`, so a plain action moved into `on_success` is moved. `path` follows [0006](0006-movement-by-named-target.md).
- `effects: { seq, kind: "hazard" | "failure_cost" | "attack" | "defeat" | "transition" | "won" | "lost", entity: string | null, attacker: string | null, amount: number | null, pathIndex: number | null }[]`, as below. `amount` is always a positive magnitude.
- `seq` orders actions and effects together, in the order they happened, from 0. The final reason code decides where an action goes: an action whose code is one of the "not evaluated" codes of [0017](0017-turn-resolution-order.md), such as `branch_not_taken`, takes a `seq` after everything else that happened, in `position` order, even when the pre-roll test looked at it; actions the cut rejected come last, in their received order. Every other action takes its `seq` when its rules were tested.
- `check: { difficulty: Difficulty, mood: number, proposedDifficulty: Difficulty | null, proposedMood: number | null, serverAdded: boolean, gated: boolean, target: number, d20: number | null } | null`, where `Difficulty` is the contract's picklist and the proposed values are the model's before the clamp and the raise, `null` for a server-added check; `d20` is `null` when there was no roll. `seq`, `index` and `pathIndex` are numbers.
- `attempts: number`, `failures: { attempt: number, kind: "shape" | "deadline" | "call_error" | "run_ended", detail: string }[]`, `earlyStart: "off" | "used" | "discarded"`, `model: string`, the configured proposal model's identifier, even when no answer came, `timings: { heardMs: number | null, proposalMs: number | null, resolveMs: number }`. `run_ended` marks a turn abandoned at an immediate end ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)). `detail` goes into the content check, the stored record and the replay, so it never holds a provider's message: for `shape` it is the validation issues, cut to `FAILURE_DETAIL_MAX_CHARS` ([0018](0018-rule-numbers-are-named-starting-values.md)); for `call_error` it is one code, `http_<status>`, `stream_closed` or `exception`; for `deadline` and `run_ended` it is empty. `heardMs` is the confirmed end-of-turn delay computed from the audio ([0009](0009-voice-through-a-custom-flux-transcriber.md)), `null` for a typed line; `proposalMs` and `resolveMs` count from the turn's start.

| `kind` | `entity` | `attacker` | `amount` | `pathIndex` |
|---|---|---|---|---|
| `hazard` | the mover that entered the hazard tile | `null` | `HAZARD_DAMAGE` | the tile's index in the path of the movement action just before it |
| `failure_cost` | `player` | `null` | `FAILED_GATED_CHECK_COST` | `null` |
| `attack` | `player` | the attacking creature | `CREATURE_ATTACK_DAMAGE` | `null` |
| `defeat` | the defeated creature | `null` | `null` | `null` |
| `transition` | the key, removed in this step, in a lock room; `null` in a guard room. Only with outcome `exit_opened`: a winning turn records `won` and no `transition` | `null` | `null` | `null` |
| `won`, `lost` | `player` | `null` | `null` | `null` |

**`ReleasedTurn`**: `record: TurnRecord`, `narration: string` (the whole narration, or the canned line that replaced it), `blocked: boolean`, and, copied from the turn's `narrations` row ([0011](0011-event-log-in-the-actor-replays-in-r2.md)), `narrationStatus: "complete" | "closed" | "canned"`, `cannedReason: "shrug" | "narration_failed" | "narration_late" | null`, `narrationModel: string | null` and `firstWordMs: number | null`. When the content check blocked the turn, the copy is redacted before it leaves the actor: `text` and `narration` are the replacement canned line, `proposal` is `null`, each `action` is reduced to `{ type }`, and each failure's `detail` is empty. Board facts already shown live (paths, effects, the roll) stay, and so do the four narration fields: a block replaces text only. The turn's board is not redacted: its `lastTurn` ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)), in the synced state, in `turns.board` and in the replay ([0011](0011-event-log-in-the-actor-replays-in-r2.md)), is stored in full for a blocked turn too, because applied actions hold only validated identifiers and enum values. It is the one source the browser animates a turn from, in live play, on a rejoin and in the replay; `record.actions` is for the inspector.

**`HistoryEntry`** is one of:

- `{ kind: "intro", depth, text }` for each room entered;
- `{ kind: "turn", turn: ReleasedTurn }` for the last `HISTORY_TURNS_ON_CONNECT` ([0018](0018-rule-numbers-are-named-starting-values.md)) released turns, a blocked turn among them in its redacted form with `blocked: true`;
- player only, `{ kind: "pending", turnId, stage: "queued" | "resolving" | "narrating" | "checking", text, record: TurnRecord | null, narration: string, narrationSeq: number, narrationStatus, cannedReason, narrationModel, firstWordMs }` for each of their turns not yet released, unredacted. `narrationSeq` is the number of chunks already folded into `narration`. The four narration fields are as in `ReleasedTurn`, each `null` until known.

An empty proposal is never stored, so it is in no history and never reaches a spectator; the player gets its `game.turn_record` live.

## Client to server

- **`sayLine(text: string): { turnId: number }`**, a `@callable` method on the actor, sent over the state socket. Before anything else it checks that the calling connection is the player's state socket, because read-only marking blocks a callable only when it writes state. `text` is trimmed and must hold 1 to `LINE_MAX_CHARS` Unicode code points ([0018](0018-rule-numbers-are-named-starting-values.md)); a spoken sentence is bounded the same way, by cutting rather than refusing ([0009](0009-voice-through-a-custom-flux-transcriber.md)). The method enqueues the line as a turn, sends `game.turn_locked`, and returns. It never waits for the turn.
- **Voice protocol**, on the voice socket only: `start_call`, `end_call`, binary PCM frames, and the client's `hello`, `start_of_speech`, `end_of_speech` and `interrupt`, which the game ignores. Who may start a call is in [0009](0009-voice-through-a-custom-flux-transcriber.md).
- Nothing else. State writes from a browser are rejected ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)); ending or deleting a run are Worker routes ([0025](0025-run-identifiers-routes-and-object-naming.md)).

`sayLine` rejects with an error whose message is one code: `not_player`, `run_not_active`, `empty_line` or `line_too_long`. Only the caller receives it.

## Order within one turn

On the player's state socket, which delivers in order:

1. `game.tentative_intent`, and `game.tentative_reverted` if the player keeps talking, any number of times, with two-step feedback only.
2. `game.turn_locked`.
3. The committed state, for a counted turn only, then `game.turn_record`, sent in one synchronous step. A shrug or an abandoned turn leaves the synced state as it was and sends no state frame ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)). For a queued turn this happens after the previous turn's record, since the queue releases at that point.
4. `game.room_intro`, when the exit opened.
5. `game.narration_chunk` messages, then `game.narration_end`; or `game.canned_line`, then `game.narration_end` with `canned`. A shrug and a late or failed narration take the second form; an empty proposal has neither, since no narration call is made.
6. `game.run_ended`, whenever the outcome is recorded, possibly between narration chunks. A turn abandoned at an immediate end sends its `game.turn_record` first. The narration and release of every stored turn not yet released still follow.

The next turn's messages may interleave with this turn's narration; `turnId` tells them apart. The interim transcript runs on the voice socket alongside. A spectator receives one `game.turn_released` per stored turn, in turn order, after that turn's check.

**When a message is missing**, the browser does not wait forever:

- No `game.turn_record` within `TURN_RESOLVE_LIMIT` plus `CLIENT_GRACE` of the turn's start (its lock, or the previous record for a queued turn): the browser shows a shrug line of its own and marks the turn lost. A record that arrives later replaces it.
- Two kinds of turn that get no record end without a shrug line, and their wait is cancelled: a replaced one and a dropped one. A waiting sentence ends as replaced when a later `game.turn_locked` names its `turnId` in `replaces`. A turn without a record when `game.run_ended` arrives ends as dropped, also when the previous turn's record has already started its wait: a turn abandoned at the end sends its record before `game.run_ended`, so one still without a record was waiting in the queue, and the actor drops it without a record ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)). A turn that has its record goes on, since its narration still follows.
- No `game.narration_end` within `NARRATION_MAX` plus `CLIENT_GRACE` of the record: the browser closes the narration with what it has.
- After a rejoin both waits count from the `game.history` that carried the `pending` entry, since the entry carries no start time.
- The server is bound to send them: a turn that hangs is abandoned as a shrug at `TURN_RESOLVE_LIMIT`, and narration ends at `NARRATION_MAX` ([0017](0017-turn-resolution-order.md), [0022](0022-every-model-call-has-a-deadline-and-a-token-ceiling.md)).

## Connect and rejoin

- On every new state socket the actor sends `game.hello` and `game.history` in one synchronous step of `onConnect`, then, if the run has ended, `game.run_ended`. Every later message goes to whichever connections hold their seats at the time it is sent, so a rejoining player misses nothing and receives nothing twice: a narration chunk whose `seq` is below the pending entry's `narrationSeq` is dropped.
- A player who reloads mid-narration gets the turn as a `pending` entry at stage `narrating`, with the narration so far, and the rest arrives as chunks. A turn still resolving arrives as `resolving`, and its `game.turn_record` follows.
- A spectator who joins mid-turn sees the board at once and the turn's text when it is released.
- The browser reconnects automatically after a dropped socket, by the rule under close codes below, and rebuilds the text panes from `game.history`.

## Seats and close codes

- The player holds one seat per socket kind. A newer state socket or voice socket from the player takes that seat, and the actor closes the older one with `4409`, which also ends any call on it.
- Spectators share at most 20 seats (PRD 8.3); one more is closed with `4429`.
- While a live run is held for review, spectator sockets are closed and new ones refused with `4451`; the player keeps playing. A block holds the run ([0013](0013-content-check-after-the-turn.md)), so the blocked turn is never sent live to spectators: its `game.turn_released` is not sent and they are closed instead. Once the owner releases the run and spectators connect again, their `game.history` holds the blocked turn in its redacted form with `blocked: true`, the same form the replay publishes.
- When the run ends, for any reason but a deletion, the actor closes the player's voice socket with `4408`, which ends the call and its transcriber session ([0009](0009-voice-through-a-custom-flux-transcriber.md)), and closes a voice socket that connects later with `4408` at once; the state sockets stay open for the end screen.
- After the archive is written, the actor closes every socket with `4410`. A deletion sends `game.run_ended` with outcome `timeout` and cause `deleted` to every socket of a run that was live, then closes every socket with `4404`, the voice socket included; both codes mean what [0025](0025-run-identifiers-routes-and-object-naming.md) says. A voice socket from anyone but the player is closed with `4403` ([0024](0024-sign-in-session-and-connection-authorisation.md)).
- On any close code from 4400 to 4499 the browser stops reconnecting that socket and acts on the code. After any other close, including the `1006` it sees when the upgrade itself was refused ([0025](0025-run-identifiers-routes-and-object-naming.md)), it asks `GET /api/runs/<runId>` before it reconnects and follows the answer: `live` reconnects, `replay` loads the replay, and `404` shows nothing. If the answer is `live` but the socket still does not open (an upgrade refused with `400`, `401` or `403`, say), the browser tries again with a delay that doubles each time, at most `RECONNECT_ATTEMPTS` times ([0018](0018-rule-numbers-are-named-starting-values.md)), then stops and offers a manual retry. So a refused socket never retries forever.
- The first lookup after a drop, and the first reconnect on `live`, happen at once. Only if that fails does the delay start, at `RECONNECT_FIRST_DELAY`, a named value in the config module that starts at 1 s (an estimate). With the starting values, the `RECONNECT_ATTEMPTS` further attempts wait 1, 2, 4, 8 and 16 s, 31 s in all.
- A lookup that gets no answer, as when the browser is offline, or a `5xx`, is a failed attempt: the browser waits the same delay, counts the same attempt and asks again. The count goes back to 0 when the socket opens or the player retries by hand.

## What is not a wire message

- **The board.** It reaches player and spectators at the same moment through state sync, holds only validated data and never raw proposal text or a model-made string that was not checked ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)).
- **The interim transcript, the call status and transcription errors**: the SDK's voice protocol on the voice socket.
- **Waiting lines** shown while a turn resolves: chosen in the browser (PRD 5.7).
- **Audio**, which is never sent back or stored, and **the seed and dice state**, which stay on the server.
- **A GitHub login or avatar**, which no wire message ever carries.

## Schema version

The contract module's schema version ([0020](0020-one-schema-for-the-contract.md)) is in `game.hello` and in the synced state. A browser whose built-in version differs reloads the page once; if the version still differs, it shows that the game was updated and stops. Both sides parse every message with its Valibot schema: the server rejects a `sayLine` whose argument is not a string as `empty_line`, and the browser ignores a malformed wire message.

## Considered options

- **Turn text inside state sync.** Turned down: the whole state goes to every connection at once, so a spectator would see unchecked text.
- **Per-turn text on the voice socket.** Turned down: only the player has one, a spectator would need a second path, and the voice protocol's frame names would mix with the game's.
- **Sending the spectator's text live and retracting it on a block.** Turned down: it would already have been seen.
- **The whole history on connect.** Turned down: a 60-turn run would send a large frame on every reconnect, and the replay holds the whole run.

## Consequences

- Adding or changing a message is one change in the contract module and a schema version bump.
- A spectator's view of the text lags the board by the narration plus the check, as [0010](0010-spectators-see-the-board-live-and-text-after-the-check.md) accepts.
- A player who rejoins sees their own blocked text replaced, since the log no longer holds it ([0011](0011-event-log-in-the-actor-replays-in-r2.md)).
