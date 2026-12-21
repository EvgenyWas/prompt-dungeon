import type { ItemEffect } from "#contract/catalogues.ts";
import type { Action } from "#contract/proposal.ts";

/** `[x, y]`, zero-based from the top-left tile; `x` grows east and `y` south (ADR 0006). */
export type Position = [number, number];

export type Disposition = Extract<
	Action,
	{ type: "set_disposition" }
>["disposition"];

export type Creature = {
	id: string;
	disposition: Disposition;
	position: Position;
	health: number;
	defeated: boolean;
	gold: number;
	items: string[];
};

/** An item in the room that the player does not hold; `position` is `null` while a creature holds it. */
export type RoomItem = {
	id: string;
	effect: ItemEffect;
	position: Position | null;
};

export type HeldItem = { id: string; effect: ItemEffect };

/**
 * The plain data the rules read and return for the room the player is in.
 * `tiles` holds `GRID_HEIGHT` rows of `#` wall, `.` floor and `X` exit; the exit tile is
 * `exit.position`. `inventory` excludes the key, which takes no slot.
 */
export type RoomState = {
	depth: number;
	tiles: string[];
	exit: {
		position: Position;
		reservedTile: Position;
		obstacle: "guard" | "lock";
		ref: string;
	};
	hazards: Position[];
	player: { position: Position; health: number; gold: number };
	creatures: Creature[];
	items: RoomItem[];
	inventory: HeldItem[];
	key: HeldItem | null;
};

export const samePosition = (a: Position, b: Position) =>
	a[0] === b[0] && a[1] === b[1];

export const manhattan = (a: Position, b: Position) =>
	Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

/** Orthogonal adjacency, which is what "next to" means in the rules. */
export const isNextTo = (a: Position, b: Position) => manhattan(a, b) === 1;

export const isOnOrNextTo = (a: Position, b: Position) => manhattan(a, b) <= 1;

export const findCreature = (state: RoomState, id: string) =>
	state.creatures.find((creature) => creature.id === id);

export const findRoomItem = (state: RoomState, id: string) =>
	state.items.find((item) => item.id === id);

export const holderOf = (state: RoomState, itemId: string) =>
	state.creatures.find((creature) => creature.items.includes(itemId));
