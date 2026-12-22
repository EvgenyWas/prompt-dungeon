import { HAZARD_DAMAGE } from "#config";
import { EXIT_ID, PLAYER_ID, TILE } from "#contract/catalogues.ts";
import type { Action } from "#contract/proposal.ts";
import {
	findCreature,
	findRoomItem,
	holderOf,
	type Position,
	type RoomState,
	samePosition,
} from "#rules/room.ts";

/** A `step` direction; `north` is towards smaller `y` (ADR 0006). */
export type Direction = Extract<Action, { type: "step" }>["direction"];

const DELTA: Record<Direction, Position> = {
	north: [0, -1],
	east: [1, 0],
	south: [0, 1],
	west: [-1, 0],
};
const SEARCH_ORDER = [DELTA.north, DELTA.east, DELTA.south, DELTA.west];

const add = (p: Position, d: Position): Position => [p[0] + d[0], p[1] + d[1]];
const tileKey = (p: Position) => `${p[0]},${p[1]}`;

const moverPosition = (state: RoomState, mover: string) =>
	mover === PLAYER_ID
		? state.player.position
		: findCreature(state, mover)?.position;

/**
 * Whether `p` blocks a move by `mover`: off the grid, a wall, the exit tile, the player or any
 * creature, defeated ones included. The mover's own tile does not block it.
 */
export const isBlocked = (state: RoomState, p: Position, mover: string) =>
	state.tiles[p[1]]?.[p[0]] !== TILE.floor ||
	(mover !== PLAYER_ID && samePosition(state.player.position, p)) ||
	state.creatures.some(
		(creature) => creature.id !== mover && samePosition(creature.position, p),
	);

const endTiles = (
	state: RoomState,
	mover: string,
	target: string,
): Position[] => {
	if (target === EXIT_ID) return [state.exit.reservedTile];
	const item = findRoomItem(state, target);
	if (item?.position) return [item.position];
	const entity = item ? holderOf(state, target)?.id : target;
	if (entity === undefined || entity === mover) return [];
	const anchor =
		entity === PLAYER_ID
			? state.player.position
			: findCreature(state, entity)?.position;
	return anchor ? SEARCH_ORDER.map((d) => add(anchor, d)) : [];
};

/**
 * The breadth-first path of ADR 0006 from `mover` to the first free end tile of `target`,
 * without the start tile; `[]` when the mover already stands on an end tile, `null` when no
 * free end tile can be reached, the mover or target is unknown, or the target is the mover or
 * an item it holds. The caller checks kinds and references first, so `null` there is `no_path`.
 */
export const findPath = (
	state: RoomState,
	mover: string,
	target: string,
): Position[] | null => {
	const start = moverPosition(state, mover);
	if (!start) return null;
	const ends = new Set(
		endTiles(state, mover, target)
			.filter((p) => !isBlocked(state, p, mover))
			.map(tileKey),
	);
	if (ends.has(tileKey(start))) return [];

	const cameFrom = new Map<string, Position | null>([[tileKey(start), null]]);
	const queue: Position[] = [start];
	for (let head = 0; head < queue.length; head += 1) {
		const current = queue[head] as Position;
		for (const delta of SEARCH_ORDER) {
			const next = add(current, delta);
			if (cameFrom.has(tileKey(next)) || isBlocked(state, next, mover)) {
				continue;
			}
			cameFrom.set(tileKey(next), current);
			if (ends.has(tileKey(next))) {
				const path: Position[] = [next];
				for (
					let back = cameFrom.get(tileKey(next));
					back && !samePosition(back, start);
					back = cameFrom.get(tileKey(back))
				) {
					path.unshift(back);
				}
				return path;
			}
			queue.push(next);
		}
	}
	return null;
};

/**
 * The tiles a `step` of `tiles` (already within `STEP_TILES_MIN..STEP_TILES_MAX`) enters, as far
 * as free tiles allow; `null` when the first tile is blocked or the mover is unknown.
 */
export const stepPath = (
	state: RoomState,
	mover: string,
	direction: Direction,
	tiles: number,
): Position[] | null => {
	let current = moverPosition(state, mover);
	if (!current) return null;
	const path: Position[] = [];
	for (let i = 0; i < tiles; i += 1) {
		const next = add(current, DELTA[direction]);
		if (isBlocked(state, next, mover)) break;
		path.push(next);
		current = next;
	}
	return path.length > 0 ? path : null;
};

/**
 * Where a mover following `path` actually stops: the path up to the hazard tile where its
 * health reaches 0, or the whole path. `hazardEntries` are indices into the walked path, and
 * `health` is what the mover has left. `mover` must be the player or a creature in the room.
 * The state is not changed.
 */
export const walk = (state: RoomState, mover: string, path: Position[]) => {
	let health =
		mover === PLAYER_ID
			? state.player.health
			: (findCreature(state, mover)?.health ?? 0);
	const hazardEntries: number[] = [];
	for (const [index, tile] of path.entries()) {
		if (!state.hazards.some((hazard) => samePosition(hazard, tile))) continue;
		health = Math.max(0, health - HAZARD_DAMAGE);
		hazardEntries.push(index);
		if (health === 0) {
			return { path: path.slice(0, index + 1), hazardEntries, health };
		}
	}
	return { path, hazardEntries, health };
};

const reachableByPlayer = (state: RoomState) => {
	const start = state.player.position;
	const seen = new Set([tileKey(start)]);
	const queue: Position[] = [start];
	for (let head = 0; head < queue.length; head += 1) {
		for (const delta of SEARCH_ORDER) {
			const next = add(queue[head] as Position, delta);
			if (seen.has(tileKey(next)) || isBlocked(state, next, PLAYER_ID)) {
				continue;
			}
			seen.add(tileKey(next));
			queue.push(next);
		}
	}
	return seen;
};

/**
 * ADR 0006 "no trapping": a creature stopping on `stop` would trap the player if `stop` is the
 * reserved exit tile, or if the reserved exit tile or the key's board tile would then be out of
 * the player's reach, with every creature, defeated ones included, blocking.
 */
export const wouldTrapPlayer = (
	state: RoomState,
	creatureId: string,
	stop: Position,
) => {
	if (samePosition(stop, state.exit.reservedTile)) return true;
	const after: RoomState = {
		...state,
		creatures: state.creatures.map((creature) =>
			creature.id === creatureId ? { ...creature, position: stop } : creature,
		),
	};
	const reachable = reachableByPlayer(after);
	const keyTile =
		state.exit.obstacle === "lock"
			? findRoomItem(state, state.exit.ref)?.position
			: null;
	return (
		!reachable.has(tileKey(state.exit.reservedTile)) ||
		(keyTile != null && !reachable.has(tileKey(keyTile)))
	);
};
