import type { Action } from "#contract/proposal.ts";
import { findCreature, holderOf, type RoomState } from "#rules/room.ts";

const isLiveCreature = (state: RoomState, id: string) => {
	const creature = findCreature(state, id);
	return creature !== undefined && !creature.defeated;
};

const isGuard = (state: RoomState, id: string) =>
	state.exit.obstacle === "guard" &&
	state.exit.ref === id &&
	isLiveCreature(state, id);

/** ADR 0017 classification, read from the state at the start of the turn. */
export const classify = (start: RoomState, action: Action) => {
	switch (action.type) {
		case "move_to":
		case "step":
		case "change_hp":
		case "set_disposition":
		case "remove_entity":
			return {
				rollNeeding: isLiveCreature(start, action.entity),
				gated: isGuard(start, action.entity),
			};
		case "use_item":
			return {
				rollNeeding: isLiveCreature(start, action.target),
				gated: isGuard(start, action.target),
			};
		case "change_gold":
			return { rollNeeding: isLiveCreature(start, action.from), gated: false };
		case "take_item": {
			const holder = holderOf(start, action.item);
			return {
				rollNeeding: holder !== undefined && !holder.defeated,
				gated: false,
			};
		}
		case "open_exit":
			return { rollNeeding: true, gated: true };
		case "give_item":
		case "effect":
			return { rollNeeding: false, gated: false };
	}
};
