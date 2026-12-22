---
status: accepted
date: 2026-12-21
---

# Lifecycles are XState machines beside the code that runs them; the session actor drives them with the pure transition function

Every lifecycle with named states (the run, a turn, a socket connection, the microphone call, the board's playback and the screen) is defined once, as an XState machine beside the code that runs it: in `src/server/machines/` for the session actor and in `src/app/machines/` for the browser. One machine definition holds the events it accepts, its states, the transitions between them, its guards and the names of the machine actions it asks for, so these cannot drift apart. The browser runs the machines as live actors through `@xstate/react`. The session actor never runs a live actor: it calls XState's pure `transition` function, which is synchronous, and goes on storing exactly what it stores today. The reason for using XState on both sides is one way to define, read and test every lifecycle; how a machine is run still differs by side.

This record changes no behaviour. Every state, message, deadline, delay and close code it names is fixed by [0008](0008-one-session-actor-per-run-on-the-agents-sdk.md), [0009](0009-voice-through-a-custom-flux-transcriber.md), [0010](0010-spectators-see-the-board-live-and-text-after-the-check.md), [0011](0011-event-log-in-the-actor-replays-in-r2.md), [0017](0017-turn-resolution-order.md), [0022](0022-every-model-call-has-a-deadline-and-a-token-ceiling.md) and [0023](0023-session-wire-messages-and-rejoin-history.md), and a machine that disagrees with them is wrong. It adds two packages and a `machines/` subfolder in `src/server/` and in `src/app/`, with an import rule for each that narrows the deny-lists of [0030](0030-import-rules-are-deny-lists.md), as below. [0020](0020-one-schema-for-the-contract.md) is untouched: the contract module stays the only definition of the wire messages.

## Words

XState calls the typed input of a machine an event and a side effect of a transition an action. `CONTEXT.md` already uses both words: an **Action** is one typed entry of a proposal, and the **event log** is the run's record. So in this repo:

- A **machine event** is an input sent to a machine. A **machine action** is a named side effect a transition asks for.
- "Action" on its own keeps its `CONTEXT.md` meaning. A proposal Action is never a machine event, and no machine resolves one: the turn engine of [0017](0017-turn-resolution-order.md) stays a pure function in `src/rules/`.

## Rules

- **Package.** `xstate` 5.33.5 and `@xstate/react` 6.1.0, pinned exactly ([0019](0019-toolchain-language-and-repo-layout.md)). Both are MIT; `xstate` has no runtime dependency. XState 6 is in beta and is not used (below).
- **One file, one machine, one definition.** Each lifecycle is one file in its side's `machines/` folder that exports one machine built with `setup({ types, actions, guards, delays }).createMachine({ ... })`. That call is the single interface: the machine event union is declared in `types`, and the states and transitions in the config. Every other type (the state names, the snapshot, the machine events a caller may send) is derived from the machine's type and never written a second time.
- **Machine events come from the contract where the contract has them.** A machine that consumes wire messages takes them as its machine events unchanged: the union members are the types inferred from the contract's Valibot schemas, `game.` prefix included, with no mapping layer. A machine event that is not a wire message is declared in the machine's own file, named `<machine>.<what>` in lowercase, and never starts with `game.`. The types are imported with `import type`, so a machine file loads no schema. The contract is the only place the two sides share event types: neither side imports the other's machines, and a machine's own events stay on its side.
- **State names come from the contract where the contract has them.** A state the contract already names (`runStatus`, the `stage` of a `pending` history entry) carries that exact value as its state name, and a unit test asserts that every value of the contract's picklist is a state name of the machine. A machine may have more states than the picklist, such as `archived`; those are not added to the contract.
- **Parse before send.** XState 5 validates nothing at runtime. A wire message is parsed with its Valibot schema first, as [0023](0023-session-wire-messages-and-rejoin-history.md) already requires, and a malformed one is ignored before it reaches a machine.
- **A machine holds no game state and decides nothing about the game.** The board stays in the synced state, and room state, dice, validation and verdicts stay in `src/rules/`. A machine says which state a lifecycle is in and which machine actions follow. Its context holds only what its transitions need, such as a `turnId`, a retry count or the applied actions being played.
- **Machine files are pure.** A machine file imports no React, no `agents` module and no platform module, on either side. A machine action that does IO is declared by name in the machine file and implemented where the machine is run: with `machine.provide` in the browser, and by the session actor from the list `transition` returns.
- **What is not a machine.** The turn engine, which runs from start to end in one synchronous call and never waits for an event; the board, which is synced data the server owns; the drawing of a step and its easing, which stay in the rendering code; the scrubber position, the inspector drawer and form inputs, which are plain React state; the budget object, which this record does not evaluate.
- **No hosted tooling.** `@statelyai/inspect` sends machine definitions and runtime events, turn text included, to stately.ai, and the Stately CLI's `push` uploads machine definitions to Stately Studio. Neither is added ([0001](0001-everything-runs-on-cloudflare.md), PRD 8.2). XState's own `inspect` callback is local and may be used in development.

## Layout

| Folder | Machines |
|---|---|
| `src/server/machines/` | Run, turn stage |
| `src/app/machines/` | Turn view, connection, microphone, playback, screen |

No machine runs on both sides, so no shared folder, alias or TypeScript config entry is added: `#server/*` and `#app/*` already reach these files, and the deny-lists of [0030](0030-import-rules-are-deny-lists.md) already keep each side out of the other. Each `machines/` folder gets its own Biome override, with a probe for each rule in `test/boundaries.test.ts`:

| Folder | Denied, besides what its parent folder is denied |
|---|---|
| `src/server/machines/` | `#server/**`, `#rules/**`, the Worker-only packages, and every name of `xstate` except `setup` and the type helpers |
| `src/app/machines/` | `#app/**`, `#rules/**` and the browser-only packages |

- **Types are named too.** Biome 2.6.11 matches a type import by its name as it does a value import (probed on 2026-12-22), so both `xstate` patterns list the type helpers they let through.
- **An override repeats its parent's patterns.** In Biome a later override replaces the options of `noRestrictedImports` and does not add to them (probed on 2026-12-22 with Biome 2.6.11), so each `machines/` override carries the patterns of its parent folder as well, the random-helper ban of [0029](0029-es-toolkit-for-general-utilities.md) included. A machine file reaches another file of its folder with `./`.
- **`xstate` runs anywhere,** so it joins neither package list of [0030](0030-import-rules-are-deny-lists.md).
- **`@xstate/react` is browser-only.** It joins that list.
- **No live actor in `src/server/`.** Outside `machines/`, a pattern refuses every name of `xstate` except `transition`, `initialTransition` and the type helpers the session actor needs, and refuses a namespace import, in the way [0029](0029-es-toolkit-for-general-utilities.md) refuses the random helpers. With the rule for `src/server/machines/` above, no file in `src/server/` can import `createActor`.

Machine tests sit next to their machine as `*.test.ts`. Those of `src/server/machines/` run in the Node lane, and those of `src/app/machines/` in the app's test project, like every test in `src/app/`.

## The machines

The machine file is the transition table; this record lists only what each machine must cover and where that is fixed.

| Machine | Runs as | One per | States it covers | Machine events |
|---|---|---|---|---|
| Run | Pure, in the session actor | Run | `created`, `active`, `ended`, `archived`: the lifecycle table of [0008](0008-one-session-actor-per-run-on-the-agents-sdk.md) | The actor's own: the player's first connect, the recorded outcome with its cause (`deleted` included), the archive written |
| Turn stage | Pure, in the session actor | Turn | `queued`, `resolving`, `narrating`, `checking`, and its ends: released, blocked, empty, or replaced or dropped in the queue ([0011](0011-event-log-in-the-actor-replays-in-r2.md), [0023](0023-session-wire-messages-and-rejoin-history.md)) | The actor's own: left the queue, committed or abandoned, narration ended, check finished |
| Turn view | Live, in the browser, for the player | `turnId` | The same stages as far as the player's messages show them, plus the state in which the browser shows its own shrug line ([0023](0023-session-wire-messages-and-rejoin-history.md), "When a message is missing") | `game.turn_locked`, `game.turn_record`, `game.narration_chunk`, `game.canned_line`, `game.narration_end`, a `pending` history entry, the previous turn's record, which starts a queued turn, a later `game.turn_locked` whose `replaces` names this turn, and `game.run_ended` |
| Connection | Live, in the browser | Socket kind | Connecting, open, asking the Worker, waiting to retry, stopped ([0023](0023-session-wire-messages-and-rejoin-history.md), "Seats and close codes") | The socket opened or closed with its code, the answer of `GET /api/runs/<runId>` or its failure, a manual retry |
| Microphone | Live, in the browser | Player | Paused, listening, hearing, dropped, closed ([0009](0009-voice-through-a-custom-flux-transcriber.md)) | The voice client's call status and interim transcript, an audio frame above `SILENCE_THRESHOLD`, mute, the tap that starts a call |
| Playback | Live, in the browser | Board | Idle, playing ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md), "The browser animates from actions") | The browser's own: a new turn to play with its applied actions, the scrubber moved, the first synced state after a reconnect |
| Screen | Live, in the browser | Page | Loading, playing, playing out the last turn, end screen, replay, refused, not found, outdated ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md), [0010](0010-spectators-see-the-board-live-and-text-after-the-check.md), [0023](0023-session-wire-messages-and-rejoin-history.md), "Schema version") | `game.hello`, `game.run_ended`, the playback machine back in idle, the connection machine's result with its close code, the replay loaded |

- **A deleted or wiped run has no machine.** A deletion ends a live run with cause `deleted` and then removes all storage, and a wipe does the same for an ended actor with no run row ([0011](0011-event-log-in-the-actor-replays-in-r2.md)). The actor is then uninitialised, as before `init`, and holds no state name.
- **Retries inside `ended` are not machine events of the run.** The archive and settle retries of [0011](0011-event-log-in-the-actor-replays-in-r2.md) run while the run stays `ended`, and only "the archive written" moves it on.
- **A spectator's turn needs no machine.** It arrives whole, in `game.turn_released`.
- **The two sides do not share a turn machine.** The session actor sends the messages the browser receives, and each side has machine events the other never sees: the server's deadlines and the end of the content check on one side, the browser's grace timeouts on the other. They share the stage names, through the contract.

## In the browser

- **Live actors.** A component creates or reads an actor with `useActorRef` and reads it with `useSelector`.
- **Delays are named.** The two timeouts of [0023](0023-session-wire-messages-and-rejoin-history.md) (`TURN_RESOLVE_LIMIT` plus `CLIENT_GRACE`, `NARRATION_MAX` plus `CLIENT_GRACE`), the reconnect delay, the playback step of [0008](0008-one-session-actor-per-run-on-the-agents-sdk.md) and the auto-pause after `MIC_AUTO_PAUSE_SILENCE` ([0009](0009-voice-through-a-custom-flux-transcriber.md), [0018](0018-rule-numbers-are-named-starting-values.md)) are entries of `delays` that read the config module, used with `after`. Leaving a state cancels its delay, and an audio frame above `SILENCE_THRESHOLD` starts the auto-pause delay again.
- **A rejoin is a machine event, not a snapshot.** A live actor started from a stored snapshot does not start the delay of its state (measured, below). So no turn view is started from a snapshot: a `pending` history entry is sent to a new turn view machine as a machine event, and the machine walks to that stage by a transition. Entering that state starts its delay, so the wait counts from the rejoin, as [0023](0023-session-wire-messages-and-rejoin-history.md) says.
- **A new history replaces every turn view.** Each `game.history` discards the turn view machines and builds new ones from its entries, as the browser rebuilds its panes ([0023](0023-session-wire-messages-and-rejoin-history.md)). A `turnId` used again after a restart ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)) therefore never reaches an old machine.
- **A turn without a record has two silent ends.** Replaced and dropped ([0023](0023-session-wire-messages-and-rejoin-history.md), "When a message is missing") are final states of the turn view machine. Entering one leaves the waiting state, which cancels its delay.
- **The connection machine owns the one retry loop.** It holds the attempt count in its context and runs the lookup, delay and retry rules of [0023](0023-session-wire-messages-and-rejoin-history.md), "Seats and close codes". The SDK's transports reconnect on their own and do not ask the Worker first, so each transport is stopped from retrying (`agents` 0.37.1, read 2026-12-21). On the state socket, `useAgent` is given a `shouldReconnectOnClose` that returns `false`; how the hook is then told to open again, its `enabled` option being one way, is settled with the connection machine. On the voice socket, the default transport takes no reconnect option, so the app calls `VoiceClient`'s `disconnect()` on every close, as [0009](0009-voice-through-a-custom-flux-transcriber.md) already does for codes 4400 to 4499, and `connect()` when the machine says so.
- **Playback walks the steps and holds no board.** Its context is the applied actions of one turn and the index of the current step, and the step length of [0008](0008-one-session-actor-per-run-on-the-agents-sdk.md), a named delay, moves it to the next step. The synced state is not a wire message, so the code that receives it compares `lastTurn` and sends the playback machine a machine event of its own. A new turn while playing re-enters `playing` with the new actions, which cancels the old step's delay; the scrubber and a reconnect return it to idle; the rendering code picks the board to draw by the rules of [0008](0008-one-session-actor-per-run-on-the-agents-sdk.md).
- **The indicator is a selector.** One pure function reads the microphone machine (paused, listening, hearing you), the turn view machines (thinking, while any of them is `queued` or `resolving`) and the playback machine (acting, while it is `playing`), and returns one label in the order of [0009](0009-voice-through-a-custom-flux-transcriber.md). `narrating` and `checking` are not thinking: the player gets no message when the content check finishes, so a view in `checking` would hold the label for good.

## In the session actor

- **Pure transitions only.** The actor calls `transition(machine, snapshot, event)`, which returns the next snapshot and the list of machine actions, and starts nothing. It is synchronous, so it may run inside steps 2 to 15 of [0017](0017-turn-resolution-order.md) and inside the synchronous steps of `onConnect` ([0023](0023-session-wire-messages-and-rejoin-history.md)) without breaking either rule.
- **No context, no stored snapshot.** A server machine has no context, so its whole state is its state name. The run machine's state name is the run status the actor already stores ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md), [0011](0011-event-log-in-the-actor-replays-in-r2.md)), with `archived` its marker. A turn's stage is not stored: after a restart it is derived from the rows by the restart rules of [0008](0008-one-session-actor-per-run-on-the-agents-sdk.md). The actor rebuilds a snapshot from the name with `machine.resolveState`. No table, column or stored format is added.
- **No delays, no invocations.** A server machine declares no `after`, no `invoke` and no spawned actor, and a unit test asserts it. A timer that fires is a machine event the actor sends: when an Agent schedule fires, or when an in-memory deadline of [0022](0022-every-model-call-has-a-deadline-and-a-token-ceiling.md) passes. The scheduler of [0008](0008-one-session-actor-per-run-on-the-agents-sdk.md) stays the only timer that survives eviction.
- **A machine event the state does not accept changes nothing.** `transition` then returns the same snapshot and no machine action. The actor reads that as a refusal and takes the reason from the current state name: `end` answers `not_live` on an ended run and `archived` once only the marker is left, and a run clock or never-connected callback that fires after the run has ended does nothing ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)).
- **Machine actions run in list order and are never awaited inside a turn.** The actor executes each returned machine action by its name, in order. A machine action that needs IO starts that work and returns, so steps 2 to 15 of [0017](0017-turn-resolution-order.md) still run with no await.
- **The ending is one machine action.** Entering `ended` asks for a single `finishRun`, which runs the steps of [0011](0011-event-log-in-the-actor-replays-in-r2.md) in their order, awaits each one and stops at a failed one. Settlement and archive are never separate machine actions: each would start and return, and storage deleted before the settlement loses the run's cost. The retry schedule and a restart call the same function directly, without a machine event, and once the archive is written it sends "the archive written". An end with cause `deleted` does not ask for `finishRun`; `deleteRun()` runs its own steps ([0011](0011-event-log-in-the-actor-replays-in-r2.md)).
- **Invariants.** The machines add no model call, no state write path and no stored data, so the invariants of `AGENTS.md` hold as before: the server still decides, and a browser's machine only mirrors what the server sent.

## Measured

A throwaway probe on 2026-12-21, with `xstate` 5.33.5, `@xstate/react` 6.1.0, `vite` 8.4.4, `vitest` 5.1.2 and `typescript` 7.1.2; nothing from it is committed. The details are in [stage-1-research.md](../stage-1-research.md).

- **Bundle.** `xstate` adds 12,059 bytes gzipped to the client bundle and `@xstate/react` 1,636 more: 13,695 bytes on a baseline of 67,378. Importing only the pure functions saves nothing.
- **Pure transitions.** `transition` ran in Node and inside `workerd`, started no timer, and returned a named machine action with its parameters. A snapshot rebuilt from a state name with `machine.resolveState` took the next transition correctly.
- **Delays.** From `transition`, a delay comes back as a built-in machine action that carries the delay and an internal event outside the declared union. A live actor restored from a persisted snapshot, taken with a 12-second delay pending, was still in the same state after 60 simulated seconds.
- **Types.** The compiler refused an unknown machine event type in a transition table, an unknown machine action name, and a sent event with an unknown type or a missing field. It accepted a transition to a state that does not exist; `createMachine` threw for it when the module loaded.

The Worker's bundle size and start-up time with `xstate` were not measured.

## Considered options

- **Hand-written reducers on discriminated unions, with `useReducer` in the browser.** The runner-up: no dependency and no bytes. A reducer that switches on the state and then on the event type also ties events, states and transitions together. Turned down: every timer would be started and cancelled by hand for each state, in five browser lifecycles, and nothing would be tested until we tested it.
- **XState in the browser and a plain transition table on the server.** On the server a table in plain TypeScript would do, since a server machine uses no delay, no context and no live actor, and the compiler would check its targets. Turned down: the owner chose on 2026-12-22 to define, read and test every lifecycle in one way, and accepts the added Worker size for that.
- **`@xstate/store` 4.3.0.** Typed events over a context, at about 3 kB gzipped (a third-party figure, an estimate). Turned down: it has no finite states and no delays, and its own README points to XState for those.
- **XState 6.** Its `schemas` option takes any Standard Schema library, so a machine event's payload could be the contract's Valibot schema itself; it checks transition targets at compile time and keeps timers across a restore. Turned down for now: it is a beta (6.0.0-beta.14 on 2026-12-21), its authors say breaking changes may still come, and the shipped build is about 50 kB gzipped against about 15 kB for 5.33.5 (the published files, not this project's build). Revisit when 6 is stable. Moving rewrites `types` as `schemas` and the machine action helpers as inline functions; the server stores no snapshot, so no stored data moves.
- **A live actor in the session actor, with its persisted snapshot in SQL.** Turned down: a restored actor loses its pending delays, its timers would need a custom clock on the Agent scheduler, which owns the object's one alarm, and the snapshot would be a second copy of state whose format follows the library and the machine definition.
- **One turn machine for both sides.** Turned down: see "The machines".
- **One shared folder, `src/machines/`, for all seven.** Turned down: no machine is used by both sides, so the folder would add an alias, two TypeScript config entries and a row in every deny-list for nothing shared. One way to write and test a machine does not need one place to keep them. A machine that both sides come to need moves to a shared folder then.
- **Machines in `src/contract/`.** Turned down: [0030](0030-import-rules-are-deny-lists.md) no longer forbids the import, but the contract holds schemas and the types inferred from them ([0019](0019-toolchain-language-and-repo-layout.md), [0020](0020-one-schema-for-the-contract.md)). A machine is behaviour with timers, and belongs beside the contract, not in it.
- **A five-label indicator machine.** Turned down: thinking and acting are facts the turn view machines and the playback machine already hold, so the machine would keep a second copy of them in step. A selector reads them where they are.
- **The turn engine as a machine.** Turned down: it is a pure function with a fixed order and its worked examples as tests ([0017](0017-turn-resolution-order.md)), and a statechart would add nothing to it.
- **`actor-kit`, which runs XState actors in Durable Objects and syncs them to browsers.** Turned down: it is before 1.0, needs Zod, and repeats the state sync the Agents SDK already gives ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)).

## Consequences

- Adding a state or a machine event to a lifecycle is one change in one file. The compiler refuses a name that is not declared, so a rename or a removal shows every place it touches. It does not report a machine event that no state handles or a state that nothing reaches (probed on 2026-12-22 with `xstate` 5.33.5 and `typescript` 7.1.2), so the machine's tests cover those.
- Every row of the lifecycle table of [0008](0008-one-session-actor-per-run-on-the-agents-sdk.md), every case of "When a message is missing" in [0023](0023-session-wire-messages-and-rejoin-history.md), a turn dropped or replaced in the queue, a failed run lookup, and each playback rule of [0008](0008-one-session-actor-per-run-on-the-agents-sdk.md) become a unit test: pure `transition` for transitions, and a live actor on XState's simulated clock for delays.
- The client bundle grows by about a fifth of today's size.
- A wrong transition target is caught when the machine's module loads, not by the compiler, so every machine file needs at least one test that imports it.
- XState's maintainers reserve the right to change some behaviour in a minor release. The version is pinned, and an upgrade is its own commit with the machine tests ([0019](0019-toolchain-language-and-repo-layout.md)).
- "Machine event" and "machine action" go into `CONTEXT.md` with the first machine that lands in code.
- The recovery rules of [0008](0008-one-session-actor-per-run-on-the-agents-sdk.md) stay as written: the machines hold nothing that a restart could lose.

## Acceptance

This record was accepted with the first machines, run and turn stage, which added `xstate` and `src/server/machines/` with its lint rules and probes. `@xstate/react` comes with the first browser machine. Two things are still unproven:

- **Wire messages as machine events.** The wire message schemas are not in the code yet, so no machine has been compiled against the real ones. A throwaway probe on 2026-12-22 compiled a machine against two sample messages inferred from Valibot schemas: a parsed message was sent unchanged, and `tsc` refused a missing field and an unknown type.
- **The Worker's side of the cost.** Bundle size and start-up time of the Worker with `xstate` are measured when the session actor is first built with a machine.
