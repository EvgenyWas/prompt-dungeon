// Rule numbers of ADR 0018. Durations are milliseconds and money is US dollars.

export const ROOMS_PER_RUN = 5;
export const GRID_WIDTH = 12;
export const GRID_HEIGHT = 8;
export const PLAYER_MAX_HP = 16;
export const FAILED_GATED_CHECK_COST = 2;
export const MIN_DIFFICULTY_BY_ROOM = {
	1: "easy",
	2: "easy",
	3: "medium",
	4: "medium",
	5: "medium",
} as const;
export const HEALTH_TIER_HP = { weak: 2, normal: 4, tough: 7 } as const;
export const FINAL_GUARDIAN_TIER = "tough";
export const MAX_DAMAGE_PER_CREATURE_PER_TURN = 3;
export const CREATURE_ATTACK_DAMAGE = 1;
export const HAZARD_DAMAGE = 1;
export const HAZARD_TILES = 1;
export const TARGET = { easy: 6, medium: 11, hard: 15, absurd: 19 } as const;
export const DEFAULT_ADDED_DIFFICULTY = "medium";
export const MOOD_MIN = -2;
export const MOOD_MAX = 2;
export const MAX_ACTIONS_PER_TURN = 8;
export const CREATURE_GOLD_MIN = 0;
export const CREATURE_GOLD_MAX = 20;
export const MAX_GOLD_GAIN_PER_TURN = CREATURE_GOLD_MAX;
export const MAX_HEAL_PER_TURN = 6;
export const HEAL_EFFECT = 3;
export const HARM_EFFECT = 3;
export const STEP_TILES_MIN = 1;
export const STEP_TILES_MAX = 8;
export const GUARD_RADIUS = 2;
export const INVENTORY_SLOTS = 6;
export const STARTING_GOLD = 5;
export const STARTING_KIT = ["heal", "heal"] as const;
export const CREATURES_PER_ROOM = { min: 1, max: 3 } as const;
export const ITEMS_PER_ROOM = { min: 1, max: 3 } as const;
export const NAME_MAX_CHARS = 24;
export const INTRO_MAX_CHARS = 240;
export const PERSONALITY_MAX_CHARS = 120;
export const MIN_ENTRY_EXIT_DISTANCE = 6;

export const T2_RUNS = 1_000;
export const T2_WIN_RATE_MIN = 0.6;
export const T2_WIN_RATE_MAX = 0.8;

export const TURN_RESOLVE_LIMIT = 10_000;
export const PROPOSAL_ATTEMPT_DEADLINE = 4_500;
export const RETRY_MIN_REMAINING = 3_000;
export const NARRATION_FIRST_WORD = 6_000;
export const NARRATION_MAX = 15_000;
export const CONTENT_CHECK_DEADLINE = 10_000;
export const MANIFEST_ATTEMPT_DEADLINE = 15_000;
export const MANIFEST_RETRIES = 1;
export const RECENT_TURNS_IN_PROMPT = 3;
export const PROPOSAL_TOKENS_IN = 2_500;
export const PROPOSAL_TOKENS_OUT = 400;
export const NARRATION_TOKENS_IN = 2_000;
export const NARRATION_TOKENS_OUT = 160;
export const MANIFEST_TOKENS_IN = 1_500;
export const MANIFEST_TOKENS_OUT = 700;
export const CHECK_TOKENS_IN = 1_500;
export const CHECK_TOKENS_OUT = 64;
export const RETRY_FEEDBACK_MAX_CHARS = 1_500;
export const FAILURE_DETAIL_MAX_CHARS = 300;
export const CALLS_RESERVED_PER_TURN = 3;
export const EARLY_START_CALLS_LEFT = 4;
export const RESERVATION_MARGIN = 10 * 60_000;
export const MAX_PINNED_RUNS = 10;
export const MIC_CLOCK_WRITE_INTERVAL = 5_000;
export const ARCHIVE_RETRY_DELAY = 60_000;
export const INSTANT_FEEDBACK_SWITCH = 500;
export const TWO_STEP_FEEDBACK = false;
export const EARLY_START_CEILING = 3_000;
export const EARLY_START = false;
export const HISTORY_TURNS_ON_CONNECT = 20;
export const CLIENT_GRACE = 2_000;
export const RECONNECT_ATTEMPTS = 5;
export const FLUX_EAGER_EOT_THRESHOLD = 0.5;
export const FLUX_EOT_THRESHOLD = 0.7;
export const CALL_1_SPEED_BAR_MEDIAN = 2_000;
export const CALL_1_SPEED_BAR_P95 = 4_000;
export const CALL_2_FIRST_TOKEN_BAR = 1_500;
export const CHECK_IGNORES_S1 = false;
export const RESERVATION_GATE = 0.3;
export const EXPIRY_REPORT_DEADLINE = 10_000;
export const PROMPT_CHARS_PER_TOKEN = 3;
export const MAX_COUNTED_TURNS = 60;
export const CALL_CEILING = 200;
export const MIC_CLOCK_LIMIT = 10 * 60_000;
export const RUN_CLOCK_LIMIT = 20 * 60_000;
export const RUNS_PER_PLAYER_PER_DAY = 2;
export const MAX_SPECTATORS = 20;
export const MIC_AUTO_PAUSE_SILENCE = 60_000;
export const DAILY_CAP = 1;
export const MONTHLY_CAP = 10;
export const LINE_MAX_CHARS = 200;
export const SILENCE_THRESHOLD = 0.04;
export const NEVER_CONNECTED = 2 * 60_000;
export const REPLAY_RETENTION_DAYS = 90;
export const SESSION_MAX_AGE = 30 * 24 * 60 * 60_000;
export const OAUTH_STATE_MAX_AGE = 10 * 60_000;
