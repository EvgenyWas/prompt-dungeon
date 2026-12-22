import { describe, expect, test } from "vitest";

import * as config from "#config";
import { below, type DiceStream, rollD20, streamKey } from "#rules/dice.ts";

describe("game-rule starting values of ADR 0018", () => {
	test("hold the recorded values", () => {
		expect({
			ROOMS_PER_RUN: config.ROOMS_PER_RUN,
			GRID: [config.GRID_WIDTH, config.GRID_HEIGHT],
			PLAYER_MAX_HP: config.PLAYER_MAX_HP,
			FAILED_GATED_CHECK_COST: config.FAILED_GATED_CHECK_COST,
			MIN_DIFFICULTY_BY_ROOM: config.MIN_DIFFICULTY_BY_ROOM,
			HEALTH_TIER_HP: config.HEALTH_TIER_HP,
			FINAL_GUARDIAN_TIER: config.FINAL_GUARDIAN_TIER,
			MAX_DAMAGE_PER_CREATURE_PER_TURN: config.MAX_DAMAGE_PER_CREATURE_PER_TURN,
			CREATURE_ATTACK_DAMAGE: config.CREATURE_ATTACK_DAMAGE,
			HAZARD_DAMAGE: config.HAZARD_DAMAGE,
			HAZARD_TILES: config.HAZARD_TILES,
			TARGET: config.TARGET,
			DEFAULT_ADDED_DIFFICULTY: config.DEFAULT_ADDED_DIFFICULTY,
			MOOD: [config.MOOD_MIN, config.MOOD_MAX],
			MAX_ACTIONS_PER_TURN: config.MAX_ACTIONS_PER_TURN,
			CREATURE_GOLD: [config.CREATURE_GOLD_MIN, config.CREATURE_GOLD_MAX],
			MAX_GOLD_GAIN_PER_TURN: config.MAX_GOLD_GAIN_PER_TURN,
			MAX_HEAL_PER_TURN: config.MAX_HEAL_PER_TURN,
			EFFECTS: [config.HEAL_EFFECT, config.HARM_EFFECT],
			STEP_TILES: [config.STEP_TILES_MIN, config.STEP_TILES_MAX],
			GUARD_RADIUS: config.GUARD_RADIUS,
			INVENTORY_SLOTS: config.INVENTORY_SLOTS,
			STARTING_GOLD: config.STARTING_GOLD,
			STARTING_KIT: config.STARTING_KIT,
			CREATURES_PER_ROOM: config.CREATURES_PER_ROOM,
			ITEMS_PER_ROOM: config.ITEMS_PER_ROOM,
			NAME_MAX_CHARS: config.NAME_MAX_CHARS,
			INTRO_MAX_CHARS: config.INTRO_MAX_CHARS,
			PERSONALITY_MAX_CHARS: config.PERSONALITY_MAX_CHARS,
			MIN_ENTRY_EXIT_DISTANCE: config.MIN_ENTRY_EXIT_DISTANCE,
		}).toEqual({
			ROOMS_PER_RUN: 5,
			GRID: [12, 8],
			PLAYER_MAX_HP: 16,
			FAILED_GATED_CHECK_COST: 2,
			MIN_DIFFICULTY_BY_ROOM: {
				1: "easy",
				2: "easy",
				3: "medium",
				4: "medium",
				5: "medium",
			},
			HEALTH_TIER_HP: { weak: 2, normal: 4, tough: 7 },
			FINAL_GUARDIAN_TIER: "tough",
			MAX_DAMAGE_PER_CREATURE_PER_TURN: 3,
			CREATURE_ATTACK_DAMAGE: 1,
			HAZARD_DAMAGE: 1,
			HAZARD_TILES: 1,
			TARGET: { easy: 6, medium: 11, hard: 15, absurd: 19 },
			DEFAULT_ADDED_DIFFICULTY: "medium",
			MOOD: [-2, 2],
			MAX_ACTIONS_PER_TURN: 8,
			CREATURE_GOLD: [0, 20],
			MAX_GOLD_GAIN_PER_TURN: 20,
			MAX_HEAL_PER_TURN: 6,
			EFFECTS: [3, 3],
			STEP_TILES: [1, 8],
			GUARD_RADIUS: 2,
			INVENTORY_SLOTS: 6,
			STARTING_GOLD: 5,
			STARTING_KIT: ["heal", "heal"],
			CREATURES_PER_ROOM: { min: 1, max: 3 },
			ITEMS_PER_ROOM: { min: 1, max: 3 },
			NAME_MAX_CHARS: 24,
			INTRO_MAX_CHARS: 240,
			PERSONALITY_MAX_CHARS: 120,
			MIN_ENTRY_EXIT_DISTANCE: 6,
		});
	});

	test("every room depth has a minimum difficulty", () => {
		for (let depth = 1; depth <= config.ROOMS_PER_RUN; depth += 1) {
			expect(config.MIN_DIFFICULTY_BY_ROOM).toHaveProperty(String(depth));
		}
	});
});

describe("call and clock starting values of ADR 0018", () => {
	test("hold the recorded values, durations in milliseconds", () => {
		expect({
			TURN_RESOLVE_LIMIT: config.TURN_RESOLVE_LIMIT,
			PROPOSAL_ATTEMPT_DEADLINE: config.PROPOSAL_ATTEMPT_DEADLINE,
			RETRY_MIN_REMAINING: config.RETRY_MIN_REMAINING,
			NARRATION: [config.NARRATION_FIRST_WORD, config.NARRATION_MAX],
			CONTENT_CHECK_DEADLINE: config.CONTENT_CHECK_DEADLINE,
			MANIFEST_ATTEMPT_DEADLINE: config.MANIFEST_ATTEMPT_DEADLINE,
			MANIFEST_RETRIES: config.MANIFEST_RETRIES,
			RECENT_TURNS_IN_PROMPT: config.RECENT_TURNS_IN_PROMPT,
			TOKENS: [
				config.PROPOSAL_TOKENS_IN,
				config.PROPOSAL_TOKENS_OUT,
				config.NARRATION_TOKENS_IN,
				config.NARRATION_TOKENS_OUT,
				config.MANIFEST_TOKENS_IN,
				config.MANIFEST_TOKENS_OUT,
				config.CHECK_TOKENS_IN,
				config.CHECK_TOKENS_OUT,
			],
			RETRY_FEEDBACK_MAX_CHARS: config.RETRY_FEEDBACK_MAX_CHARS,
			FAILURE_DETAIL_MAX_CHARS: config.FAILURE_DETAIL_MAX_CHARS,
			CALLS_RESERVED_PER_TURN: config.CALLS_RESERVED_PER_TURN,
			EARLY_START_CALLS_LEFT: config.EARLY_START_CALLS_LEFT,
			RESERVATION_MARGIN: config.RESERVATION_MARGIN,
			MAX_PINNED_RUNS: config.MAX_PINNED_RUNS,
			MIC_CLOCK_WRITE_INTERVAL: config.MIC_CLOCK_WRITE_INTERVAL,
			ARCHIVE_RETRY_DELAY: config.ARCHIVE_RETRY_DELAY,
			INSTANT_FEEDBACK_SWITCH: config.INSTANT_FEEDBACK_SWITCH,
			TWO_STEP_FEEDBACK: config.TWO_STEP_FEEDBACK,
			EARLY_START_CEILING: config.EARLY_START_CEILING,
			EARLY_START: config.EARLY_START,
			HISTORY_TURNS_ON_CONNECT: config.HISTORY_TURNS_ON_CONNECT,
			CLIENT_GRACE: config.CLIENT_GRACE,
			RECONNECT_ATTEMPTS: config.RECONNECT_ATTEMPTS,
			FLUX: [config.FLUX_EAGER_EOT_THRESHOLD, config.FLUX_EOT_THRESHOLD],
			SPEED_BARS: [
				config.CALL_1_SPEED_BAR_MEDIAN,
				config.CALL_1_SPEED_BAR_P95,
				config.CALL_2_FIRST_TOKEN_BAR,
			],
			CHECK_IGNORES_S1: config.CHECK_IGNORES_S1,
			RESERVATION_GATE: config.RESERVATION_GATE,
			EXPIRY_REPORT_DEADLINE: config.EXPIRY_REPORT_DEADLINE,
			PROMPT_CHARS_PER_TOKEN: config.PROMPT_CHARS_PER_TOKEN,
			RUN_CAPS: [
				config.MAX_COUNTED_TURNS,
				config.CALL_CEILING,
				config.MIC_CLOCK_LIMIT,
				config.RUN_CLOCK_LIMIT,
				config.RUNS_PER_PLAYER_PER_DAY,
				config.MAX_SPECTATORS,
				config.MIC_AUTO_PAUSE_SILENCE,
				config.DAILY_CAP,
				config.MONTHLY_CAP,
			],
			LINE_MAX_CHARS: config.LINE_MAX_CHARS,
			SILENCE_THRESHOLD: config.SILENCE_THRESHOLD,
			NEVER_CONNECTED: config.NEVER_CONNECTED,
			REPLAY_RETENTION_DAYS: config.REPLAY_RETENTION_DAYS,
			SESSION_MAX_AGE: config.SESSION_MAX_AGE,
			OAUTH_STATE_MAX_AGE: config.OAUTH_STATE_MAX_AGE,
		}).toEqual({
			TURN_RESOLVE_LIMIT: 10_000,
			PROPOSAL_ATTEMPT_DEADLINE: 4_500,
			RETRY_MIN_REMAINING: 3_000,
			NARRATION: [6_000, 15_000],
			CONTENT_CHECK_DEADLINE: 10_000,
			MANIFEST_ATTEMPT_DEADLINE: 15_000,
			MANIFEST_RETRIES: 1,
			RECENT_TURNS_IN_PROMPT: 3,
			TOKENS: [2_500, 400, 2_000, 160, 1_500, 700, 1_500, 64],
			RETRY_FEEDBACK_MAX_CHARS: 1_500,
			FAILURE_DETAIL_MAX_CHARS: 300,
			CALLS_RESERVED_PER_TURN: 3,
			EARLY_START_CALLS_LEFT: 4,
			RESERVATION_MARGIN: 600_000,
			MAX_PINNED_RUNS: 10,
			MIC_CLOCK_WRITE_INTERVAL: 5_000,
			ARCHIVE_RETRY_DELAY: 60_000,
			INSTANT_FEEDBACK_SWITCH: 500,
			TWO_STEP_FEEDBACK: false,
			EARLY_START_CEILING: 3_000,
			EARLY_START: false,
			HISTORY_TURNS_ON_CONNECT: 20,
			CLIENT_GRACE: 2_000,
			RECONNECT_ATTEMPTS: 5,
			FLUX: [0.5, 0.7],
			SPEED_BARS: [2_000, 4_000, 1_500],
			CHECK_IGNORES_S1: false,
			RESERVATION_GATE: 0.3,
			EXPIRY_REPORT_DEADLINE: 10_000,
			PROMPT_CHARS_PER_TOKEN: 3,
			RUN_CAPS: [60, 200, 600_000, 1_200_000, 2, 20, 60_000, 1, 10],
			LINE_MAX_CHARS: 200,
			SILENCE_THRESHOLD: 0.04,
			NEVER_CONNECTED: 120_000,
			REPLAY_RETENTION_DAYS: 90,
			SESSION_MAX_AGE: 2_592_000_000,
			OAUTH_STATE_MAX_AGE: 600_000,
		});
	});
});

describe("balance tests of ADR 0018", () => {
	test("T1: eight failed gated checks from full health lose the run", () => {
		const failuresToLose = Math.ceil(
			config.PLAYER_MAX_HP / config.FAILED_GATED_CHECK_COST,
		);
		const failuresToLoseBesideHostileGuard = Math.ceil(
			config.PLAYER_MAX_HP /
				(config.FAILED_GATED_CHECK_COST + config.CREATURE_ATTACK_DAMAGE),
		);

		expect(failuresToLose).toBe(8);
		expect(failuresToLoseBesideHostileGuard).toBe(6);
	});

	test("T2: a careful run, as ADR 0018 models it, wins within the target band", () => {
		const runSeed = "0000000000000000";
		let wins = 0;
		for (let run = 0; run < config.T2_RUNS; run += 1) {
			if (playCarefulRun({ key: streamKey(runSeed, run), counter: 0 })) {
				wins += 1;
			}
		}
		const winRate = wins / config.T2_RUNS;

		expect(winRate).toBeGreaterThanOrEqual(config.T2_WIN_RATE_MIN);
		expect(winRate).toBeLessThanOrEqual(config.T2_WIN_RATE_MAX);
	});
});

// The careful run of ADR 0018 T2: each sentence walks and makes one roll; guard rooms befriend,
// then open; lock rooms open with the key; rooms 1-4 are guard or lock with equal chance and the
// last room is a guard; a hazard lies on the walk in half the rooms; a heal is used when a loss of
// health would otherwise end the run.
function playCarefulRun(start: DiceStream) {
	let stream = start;
	let health: number = config.PLAYER_MAX_HP;
	let heals: number = config.STARTING_KIT.length;

	const coin = () => {
		const result = below(stream, 2);
		stream = result.stream;
		return result.value === 0;
	};
	const lose = (amount: number) => {
		if (health <= amount && heals > 0) {
			heals -= 1;
			health = Math.min(config.PLAYER_MAX_HP, health + config.HEAL_EFFECT);
		}
		health -= amount;
		return health > 0;
	};
	const rollUntilSuccess = (target: number, costOfFailure: number) => {
		for (;;) {
			const roll = rollD20(stream);
			stream = roll.stream;
			if (roll.d20 >= target) return true;
			if (!lose(costOfFailure)) return false;
		}
	};

	const minimums = Object.values(config.MIN_DIFFICULTY_BY_ROOM).slice(
		0,
		config.ROOMS_PER_RUN,
	);
	for (const [index, minimum] of minimums.entries()) {
		const depth = index + 1;
		const isGuard = depth === config.ROOMS_PER_RUN || coin();
		if (coin() && !lose(config.HAZARD_DAMAGE)) return false;
		const target = config.TARGET[minimum];
		if (
			isGuard &&
			!rollUntilSuccess(
				target,
				config.FAILED_GATED_CHECK_COST + config.CREATURE_ATTACK_DAMAGE,
			)
		) {
			return false;
		}
		if (!rollUntilSuccess(target, config.FAILED_GATED_CHECK_COST)) return false;
	}
	return true;
}
