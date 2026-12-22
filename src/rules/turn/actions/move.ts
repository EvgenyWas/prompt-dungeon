import { HAZARD_DAMAGE, STEP_TILES_MAX, STEP_TILES_MIN } from "#config";
import type { ReasonCode } from "#contract/reason-codes.ts";
import { findPath, stepPath, walk, wouldTrapPlayer } from "#rules/movement.ts";
import { holderOf, type RoomState } from "#rules/room.ts";
import { checkLoss, defeatIfDown, effect } from "#rules/turn/effects.ts";
import { findEntity, isDefeated } from "#rules/turn/lookup.ts";
import type { ActionOf, Plan } from "#rules/turn/types.ts";

export const planMove = (
	state: RoomState,
	action: ActionOf<"move_to" | "step">,
): ReasonCode | Plan => {
	const id = action.entity;
	const mover = findEntity(state, id);
	if (!mover) return "unknown_reference";
	if (action.type === "move_to") {
		const target = findEntity(state, action.target);
		if (!target) return "unknown_reference";
		if (
			target.kind === "inventory_item" ||
			action.target === id ||
			holderOf(state, action.target)?.id === id
		) {
			return "invalid_value";
		}
	}
	if (mover.kind !== "player" && mover.kind !== "creature") {
		return "invalid_value";
	}
	if (isDefeated(mover)) return "invalid_value";
	if (
		action.type === "step" &&
		(action.tiles < STEP_TILES_MIN || action.tiles > STEP_TILES_MAX)
	) {
		return "invalid_value";
	}
	const path =
		action.type === "move_to"
			? findPath(state, id, action.target)
			: stepPath(state, id, action.direction, action.tiles);
	if (!path) return "no_path";
	const walked = walk(state, id, path);
	const moved = mover.kind === "creature" ? mover.creature : state.player;
	const stop = walked.path.at(-1) ?? moved.position;
	if (mover.kind === "creature" && wouldTrapPlayer(state, id, stop)) {
		return "would_trap_player";
	}
	return (t, entry) => {
		entry.path = walked.path;
		moved.position = stop;
		for (const pathIndex of walked.hazardEntries) {
			t.events.push(effect("hazard", id, { amount: HAZARD_DAMAGE, pathIndex }));
		}
		moved.health = walked.health;
		if (mover.kind === "creature") defeatIfDown(t, mover.creature);
		else checkLoss(t);
	};
};
