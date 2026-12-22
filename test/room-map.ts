import { PLAYER_MAX_HP } from "#config";
import { type ItemEffect, TILE, tileRow } from "#contract/catalogues.ts";
import type {
	Creature,
	HeldItem,
	Position,
	RoomItem,
	RoomState,
} from "#rules/room.ts";

type Options = {
	depth?: number;
	obstacle?: "guard" | "lock";
	ref?: string;
	player?: Partial<RoomState["player"]>;
	creatures?: Record<string, Partial<Omit<Creature, "id" | "position">>>;
	items?: { id: string; effect: ItemEffect; at?: string; holder?: string }[];
	inventory?: HeldItem[];
	key?: HeldItem | null;
};

/**
 * Builds a room from a map: `#` wall, `.` floor, `X` exit, `P` player, `~` hazard on floor,
 * a digit `n` creature `c<n>`, and any other lowercase letter a board item named by `items[].at`.
 * The reserved exit tile is the exit's one floor neighbour.
 *
 * A creature exists only if `options.creatures` has an entry for its digit (`{}` will do). Throws
 * on any character the map and `options` do not account for, on a holder that is not a creature,
 * and unless each placed thing is drawn exactly once. Unless `options` says otherwise the room is
 * at depth 1, creatures are hostile with 4 health and no gold or items, the exit is guarded by
 * `c1`, and the player has full health, no gold, an empty inventory and no key.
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
	const reservedTile = (
		[
			[exit[0], exit[1] - 1],
			[exit[0] + 1, exit[1]],
			[exit[0], exit[1] + 1],
			[exit[0] - 1, exit[1]],
		] as Position[]
	).find(([x, y]) => {
		const c = map[y]?.[x];
		return c !== undefined && c !== TILE.wall && c !== TILE.exit;
	});
	if (!reservedTile) throw new Error("exit has no floor neighbour");

	const creatures: Creature[] = Object.entries(options.creatures ?? {})
		.map(([digit, fields]) => ({
			id: `c${digit}`,
			disposition: "hostile" as const,
			health: 4,
			defeated: false,
			gold: 0,
			items: [],
			...fields,
			position: only(digit),
		}))
		.sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));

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
