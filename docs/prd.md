# The Unreliable Dungeon Master: product requirements

Date: 2026-12-10. Status: approved by the owner.

This document says what the product is and how it must behave. How it is built is recorded elsewhere:

- [adr/](adr/): one short record per technical decision, with the options that were turned down.
- [stage-1-research.md](stage-1-research.md): the model bake-off plan, what is still to be measured, and the platform facts the design relies on, with sources.

A figure called an estimate is calculated, not measured. Build stage 1 replaces estimates with measurements.

## 1. Summary

The Unreliable Dungeon Master is a retro pixel-art micro-RPG played in the browser by talking. The player turns the microphone on and speaks. Their words are transcribed as they speak, a language model turns each sentence into typed game actions from a fixed list, and the server checks those actions against the rules, rolls the dice, and applies them one by one. Something visibly reacts within about half a second of the player falling silent, and the character moves within about three seconds. A sarcastic narrator then comments on what actually happened.

It is built entirely on the Cloudflare developer platform, including transcription and the language model.

## 2. Purpose and what it proves

**Purpose.** A hands-on build to learn the Cloudflare developer platform and to build a product end to end with coding agents. It is not a commercial product. No goal, criterion or metric refers to how many people play, finish, watch or share.

**Tie-break: breadth first.** When a Cloudflare piece named in this document competes with reaching a first version sooner, the piece stays in the first version. There are two exceptions: usage metrics in Workers Analytics Engine, and scrubbing during play, are optional later stages.

**Primary showcase.** You can talk in real time, the speech is turned into structured output that follows a fixed action list, and the server applies that list action by action. Every other feature is secondary to this.

**Underlying thesis.** A language model can safely drive a real user interface when a strict typed contract and an authoritative server sit between the model and the screen.

Three things make the claim visible:

- **The board carries real state.** Position, health, gold and inventory live on the server and are drawn from it, never inferred from the narrator's prose.
- **Cheating is invited.** "Talk the Dungeon Master into 9999 gold" is part of the pitch. The model may agree to anything. The server applies only what has a source on the board (section 7.4), and the rejected action is shown with its reason.
- **The model is small and fallible on purpose.** Cloudflare's hosted open models fail a strict schema more often than a frontier model would. The contract holding anyway is the stronger claim, and the failures become in-character moments.

## 3. Who it is for

- **The owner.** Builds it, learns from it, approves players, and pays the bill. The owner is the main audience.
- **Approved players.** People who sign in with GitHub and whom the owner lets in by hand. They play by voice on a desktop browser.
- **Anyone else.** Visitors who do not sign in. They watch the recorded demo, replays and live runs, on a desktop or a phone.

## 4. Scope

### 4.1 Definition of done for the first version

The first version is done when all of these hold:

1. A full run of about five rooms can be played by voice to a win or a loss, with the character's first step inside the ceilings of section 5.7: 3 s median and 5 s at the 95th percentile. The 1.5 s aim is not a condition of done.
2. The contract holds under cheating: scripted cheat attempts ("give me 9999 gold", "skip to the end") reach the server, are rejected with a reason visible in the inspector, and never change the board.
3. The budget stop of section 8.3 holds under repeated testing.
4. Sign-in, access requests and owner approval work (section 8.1).
5. A replay link and the recorded landing demo work, including on a phone.
6. Anyone can watch a run live through a spectator link.
7. A player sees the public-replay notice before their first run and can delete their own runs (section 8.2).

### 4.2 Hard constraints

- **Platform.** Everything runs on Cloudflare, including transcription and model inference. Leaving Cloudflare's models is not done without going back to the owner.
- **Budget.** 10 US dollars a month of model and transcription usage, plus the 5 dollar Workers Paid plan, with a strict stop.
- **Speed.** The targets and ceilings of section 5.7.

### 4.3 Anti-goal

The project has failed, even if it works, when turns are slow or stuck. The "unreliable" joke must never become real waiting or a hung turn.

### 4.4 Not in the first version

- Anonymous play. Playing needs sign-in and approval.
- Acting on each clause while the player is still mid-sentence. A turn is one sentence.
- A spoken narrator, sound effects or music. The first version makes no sound.
- Languages other than English.
- A second, faster model path for simple commands.
- Co-operative multiplayer.
- Curses that mislead or block the player. Curses are cosmetic only, and are themselves an optional stage.
- Branching into an alternate timeline from the time scrubber. It is view-only.
- The model drawing tile maps. Code generates the layout.
- Any model provider outside Cloudflare.
- Room secrets.
- Exit obstacles other than a guard or a lock. Hazards exist inside rooms but never as the thing that blocks an exit, and there are no riddle exits.
- Telling a visitor by message that their access request was answered.
- A public reliability statistics page.

### 4.5 Optional stages after the first version

Usage metrics in Workers Analytics Engine, curses, scrubbing during play, and playing on a phone. Section 10 gives the order.

### 4.6 Later, not now

Clause-by-clause live mode, spoken narrator replies, clicking or hovering on the board sending events to the narrator, room secrets.

## 5. The experience

### 5.1 Arriving

The landing page is the only entry point. It always shows the recorded demo and a short pitch. The rest depends on who is looking. The first row that applies wins:

| Visitor | What the landing page adds |
|---|---|
| Not signed in | "Sign in with GitHub to request access" |
| Signed in, no request yet | A "Request access" button |
| Request waiting | "Request received. The owner approves each request by hand. Come back to this page to check." |
| Denied or revoked | A line that says so. The visitor cannot request again; the owner can still approve them later from the admin page |
| Approved, with a live run | "Rejoin your run", and a control to end it |
| Approved, but a site-wide budget cap is reached or the budget left cannot cover one more run | "The Dungeon Master is on strike." No new run can start |
| Approved, today's runs used | When the next day starts. A day is a UTC day |
| Approved | "Start a run" and the runs left today |

An approved player also sees a list of their own runs, each with a delete control. On a phone, an approved player sees the same page with a line saying that playing needs a desktop browser, until the phone stage is built.

No message is sent when a request is answered. Only the GitHub identifier and login are stored about a player, so there is no channel to send one; the visitor comes back and sees the status.

### 5.2 A player's first run

- **Notice.** Before their first run a player sees a notice and has to accept it: everything they say or type in a run becomes a public replay and can be watched live; the replay is kept for 90 days, or longer while the owner keeps it pinned, and a pinned run may be shown as the landing demo; their GitHub login is never shown; audio is never stored; and they can delete any of their own runs at any time, the demo included.
- **Microphone permission.** The browser asks for the microphone when the player first presses the microphone button, not on page load. If the player refuses, or there is no microphone, the game says so, offers typed play, and explains how to allow the microphone later.
- **Supported browsers.** The first version targets the current desktop versions of Chrome, Edge, Firefox and Safari. A browser that cannot capture or stream the microphone gets typed play. Build stage 2 confirms the list.
- **What to say.** Until the first turn, three example sentences sit next to the microphone indicator, for example "walk to the door", "offer the goblin the croissant" and "demand 9999 gold". After that the room's intro line and the creatures' name tags (section 5.5) carry the hints.

### 5.3 Voice mode

Voice mode is hands-free. The player turns the microphone on once and then just talks.

1. The player's words appear in the dialogue box as they are spoken.
2. When the player pauses at the end of a sentence, the transcript locks and the character shows intent at once. The character then carries out the sentence as a sequence of visible steps: walks tile by tile, hands over the item, opens the door.
3. The narrator's reply types out underneath. It does not block the next sentence.

A **turn** is one spoken sentence, or one typed line.

Behaviour at the edges:

- **Talking during a turn.** A sentence that ends while the previous one is still resolving (section 6.2) waits in a queue of one. A newer sentence replaces the waiting one.
- **Talking during narration.** Narration is never cut by speech. It keeps typing until the next turn's board moves, and then the rest of it appears at once. The log always holds the full text.
- **Not a command.** For noise, "um", or talk aimed at someone else, the model may return an empty proposal. Nothing happens, the world rules do not run, the sentence is not stored, and the turn is not counted. The log keeps only a count and timings.
- **Microphone state.** An indicator shows listening, hearing you, thinking, or acting. There is a mute control. The microphone pauses itself after 60 seconds of silence, and one tap wakes it.
- **Typed fallback.** The text input stays, for no microphone or a noisy room. Typed lines are limited to 200 characters.

### 5.4 A run

A **run** is one play session: about five rooms, the first hand-written and the rest generated, ending in a final encounter, lasting 5 to 10 minutes.

1. An approved player starts a run and is in the first room, at full health with a small fixed starting kit.
2. They talk their way through it. Opening a room's exit puts them in the next room in the same turn.
3. Health, gold and inventory carry over from room to room. Nothing is refilled between rooms.
4. The run ends in a **win** (the final room's exit is opened, by any means the rules allow: fight, bribe, trick), a **loss** (health reaches zero), or a **timeout** (the bored narrator collapses the dungeon).
5. The end screen shows the outcome, a few statistics (turns, gold, cheat attempts rejected), the scrubber, and a shareable replay link.

**Run clocks.** A timeout happens at whichever of these comes first:

| Clock | Limit |
|---|---|
| Counted turns | 60 |
| Microphone audio received by the server | 10 minutes |
| Time since the run was created | 20 minutes |
| Language-model calls, including those of uncounted turns | 200 |

The turn and model-call clocks end the run between turns: the turn that reaches the limit is applied and narrated, and no new turn starts. The microphone clock and the 20-minute clock end it at once.

- **Counted turns.** A turn is counted when its proposal was not empty. Empty proposals and failed turns (section 6.3) are not counted. The 60th counted turn is applied and narrated, and then the run ends.
- **Model calls.** The 200 covers proposal calls with their retries and discarded early starts, narration calls, and room-content calls with their retries, for counted and uncounted turns alike. A new turn starts only if enough calls remain for its proposal, one retry and its narration; otherwise the run ends. A room's content is generated only if that many calls would still remain after it and its retry; otherwise a hand-written room is used. Content checks are not in the 200; they are bounded at one per stored turn and one per room.
- **Microphone.** The clock counts the seconds of audio the server receives while the microphone is open. The run ends the moment the limit is reached, not at the next turn.
- **Never connected.** A run nobody connects to within 2 minutes of creation ends as a timeout.

**Leaving.** Dropping out pauses nothing. The player can rejoin while the run is alive. A player can end their own run; it ends as a timeout. There is no "abandoned" status: a run the player left ends by timeout.

**One seat.** A run has one player connection; a newer one replaces the older. A player has at most one live run.

### 5.5 Entering a room

- The narrator shows a one or two sentence intro line as soon as the room loads. It hints at the room's creatures, items and the obstacle at the exit. It is written when the room is generated, so it costs no extra model call.
- Each creature on the board shows a short name and role tag, for example "Grimjaw (bored guard)", so the player sees who can be talked to without guessing from a sprite.

### 5.6 Screen, sound and devices

Desktop layout:

```
+--------------------------------------------+------------------------+
|                                            | HP [#####---]  GOLD 12 |
|                                            | [sword] [croissant] [ ]|
|                                            | [ ] [ ] [ ]            |
|                                            | Room 2 of 5     no key |
|                                            +------------------------+
|              tile grid (12 x 8)            | > bribe the goblin...  |
|          player, creatures, items          | roll  14 vs 6          |
|                                            | DM: "A croissant. For  |
|                                            |  a goblin. Bold."      |
|                                            | 4 applied, 0 no  1.3 s |
|                                            +------------------------+
|                                            | and open the do_       |
|                                            | (mic: hearing you)     |
+--------------------------------------------+------------------------+
```

The board takes the height of the window. The column beside it holds the status, the turns so far and the player's line. Each turn reads in order: the sentence, the roll and any rejection, the narration, and a line that opens the inspector for that turn.

The scrubber bar appears under this layout in replays and on the end screen.

- **Creature state is drawn.** Each creature shows its disposition (hostile, neutral or friendly) and its remaining health next to its name tag. The player never has to infer either from the narration. A defeated creature shows "defeated" in place of both. On a phone, where tags do not fit, the board shows a number and the disposition for each creature, and a list below it gives the name, role tag, disposition and health.
- **Sound.** The first version is silent: no sound effects, music or speech. Nothing from the speakers can feed back into the open microphone.
- **Devices.** The landing demo, replays and the spectator view must work on a phone. Playing on a phone is the last optional stage. The full inspector is desktop-only; on a phone it is a one-line strip that opens a simple sheet.
- **Art.** An existing public-domain (CC0) dungeon tileset and sprite set, with a custom palette, frame and pixel font on top. The model never invents art: it picks sprites by identifier from the tileset's catalogue.

### 5.7 Speed

Latency is the primary showcase.

| Moment | Requirement |
|---|---|
| Spoken words appear on screen | 0.5 s behind speech median, 1 s at the 95th percentile |
| Something visible after the player stops speaking: the transcript locks and the character shows intent, on the confirmed end of the sentence | About 0.5 s median, measured from the end of speech. If confirming the end takes longer at the median, a tentative intent shows first, on the earlier sign that the sentence has probably ended ([ADR 0007](adr/0007-one-sentence-per-turn-early-start-by-measurement.md)) |
| Character's first step after the player stops speaking | Aim 1.5 s median. Ceiling 3 s median, 5 s at the 95th percentile |
| Narration starts typing after the board reacts | 2 s median, 4 s at the 95th percentile |

- If the first step cannot be brought under the 3 s median ceiling, the work stops and goes back to the owner.
- A turn that takes more than 10 seconds to resolve is abandoned as a failed turn (sections 6.2 and 6.3).
- What is left of the wait is dressed as personality: the narrator "sighs", "consults the rulebook", or "sulks", using canned lines chosen in the browser.

The first step is estimated at about 2.5 s median before tuning, if the proposal call meets its speed bar ([ADR 0014](adr/0014-models-chosen-by-bake-off.md)). The 1.5 s aim is at risk, not disproved (section 11).

### 5.8 The narrator

- **Tone.** Sarcastic, playful, slightly chaotic. It rewards creativity and punishes absurd or rude prompts.
- **Boundaries.** It mocks the player's choices, never the person. It stays at a general-audience level. Refusing a request in character is the model's own doing, guided by its prompt; the content check does not interrupt play (section 8.4).
- **Mood.** The narrator's bias is a number from -2 to +2 added to the dice roll. It cannot make a gated check easier than the server's minimum (section 7.6).
- **Replies are text.** At most about 60 words, shown as they are produced.

### 5.9 The inspector

The details of a turn, opened and closed from that turn's line, that show the contract at work. On a desktop, once a turn's result shows, the roll and any rejection are in view without opening it. It is never cut from scope.

For each turn it shows: a timeline from the end of speech to the first move (transcript final, proposal returned, applied), whether an early start was used or discarded, the raw proposal, each action marked applied or rejected with the reason, the roll against its target, how many state fields changed, the time to the first word of narration, the model names, and every failure and retry.

### 5.10 Curses (optional stage)

A **curse** is a temporary visual effect the narrator applies to the interface when insulted or provoked.

- **Cosmetic only.** Screen shake, inventory dock flipped upside down, a jarring font, a garish palette, wobbling narrator text. A curse never changes a displayed value. The player's own line and the microphone controls are exempt.
- **Fixed catalogue.** The model picks a curse by name. It can never emit styling or markup.
- **Lifting.** A curse lifts when the player apologises. It also lifts on its own after three turns, and at most two are active at once.
- **Accessibility.** Curses respect the reduced-motion setting and never flash rapidly.

### 5.11 What the public sees

- **Recorded demo.** The owner can pin several runs, up to a small fixed number, and mark one of them to be shown as the demo. The landing page plays that run back. It costs nothing to show. A pinned run is exempt from the 90-day deletion; unpinning it returns it to 90 days from its run. If the demo run is unpinned, held or deleted, the landing page shows no demo until the owner marks another.
- **Replay link.** After a run ends, its link plays the whole run back, with the transcript in place of audio. It is open to anyone, unless the run is held for review (section 8.4) or deleted.
- **Spectator link.** A read-only link that shows a run live: board, narration and inspector. It is open to anyone, with at most 20 spectators per run. Spectators see the board move live. The player's sentence, the narration and the inspector's text reach them after the turn's content check. When the run ends, the link shows the end screen until the replay is ready, and then the replay ([ADR 0010](adr/0010-spectators-see-the-board-live-and-text-after-the-check.md)).
- **Time scrubber.** A slider that steps the board and status bar back through earlier turns. It is view-only. In the first version it works in replays and on the end screen. Scrubbing during play is an optional stage.
- **No names.** None of these views shows the player's GitHub login or avatar (section 8.2).

## 6. How a turn works

The rule behind every turn: the model proposes, the server decides.

### 6.1 The steps

1. **Speech.** The player speaks. The words are transcribed as they are spoken and shown to the player only.
2. **End of sentence.** When the end of the sentence is confirmed, the transcript locks, the character shows intent, and the turn starts resolving. Nothing is ever applied before that point. Stage 1 measures how long confirming the end takes; if its median is too slow for instant feedback, a tentative intent shows when the sentence has probably ended and is withdrawn if the player keeps talking.
3. **Proposal.** The model receives a compact view of the current state, the last few turns, and the sentence. It returns a proposal: typed actions from the fixed list, with a dice check and its success and failure outcomes where one is needed. It returns no prose.
4. **Decision.** The server walks first and rolls at most once. It applies, one at a time, the actions that come before the first one needing a dice check, then, if any action needs one, rolls the one check itself and applies the outcome the roll chose. Each action is checked against the rules and against the state the previous one left, then applied or rejected. The turn ends when the exit opens; if it does not open, hostile creatures next to the player attack (section 7.7).
5. **The board moves.** Every connected browser plays the applied actions in order.
6. **Narration.** The model is told what the player said, what was applied, what was rejected and why, and the roll. It writes the narrator's reply, which appears as it is produced.
7. **Content check.** After the narration is complete, the turn's text is checked once (section 8.4). Then the text is released to spectators and to the replay.

A typed line enters at step 3.

An action that breaks a rule is rejected and recorded with its reason. When the turn has a check, a rejected action before the roll stops the rest of the turn, with no roll; when it has none, each action stands alone ([ADR 0017](adr/0017-turn-resolution-order.md)). Within the outcome of a roll, each action stands alone and the valid ones still apply. One turn can only change so much: there is a maximum number of actions, caps on the gold the player gains, on healing and on damage to each creature, and at most one room transition ([ADR 0017](adr/0017-turn-resolution-order.md)). Nothing caps the gold the player gives away.

### 6.2 The turn clock

- A turn is **resolving** from the confirmed end of the sentence (or the moment a typed line is sent) until its actions are applied. A sentence that waited in the queue starts resolving when it leaves the queue.
- A turn that is still resolving after 10 seconds is abandoned, and a late model answer is discarded.
- The queue of one releases when the resolving turn's actions are applied or the turn is abandoned.
- Narration has its own limits. If its first word has not arrived 6 seconds after the board moved, a canned line is shown. A narration still running 15 seconds after the board moved is closed, and what has arrived is kept.

### 6.3 When something fails

- **The proposal fails or is unusable.** The model gets one retry. If that also fails, or the 10-second limit passes, the turn is a "shrug": nothing changes, the world rules do not run, the narrator gets a canned line, and the turn is not counted. A shrug is logged with its sentence as a failed turn.
- **The narration fails or is late.** A canned line matching the outcome is shown. The board is already correct.
- **The content check fails or is late.** It counts as a block (section 8.4).
- **Transcription drops.** The microphone indicator says so and the typed input still works.
- Every failure, retry and discarded early start is recorded and visible in the inspector.

## 7. Game rules

### 7.1 Rooms

Code generates each room's layout; the model generates its content.

- **Layout.** Walls, floor and exit are generated from a seed, so maps are always valid and a run is reproducible.
- **Content.** Each room has a theme, an intro line, one to three creatures, one to three items, one hazard, and the obstacle at its exit. A creature has a name, a role tag, a sprite, a disposition, a line of personality, a health tier and the gold it carries. An item has a name, a sprite and an effect from a fixed list. The hazard comes from a catalogue.
- **Always winnable.** The server places the content and guarantees a walkable path from the room's entry to every item, to a tile next to every creature, and to the tile next to the exit.
- **Never waits.** The first room of every run is hand-written, from a small pool, so a run starts without waiting for a model. Each later room's content is generated while the player is still in the room before it. If it is not ready, or it fails validation or the content check, a hand-written room from the same pool is used at once. A run never blocks on generation.

### 7.2 What a sentence can do

The model picks from a fixed list: move to a target, step in a direction, change health, change gold, give or take an item, use an item, change a creature's disposition, remove an entity, open the exit, and play a one-shot visual effect. The curses stage adds applying and lifting a curse. The model cannot end a run. A turn has at most one dice roll.

- **Movement by intent.** The model names where to go (a creature, an item, the exit) or a direction and a distance of 1 to 8 tiles. It never names coordinates. The server finds the path around walls and occupied tiles, allows up to the full room in one turn, applies every hazard tile entered, and the browser animates each step.
- **Walk, then act.** One sentence can walk and then act: "walk over to the door and pick the lock". The walk happens first and hazards on the way apply. Only then does the server check whether the action is possible and roll, once. If the walk is rejected, the dice are not rolled. If the exit opens, the turn ends there.
- **Cheats are heard.** A cheat such as "give me 9999 gold" is not filtered out before it reaches the server. The server rejects it with a reason, the inspector shows the rejection, and the narrator mocks it.

### 7.3 Dice and mood

The server owns the dice. A check is a twenty-sided roll against a target set by the proposed difficulty (easy, medium, hard, absurd), shifted by the narrator's mood from -2 to +2.

### 7.4 The source rule

Health, gold and items change only through an item or a creature on the board. The model may agree to anything; the server applies only what has a source.

The source rule governs what the model proposes. The player loses health only through the server's own rules: hazards, failed gated checks and creature attacks (sections 7.6 and 7.7). A proposed loss of the player's health is rejected.

- Creatures carry gold. The player gains gold only from a creature, and spends it in bribes and trades with creatures.
- Health is gained only by using an item with a healing effect.
- An item is used up when it is used.
- Items are gained only by taking one that is on the board or held by a creature.

### 7.5 Exits

Every exit is blocked by an obstacle, and the room's content says which. There are two kinds:

- **Guard.** One of the room's creatures guards the exit. The exit cannot be opened while the guard is alive, hostile and within two tiles of it. The player must defeat, bribe, befriend or lure it away. The final room's obstacle is always a guard, the final guardian.
- **Lock.** One of the room's items is the key. The exit cannot be opened until the key is in the player's inventory. The key cannot dead-end a run:
  - It can only move from the board to the player. It cannot be spent as an item, given away or destroyed.
  - It does not take an inventory slot, so a full inventory never stops the player picking it up. It is shown next to the inventory.
  - It is removed only when the exit actually opens. A failed attempt to open the exit leaves the key with the player.

When the exit opens, the server moves the player into the next room in that same turn. In the final room it records the win.

### 7.6 Gated actions

Two kinds of action decide a run: opening an exit, and any action that changes an exit guard's health, disposition, position or presence. For these the server sets the minimum, not the model:

- **Always a dice check.** If the model proposes one without a check, the server adds it.
- **A minimum difficulty.** The server sets it from how deep the room is in the run. The model may propose a harder check, never an easier one, and the narrator's mood cannot take the roll's target below the minimum.
- **Conditions from the board.** An exit can be opened only when the player stands next to it and its obstacle is cleared.
- **Failing costs health.** A failed gated check costs the player a fixed amount of health, so repeating "open the door" until the dice give in loses the run.
- **No history.** The server does not track how the player earned it. Whether the idea is plausible is the model's judgement; the odds are the server's.

Any action aimed at any other creature (its health, disposition, position or presence, or taking gold or an item from it) also needs a dice check, and the server adds one if it is missing. The minimum difficulty and the fixed health cost apply only to gated actions. A creature move that would cut the player off from the key or the exit is rejected.

### 7.7 The world bites back

The server itself applies a small fixed set of rules, whatever the model proposed:

- A hazard hurts whoever enters its tile, when the tile is entered.
- A used item applies its fixed effect when it is used.
- After each counted turn, a hostile creature next to the player attacks. This does not happen after an empty proposal or a failed turn, nor on the turn the exit opens.

Creatures do not move on their own. Losing is real and the server owns it. The narrator is told these results along with everything else that happened.

### 7.8 How a run ends

The server ends the run from the state: a win when the final room's exit opens, a loss when health reaches zero, a timeout when a clock in section 5.4 runs out. The model cannot propose an ending.

## 8. Access, privacy, limits and safety

### 8.1 Access

Approved players play; the public watches.

- **To play.** A visitor signs in with GitHub and requests access. The owner approves each request by hand.
- **To watch.** No sign-in. The recorded demo, replay links and spectator links are open.
- **Admin page.** A minimal page, visible only to the owner's GitHub account. It lists requests with approve, deny and revoke, and lists runs with end, hold, release, pin, unpin, show as demo and delete.
- **Revoking.** A run whose player is revoked ends at once as a timeout.

### 8.2 Privacy

- **Audio is never stored.** Only the transcript is.
- **Stored about a player.** The GitHub user identifier and login name, and nothing else.
- **Anonymous in public.** Replays, the demo and the spectator view never show the player's GitHub login or avatar. The owner sees the login on the admin page.
- **Told beforehand.** The notice of section 5.2 is shown before a player's first run.
- **Own runs can be deleted.** A player can delete any of their own runs, including one that is live, held for review, pinned, or shown as the demo. Deleting removes every copy. A live run is ended first and leaves no replay. A deleted run's replay link stops working at once.
- **90 days.** A replay stops being served 90 days after its run and its file is then removed by the storage's expiry, typically within a day, unless the owner pinned it; an unpinned run is back on the 90 days from its run. The notice says so ([ADR 0011](adr/0011-event-log-in-the-actor-replays-in-r2.md)).
- **Transcription opt-out.** Transcription is requested with the opt-out from the provider's model-improvement programme.

### 8.3 Limits and budget

The budget is 10 US dollars a month of model and transcription usage, with a strict stop. The 5 dollar Workers Paid plan is on top.

| Control | Value |
|---|---|
| Runs per approved player per day | 2 |
| Counted turns per run | 60 |
| Language-model calls per run | 200 |
| Microphone audio received per run | 10 minutes |
| Run length | 20 minutes |
| Microphone auto-pause | After 60 seconds of silence |
| Typed line length | 200 characters |
| Spectators per run | 20 |
| Site-wide usage per month | 10 US dollars |
| Site-wide usage per day | 1 US dollar, so one busy day cannot drain the month |

- **The stop is strict.** Each run reserves its worst-case cost when it starts and settles its actual cost when it ends. A run that the remaining budget cannot cover does not start, and a started run can always finish.
- **A day is a UTC day.** This holds for the runs per player and for the site-wide daily cap.
- **A started run is a used run.** A run counts against the player's two a day from the moment it starts. Ending or deleting it never gives it back.
- **On strike.** When a site-wide cap is reached, or the budget left cannot cover one more run, the Dungeon Master is "on strike" and no new run can start. The demo and replays keep working, since they use no model.
- **Cost shape (estimate).** A 60-turn voice run costs about 11 to 26 US cents depending on the model, which is roughly 40 to 90 runs a month on this budget ([stage-1-research.md](stage-1-research.md), section 3).

### 8.4 Content check

One check per turn, after the turn. It guards the record and what spectators see. It never interrupts play.

- **What is checked.** All text of every stored turn: the player's sentence, the narration, and any name the model made up. A room's generated text is checked once, before the room loads.
- **What counts.** Sexual content, sex-related crimes, child exploitation, hate and self-harm always count. Ordinary fight talk must not; stage 1 measures whether the checker's "violent crimes" category flags it, and that category is ignored if it does.
- **On a block.** The blocked turn's text is replaced by a canned line in the log, the replay and what spectators receive. The player has already seen their own text and the live narration. A blocked room is replaced by a hand-written one. A check that fails or is late counts as a block.
- **Held for review.** A run with any blocked text is not shareable and its replay is not served to the public until the owner releases it from the admin page.
- **Takedown.** From the admin page the owner can end, hold or delete any run and revoke a player. A held or deleted run shows nothing to spectators or at its replay link.

## 9. Platform

Everything runs on the Cloudflare developer platform. Each choice below has a record in [adr/](adr/).

| Cloudflare product | Role |
|---|---|
| Workers | Serves the page, handles sign-in, routes each run to its session, serves replays |
| Durable Objects, through the Agents SDK | One session per run: owns the state, runs the turns, checks, rolls and logs. One more object keeps the budget |
| Workers AI | Live transcription (Deepgram Flux), the language model, and the content check model |
| R2 | One replay file per finished run |
| D1 | Players, access requests, and the index of replays |
| AI Gateway | Request logs and a second spending cap |
| Workers Analytics Engine | Usage metrics. Optional stage |

**No model is named here.** The language models are Cloudflare-hosted open models, chosen in build stage 1 by measurement against a speed and reliability pass line ([ADR 0014](adr/0014-models-chosen-by-bake-off.md)). Their fallibility is part of the design, not a defect to hide.

## 10. Build order

There is no deadline. The game is built in stages so that something playable exists early. Stages 1 to 6 are the first version.

1. **Throwaway speed test and model bake-off.** Speak a sentence, get a transcript, get a proposal, apply it. Measure everything listed in [stage-1-research.md](stage-1-research.md) and choose the models.
2. **Voice loop on one room, with the inspector.** Speech to actions to a moving board, instant feedback, the microphone permission flow, and the typed fallback.
3. **Sign-in, approval, allowances and the budget stop.** The landing page states, the first-run notice, the admin page, and the second spending cap in AI Gateway. Needed before anyone but the owner plays.
4. **Generated rooms, the full run and its ending.** Rooms generated ahead, exit obstacles, run clocks.
5. **Event log, content check, replay archive, replay with scrubber, and the recorded demo.** Viewable on a phone. Players can delete their own runs.
6. **Spectator link.** Read-only live view with text released after the content check, viewable on a phone.

Optional stages, in this order:

7. **Usage metrics in Workers Analytics Engine.**
8. **Curses.**
9. **Scrubbing during play.**
10. **Playing on a phone.**

## 11. Risks

| Risk | What happens if it comes true |
|---|---|
| The first step is too slow. It is estimated at about 2.5 s median before tuning, if the proposal call meets its speed bar, against a 3 s ceiling and a 1.5 s aim; the 95th percentile may exceed its 5 s ceiling | Stage 1 measures it first. The proposal is simplified, then a smaller model is tried. If the ceiling still cannot be met, the work goes back to the owner |
| The voice module of the Agents SDK is in beta, and the part the design depends on is exported but undocumented | It may change between versions. The version is pinned, and stage 1 proves the path before anything is built on it |
| Five of the six candidate models are not on Cloudflare's JSON mode list, and Cloudflare does not guarantee a schema for any model | The server validates everything regardless. If no candidate passes the bake-off, the proposal is simplified |
| Costs are estimates, and the worst-case cost of a run is not yet known | The run and turn limits may have to drop to keep the strict stop inside 10 dollars |
| The second spending cap may not count the calls the game makes | The game's own budget count is the stop that matters. The second cap is a backstop only |
| The content check flags ordinary fight talk | Many runs would be held for review. Stage 1 measures it, and the category is ignored if it does |
| A small model is not funny | The narrator is the personality of the game. The bake-off includes a human read of the narration, and narration may use a larger model than the proposal |

## 12. Left to the builder

Left to the builder: content, and one implementation choice:

- The contents of the hazard, item-effect, hand-written-room and curse catalogues.
- Which CC0 tileset, and the palette, frame and font.
- The canned waiting, failure and replacement lines, and the wording of the notice and the landing page.
- Whether replays are cached, as long as a deleted or held replay stops being served at once.

Decided in the ADRs:

- The action list and its exact format: [ADR 0004](adr/0004-proposal-shape-setup-then-check.md) and [ADR 0017](adr/0017-turn-resolution-order.md). All numeric rules, from health and gold to per-call token ceilings and the starting kit: [ADR 0018](adr/0018-rule-numbers-are-named-starting-values.md).
- The layout generator and room sizes: [ADR 0016](adr/0016-code-generates-layout-model-generates-content.md), [ADR 0018](adr/0018-rule-numbers-are-named-starting-values.md) and [ADR 0021](adr/0021-seeds-and-randomness.md).
- Whether the browser withholds silence from the audio stream: no. Flux needs the silence after a sentence to confirm its end ([ADR 0009](adr/0009-voice-through-a-custom-flux-transcriber.md)).
- The replay and spectator link formats: [ADR 0025](adr/0025-run-identifiers-routes-and-object-naming.md). The sign-in session mechanics: [ADR 0024](adr/0024-sign-in-session-and-connection-authorisation.md).
- The event log, the replay document, pinning and the demo: [ADR 0011](adr/0011-event-log-in-the-actor-replays-in-r2.md).
