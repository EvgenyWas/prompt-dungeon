import { VISUAL_EFFECTS } from "#contract/catalogues.ts";
import type { ReasonCode } from "#contract/reason-codes.ts";
import type { RoomState } from "#rules/room.ts";
import { kindOf } from "#rules/turn/lookup.ts";
import type { ActionOf, Plan } from "#rules/turn/types.ts";

export const planEffect = (
	state: RoomState,
	action: ActionOf<"effect">,
): ReasonCode | Plan => {
	if (!(VISUAL_EFFECTS as readonly string[]).includes(action.name)) {
		return "unknown_reference";
	}
	const kind = kindOf(state, action.at);
	if (!kind) return "unknown_reference";
	if (kind === "inventory_item" || kind === "held_item") {
		return "invalid_value";
	}
	return () => {};
};
