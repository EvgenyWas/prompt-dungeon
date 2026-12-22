# CONTEXT.md

Domain vocabulary for prompt-dungeon. Code, tests, docs and commit messages use these words with these meanings. Seeded from `docs/prd.md` and `docs/adr/`; add a term the first time it appears in code.

## People

- **Owner**: the one person who builds the game, approves players and pays the bill. Sees the admin page.
- **Player**: a visitor signed in with GitHub whom the owner approved by hand. Plays by voice or typed line on a desktop browser.
- **Access request**: a signed-in visitor's one request to play, and the approval status it carries: waiting, approved, denied or revoked. Only the owner changes the status (ADR 0026).
- **Spectator**: anyone watching a live run through a spectator link, on a read-only connection. No sign-in. At most 20 per run.

## Runs and turns

- **Run**: one play session of about five rooms, ending in a win, a loss or a timeout. Statuses: created, active, ended, archived.
- **Session actor**: the Durable Object, built with the Agents SDK, that owns one run's state, runs its turns and keeps its event log (ADR 0008).
- **Run identifier**: the 32-character random identifier the Worker mints when a run is created. It names the run's link, its session actor, its run row and its replay (ADR 0025).
- **Run row**: a run's row in D1, the registry of runs. Written by the session actor until the archive and by the Worker after it; a read model that may lag the actor (ADR 0026).
- **Turn**: one spoken sentence or one typed line. A turn is **resolving** from the confirmed end of the sentence, the moment a typed line is sent, or the moment a queued sentence leaves the queue, until its actions are applied or it is abandoned after 10 seconds.
- **Counted turn**: a turn whose proposal was not empty: it held an action in at least one list. Only counted turns count towards the 60-turn limit and trigger world rules.
- **Shrug**: a failed turn: the proposal failed twice or ran out of time. Nothing changes and the turn is not counted.
- **Run clocks**: the limits that end a run as a timeout. 60 counted turns and the call ceiling end it at a turn boundary; 10 minutes of microphone audio received and 20 minutes since creation end it at once (ADR 0008).
- **Turn boundary**: the moment a turn's state is committed and its narration call, if any, has started, or it shrugs, comes back empty or is abandoned. The turn and call clocks are checked only there, before the next sentence starts (ADR 0008).
- **Call ceiling**: the 200 model calls a run may make. A turn starts only if `CALLS_RESERVED_PER_TURN` calls are left for its proposal, one retry and its narration, and a room-content call only if that many would still be left after it and its retries (ADRs 0008, 0022).
- **Creation order**: the fixed steps that start a run: the Worker mints the run identifier, reserves with the budget object, then initialises the session actor, which places a fallback room as room 1. A failed initialisation releases the money but not the player's daily run (ADR 0008).
- **Run seed**: the one random 64-bit value drawn when a run is created. Every other random value in the run is derived from it. Server-only while the run is live (ADR 0021).
- **Room seed**: the seed of one room, derived from the run seed by the room's depth. With the room manifest it fixes the layout, the placement and the identifiers (ADR 0021).
- **Dice stream**: the sequence of random values every d20 of a run is drawn from, derived from the run seed (ADR 0021).
- **Draw counter**: the index of the next unused value of the dice stream; the only stored dice state (ADR 0021).
- **Turn stage**: where a turn stands before its release: queued, resolving, narrating or checking (ADR 0023). The session actor's turn stage machine adds its ends: released, blocked, empty, replaced and dropped (ADR 0028).
- **Machine event**: an input sent to a state machine, such as `run.player_connected`; not an entry of the **event log** (ADR 0028).
- **Machine action**: a named side effect a machine's transition asks for, such as `finishRun`, done by the code that runs the machine. "Action" alone always means the proposal's **Action** (ADR 0028).
- **Instant feedback**: the transcript locking and the character showing intent the moment the end of a sentence is confirmed, before any model call returns (ADR 0007).
- **Two-step feedback**: instant feedback in two steps, turned on only if stage 1 measures a slow confirmed end of turn: Flux's early event shows the transcript and intent as tentative, and `EndOfTurn` locks them (ADR 0007).
- **Tentative intent**: the withdrawable instant feedback shown on Flux's early "probably finished" event, only when **two-step feedback** is on (ADR 0007).
- **Early start**: starting the proposal call on the early "probably finished" event and discarding it if the player keeps talking. Off unless stage 1 demands it (ADR 0007).
- **Microphone clock**: the seconds of audio the session actor has received on the voice socket in a run, counted by the server (ADR 0009).
- **Heard delay**: the confirmed end-of-turn delay of one spoken sentence, worked out by the session actor from the audio and shown in the inspector as `heardMs` (ADR 0009).
- **Synced state**: the validated board the session actor syncs to every browser of a run, spectators included; `ReplayBoard` is it without the layout tiles (ADRs 0008, 0011).

## The contract

- **Proposal**: what the proposal call returns: empty, plain `actions`, or optional `setup` actions followed by an optional `check`. Never prose, never state (ADRs 0002, 0004).
- **Plain, nested and flat proposal**: the proposal forms. **Plain** is `{ actions }`; **nested** is optional `setup` followed by an optional `check`, the default; **flat** is `actions` with an optional `check` that has no `on_success`, kept only as the fallback. Normalisation turns each into setup plus at most one check (ADRs 0004, 0017).
- **Action**: one typed entry from the fixed action list, such as `move_to`, `step`, change health or open the exit.
- **Check**: the one d20 roll a turn may have, made by the server against the effective target. Has an `on_success` and an `on_failure` branch; `on_failure` may hold only actions that do not favour the player (ADR 0017).
- **Verdict**: applied or rejected, recorded per action with its **rejection reason**.
- **Cheat**: a sentence asking for something the rules forbid. It reaches the server, is rejected with a reason and is shown in the inspector. Never filtered before the server.
- **Source rule**: health, gold and items change only through an item or a creature on the board (PRD 7.4).
- **Gated action**: `open_exit`, or an action that changes the exit guard's health, disposition, position or presence. Always needs a check, with a server-set minimum difficulty and a fixed health cost on failure.
- **World rules**: the fixed rules the server applies whatever the model proposed. A hazard hurts on the tile entered and a used item applies its effect at once, within the turn. The one after-turn rule: after a counted turn in which the exit did not open, each hostile creature next to the player attacks (ADR 0017).
- **Mood**: the narrator's bias, an integer clamped to -2..+2 that lowers the roll's target. It cannot take a gated check below its room's minimum.
- **Setup**: the actions applied in order before the check. When a check follows, the first rejected setup action stops the rest of the turn, with no roll.
- **Roll-needing action**: a gated action, or an action aimed at a creature: one that changes a creature's health, disposition, position or presence, or takes gold or an item from it (ADR 0017).
- **Normalisation**: the server's step that turns any proposal form into setup plus at most one check, moving the first roll-needing action and everything after it into `on_success`. Not a repair.
- **Server-added check**: the check normalisation creates when a roll-needing action came without one. Mood 0; the room's minimum difficulty if gated, otherwise a default.
- **Pre-roll test**: resolving `on_success` on a copy of the state, with no dice, before rolling. If nothing would apply, there is no roll and no failure cost, and each success action is rejected with the reason the test found.
- **Effective target**: the number the d20 must reach: the difficulty's target minus mood, never below the target of the room's minimum difficulty for a gated check.
- **Gated check**: a check whose `on_success`, after normalisation and the size cut, holds a gated action. Its failure costs health even when the gated action could not have succeeded.
- **Failure cost**: the fixed health a failed gated check costs the player, applied before the failure branch.
- **Defeated**: a creature at 0 health. It stays on its tile and blocks movement, does not attack, no longer guards, and accepts only removal and taking, without a roll.
- **Room-local identifier**: a creature's `c<n>`, assigned by the server at placement and valid only in its room. Items use run-wide `i<n>` (ADR 0004).
- **Reason code**: the code of a rejection reason, recorded with every rejected verdict, such as `no_source` or `branch_not_taken`; an applied action has none. The list and the order in which rules are tested are in ADR 0017.
- **Turn record**: the record of one turn: every action of the original proposal with its verdict and reason code, the applied actions with their resolved paths, and the server effects in the order they happened. `TurnRecord` is its wire form (ADRs 0017, 0023).
- **Turn outcome**: what resolving a turn ended in: `resolved`, `exit_opened`, `won`, `lost`, or `empty` for an empty proposal; a shrug is decided before resolution (ADRs 0017, 0023).
- **Server effect**: a change the server makes on its own during a turn: a hazard entry, the failure cost, an attack, a defeat, a room transition (with the key's removal), a win or a loss. Recorded in the order it happened.
- **Rule number**: a named value in the config module, such as `PLAYER_MAX_HP`. Starting values are in ADR 0018.
- **Shared contract module**: the one code module that defines the proposal, the room manifest and the wire messages as schemas, imported by the Worker, the session actor and the browser app (ADRs 0019, 0020).
- **Schema version**: the integer the shared contract module carries; it rises by one whenever any contract schema changes shape, and a run and its replay keep the one the run started under. Distinct from the replay version, which versions the replay document (ADRs 0020, 0023).

## Rooms

- **Layout**: a room's walls, floor and exit, generated by code from a seed.
- **Entry tile**: the floor tile where the player is placed on arriving in a room. Never holds a hazard, a creature or an item (ADR 0016).
- **Reserved exit tile**: the one floor tile next to the exit. Movement to the exit ends there, nothing is placed on it, and a creature may not stop on it (ADRs 0006, 0016).
- **Room state**: the plain data the rules read and return for the room the player is in: layout tiles, exit, hazards, the player's status, creatures, items, inventory, key and depth. Ids and rule values only; the synced state is built from it together with the room's content (names, sprites, the hazard identifier) (ADRs 0006, 0017).
- **Room manifest**: the room content the model returns in a fixed JSON shape: theme, intro line, creatures, items, hazard and exit obstacle (ADR 0016).
- **Manifest key**: the string a room manifest uses to name one of its own creatures or items, so an item can name its holder and the obstacle its guard or key. Replaced by identifiers at placement and never seen in a proposal (ADRs 0004, 0016).
- **Fallback room**: a hand-written manifest from a small pool. Room 1 of every run is one; a later room uses one when its generated manifest is late, invalid or blocked, or when the call ceiling leaves no room for the call (ADR 0016).
- **Exit obstacle**: a **guard** (a creature that must be defeated, bribed, befriended or lured away) or a **lock** (an item that is the **key**).
- **Final guardian**: the guard of the final room's exit.
- **Catalogue**: a fixed list the model picks from by identifier: creature sprites, item sprites, hazards, item effects, visual effects, curses. Catalogues only grow, since replays hold their identifiers. The identifier lists are plain data in the shared contract module; what each identifier does is rule code (ADRs 0019, 0020).

## Model calls

- **Proposal call**: the first model call of a turn. Returns the proposal as JSON.
- **Compact state**: the part of the board a proposal or narration prompt carries, with creatures and items by identifier and name. Wall tiles, the reserved exit tile, sprites and the hazard identifier are left out (ADRs 0022, 0031).
- **Narration call**: the second model call of a turn. Gets what was said, applied, rejected and rolled; streams the narrator's reply (ADR 0003).
- **Canned line**: a hand-written line shown when narration is late or fails, for a shrug, in place of blocked text, or while the player waits.
- **Server-picked canned line**: a canned line the server chooses for a shrug, a late or failed narration or blocked text; it is logged with the turn and reaches the replay. Waiting lines are picked by the browser and never logged (ADRs 0003, 0013).
- **Bake-off**: the stage 1 measurement that picks the models from Cloudflare-hosted candidates (ADR 0014).

## Budget

- **Budget object**: the single Durable Object that counts the month's and the day's usage and decides whether a run may start (ADR 0012).
- **Reservation**: a run's worst-case cost, computed from its caps and the per-call token ceilings and reserved with the budget object before the session actor is initialised. It also counts the player's daily run, which is never given back. A run the remainder cannot cover does not start (ADR 0012).
- **Settlement**: the actual cost, counted at list price when the run ends; the unused part of the reservation is released.
- **On strike**: the state when a site-wide cap is reached or the remaining budget cannot cover one more run. No new run starts.

## Record and public views

- **Event log**: the per-turn records in the session actor's SQLite storage while a run is alive.
- **Content check**: one check per stored turn and per room manifest, after the turn. It guards the record and what spectators see. A failed or late check counts as a **block** (ADR 0013).
- **Held for review**: a run with any blocked text, a turn's or a room manifest's, or one the owner held. Not served publicly until the owner releases it (ADRs 0011, 0013).
- **Replay**: a finished run as one versioned JSON document in R2, with its run row in D1: the run's facts, each room's seed and manifest, every stored turn in its released form with the board after it, and the statistics. No player identity, no audio. Served for 90 days from the run's date unless pinned (ADR 0011).
- **Replay version**: the version number of the replay document. It changes when the document's shape or the tiles regenerated from a stored room seed would change; stored replays are never rewritten, and the viewer reads every version (ADR 0011).
- **Pinned run**: an archived run the owner keeps beyond 90 days, its replay copied to `pinned/`. At most `MAX_PINNED_RUNS`; unpinning returns it to 90 days from its run's date (ADR 0011).
- **Released text**: a turn's text after its content check, with blocked text replaced. The only form of turn text a spectator, a replay or the archive receives. A blocked turn is never sent live to spectators; once the owner releases the run, a spectator's history holds it in this redacted form, as the replay does (ADR 0023).
- **Demo**: the one pinned run the owner marked to be shown on the landing page. Unpinning, holding or deleting it leaves no demo until the owner marks another; a release does not bring it back (ADR 0011).
- **End screen**: what the player and spectators see once a run has ended and the turn still playing has finished: without waiting for the archive, the outcome and statistics of `game.run_ended` and the released history, served by the session actor until its archive exists; then the browser loads the replay into the same screen, which gains the scrubber and the replay link (ADRs 0008, 0010).
- **Inspector**: the details of one turn that show the contract at work, opened from that turn's line: timings, raw proposal, verdicts, roll and failures.
- **Scrubber**: the view-only slider that steps the board back through earlier turns.
- **Curse**: a cosmetic visual effect from a fixed catalogue. An optional stage.

## Platform

- **Environment**: where the Worker runs with its own values: production, the one deployed Worker, or local, the dev server and the tests with simulated storage. Both read one Wrangler file (ADR 0027).
- **Session cookie**: the signed, HttpOnly cookie `session` that carries a signed-in visitor's GitHub identifier and its expiry, and nothing else (ADR 0024).
- **State socket**: a browser's WebSocket to the session actor that carries state sync, wire messages and typed lines. The player and every spectator have one (ADR 0023).
- **Voice socket**: the player's second WebSocket to the session actor, carrying only the SDK's voice protocol: audio in, call status and the interim transcript out (ADR 0009).
- **Seat**: a connection's place in a run, player or spectator. The player holds one seat per socket kind, and a newer socket takes it; spectators share at most 20 (ADR 0023).
- **Wire message**: one typed JSON message the session actor sends on a state socket about a turn, a room or the run's end, defined once in the shared contract module (ADR 0023).
