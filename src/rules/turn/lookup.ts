import { EXIT_ID, PLAYER_ID } from "#contract/catalogues.ts";
import {
	type Creature,
	findCreature,
	findRoomItem,
	type Position,
	type RoomItem,
	type RoomState,
} from "#rules/room.ts";

/** What an identifier names in the room, with the thing itself where the rules read it. */
export type Entity =
	| { kind: "player" }
	| { kind: "exit" }
	| { kind: "creature"; creature: Creature }
	/** An item lying on the board, at `position`. */
	| { kind: "board_item"; item: RoomItem; position: Position }
	| { kind: "held_item"; item: RoomItem }
	| { kind: "inventory_item" };

export const findEntity = (state: RoomState, id: string): Entity | null => {
	if (id === PLAYER_ID) return { kind: "player" };
	if (id === EXIT_ID) return { kind: "exit" };
	const creature = findCreature(state, id);
	if (creature) return { kind: "creature", creature };
	const item = findRoomItem(state, id);
	if (item) {
		return item.position
			? { kind: "board_item", item, position: item.position }
			: { kind: "held_item", item };
	}
	if (state.key?.id === id || state.inventory.some((held) => held.id === id)) {
		return { kind: "inventory_item" };
	}
	return null;
};

export const isKey = (state: RoomState, id: string) =>
	state.key?.id === id || findRoomItem(state, id)?.effect === "key";

export const itemEffect = (state: RoomState, id: string) =>
	findRoomItem(state, id)?.effect ??
	state.inventory.find((held) => held.id === id)?.effect;

export const inInventory = (state: RoomState, id: string) =>
	state.inventory.some((held) => held.id === id);

export const isDefeated = (entity: Entity) =>
	entity.kind === "creature" && entity.creature.defeated;

export const isItem = ({ kind }: Entity) =>
	kind === "board_item" || kind === "held_item" || kind === "inventory_item";
