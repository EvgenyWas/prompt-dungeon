import { sortBy } from "es-toolkit";

import { PLAYER_MAX_HP } from "#config";
import { type ItemEffect, TILE, tileRow } from "#contract/catalogues.ts";
import type {
	Creature,
	HeldItem,
	Position,
	RoomItem,
	RoomState,
} from "#rules/room.ts";

/** What the map cannot draw. */
type Options = {
	/** Defaults to 1. */
	depth?: RoomState["depth"];
	/** Defaults to `guard`. */
	obstacle?: "guard" | "lock";
	/** The exit's `ref`; defaults to `c1`. */
	ref?: string;
	/** Overrides of the player, who has full health and no gold. */
	player?: Partial<RoomState["player"]>;
	/**
	 * Keyed by the digit on the map. A creature exists only if it has an entry (`{}` will do);
	 * it is hostile with 4 health and no gold or items unless the entry says otherwise.
	 */
	creatures?: Record<string, Partial<Omit<Creature, "id" | "position">>>;
	items?: {
		id: string;
		effect: ItemEffect;
		/** The map letter where the item lies; ignored when `holder` is set. */
		at?: string;
		/** The id of the creature that carries the item. */
		holder?: string;
	}[];
	/** Defaults to empty. */
	inventory?: HeldItem[];
	/** The key the player holds; defaults to none. */
	key?: HeldItem | null;
};

/**
 * Builds a room from a map: `#` wall, `.` floor, `X` exit, `P` player, `~` hazard on floor,
 * a digit `n` creature `c<n>`, and any other lowercase letter a board item named by `items[].at`.
 * The reserved exit tile is the exit's one floor neighbour.
 *
 * Throws on any character the map and `options` do not account for, on a holder that is not a
 * creature, and unless each placed thing is drawn exactly once.
 */
export function roomFromMap(map: string[], options: Options = {}): RoomState {
	const find = (char: string) => {
		const found: Position[] = [];
		map.forEach((row, y) => {
			[...row].forEach((c, x) => {
				if (c === char) found.push([x, y]);
			});
		});
		return found;
	};
	const only = (char: string) => {
		const [position, ...others] = find(char);
		if (!position || others.length > 0) {
			throw new Error(`map needs exactly one ${char}`);
		}
		return position;
	};

	const named: string[] = [
		...Object.values(TILE),
		"P",
		"~",
		...Object.keys(options.creatures ?? {}),
		...(options.items ?? []).flatMap(({ at, holder }) =>
			holder ? [] : (at ?? []),
		),
	];
	const legend = new Set(named);
	const twice = named.find((c, index) => named.indexOf(c) !== index);
	if (twice !== undefined) throw new Error(`map uses ${twice} twice`);
	const unknown = [...map.join("")].find((c) => !legend.has(c));
	if (unknown !== undefined) {
		throw new Error(`map has the unknown character ${unknown}`);
	}

	const exit = only(TILE.exit);
	const neighbours: Position[] = [
		[exit[0], exit[1] - 1],
		[exit[0] + 1, exit[1]],
		[exit[0], exit[1] + 1],
		[exit[0] - 1, exit[1]],
	];
	const reservedTile = neighbours.find(([x, y]) => {
		const c = map[y]?.[x];
		return c !== undefined && c !== TILE.wall && c !== TILE.exit;
	});
	if (!reservedTile) throw new Error("exit has no floor neighbour");

	const drawn = Object.entries(options.creatures ?? {}).map(
		([digit, fields]): Creature => ({
			id: `c${digit}`,
			disposition: "hostile",
			health: 4,
			defeated: false,
			gold: 0,
			items: [],
			...fields,
			position: only(digit),
		}),
	);
	const creatures = sortBy(drawn, [({ id }) => Number(id.slice(1))]);

	const items: RoomItem[] = (options.items ?? []).map(
		({ id, effect, at, holder }) => {
			if (holder) {
				const creature = creatures.find((c) => c.id === holder);
				if (!creature) throw new Error(`no creature ${holder} for ${id}`);
				creature.items.push(id);
				return { id, effect, position: null };
			}
			return { id, effect, position: only(at ?? "") };
		},
	);

	return {
		depth: options.depth ?? 1,
		tiles: map.map((row) =>
			tileRow(
				[...row].map((c) =>
					c === TILE.wall || c === TILE.exit ? c : TILE.floor,
				),
			),
		),
		exit: {
			position: exit,
			reservedTile,
			obstacle: options.obstacle ?? "guard",
			ref: options.ref ?? "c1",
		},
		hazards: find("~"),
		player: {
			position: only("P"),
			health: PLAYER_MAX_HP,
			gold: 0,
			...options.player,
		},
		creatures,
		items,
		inventory: options.inventory ?? [],
		key: options.key ?? null,
	};
}
