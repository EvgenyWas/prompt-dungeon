---
status: accepted
date: 2026-12-21
---

# Rule numbers are named starting values in one config module

Every number the game rules, the calls and the clocks depend on lives in one config module, with a name and a starting value. Rules and code refer to a number by its name, never by its value. Tuning a value is a config change with a test.

From the first implementation commit, the config module is the only home of the values. The tables below record the starting values and are not updated afterwards. Values fixed by the PRD are listed for completeness; only a PRD amendment changes them. A value marked "estimate" has not been measured.

## Game rules

| Name | Starting value | Reason |
|---|---|---|
| `ROOMS_PER_RUN` | 5 | PRD 5.4 "about five rooms"; makes depth and the final room well-defined |
| `GRID_WIDTH` x `GRID_HEIGHT` | 12 x 8 | PRD 5.6 layout |
| `PLAYER_MAX_HP` (= starting health) | 16 | Balance tests |
| `FAILED_GATED_CHECK_COST` | 2 | Balance tests; PRD 7.6 |
| `MIN_DIFFICULTY_BY_ROOM` rooms 1-5 | easy, easy, medium, medium, medium | Balance tests |
| `HEALTH_TIER_HP` weak / normal / tough | 2 / 4 / 7 | One, two or three turns at the damage cap |
| `FINAL_GUARDIAN_TIER` | tough | Matters only for a fight: defeating the last guard takes three successful turns at the damage cap, while befriending or removing it takes one gated success |
| `MAX_DAMAGE_PER_CREATURE_PER_TURN` | 3 | A tough creature needs three successful turns |
| `CREATURE_ATTACK_DAMAGE` | 1 | Hurts without ending the run fast |
| `HAZARD_DAMAGE` | 1 | A nuisance, never an exit obstacle (PRD 4.4) |
| `HAZARD_TILES` | 1, estimate | One hazard tile per room |
| `TARGET` easy / medium / hard / absurd (d20 >= target) | 6 / 11 / 15 / 19 | About 75 / 50 / 30 / 10 % before mood |
| `DEFAULT_ADDED_DIFFICULTY` | medium | A server-added check on a non-gated creature action |
| `MOOD_MIN` / `MOOD_MAX` | -2 / +2 | Fixed by PRD 5.8 |
| `MAX_ACTIONS_PER_TURN` (per executed path) | 8 | Walk, three acts and a branch |
| `CREATURE_GOLD_MIN` / `CREATURE_GOLD_MAX` | 0 / 20 | A manifest outside the range fails validation |
| `MAX_GOLD_GAIN_PER_TURN` | 20 (= `CREATURE_GOLD_MAX`) | An honest "take his whole purse" is never `over_cap` |
| `MAX_HEAL_PER_TURN` | 6 | Two `heal` items per turn, counted on the nominal `HEAL_EFFECT` |
| `HEAL_EFFECT` / `HARM_EFFECT` | +3 / 3 | One item is worth about one hit |
| `STEP_TILES_MIN` / `STEP_TILES_MAX` | 1 / 8 | Fixed by PRD 7.2 |
| `GUARD_RADIUS` (Manhattan) | 2 | Fixed by PRD 7.5. Measured from the exit tile, the wall tile itself, both where the guard is placed ([0016](0016-code-generates-layout-model-generates-content.md)) and when it stops blocking ([0017](0017-turn-resolution-order.md)) |
| `INVENTORY_SLOTS` (key exempt) | 6 | PRD 5.6 layout |
| `STARTING_GOLD` | 5 | One small bribe |
| `STARTING_KIT` | two items of kind `heal` | Part of the balance arithmetic; names and sprites are content |
| `CREATURES_PER_ROOM`, `ITEMS_PER_ROOM` | 1-3 | Fixed by PRD 7.1 |
| `NAME_MAX_CHARS` | 24, estimate | Fits a name tag on a 12-tile board |
| `INTRO_MAX_CHARS` | 240, estimate | One or two sentences (PRD 5.5) |
| `PERSONALITY_MAX_CHARS` | 120, estimate | One line of personality, bounded because it goes into every proposal prompt |
| `MIN_ENTRY_EXIT_DISTANCE` (Manhattan) | 6, estimate | A path worth walking |

## Calls and clocks

The ADR that uses each value is in brackets.

| Name | Starting value | Reason |
|---|---|---|
| `TURN_RESOLVE_LIMIT` | 10 s | Fixed by PRD 6.2 |
| `PROPOSAL_ATTEMPT_DEADLINE` [0022] | 4.5 s, estimate | Two attempts fit in 10 s |
| `RETRY_MIN_REMAINING` [0022] | 3.0 s, estimate | A retry that cannot finish is not started |
| `NARRATION_FIRST_WORD` / `NARRATION_MAX` | 6 s / 15 s | Fixed by PRD 6.2 |
| `CONTENT_CHECK_DEADLINE` [0013] | 10 s | ADR 0013 |
| `MANIFEST_ATTEMPT_DEADLINE` [0022] | 15 s, estimate; the effective deadline is the player crossing | Stops a hung call from holding a slot |
| `MANIFEST_RETRIES` [0016] | 1 | ADR 0016 |
| `RECENT_TURNS_IN_PROMPT` [0022] | 3, estimate | Bounds input tokens |
| Token ceilings in / out [0022]: `PROPOSAL_TOKENS_IN` / `PROPOSAL_TOKENS_OUT`; `NARRATION_TOKENS_IN` / `NARRATION_TOKENS_OUT`; `MANIFEST_TOKENS_IN` / `MANIFEST_TOKENS_OUT`; `CHECK_TOKENS_IN` / `CHECK_TOKENS_OUT` | 2,500 / 400; 2,000 / 160; 1,500 / 700; 1,500 / 64, all estimates | Narration at most about 60 words (PRD 5.8); replaced by the measured rule of ADR 0012 |
| `RETRY_FEEDBACK_MAX_CHARS` [0022] | 1,500, estimate | Estimate: system message about 2,500 + compact state up to about 1,800 + sentence 200 + 1,500 = about 6,000 of the 7,500 characters `PROPOSAL_TOKENS_IN` x `PROMPT_CHARS_PER_TOKEN` allows; recent turns use the rest and are dropped first |
| `FAILURE_DETAIL_MAX_CHARS` [0023] | 300, estimate | Enough for a few validation issues; `detail` goes into the content check, the stored record and the replay |
| `CALLS_RESERVED_PER_TURN` [0008] | 3 | Proposal, one retry, narration |
| `EARLY_START_CALLS_LEFT` [0007] | 4 | The early call plus the three reserved |
| `RESERVATION_MARGIN` [0012] | 10 min | Expiry after run length plus this |
| `MAX_PINNED_RUNS` [0011] | 10 | Several pinned, one shown |
| `MIC_CLOCK_WRITE_INTERVAL` [0011] | 5 s of audio, estimate | Bounds the audio a crash can leave unwritten without a storage write per audio frame; a restart adds this much to the clock, so it never counts low ([0008]) |
| `ARCHIVE_RETRY_DELAY` [0011] | 60 s, estimate | A failed archive step is retried soon, without busy-looping on an outage |
| `INSTANT_FEEDBACK_SWITCH` [0007] | 0.5 s median end-of-turn delay, estimate | Two-step feedback above it |
| `TWO_STEP_FEEDBACK` [0007] | off | Turned on only by the stage 1 measurement against `INSTANT_FEEDBACK_SWITCH` |
| `EARLY_START_CEILING` [0007] | 3.0 s first-step median, estimate | PRD 5.7 ceiling |
| `EARLY_START` [0007] | off | Turned on only by the stage 1 decision rule of ADR 0007 |
| `HISTORY_TURNS_ON_CONNECT` [0023] | 20, estimate | A third of a full run; the replay holds the rest |
| `CLIENT_GRACE` [0023] | 2 s, estimate | Covers the trip to the browser before it gives up on a message |
| `RECONNECT_ATTEMPTS` [0023] | 5, estimate | Retries with a doubling delay when the run is live but its socket will not open; then the browser offers a manual retry |
| `FLUX_EAGER_EOT_THRESHOLD` / `FLUX_EOT_THRESHOLD` [0009], sent as Flux's `eager_eot_threshold` / `eot_threshold` | 0.5 / 0.7 | ADR 0009 starting values |
| Call 1 speed bar `CALL_1_SPEED_BAR_MEDIAN` / `CALL_1_SPEED_BAR_P95`; call 2 first token `CALL_2_FIRST_TOKEN_BAR` [0014] | 2.0 s / 4.0 s; 1.5 s median, estimates | Keeps the first step under 3 s |
| `CHECK_IGNORES_S1` [0013] | false | S1 counts until stage 1 measures its false flags on fight talk; set to true by that measurement |
| `RESERVATION_GATE` [0012] | 0.30 US dollars a run, estimate | At least about 33 runs a month |
| `EXPIRY_REPORT_DEADLINE` [0012] | 10 s, estimate | An actor that does not answer by then is settled in full |
| `PRICES` [0012] | The list prices of the models in use, per million tokens in / out, and the Flux price per audio minute, as in the research note | Copied from the Workers AI pricing page; a price change is a config change |
| `PROMPT_CHARS_PER_TOKEN` [0022] | 3, estimate | English text and JSON average more characters per token than this, so a prompt within it stays under its input ceiling |
| Run caps [PRD 8.3]: `MAX_COUNTED_TURNS`; `CALL_CEILING`; `MIC_CLOCK_LIMIT`; `RUN_CLOCK_LIMIT`; `RUNS_PER_PLAYER_PER_DAY`; `MAX_SPECTATORS`; `MIC_AUTO_PAUSE_SILENCE`; `DAILY_CAP` / `MONTHLY_CAP` | 60 turns; 200 calls; 10 min of audio; 20 min; 2; 20; 60 s; 1 / 10 US dollars | Fixed by PRD 8.3 |
| `LINE_MAX_CHARS` [0009, 0023] | 200 Unicode code points | Fixed by PRD 8.3, the typed line length; a spoken sentence is cut to it |
| `SILENCE_THRESHOLD` [0009] | 0.04, the root mean square of a frame's samples scaled to -1..1 | The default `silenceThreshold` of the SDK's `VoiceClient` (`agents` 0.37.1); below it a frame counts as silence for the auto-pause and the heard delay |
| `NEVER_CONNECTED` | 2 min | Fixed by PRD 5.4 |
| `REPLAY_RETENTION_DAYS` | 90 | Fixed by PRD 8.2 |
| `SESSION_MAX_AGE` [0024] | 30 days | A player signs in about once a month; a stolen cookie expires within that |
| `OAUTH_STATE_MAX_AGE` [0024] | 10 min | GitHub's authorisation code expires after 10 minutes |

Per-call deadlines and token ceilings are decided in [0022](0022-every-model-call-has-a-deadline-and-a-token-ceiling.md); the turn order that uses the game-rule values is in [0017](0017-turn-resolution-order.md).

## Balance tests

The balance aims at a forgiving game: a careful run wins about 70% of seeded runs, and repeated failed gated checks still end a run. Two tests of the config module hold the values to that.

- **T1, spam loses.** Eight consecutive failed gated checks from full health lose the run: 8 x 2 = 16 = `PLAYER_MAX_HP`. Next to a hostile guard each failure also draws an attack, so the spam path loses after six there.
- **T2, a careful run usually wins.** A careful run, saying one thing per sentence, wins about 70% of seeded runs. A seeded-simulation unit test confirms it at implementation time: it plays `T2_RUNS` (1,000) seeded careful runs and passes when the win rate is from `T2_WIN_RATE_MIN` (0.60) to `T2_WIN_RATE_MAX` (0.80), both estimates around the 70% target. The arithmetic below is an estimate.

Arithmetic for T2 (estimate). It assumes befriending and opening are two sentences; a player who says both in one sentence needs one roll fewer, so the estimate is pessimistic:

- Success chance is 0.75 at easy and 0.50 at medium. The expected failures before a success, (1 - p) / p, are 0.33 and 1, with variances (1 - p) / p^2 of 0.44 and 2.
- **Model of a careful run.** Each sentence walks and attempts one roll-needing thing. Guard rooms befriend, then open. Lock rooms open with the key. Rooms 1-4 are guard or lock with equal chance, and room 5 is a guard. A hazard is entered in half the rooms. Heals are used when needed, and items found in rooms are ignored.
- **Expected loss per room.** Lock at easy: 0.33 x 2 = 0.67. Guard at easy: befriend 0.33 x (2 + 1 attack) plus open 0.33 x 2 = 1.67. Lock at medium: 1 x 2 = 2. Guard at medium: 1 x 3 + 1 x 2 = 5.
- **Mean.** Rooms 1-2: 2 x (0.67 + 1.67) / 2 = 2.33. Rooms 3-4: 2 x (2 + 5) / 2 = 7. Room 5: 5. Hazards: 5 x 0.5 x 1 = 2.5. Expected total: 16.8.
- **Spread.** Variance per room: guard at medium 9 x 2 + 4 x 2 = 26; lock at medium 8; guard at easy 5.8; lock at easy 1.8. With the room-type mixture and the hazards, the total is about 74, a standard deviation of about 8.6.
- **Budget.** 16 + 2 x 3 = 22 (full health plus two heals of `HEAL_EFFECT`), which is (22 - 16.8) / 8.6, about 0.6 standard deviations above the mean, or about 73% under a normal approximation. The loss distribution is skewed right, so its median sits below its mean. Estimate: about 70%.

## Considered options

- **Numbers written into each ADR.** Turned down: the same value would live in several places and drift, and tuning one would mean editing accepted decisions.
- **A failure cost of 1 at 12 health.** Turned down: it gives about 90% wins, too easy, and needs twelve spam failures to lose.

## Consequences

- Changing a value changes the config module and its tests, not an ADR.
- T1 and T2 run as unit tests of the config module, so a tuning change that breaks the balance fails the suite.
- Every estimate here is replaced by its measurement in [stage-1-research.md](../stage-1-research.md) once stage 1 has run, and only there; the config module then takes the measured value.
