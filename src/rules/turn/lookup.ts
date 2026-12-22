import { EXIT_ID, PLAYER_ID } from "#contract/catalogues.ts";
import { findCreature, findRoomItem, type RoomState } from "#rules/room.ts";

export type Kind =
	| "player"
	| "exit"
	| "creature"
	| "board_item"
	| "held_item"
	| "inventory_item";

export const kindOf = (state: RoomState, id: string): Kind | null => {
	if (id === PLAYER_ID) return "player";
	if (id === EXIT_ID) return "exit";
	if (findCreature(state, id)) return "creature";
	const item = findRoomItem(state, id);
	if (item) return item.position ? "board_item" : "held_item";
	if (state.key?.id === id || state.inventory.some((held) => held.id === id)) {
		return "inventory_item";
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

export const isDefeated = (state: RoomState, id: string) =>
	findCreature(state, id)?.defeated === true;

export const isItemKind = (kind: Kind) =>
	kind === "board_item" || kind === "held_item" || kind === "inventory_item";
