import { FAILED_GATED_CHECK_COST, MAX_ACTIONS_PER_TURN } from "#config";
import type { FlatProposal, Proposal } from "#contract/proposal.ts";
import type { ReasonCode } from "#contract/reason-codes.ts";
import { type DiceStream, rollD20 } from "#rules/dice.ts";
import type { RoomState } from "#rules/room.ts";
import { planCheck } from "#rules/turn/check.ts";
import { attackPlayer, hurtPlayer } from "#rules/turn/effects.ts";
import { attempt } from "#rules/turn/evaluate.ts";
import { cut, normalise } from "#rules/turn/normalise.ts";
import { buildRecord, reject } from "#rules/turn/record.ts";
import type {
	CheckRecord,
	Entry,
	Turn,
	TurnResolution,
} from "#rules/turn/types.ts";

export { isObstacleCleared } from "#rules/turn/actions/exit.ts";
export type {
	ActionRecord,
	CheckRecord,
	Difficulty,
	EffectRecord,
	Location,
	TurnOutcome,
	TurnResolution,
} from "#rules/turn/types.ts";

// A function, so TypeScript does not keep a narrowing of `ended` across calls that change it.
const isLost = (turn: Turn) => turn.ended === "lost";

/**
 * ADR 0017 steps 2 to 14: resolves one shape-valid proposal against the room the player is in.
 * Pure: the inputs are not changed, and the returned state and record share no objects with them.
 * The returned dice stream has advanced by the draws the one roll consumed, if there was a roll.
 */
export const resolve = (
	start: RoomState,
	proposal: Proposal | FlatProposal,
	dice: DiceStream,
): TurnResolution => {
	const normalised = normalise(start, proposal);
	if (normalised.received.length === 0) {
		return {
			state: structuredClone(start),
			dice,
			outcome: "empty",
			record: { actions: [], effects: [], check: null },
		};
	}

	const setup = cut(normalised.setup, MAX_ACTIONS_PER_TURN);
	const onSuccess = cut(
		normalised.onSuccess,
		MAX_ACTIONS_PER_TURN - setup.length,
	);
	const onFailure = cut(
		normalised.onFailure,
		MAX_ACTIONS_PER_TURN - setup.length,
	);
	for (const [position, entry] of [
		...setup,
		...onSuccess,
		...onFailure,
	].entries()) {
		entry.position = position;
	}

	const turn: Turn = {
		state: structuredClone(start),
		gold: 0,
		heal: 0,
		damage: {},
		events: [],
		ended: null,
	};
	let nextDice = dice;
	let check: CheckRecord | null = null;

	const notEvaluated = (list: Entry[], reason: ReasonCode) => {
		for (const entry of list) if (!entry.verdict) reject(entry, reason);
	};

	const proposed = onSuccess.length > 0 ? normalised.check : null;
	if (!proposed) notEvaluated(onFailure, "check_not_possible");
	else check = planCheck(start, proposed, onSuccess);

	const resolveTurn = () => {
		for (const entry of setup) {
			if (!attempt(turn, entry, false) && check && turn.ended !== "lost") {
				notEvaluated(
					[...setup, ...onSuccess, ...onFailure],
					"earlier_step_rejected",
				);
				return;
			}
		}
		if (!check) return;
		if (turn.ended === "lost") {
			notEvaluated([...onSuccess, ...onFailure], "run_lost");
			return;
		}

		const trial = structuredClone({ ...turn, events: [] });
		const trialEntries = onSuccess.map((entry) => ({ ...entry }));
		const possible = trialEntries
			.map((entry) => attempt(trial, entry, false))
			.some(Boolean);
		if (!possible) {
			for (const [i, entry] of onSuccess.entries()) {
				const found = trialEntries[i] as Entry;
				reject(entry, found.reason as ReasonCode);
				turn.events.push({ kind: "action", entry });
			}
			notEvaluated(onFailure, "check_not_possible");
			return;
		}

		const roll = rollD20(nextDice);
		nextDice = roll.stream;
		check.d20 = roll.d20;
		if (check.target <= 20 && roll.d20 >= check.target) {
			for (const entry of onSuccess) attempt(turn, entry, false);
			notEvaluated(onFailure, "branch_not_taken");
			return;
		}
		if (check.gated) {
			hurtPlayer(turn, "failure_cost", FAILED_GATED_CHECK_COST);
			if (isLost(turn)) {
				notEvaluated(onSuccess, "branch_not_taken");
				notEvaluated(onFailure, "run_lost");
				return;
			}
		}
		for (const entry of onFailure) attempt(turn, entry, true);
		notEvaluated(onSuccess, "branch_not_taken");
	};

	resolveTurn();

	if (!turn.ended) attackPlayer(turn);

	return {
		state: turn.state,
		dice: nextDice,
		outcome: turn.ended ?? "resolved",
		record: buildRecord(turn.events, normalised.received, check),
	};
};
