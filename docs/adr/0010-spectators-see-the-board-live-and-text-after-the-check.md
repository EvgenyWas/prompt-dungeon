---
status: accepted
date: 2026-12-21
---

# Spectators see the board live and the text after the content check

A spectator connects to the same session actor as the player, on a read-only connection. The board reaches them through state sync at the same moment as the player. The turn's text (the player's sentence, the narration and the turn record) is sent to them only after the turn's content check passes. A blocked turn is never sent to them live: a block holds the run, which closes their sockets ([0013](0013-content-check-after-the-turn.md)). Once the owner releases the run and spectators connect again, their history holds the blocked turn in its redacted form, as the replay does ([0023](0023-session-wire-messages-and-rejoin-history.md)).

This lets one content check serve both the stored record and the live audience, without putting the check in front of the player's turn ([0013](0013-content-check-after-the-turn.md)).

## How

- **Read-only.** Spectator connections are marked read-only with `shouldConnectionBeReadonly`. That blocks state writes, and a callable method only when it writes state.
- **Explicit guard.** Read-only marking does not stop a spectator from starting a call or sending a typed line. The voice module handles `start_call` from any connection before app code runs, and starts keeping that connection's audio from then until `beforeCallStart` answers; audio from a connection with no call is dropped. So `beforeCallStart` refuses every connection but the player's voice socket, and `sayLine` checks its caller before anything else ([0009](0009-voice-through-a-custom-flux-transcriber.md), [0023](0023-session-wire-messages-and-rejoin-history.md); read in the `agents` 0.37.1 source).
- **Per-connection text.** Turn text goes to each connection with its own send, outside state sync, which the Agents documentation describes as supported.
- **Never sent.** The live transcript in progress is never sent to spectators.
- **Cap.** At most 20 spectators per run.
- **End of run.** When a run ends, for any reason other than a deletion, spectators and the player stay connected on their state sockets, in this order ([0011](0011-event-log-in-the-actor-replays-in-r2.md), [0023](0023-session-wire-messages-and-rejoin-history.md)):
  1. Everyone receives `game.run_ended` at once, and the board stops.
  2. Every stored turn whose content check is still running, not only the last one, reaches spectators as usual: its `game.turn_released` when its check passes. If a check blocks or times out, the run is held and spectators are closed with `4451` instead.
  3. Until the archive exists, the actor serves the end screen on the same sockets: the outcome and the statistics of `game.run_ended`, and the released history, all shown at once. A spectator who connects now gets `game.hello`, `game.history` and `game.run_ended`.
  4. Once the archive is written, the actor closes every socket with `4410`. The browser asks `GET /api/runs/<runId>`, which now answers `view` `replay`, and loads the replay from R2 into the same end screen, which then gains the scrubber and the replay link ([0025](0025-run-identifiers-routes-and-object-naming.md)). So the scrubber is on the end screen from the moment the replay is ready. A held run's replay is served only to the owner and the run's own player, so for anyone else the link shows nothing. The player's end screen shows the share link only when the replay is ready and the answer's `held` is false.
- **Takedown.** If the run was deleted, the link shows nothing; if it is held for review, it shows nothing to anyone but the run's player and, once archived, the owner. A deletion closes every socket with `4404`, after `game.run_ended` with outcome `timeout` and cause `deleted` if the run was live ([0023](0023-session-wire-messages-and-rejoin-history.md)); a hold closes spectators with `4451`.

## Considered options

- **Send everything live.** Turned down: unchecked text from a stranger's microphone would reach the public.
- **Delay the whole view until the check.** Turned down: the board is validated data and safe to show at once, and a live board is the point of watching.

## Consequences

- Synced state must hold only validated data, since spectators read it at once ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)). Names the model made up reach the board through the room manifest, which is checked before the room loads.
- Spectators see the text a few seconds behind the board.
