import type { RoomDepth } from "#config";
import type { ItemEffect, TileRow } from "#contract/catalogues.ts";
import type { Action } from "#contract/proposal.ts";

/** `[x, y]`, zero-based from the top-left tile; `x` grows east and `y` south (ADR 0006). */
export type Position = [number, number];

/** How a creature treats the player, as `set_disposition` names it. */
export type Disposition = Extract<
	Action,
	{ type: "set_disposition" }
>["disposition"];

/** A creature in the room. */
export type Creature = {
	/** `c<n>`; the number gives the order in which hostile creatures attack. */
	id: string;
	disposition: Disposition;
	position: Position;
	health: number;
	/** A defeated creature stays on its tile and keeps blocking movement. */
	defeated: boolean;
	gold: number;
	/** Ids of the items it holds; each also has an entry in `RoomState.items`. */
	items: string[];
};

/** An item in the room that the player does not hold. */
export type RoomItem = {
	id: string;
	effect: ItemEffect;
	/** `null` while a creature holds the item. */
	position: Position | null;
};

/** An item the player holds, in the inventory or as the key. */
export type HeldItem = { id: string; effect: ItemEffect };

/** The plain data the rules read and return for the room the player is in. */
export type RoomState = {
	/** Which room of the run this is, from 1. */
	depth: RoomDepth;
	/** Rows from the north, indexed `tiles[y][x]`; `GRID_HEIGHT` of them, fewer in test rooms. */
	tiles: TileRow[];
	exit: {
		/** The exit's wall tile. */
		position: Position;
		/** The one floor tile next to the exit, where a move to `exit` ends. */
		reservedTile: Position;
		/** What keeps the exit shut: a guard creature, or a lock that the key opens. */
		obstacle: "guard" | "lock";
		/** The guard's creature id, or the key's item id for a lock. */
		ref: string;
	};
	/** Floor tiles that cost health to whoever enters them. */
	hazards: Position[];
	player: { position: Position; health: number; gold: number };
	creatures: Creature[];
	items: RoomItem[];
	/** The items the player holds, apart from the key, which takes no slot. */
	inventory: HeldItem[];
	/** The key once the player has taken it, otherwise `null`. */
	key: HeldItem | null;
};

/** Compares coordinates; `===` on two positions compares the array references. */
export const samePosition = (a: Position, b: Position) =>
	a[0] === b[0] && a[1] === b[1];

/** The distance between two tiles counted in orthogonal steps, ignoring walls. */
export const manhattan = (a: Position, b: Position) =>
	Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

/** Orthogonal adjacency, which is what "next to" means in the rules. */
export const isNextTo = (a: Position, b: Position) => manhattan(a, b) === 1;

/** The same tile or an orthogonally adjacent one: the reach for an item on the board. */
export const isOnOrNextTo = (a: Position, b: Position) => manhattan(a, b) <= 1;

/** The creature with this id, defeated or not, or `undefined`. */
export const findCreature = (state: RoomState, id: string) =>
	state.creatures.find((creature) => creature.id === id);

/** The item in the room with this id, on the board or held by a creature, or `undefined`. */
export const findRoomItem = (state: RoomState, id: string) =>
	state.items.find((item) => item.id === id);

/** The creature holding this item, or `undefined` if no creature does. */
export const holderOf = (state: RoomState, itemId: string) =>
	state.creatures.find((creature) => creature.items.includes(itemId));
