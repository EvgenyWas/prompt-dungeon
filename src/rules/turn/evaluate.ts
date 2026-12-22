import { PLAYER_ID } from "#contract/catalogues.ts";
import type { Action } from "#contract/proposal.ts";
import type { ReasonCode } from "#contract/reason-codes.ts";
import { type Disposition, findCreature, type RoomState } from "#rules/room.ts";
import {
	planChangeGold,
	planChangeHp,
	planRemoveEntity,
	planSetDisposition,
} from "#rules/turn/actions/creature.ts";
import { planEffect } from "#rules/turn/actions/effect.ts";
import { planOpenExit } from "#rules/turn/actions/exit.ts";
import {
	planGiveItem,
	planTakeItem,
	planUseItem,
} from "#rules/turn/actions/item.ts";
import { planMove } from "#rules/turn/actions/move.ts";
import { reject } from "#rules/turn/record.ts";
import type { Entry, Plan, Turn } from "#rules/turn/types.ts";

const HOSTILITY: Record<Disposition, number> = {
	friendly: 0,
	neutral: 1,
	hostile: 2,
};

const allowedOnFailure = (state: RoomState, action: Action) => {
	switch (action.type) {
		case "give_item":
		case "effect":
			return true;
		case "change_gold":
			return (
				action.from === PLAYER_ID &&
				findCreature(state, action.to) !== undefined
			);
		case "set_disposition": {
			const creature = findCreature(state, action.entity);
			return (
				!creature ||
				HOSTILITY[action.disposition] >= HOSTILITY[creature.disposition]
			);
		}
		default:
			return false;
	}
};

/** ADR 0017 "Validating one action": the first failing test's code, or the plan that applies it. */
const evaluate = (
	turn: Turn,
	action: Action,
	onFailure: boolean,
): ReasonCode | Plan => {
	const state = turn.state;
	if (onFailure && !allowedOnFailure(state, action)) return "not_on_failure";

	switch (action.type) {
		case "move_to":
		case "step":
			return planMove(state, action);
		case "change_hp":
			return planChangeHp(turn, action);
		case "change_gold":
			return planChangeGold(turn, action);
		case "give_item":
			return planGiveItem(state, action);
		case "take_item":
			return planTakeItem(state, action);
		case "use_item":
			return planUseItem(turn, action);
		case "set_disposition":
			return planSetDisposition(state, action);
		case "remove_entity":
			return planRemoveEntity(state, action);
		case "open_exit":
			return planOpenExit(state);
		case "effect":
			return planEffect(state, action);
	}
};

/** Validates and applies one action in place, recording it; returns whether it was applied. */
export const attempt = (turn: Turn, entry: Entry, onFailure: boolean) => {
	if (turn.ended === "lost") {
		reject(entry, "run_lost");
		return false;
	}
	if (turn.ended) {
		reject(entry, "turn_ended_at_exit");
		return false;
	}
	const result = evaluate(turn, entry.action, onFailure);
	turn.events.push({ kind: "action", entry });
	if (typeof result === "string") {
		reject(entry, result);
		return false;
	}
	entry.verdict = "applied";
	result(turn, entry);
	return true;
};
