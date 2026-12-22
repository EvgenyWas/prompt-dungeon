import { HAZARD_DAMAGE, STEP_TILES_MAX, STEP_TILES_MIN } from "#config";
import { PLAYER_ID } from "#contract/catalogues.ts";
import type { ReasonCode } from "#contract/reason-codes.ts";
import { findPath, stepPath, walk, wouldTrapPlayer } from "#rules/movement.ts";
import {
	type Creature,
	findCreature,
	holderOf,
	type Position,
	type RoomState,
} from "#rules/room.ts";
import { checkLoss, defeatIfDown, effect } from "#rules/turn/effects.ts";
import { isDefeated, kindOf } from "#rules/turn/lookup.ts";
import type { ActionOf, Plan } from "#rules/turn/types.ts";

const moverStop = (state: RoomState, mover: string, path: Position[]) => {
	const walked = walk(state, mover, path);
	const start =
		mover === PLAYER_ID
			? state.player.position
			: (findCreature(state, mover) as Creature).position;
	return { walked, stop: walked.path.at(-1) ?? start };
};

export const planMove = (
	state: RoomState,
	action: ActionOf<"move_to" | "step">,
): ReasonCode | Plan => {
	const mover = action.entity;
	const moverKind = kindOf(state, mover);
	if (!moverKind) return "unknown_reference";
	if (action.type === "move_to") {
		const targetKind = kindOf(state, action.target);
		if (!targetKind) return "unknown_reference";
		if (
			targetKind === "inventory_item" ||
			action.target === mover ||
			holderOf(state, action.target)?.id === mover
		) {
			return "invalid_value";
		}
	}
	if (moverKind !== "player" && moverKind !== "creature") {
		return "invalid_value";
	}
	if (isDefeated(state, mover)) return "invalid_value";
	if (
		action.type === "step" &&
		(action.tiles < STEP_TILES_MIN || action.tiles > STEP_TILES_MAX)
	) {
		return "invalid_value";
	}
	const path =
		action.type === "move_to"
			? findPath(state, mover, action.target)
			: stepPath(state, mover, action.direction, action.tiles);
	if (!path) return "no_path";
	const { walked, stop } = moverStop(state, mover, path);
	if (moverKind === "creature" && wouldTrapPlayer(state, mover, stop)) {
		return "would_trap_player";
	}
	return (t, entry) => {
		entry.path = walked.path;
		const moved =
			mover === PLAYER_ID
				? t.state.player
				: (findCreature(t.state, mover) as Creature);
		moved.position = stop;
		for (const pathIndex of walked.hazardEntries) {
			t.events.push(
				effect("hazard", mover, { amount: HAZARD_DAMAGE, pathIndex }),
			);
		}
		moved.health = walked.health;
		if (mover === PLAYER_ID) checkLoss(t);
		else defeatIfDown(t, moved as Creature);
	};
};
