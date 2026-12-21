---
status: accepted
date: 2026-12-21
---

# The budget stop is our own: reserve the worst case, settle the actual cost

The budget is 10 US dollars a month with a strict stop. Cloudflare offers nothing that enforces this for Workers AI: Workers spending limits do not cover it, budget alerts only send email, and the 10,000 free Neurons a day are not a cap on the paid plan. So one dedicated Durable Object keeps an exact count of the month's and the day's usage, site-wide and per player, and decides whether a run may start.

The Worker reserves a run's worst case before the session actor exists. The actor settles the actual cost when the run ends. A reservation left open is released or settled by the budget object at its expiry.

## The budget object

The `BUDGET` Durable Object named `global` ([0025](0025-run-identifiers-routes-and-object-naming.md)), a plain Durable Object rather than an Agent. Clients never reach it. Its methods are RPC methods, and each runs its reads and writes on the object's SQLite storage with no await between them, so two calls never interleave and two runs starting together cannot both take the last of the budget.

| Method | Called by | Arguments | Returns | Repeated with the same run |
|---|---|---|---|---|
| `reserve` | The Worker, creation step 2 ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)) | `runId: string`, `playerId: number` | `{ ok: true, amountMicros: number, expiresAt: number }` or `{ ok: false, reason }` | Returns the first answer and counts nothing again |
| `release` | The Worker when initialisation fails; the object itself at expiry | `runId: string` | `{ ok: true }`, or `{ ok: false, reason: "unknown_run" }` | No change once released or settled |
| `settle` | The session actor when the run ends; the object itself at expiry | `runId: string`, `costMicros: number` | `{ ok: true }`, or `{ ok: false, reason: "unknown_run" }` | The stored cost becomes the larger of the stored and the given amount, so a repeat changes nothing |
| `status` | The Worker, for `GET /api/me` ([0025](0025-run-identifiers-routes-and-object-naming.md)) | `playerId: number` | `{ runsLeftToday: number, onStrike: boolean, nextDayStartsAt: number }` | Reads only |

`reserve` refuses with the first reason that applies, in this order; the Worker answers `409` with it ([0025](0025-run-identifiers-routes-and-object-naming.md)):

| Reason | When |
|---|---|
| `live_run` | The player has a reservation that is neither released nor settled. This is the one-live-run rule (PRD 5.4) |
| `daily_runs_used` | The player already has as many reservations dated today as PRD 8.3 allows a day, released ones included |
| `on_strike` | Today's committed amount or this month's, plus this reservation, would exceed the daily or the monthly cap |

- **Release** returns the money and frees the live-run slot. It never returns the daily run: a reserved run whose actor never initialises still counts as one of the player's runs that day (PRD 8.3, "a started run is a used run").
- **Settle** may follow a release: an actor whose initialisation finished after the Worker gave up reports what it spent, and that cost is counted.
- **Status.** `runsLeftToday` is the daily allowance less today's reservations, never below 0. `onStrike` is true when a reservation made now would be refused `on_strike`. `nextDayStartsAt` is the next 00:00 UTC, in Unix milliseconds.

**What it stores.** One table, `reservations`: `run_id` (primary key), `player_id`, `day` (`YYYY-MM-DD`) and `month` (`YYYY-MM`), `reserved_at`, `expires_at`, `amount_micros`, `state` (`reserved`, `released` or `settled`), `cost_micros` and `closed_at`. A row's committed amount is its reservation while reserved, 0 once released, and its cost once settled; the day's and the month's totals are sums over rows. Amounts are whole micro-dollars (0.000001 US dollars). When `reserve` runs, closed rows of earlier months are deleted. No other data about a player is kept.

**Days.** A run is charged to the UTC day on which it was reserved, and to that day's month, even if it settles after midnight. This holds for the daily runs and for the daily and monthly caps, as PRD 8.3 requires.

**Expiry.** `expires_at` is the reservation time plus the run length of PRD 8.3 plus `RESERVATION_MARGIN` ([0018](0018-rule-numbers-are-named-starting-values.md)). The object sets its own alarm to the earliest open expiry; nothing else shares that alarm. When it fires, for each open reservation past its expiry the object asks the run's actor for `spendReport()`, waiting at most `EXPIRY_REPORT_DEADLINE`:

- the actor throws `not_initialised`: `release`;
- the actor returns `{ costMicros }`: `settle` with it;
- any other error, or no answer in time: `settle` with the full reserved amount.

It then sets the alarm for the next open expiry. The handler catches its own errors and sets the alarm again, because a Durable Object alarm is retried only six times.

## The reservation

The amount is fixed by the run's caps and the per-call ceilings of [0022](0022-every-model-call-has-a-deadline-and-a-token-ceiling.md), never by averages. With `N` the 200 model calls of PRD 8.3, and the cost of a call at its ceilings `C = input ceiling x input price + output ceiling x output price` for that call's model:

`R = N x C_turn + M x max(0, C_manifest - C_turn) + N x C_check + 10 x P_flux`

- `C_turn` is the larger of `C_proposal` and `C_narration`. Every call that is not a manifest is a proposal attempt, an early start or a narration.
- `M = (1 + MANIFEST_RETRIES) x (ROOMS_PER_RUN - 1)` is the most manifest calls a run can make: room 1 is hand-written ([0016](0016-code-generates-layout-model-generates-content.md)). They are inside the `N`.
- Content checks are at most `N`: each follows a model call of its own, a stored turn's proposal call or a room's manifest call ([0013](0013-content-check-after-the-turn.md)), and a check run again after a restart counts toward the same `N` ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)).
- `P_flux` is the Flux price per audio minute, the higher of the listed and the opted-out price, for the 10 minutes of audio of PRD 8.3. The opted-out price is unconfirmed on 2026-12-21, so the listed price is used until stage 1 checks the bill ([0009](0009-voice-through-a-custom-flux-transcriber.md)).

Prices are list prices, held in the config module as `PRICES` ([0018](0018-rule-numbers-are-named-starting-values.md)). `R` is computed when `reserve` runs and stored with the row.

**Worked estimate** with the default model for all three generating calls ([0014](0014-models-chosen-by-bake-off.md)), Llama Guard 3 8B for the checks and the 2026-12-14 prices: `C_proposal` = 2,500 x 0.100 + 400 x 0.300 = 370 micro-dollars; `C_narration` = 248; `C_manifest` = 360, below `C_turn`, so it adds nothing; `C_check` = 1,500 x 0.484 + 64 x 0.030 = 728. `R` = 200 x 370 + 200 x 728 + 10 x 7,700 = 74,000 + 145,600 + 77,000, about 0.297 US dollars, just under `RESERVATION_GATE`. This is an estimate: the ceilings are.

## Settlement

The session actor keeps the run's cost so far in its storage, charging each call at its ceilings when it starts and replacing that with its reported cost when its usage arrives ([0011](0011-event-log-in-the-actor-replays-in-r2.md)), and settles once, when the run has ended and every stored turn's narration and content check have finished, with no turn left `pending` ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)).

- **A model call** costs `usage.prompt_tokens` x the input price plus `usage.completion_tokens` x the output price, rounded up to a whole micro-dollar. Reasoning tokens are part of the completion tokens. The narration reports its usage in the last chunk of its stream (`stream_options.include_usage`).
- **A call that reports no usage** is charged at its ceilings: an error, an attempt abandoned at its deadline, a stream closed before its usage chunk, a call in flight when the actor crashed or restarted ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)), or a model whose output carries no `usage`. Whether Cloudflare bills an abandoned call is unconfirmed on 2026-12-21, so the count errs high.
- **Audio** costs the microphone clock's seconds ([0009](0009-voice-through-a-custom-flux-transcriber.md)) divided by 60, times `P_flux`. It comes from the actor's own count whether or not Flux passes through AI Gateway.
- **Content checks** are counted like any model call.

The unused part of the reservation returns to the day and the month. A cost above the reservation, which the ceilings rule out unless a price changed during the run, is recorded as it is.

## The second layer

Every model and transcription call passes the AI Gateway option ([0027](0027-environments-bindings-and-secrets.md)). Before the first deploy the owner creates spend-cap policies for everyone on all models and providers: 1 US dollar a day and 10 US dollars a month. They must exist first, because once a gateway has any policy it refuses requests that match none with `403`, and a new or changed policy can take up to 15 minutes to apply everywhere. Caps reset at 00:00 UTC, the same days as the budget object's. A used-up cap answers `429`; either code is a call error ([0022](0022-every-model-call-has-a-deadline-and-a-token-ceiling.md)).

The policies are a backstop only: their cost is estimated, requests for models without known pricing do not count toward a budget, concurrent requests can push spend past a cap, and the gateway lets a request through when it cannot evaluate its policies (AI Gateway "Policies" page, read 2026-12-21).

**Gateway logs keep no player text.** The gateway keeps metadata of each call (model, tokens, cost, duration and status) and no prompt or response body, since those hold player sentences and narration that a later content check may block (PRD 8.2). AI Gateway's way to do this is the per-request header `cf-aig-collect-log-payload: false`, which skips both bodies and keeps the metadata entry; the gateway-level Logs setting only turns whole entries on or off, and stays on (AI Gateway "Logging" page, read 2026-12-21). Every call sends that header in the binding's `extraHeaders` option. That the binding passes it on to the gateway is unconfirmed on 2026-12-21: the binding's documented gateway options include `collectLog` but no payload switch. Stage 1 checks it ([stage-1-research.md](../stage-1-research.md), measurement 9). If a log entry still shows a body, every call sets `collectLog: false` instead and is not logged at all. Settlement never reads the gateway log, so cost still comes from the usage the actor counts.

## Decision rule

Stage 1 measures the input and output tokens of each call type on the chosen models, whether calls through the Workers AI binding appear with a cost in the gateway log, and the real cost of a run ([stage-1-research.md](../stage-1-research.md)). Each ceiling then becomes 1.5 times the 99th-percentile input and 2 times the 99th-percentile output of its call type. If `R` exceeds `RESERVATION_GATE`, the ceilings are lowered, never below the 99th percentile, and if it still exceeds it, the owner decides about the run caps (PRD 11). If binding calls show no cost in the gateway, the policies stay as a backstop and the budget object remains the only stop. Until then: the formula with the ceilings of [0018](0018-rule-numbers-are-named-starting-values.md), and the policies created before the first deploy. The thresholds are estimates.

## Considered options

- **The AI Gateway policy alone.** Turned down: it fails open and can overshoot, which is not a strict stop. Whether it counts calls made through the Workers AI binding is also unconfirmed.
- **A flat reservation of 15 US cents a run.** Turned down: the worst case for the candidate models is higher, so a run could overspend its share.
- **A reservation from average usage.** Turned down: a run above the average could spend more than it reserved, and the stop would no longer be strict.
- **Count after spending, with no reservation.** Turned down: several runs starting together could each pass the check and together exceed the cap.
- **Giving the daily run back when initialisation fails.** Turned down: PRD 8.3 counts a run from the moment it starts, and only money is at stake in a failed start.
- **The Agent scheduler for expiry.** Turned down: the budget object needs no other Agent feature, and nothing else uses its alarm.

## Consequences

- The reservation follows from the ceilings and the prices, so it changes only when a measurement or a price does. At the estimate above, a month covers at least about 33 full reservations, and more runs in practice, since settlement returns the unused part.
- At that estimate the daily cap leaves room for three open reservations at once; later runs that day start as earlier ones settle.
- A run whose initialisation fails costs the player a daily run and costs no money.
- AI Gateway also gives a metadata log of every model call, with no prompt or response text.
