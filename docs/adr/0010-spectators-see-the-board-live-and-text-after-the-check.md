---
status: accepted
date: 2026-12-10
---

# Spectators see the board live and the text after the content check

A spectator connects to the same session actor as the player, on a read-only connection. The board reaches them through state sync at the same moment as the player. The turn's text (the player's sentence, the narration and the turn record) is sent to them only after the turn's content check, with blocked text already replaced.

This lets one content check serve both the stored record and the live audience, without putting the check in front of the player's turn ([0013](0013-content-check-after-the-turn.md)).

## How

- **Read-only.** Spectator connections are marked read-only with `shouldConnectionBeReadonly`. That blocks only state writes and callable methods.
- **Explicit guard.** The SDK appears to buffer audio from any connection before any check, so the actor also ignores audio and turn messages from every connection that is not the player's, in addition to `beforeCallStart`. This was read from the SDK source and is to be confirmed when building.
- **Never sent.** The live transcript in progress is never sent to spectators.
- **Cap.** At most 20 spectators per run.
- **End of run.** When a run ends, for any reason, its spectator connections are closed and the spectator link shows the replay.
- **Takedown.** If the run was deleted or is held for review, the link shows nothing.

## Considered options

- **Send everything live.** Turned down: unchecked text from a stranger's microphone would reach the public.
- **Delay the whole view until the check.** Turned down: the board is validated data and safe to show at once, and a live board is the point of watching.

## Consequences

- Synced state must hold only validated data, since spectators read it at once ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)). Names the model made up reach the board through the room manifest, which is checked before the room loads.
- Spectators see the text a few seconds behind the board.
