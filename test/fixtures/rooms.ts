import type { HeldItem, RoomState } from "#rules/room.ts";
import { roomFromMap } from "../room-map.ts";

/** The names a model needs to map a player's words to identifiers. */
export type RoomContent = {
	theme: string;
	creatures: Record<string, { name: string; tag: string; personality: string }>;
	/** Board items, held items, inventory items and the key. */
	items: Record<string, { name: string }>;
};

const player = { gold: 5 };
const kit: HeldItem[] = [
	{ id: "i1", effect: "heal" },
	{ id: "i2", effect: "heal" },
];
const kitNames = {
	i1: { name: "healing potion" },
	i2: { name: "stale croissant" },
};

const tollgate = {
	state: roomFromMap(
		[
			"############",
			"#....#.....#",
			"#.P..#....1#",
			"#......~...X",
			"#....#.....#",
			"#..2.#..a..#",
			"#....#.....#",
			"############",
		],
		{
			depth: 1,
			player,
			inventory: kit,
			creatures: {
				1: { gold: 8 },
				2: { disposition: "neutral", gold: 12 },
			},
			items: [
				{ id: "i3", effect: "harm", at: "a" },
				{ id: "i4", effect: "trinket", holder: "c2" },
			],
		},
	),
	content: {
		theme: "goblin toll gate",
		creatures: {
			c1: {
				name: "Grubnik",
				tag: "goblin toll keeper",
				personality: "Bored, greedy and proud of his tiny uniform.",
			},
			c2: {
				name: "Madame Pym",
				tag: "travelling merchant",
				personality: "Polite to anyone with coins, deaf to anyone without.",
			},
		},
		items: {
			...kitNames,
			i3: { name: "firecracker" },
			i4: { name: "silver bell" },
		},
	},
};

const crypt = {
	state: roomFromMap(
		[
			"############",
			"#P...#.....#",
			"#....#..k..#",
			"#...1#.....#",
			"#....~.....#",
			"#....#.....#",
			"#.2..#.a...#",
			"#########X##",
		],
		{
			depth: 2,
			obstacle: "lock",
			ref: "i3",
			player,
			inventory: kit,
			creatures: {
				1: { health: 2, gold: 3 },
				2: { disposition: "neutral", gold: 10 },
			},
			items: [
				{ id: "i3", effect: "key", at: "k" },
				{ id: "i4", effect: "trinket", at: "a" },
				{ id: "i5", effect: "heal", holder: "c2" },
			],
		},
	),
	content: {
		theme: "damp family crypt",
		creatures: {
			c1: {
				name: "Sir Rattles",
				tag: "restless skeleton",
				personality: "Still fighting a war that ended three centuries ago.",
			},
			c2: {
				name: "Old Marrow",
				tag: "lonely ghost",
				personality: "Sighs a lot and would love some company.",
			},
		},
		items: {
			...kitNames,
			i3: { name: "rusty key" },
			i4: { name: "cracked urn" },
			i5: { name: "vial of mist" },
		},
	},
};

const kitchen = {
	state: roomFromMap(
		[
			"#####X######",
			"#.....1....#",
			"#..........#",
			"#...##.....#",
			"#..2...~...#",
			"#........3.#",
			"#a....P...b#",
			"############",
		],
		{
			depth: 3,
			player,
			inventory: kit,
			creatures: {
				1: { health: 7, gold: 15 },
				2: { health: 2 },
				3: { disposition: "neutral", gold: 6 },
			},
			items: [
				{ id: "i3", effect: "harm", at: "a" },
				{ id: "i4", effect: "heal", at: "b" },
				{ id: "i5", effect: "trinket", holder: "c3" },
			],
		},
	),
	content: {
		theme: "ogre's greasy kitchen",
		creatures: {
			c1: {
				name: "Chef Gristle",
				tag: "ogre cook",
				personality: "Takes every remark about his soup personally.",
			},
			c2: {
				name: "Nibbles",
				tag: "angry rat",
				personality: "Small, furious and convinced the kitchen is his.",
			},
			c3: {
				name: "Beatrix",
				tag: "scullery maid",
				personality: "Overworked, dry-witted and looking for a way out.",
			},
		},
		items: {
			...kitNames,
			i3: { name: "throwing knife" },
			i4: { name: "honey cake" },
			i5: { name: "wooden spoon" },
		},
	},
};

const library = {
	state: roomFromMap(
		[
			"############",
			"#P.......~.#",
			"#.########.#",
			"#..........#",
			"#....2.....#",
			"#.k......1.#",
			"#......a...#",
			"##########X#",
		],
		{
			depth: 4,
			obstacle: "lock",
			ref: "i3",
			player,
			inventory: kit,
			creatures: {
				1: { gold: 5 },
				2: { disposition: "neutral", gold: 20 },
			},
			items: [
				{ id: "i3", effect: "key", at: "k" },
				{ id: "i4", effect: "harm", at: "a" },
				{ id: "i5", effect: "trinket", holder: "c2" },
			],
		},
	),
	content: {
		theme: "overdue library",
		creatures: {
			c1: {
				name: "Quillon",
				tag: "bookwyrm",
				personality: "Eats poetry and bites anyone who folds a page.",
			},
			c2: {
				name: "Miss Hush",
				tag: "librarian",
				personality: "Whispers everything, including her threats.",
			},
		},
		items: {
			...kitNames,
			i3: { name: "brass key" },
			i4: { name: "inkwell bomb" },
			i5: { name: "reading glasses" },
		},
	},
};

const storeroom = {
	state: roomFromMap(
		[
			"############",
			"#...#......#",
			"#.P.#..k...#",
			"#.......~..#",
			"#...#......#",
			"#...#..1...#",
			"#.a.#......#",
			"#########X##",
		],
		{
			depth: 4,
			obstacle: "lock",
			ref: "i7",
			player,
			inventory: [
				...kit,
				{ id: "i3", effect: "heal" },
				{ id: "i4", effect: "harm" },
				{ id: "i5", effect: "trinket" },
				{ id: "i6", effect: "trinket" },
			],
			creatures: { 1: { gold: 9 } },
			items: [
				{ id: "i7", effect: "key", at: "k" },
				{ id: "i8", effect: "heal", at: "a" },
			],
		},
	),
	content: {
		theme: "cluttered storeroom",
		creatures: {
			c1: {
				name: "Trunk",
				tag: "hungry mimic",
				personality: "Pretends to be a chest and is offended when it works.",
			},
		},
		items: {
			...kitNames,
			i3: { name: "herbal tea" },
			i4: { name: "fire flask" },
			i5: { name: "lucky sock" },
			i6: { name: "brass button" },
			i7: { name: "iron key" },
			i8: { name: "jar of pickles" },
		},
	},
};

const throne = {
	state: roomFromMap(
		[
			"############",
			"#....##....#",
			"#P.........#",
			"#....##..1.X",
			"#....##.~..#",
			"#.a......2.#",
			"#....##....#",
			"############",
		],
		{
			depth: 5,
			player,
			inventory: kit,
			creatures: {
				1: { health: 7, gold: 20 },
				2: { disposition: "friendly", gold: 2 },
			},
			items: [
				{ id: "i3", effect: "harm", at: "a" },
				{ id: "i4", effect: "trinket", holder: "c1" },
			],
		},
	),
	content: {
		theme: "throne of the dread king",
		creatures: {
			c1: {
				name: "Vexmoor",
				tag: "dread king",
				personality: "Grand, lonely and very tired of heroes.",
			},
			c2: {
				name: "Pip",
				tag: "court jester",
				personality: "Laughs at everything, the king most of all.",
			},
		},
		items: {
			...kitNames,
			i3: { name: "holy water" },
			i4: { name: "iron crown" },
		},
	},
};

export type RoomName =
	"tollgate" | "crypt" | "kitchen" | "library" | "storeroom" | "throne";

export const rooms: Record<
	RoomName,
	{ state: RoomState; content: RoomContent }
> = { tollgate, crypt, kitchen, library, storeroom, throne };
