import { VISUAL_EFFECTS } from "#contract/catalogues.ts";
import type { ReasonCode } from "#contract/reason-codes.ts";
import type { RoomState } from "#rules/room.ts";
import { findEntity } from "#rules/turn/lookup.ts";
import type { ActionOf, Plan } from "#rules/turn/types.ts";

export const planEffect = (
	state: RoomState,
	action: ActionOf<"effect">,
): ReasonCode | Plan => {
	if (!VISUAL_EFFECTS.some((name) => name === action.name)) {
		return "unknown_reference";
	}
	const at = findEntity(state, action.at);
	if (!at) return "unknown_reference";
	if (at.kind === "inventory_item" || at.kind === "held_item") {
		return "invalid_value";
	}
	return () => {};
};
