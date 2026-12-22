import { PLAYER_MAX_HP } from "#config";
import type { Action, Proposal } from "#contract/proposal.ts";
import { type DiceStream, rollD20 } from "#rules/dice.ts";
import type { TurnResolution } from "#rules/turn.ts";

export const H = PLAYER_MAX_HP;
const key = "0000000000000000";

/** A dice stream whose next d20 is `face`. */
export const rolling = (face: number): DiceStream => {
	for (let counter = 0; ; counter += 1) {
		if (rollD20({ key, counter }).d20 === face) return { key, counter };
	}
};
export const noRoll: DiceStream = { key, counter: 0 };

export const reasons = (result: TurnResolution) =>
	result.record.actions.map((a) => a.reason);
export const verdicts = (result: TurnResolution) =>
	result.record.actions.map((a) => a.verdict);
export const effects = (result: TurnResolution) =>
	result.record.effects.map(
		({ seq, kind, entity, attacker, amount, pathIndex }) => ({
			seq,
			kind,
			...(entity !== null && { entity }),
			...(attacker !== null && { attacker }),
			...(amount !== null && { amount }),
			...(pathIndex !== null && { pathIndex }),
		}),
	);

export const plain = (...actions: Action[]): Proposal => ({ actions });
