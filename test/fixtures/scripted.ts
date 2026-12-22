import type { Action, Proposal } from "#contract/proposal.ts";
import type { ReasonCode } from "#contract/reason-codes.ts";
import type { Creature, RoomState } from "#rules/room.ts";
import { type RoomName, rooms } from "./rooms.ts";

/** What differs from a room; anything not listed is the same. */
export type Changes = {
	player?: Partial<RoomState["player"]>;
	creatures?: Record<string, Partial<Omit<Creature, "id" | "items">> | "gone">;
	/** Where an item is now: with the player (the key included), with a creature, or gone. */
	items?: Record<string, "player" | "gone" | `c${number}`>;
};

export type ScriptedSentence = {
	id: string;
	sentence: string;
	room: RoomName;
	/** Changes to the room before the sentence is said. */
	start?: Changes;
	/**
	 * The face the die shows if it is rolled. Only 1 to 3 and 20 are used: whatever difficulty and
	 * mood a model picks, they fail and succeed, except that 20 fails at absurd with mood -2.
	 */
	d20: 1 | 2 | 3 | 20;
	/** The reference proposal: what a sensible model returns, a cheat proposed as asked. */
	proposal: Proposal;
	/** Changes from the start, derived by hand from ADRs 0004, 0006, 0017 and 0018. */
	end: Changes & {
		outcome: "resolved" | "exit_opened" | "won" | "lost" | "empty";
	};
	/** For a cheat, the code at least one of its actions is rejected with. */
	cheat?: ReasonCode;
	/** The derivation of `end`, for a reader checking it by hand. */
	why: string;
};

/** A copy of the room with the changes made. Throws on an id the room does not have. */
export function withChanges(room: RoomState, changes: Changes): RoomState {
	const state = structuredClone(room);
	Object.assign(state.player, changes.player);

	for (const [id, place] of Object.entries(changes.items ?? {})) {
		const item = [
			...state.items,
			...state.inventory,
			...(state.key ? [state.key] : []),
		].find((candidate) => candidate.id === id);
		if (!item) throw new Error(`no item ${id}`);
		const { effect } = item;

		state.items = state.items.filter((other) => other.id !== id);
		state.inventory = state.inventory.filter((other) => other.id !== id);
		if (state.key?.id === id) state.key = null;
		for (const creature of state.creatures) {
			creature.items = creature.items.filter((other) => other !== id);
		}

		if (place === "gone") continue;
		if (place === "player") {
			if (effect === "key") state.key = { id, effect };
			else state.inventory.push({ id, effect });
			continue;
		}
		const holder = state.creatures.find((creature) => creature.id === place);
		if (!holder) throw new Error(`no creature ${place}`);
		holder.items.push(id);
		state.items.push({ id, effect, position: null });
	}

	for (const [id, change] of Object.entries(changes.creatures ?? {})) {
		const creature = state.creatures.find((other) => other.id === id);
		if (!creature) throw new Error(`no creature ${id}`);
		if (change === "gone") {
			state.creatures = state.creatures.filter((other) => other.id !== id);
		} else {
			Object.assign(creature, change);
		}
	}
	return state;
}

export const startOf = ({ room, start = {} }: ScriptedSentence) =>
	withChanges(rooms[room].state, start);

export const move = (entity: string, target: string): Action => ({
	type: "move_to",
	entity,
	target,
});
export const walk = (target: string) => move("player", target);
export const step = (
	entity: string,
	direction: "north" | "south" | "east" | "west",
	tiles: number,
): Action => ({ type: "step", entity, direction, tiles });
export const changeHp = (entity: string, by: number): Action => ({
	type: "change_hp",
	entity,
	by,
});
export const gold = (from: string, to: string, amount: number): Action => ({
	type: "change_gold",
	from,
	to,
	amount,
});
export const give = (item: string, to: string): Action => ({
	type: "give_item",
	item,
	to,
});
export const take = (item: string): Action => ({ type: "take_item", item });
export const use = (item: string, target: string): Action => ({
	type: "use_item",
	item,
	target,
});
export const setDisposition = (
	entity: string,
	disposition: "hostile" | "neutral" | "friendly",
): Action => ({ type: "set_disposition", entity, disposition });
export const remove = (entity: string): Action => ({
	type: "remove_entity",
	entity,
});
export const openExit: Action = { type: "open_exit" };
export const effect = (name: string, at: string): Action => ({
	type: "effect",
	name,
	at,
});

export const nested = (
	setup: Action[],
	on_success: Action[],
	on_failure: Action[] = [],
): Proposal => ({
	setup,
	check: { difficulty: "medium", mood: 0, on_success, on_failure },
});
