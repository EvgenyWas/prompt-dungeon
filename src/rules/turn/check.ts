import { clamp, maxBy } from "es-toolkit";

import {
	DEFAULT_ADDED_DIFFICULTY,
	MIN_DIFFICULTY_BY_ROOM,
	MOOD_MAX,
	MOOD_MIN,
	TARGET,
} from "#config";
import type { RoomState } from "#rules/room.ts";
import { classify } from "#rules/turn/classify.ts";
import type { Normalised } from "#rules/turn/normalise.ts";
import type { CheckRecord, Difficulty, Entry } from "#rules/turn/types.ts";

const DIFFICULTY_ORDER: Difficulty[] = ["easy", "medium", "hard", "absurd"];

/** The turn's dice check before any roll: ADR 0017's gated minimum, mood clamp and target. */
export const planCheck = (
	start: RoomState,
	proposed: NonNullable<Normalised["check"]>,
	onSuccess: Entry[],
): CheckRecord => {
	const gated = onSuccess.some((entry) => classify(start, entry.action).gated);
	const minimum: Difficulty =
		MIN_DIFFICULTY_BY_ROOM[start.depth as keyof typeof MIN_DIFFICULTY_BY_ROOM];
	const asked =
		proposed.difficulty ?? (gated ? minimum : DEFAULT_ADDED_DIFFICULTY);
	const difficulty = gated
		? maxBy([asked, minimum], (d) => DIFFICULTY_ORDER.indexOf(d))
		: asked;
	const mood = clamp(proposed.mood ?? 0, MOOD_MIN, MOOD_MAX);
	const target = gated
		? Math.max(TARGET[difficulty] - mood, TARGET[minimum])
		: TARGET[difficulty] - mood;
	return {
		difficulty,
		mood,
		proposedDifficulty: proposed.difficulty,
		proposedMood: proposed.mood,
		serverAdded: proposed.difficulty === null,
		gated,
		target,
		d20: null,
	};
};
