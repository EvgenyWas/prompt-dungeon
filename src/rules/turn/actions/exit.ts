import { GUARD_RADIUS, ROOMS_PER_RUN } from "#config";
import { PLAYER_ID } from "#contract/catalogues.ts";
import type { ReasonCode } from "#contract/reason-codes.ts";
import {
	findCreature,
	isNextTo,
	manhattan,
	type RoomState,
} from "#rules/room.ts";
import { effect } from "#rules/turn/effects.ts";
import type { Plan } from "#rules/turn/types.ts";

/**
 * Whether nothing stops the exit from opening: for a lock, the player holds the key; for a guard,
 * it is gone, defeated, not hostile or more than `GUARD_RADIUS` from the exit tile. The player
 * being next to the exit is tested separately.
 */
export const isObstacleCleared = (state: RoomState) => {
	if (state.exit.obstacle === "lock") return state.key !== null;
	const guard = findCreature(state, state.exit.ref);
	return (
		!guard ||
		guard.defeated ||
		guard.disposition !== "hostile" ||
		manhattan(guard.position, state.exit.position) > GUARD_RADIUS
	);
};

export const planOpenExit = (state: RoomState): ReasonCode | Plan => {
	const player = state.player.position;
	if (!isNextTo(player, state.exit.position)) return "out_of_reach";
	if (!isObstacleCleared(state)) return "obstacle_not_cleared";
	return (t) => {
		if (t.state.depth >= ROOMS_PER_RUN) {
			t.events.push(effect("won", PLAYER_ID));
			t.ended = "won";
			return;
		}
		const key = t.state.exit.obstacle === "lock" ? t.state.key : null;
		t.state.key = key ? null : t.state.key;
		t.events.push(effect("transition", key?.id ?? null));
		t.ended = "exit_opened";
	};
};
