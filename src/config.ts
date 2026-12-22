// Rule numbers of ADR 0018, which records their starting values and why. Durations are
// milliseconds, unless the name says otherwise, and money is US dollars. "Estimate" marks a
// value not measured yet; "Fixed by PRD" marks one that only a PRD amendment changes.

/** Rooms in a run. The last one is the final room, where opening the exit wins (PRD 5.4). */
export const ROOMS_PER_RUN = 5;
/** Room width in tiles (PRD 5.6). */
export const GRID_WIDTH = 12;
/** Room height in tiles (PRD 5.6). */
export const GRID_HEIGHT = 8;
/** The player's health at the start of a run, and the most that healing can restore. */
export const PLAYER_MAX_HP = 16;
/** Health the player loses when a gated dice check fails (PRD 7.6, ADR 0017). */
export const FAILED_GATED_CHECK_COST = 2;
/**
 * The least difficulty of a gated check, by room depth from 1. A lower proposal is raised to it.
 */
export const MIN_DIFFICULTY_BY_ROOM = {
	1: "easy",
	2: "easy",
	3: "medium",
	4: "medium",
	5: "medium",
} as const;
/** A room of a run, from 1. */
export type RoomDepth = keyof typeof MIN_DIFFICULTY_BY_ROOM;
/** A creature's starting health, by the health tier its room manifest gives it. */
export const HEALTH_TIER_HP = { weak: 2, normal: 4, tough: 7 } as const;
/** The health tier the final room's guard must have (ADR 0016). */
export const FINAL_GUARDIAN_TIER = "tough";
/** Most damage the proposal can do to one creature in a turn. Server damage is not capped. */
export const MAX_DAMAGE_PER_CREATURE_PER_TURN = 3;
/** Health the player loses to each hostile creature that attacks after a turn. */
export const CREATURE_ATTACK_DAMAGE = 1;
/** Health a player or creature loses each time it enters a hazard tile (ADR 0006). */
export const HAZARD_DAMAGE = 1;
/** Hazard tiles placed in each room. Estimate. */
export const HAZARD_TILES = 1;
/** The lowest d20 roll that succeeds at each difficulty, before mood is taken off. */
export const TARGET = { easy: 6, medium: 11, hard: 15, absurd: 19 } as const;
/** Difficulty of a check the server adds that is not gated (ADR 0017). */
export const DEFAULT_ADDED_DIFFICULTY = "medium";
/**
 * Lowest mood; the model's mood is clamped to it. A negative mood raises the target. Fixed by PRD
 * 5.8.
 */
export const MOOD_MIN = -2;
/**
 * Highest mood; the model's mood is clamped to it. A positive mood lowers the target, but never
 * below the room's minimum on a gated check. Fixed by PRD 5.8.
 */
export const MOOD_MAX = 2;
/** Most actions on one executed path: the setup plus whichever branch the roll picks. */
export const MAX_ACTIONS_PER_TURN = 8;
/** Least gold a room manifest may give a creature (ADR 0016). */
export const CREATURE_GOLD_MIN = 0;
/** Most gold a room manifest may give a creature (ADR 0016). */
export const CREATURE_GOLD_MAX = 20;
/**
 * Most gold the proposal can give the player in a turn. Equal to `CREATURE_GOLD_MAX`, so taking
 * the whole purse a creature started with fits the cap.
 */
export const MAX_GOLD_GAIN_PER_TURN = CREATURE_GOLD_MAX;
/**
 * Most healing in a turn, counted as `HEAL_EFFECT` for each item used, even when less is restored.
 */
export const MAX_HEAL_PER_TURN = 6;
/** Health that using a `heal` item restores to the player. */
export const HEAL_EFFECT = 3;
/** Damage that using a `harm` item does to a creature. */
export const HARM_EFFECT = 3;
/** Shortest distance a `step` action may ask for, in tiles. Fixed by PRD 7.2. */
export const STEP_TILES_MIN = 1;
/** Longest distance a `step` action may ask for, in tiles. Fixed by PRD 7.2. */
export const STEP_TILES_MAX = 8;
/**
 * A guard blocks the exit only within this Manhattan distance of the exit tile (the wall tile
 * itself), and is placed within it. Fixed by PRD 7.5.
 */
export const GUARD_RADIUS = 2;
/** Items the player can carry. The key takes no slot. */
export const INVENTORY_SLOTS = 6;
/** The player's gold at the start of a run. */
export const STARTING_GOLD = 5;
/** Effect kinds of the items the player starts a run with. */
export const STARTING_KIT = ["heal", "heal"] as const;
/** How many creatures a room manifest may hold. Fixed by PRD 7.1. */
export const CREATURES_PER_ROOM = { min: 1, max: 3 } as const;
/** How many items a room manifest may hold. Fixed by PRD 7.1. */
export const ITEMS_PER_ROOM = { min: 1, max: 3 } as const;
/** Longest name, manifest `key`, theme or role tag in a room manifest, in characters. Estimate. */
export const NAME_MAX_CHARS = 24;
/** Longest room intro line, in characters. Estimate. */
export const INTRO_MAX_CHARS = 240;
/**
 * Longest creature personality line, in characters. It goes into every proposal prompt. Estimate.
 */
export const PERSONALITY_MAX_CHARS = 120;
/** Least Manhattan distance from a room's entry tile to its reserved exit tile. Estimate. */
export const MIN_ENTRY_EXIT_DISTANCE = 6;

/** Seeded runs that balance test T2 plays (ADR 0018). */
export const T2_RUNS = 1_000;
/** Lowest share of those runs a careful player may win for T2 to pass. Estimate. */
export const T2_WIN_RATE_MIN = 0.6;
/** Highest share of those runs a careful player may win for T2 to pass. Estimate. */
export const T2_WIN_RATE_MAX = 0.8;

/**
 * Longest a turn may take to resolve, retry included. Past it the turn is a shrug. Fixed by PRD
 * 6.2.
 */
export const TURN_RESOLVE_LIMIT = 10_000;
/** Deadline of one proposal call attempt. Estimate. */
export const PROPOSAL_ATTEMPT_DEADLINE = 4_500;
/**
 * The proposal call is retried only with at least this much of `TURN_RESOLVE_LIMIT` left.
 * Estimate.
 */
export const RETRY_MIN_REMAINING = 3_000;
/**
 * Deadline for the first narration token, from the turn's commit. Past it a canned line is used.
 * Fixed by PRD 6.2.
 */
export const NARRATION_FIRST_WORD = 6_000;
/**
 * Deadline for the whole narration, from the turn's commit. Past it the text so far is kept. Fixed
 * by PRD 6.2.
 */
export const NARRATION_MAX = 15_000;
/** Deadline of a content check. A check that misses it counts as a block (ADR 0013). */
export const CONTENT_CHECK_DEADLINE = 10_000;
/**
 * Deadline of one room manifest call attempt. The player crossing into the room ends it sooner.
 * Estimate.
 */
export const MANIFEST_ATTEMPT_DEADLINE = 15_000;
/** Retries of a room manifest call before a hand-written fallback room is used (ADR 0016). */
export const MANIFEST_RETRIES = 1;
/** Most stored turns included in a proposal or narration prompt. Estimate. */
export const RECENT_TURNS_IN_PROMPT = 3;
/** Input token ceiling of a proposal call (ADR 0022). Estimate. */
export const PROPOSAL_TOKENS_IN = 2_500;
/** Output token ceiling of a proposal call. Estimate. */
export const PROPOSAL_TOKENS_OUT = 400;
/** Input token ceiling of a narration call. Estimate. */
export const NARRATION_TOKENS_IN = 2_000;
/** Output token ceiling of a narration call. Estimate. */
export const NARRATION_TOKENS_OUT = 160;
/** Input token ceiling of a room manifest call. Estimate. */
export const MANIFEST_TOKENS_IN = 1_500;
/** Output token ceiling of a room manifest call. Estimate. */
export const MANIFEST_TOKENS_OUT = 700;
/** Input token ceiling of a content check call. Estimate. */
export const CHECK_TOKENS_IN = 1_500;
/** Output token ceiling of a content check call. Estimate. */
export const CHECK_TOKENS_OUT = 64;
/**
 * Most characters of the failed answer and its validation issues sent back with a proposal retry.
 * Estimate.
 */
export const RETRY_FEEDBACK_MAX_CHARS = 1_500;
/**
 * Most characters of validation issues kept as the detail of a shape failure (ADR 0023). Estimate.
 */
export const FAILURE_DETAIL_MAX_CHARS = 300;
/** Model calls a turn needs left before it starts: the proposal, one retry and the narration. */
export const CALLS_RESERVED_PER_TURN = 3;
/**
 * Model calls that must be left for an early start: the early call plus `CALLS_RESERVED_PER_TURN`
 * (ADR 0007).
 */
export const EARLY_START_CALLS_LEFT = 4;
/** A budget reservation expires this long after the longest run could have ended (ADR 0012). */
export const RESERVATION_MARGIN = 10 * 60_000;
/** Most runs pinned at once; a pinned run does not expire (ADR 0011). */
export const MAX_PINNED_RUNS = 10;
/**
 * Audio time between writes of the microphone clock to storage, so the most a crash can lose.
 * Estimate.
 */
export const MIC_CLOCK_WRITE_INTERVAL = 5_000;
/** Wait before a failed archive step is run again (ADR 0011). Estimate. */
export const ARCHIVE_RETRY_DELAY = 60_000;
/**
 * A measured median end-of-turn delay above this turns on two-step feedback (ADR 0007). Estimate.
 */
export const INSTANT_FEEDBACK_SWITCH = 500;
/**
 * Whether the browser shows the character's intent as tentative before the turn locks (ADR 0007).
 */
export const TWO_STEP_FEEDBACK = false;
/**
 * Median time to the first step that the stage 1 decision on early start is judged against (ADR
 * 0007). Estimate.
 */
export const EARLY_START_CEILING = 3_000;
/** Whether the proposal call starts before the end of turn is confirmed (ADR 0007). */
export const EARLY_START = false;
/** Released turns sent to a browser that connects or rejoins (ADR 0023). Estimate. */
export const HISTORY_TURNS_ON_CONNECT = 20;
/**
 * Extra time the browser waits past a server deadline before it gives up on a message. Estimate.
 */
export const CLIENT_GRACE = 2_000;
/**
 * Most retries, with a doubling delay, when a live run's socket will not open (ADR 0023).
 * Estimate.
 */
export const RECONNECT_ATTEMPTS = 5;
/**
 * Sent to Flux as `eager_eot_threshold`: the confidence at which it reports a likely end of turn
 * (ADR 0009).
 */
export const FLUX_EAGER_EOT_THRESHOLD = 0.5;
/**
 * Sent to Flux as `eot_threshold`: the confidence at which it confirms the end of turn (ADR 0009).
 */
export const FLUX_EOT_THRESHOLD = 0.7;
/** Median time a proposal model must meet to pass the bake-off (ADR 0014). Estimate. */
export const CALL_1_SPEED_BAR_MEDIAN = 2_000;
/** 95th percentile time a proposal model must meet to pass the bake-off. Estimate. */
export const CALL_1_SPEED_BAR_P95 = 4_000;
/** Median time to first token a narration model must meet in the bake-off. Estimate. */
export const CALL_2_FIRST_TOKEN_BAR = 1_500;
/**
 * Whether the content check ignores category S1, violent crimes. Set if stage 1 finds it flags
 * fight talk (ADR 0013).
 */
export const CHECK_IGNORES_S1 = false;
/**
 * Most a run's worst-case reservation should cost, in US dollars; stage 1 lowers token ceilings to
 * meet it. Estimate.
 */
export const RESERVATION_GATE = 0.3;
/**
 * How long the budget object waits for a run's spend report before it settles the reservation in
 * full. Estimate.
 */
export const EXPIRY_REPORT_DEADLINE = 10_000;
/** Characters allowed per input token when a prompt is built to fit its ceiling. Estimate. */
export const PROMPT_CHARS_PER_TOKEN = 3;
/**
 * Counted turns in a run; the turn that reaches it is applied and narrated, then the run ends.
 * Fixed by PRD 8.3.
 */
export const MAX_COUNTED_TURNS = 60;
/** Language model calls a run may make, content checks not included. Fixed by PRD 8.3. */
export const CALL_CEILING = 200;
/**
 * Microphone audio the server accepts in a run; reaching it ends the run at once. Fixed by PRD
 * 8.3.
 */
export const MIC_CLOCK_LIMIT = 10 * 60_000;
/** Longest a run lasts from its creation; reaching it ends the run at once. Fixed by PRD 8.3. */
export const RUN_CLOCK_LIMIT = 20 * 60_000;
/** Runs an approved player may start in one UTC day. Fixed by PRD 8.3. */
export const RUNS_PER_PLAYER_PER_DAY = 2;
/** Spectators a run accepts at once. Fixed by PRD 8.3. */
export const MAX_SPECTATORS = 20;
/** Silence after which the browser pauses the microphone. Fixed by PRD 8.3. */
export const MIC_AUTO_PAUSE_SILENCE = 60_000;
/** Site-wide model and transcription spend per UTC day, in US dollars. Fixed by PRD 8.3. */
export const DAILY_CAP = 1;
/** Site-wide model and transcription spend per month, in US dollars. Fixed by PRD 8.3. */
export const MONTHLY_CAP = 10;
/**
 * Longest line in Unicode code points. A longer typed line is refused and a longer spoken one is
 * cut. Fixed by PRD 8.3.
 */
export const LINE_MAX_CHARS = 200;
/**
 * An audio frame counts as silence unless its root mean square, samples scaled to -1..1, is above
 * this (ADR 0009).
 */
export const SILENCE_THRESHOLD = 0.04;
/** A run its player never connects to ends this long after its creation. Fixed by PRD 5.4. */
export const NEVER_CONNECTED = 2 * 60_000;
/** Days after its run that an unpinned replay is served. Fixed by PRD 8.2. */
export const REPLAY_RETENTION_DAYS = 90;
/** Lifetime of a sign-in session cookie, not extended by use (ADR 0024). */
export const SESSION_MAX_AGE = 30 * 24 * 60 * 60_000;
/** Lifetime of the cookie that carries the OAuth state during sign-in (ADR 0024). */
export const OAUTH_STATE_MAX_AGE = 10 * 60_000;
