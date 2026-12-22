import { describe, expect, test } from "vitest";

import {
	CREATURE_GOLD_MAX,
	CREATURE_GOLD_MIN,
	CREATURES_PER_ROOM,
	FINAL_GUARDIAN_TIER,
	HEALTH_TIER_HP,
	INTRO_MAX_CHARS,
	ITEMS_PER_ROOM,
	NAME_MAX_CHARS,
	PERSONALITY_MAX_CHARS,
	ROOMS_PER_RUN,
} from "#config";
import {
	CREATURE_SPRITES,
	HAZARDS,
	ITEM_EFFECTS,
	ITEM_SPRITES,
} from "#contract/catalogues.ts";
import type { RoomManifest } from "#contract/room-manifest.ts";
import { validateManifest } from "#rules/manifest.ts";

type Creature = RoomManifest["creatures"][number];
type Item = RoomManifest["items"][number];

const creature = (over: Partial<Creature> = {}): Creature => ({
	key: "grim",
	name: "Grimjaw",
	tag: "bored guard",
	sprite: "goblin",
	disposition: "hostile",
	personality: "Would rather be napping.",
	tier: "normal",
	gold: 3,
	...over,
});
const item = (over: Partial<Item> = {}): Item => ({
	key: "brew",
	name: "Red brew",
	sprite: "potion",
	effect: "heal",
	...over,
});
const rustyKey = (over: Partial<Item> = {}) =>
	item({ key: "rusty", sprite: "key", effect: "key", ...over });
// Valid entries placed first, so a validator that reads only index 0 fails.
const bystander = (over: Partial<Creature> = {}) =>
	creature({ key: "snik", disposition: "friendly", tier: "weak", ...over });
const spareItem = item({ key: "crumb" });

const guardRoom = (over: Partial<RoomManifest> = {}): RoomManifest => ({
	theme: "Cellar",
	intro: "Barrels line the walls.",
	hazard: "spikes",
	creatures: [bystander(), creature()],
	items: [spareItem, item()],
	obstacle: { kind: "guard", ref: "grim" },
	...over,
});
const lockRoom = (over: Partial<RoomManifest> = {}) =>
	guardRoom({
		items: [spareItem, rustyKey()],
		obstacle: { kind: "lock", ref: "rusty" },
		...over,
	});
const withCreature = (over: Partial<Creature>) =>
	guardRoom({ creatures: [bystander(), creature(over)] });
const withItem = (over: Partial<Item>) =>
	guardRoom({ items: [spareItem, item(over)] });

const broken = (input: unknown, depth = 1) => {
	const result = validateManifest(input, depth);
	return result.ok ? [] : result.broken;
};

const extras = <T>(count: number, make: (key: string) => T) =>
	Array.from({ length: count }, (_, i) => make(`extra${i}`));
const creatureCount = (count: number) =>
	extras(count, (key) => creature({ key }));
const itemCount = (count: number) => extras(count, (key) => item({ key }));

test.each([
	{ name: "a guard room", input: guardRoom() },
	{ name: "a lock room", input: lockRoom() },
])("returns $name as the typed manifest", ({ input }) => {
	expect(validateManifest(input, 1)).toEqual({ ok: true, manifest: input });
});

describe("schema", () => {
	test("accepts a manifest of the right shape", () => {
		expect(broken(guardRoom())).toEqual([]);
	});

	test.each([
		{ name: "a non-object", input: "a cellar" },
		{ name: "a missing field", input: { ...guardRoom(), theme: undefined } },
		{
			name: "a shape failure that also breaks rules",
			input: { ...guardRoom({ hazard: "lava" }), extra: true },
		},
	])("reports only schema for $name", ({ input }) => {
		expect(broken(input)).toEqual(["schema"]);
	});
});

describe("creature_count", () => {
	test.each([CREATURES_PER_ROOM.min, CREATURES_PER_ROOM.max])(
		"accepts %d creatures",
		(count) => {
			const input = lockRoom({ creatures: creatureCount(count) });
			expect(broken(input)).toEqual([]);
		},
	);

	test.each([CREATURES_PER_ROOM.min - 1, CREATURES_PER_ROOM.max + 1])(
		"rejects %d creatures",
		(count) => {
			const input = lockRoom({ creatures: creatureCount(count) });
			expect(broken(input)).toEqual(["creature_count"]);
		},
	);
});

describe("item_count", () => {
	test.each([ITEMS_PER_ROOM.min, ITEMS_PER_ROOM.max])(
		"accepts %d items",
		(count) => {
			expect(broken(guardRoom({ items: itemCount(count) }))).toEqual([]);
		},
	);

	test.each([ITEMS_PER_ROOM.min - 1, ITEMS_PER_ROOM.max + 1])(
		"rejects %d items",
		(count) => {
			const input = guardRoom({ items: itemCount(count) });
			expect(broken(input)).toEqual(["item_count"]);
		},
	);
});

describe("name_length", () => {
	const fields = [
		{ field: "theme", build: (theme: string) => guardRoom({ theme }) },
		{
			field: "creature name",
			build: (name: string) => withCreature({ name }),
		},
		{ field: "role tag", build: (tag: string) => withCreature({ tag }) },
		{ field: "item name", build: (name: string) => withItem({ name }) },
		{ field: "item key", build: (key: string) => withItem({ key }) },
		{
			field: "creature key",
			build: (key: string) =>
				guardRoom({
					creatures: [bystander(), creature({ key })],
					obstacle: { kind: "guard", ref: key },
				}),
		},
	];

	test.each(fields)("accepts a $field at the limit", ({ build }) => {
		expect(broken(build("x".repeat(NAME_MAX_CHARS)))).toEqual([]);
	});

	test.each(fields)("rejects a $field one past the limit", ({ build }) => {
		expect(broken(build("x".repeat(NAME_MAX_CHARS + 1)))).toEqual([
			"name_length",
		]);
	});

	test("counts code points, not UTF-16 units", () => {
		const theme = "\u{1F409}".repeat(NAME_MAX_CHARS);
		expect(broken(guardRoom({ theme }))).toEqual([]);
		expect(broken(guardRoom({ theme: `${theme}x` }))).toEqual(["name_length"]);
	});
});

describe("personality_length", () => {
	test("accepts a line at the limit", () => {
		const personality = "\u{1F409}".repeat(PERSONALITY_MAX_CHARS);
		expect(broken(withCreature({ personality }))).toEqual([]);
	});

	test("rejects a line one past the limit", () => {
		const personality = "x".repeat(PERSONALITY_MAX_CHARS + 1);
		expect(broken(withCreature({ personality }))).toEqual([
			"personality_length",
		]);
	});
});

describe("intro_length", () => {
	test("accepts an intro at the limit", () => {
		const intro = "\u{1F409}".repeat(INTRO_MAX_CHARS);
		expect(broken(guardRoom({ intro }))).toEqual([]);
	});

	test("rejects an intro one past the limit", () => {
		const intro = "x".repeat(INTRO_MAX_CHARS + 1);
		expect(broken(guardRoom({ intro }))).toEqual(["intro_length"]);
	});
});

describe("unique_keys", () => {
	test("accepts distinct keys", () => {
		expect(broken(guardRoom())).toEqual([]);
	});

	test.each([
		{
			name: "two creatures",
			input: guardRoom({ creatures: [bystander(), creature(), creature()] }),
		},
		{
			name: "two items",
			input: guardRoom({ items: [spareItem, item(), item()] }),
		},
		{ name: "a creature and an item", input: withItem({ key: "grim" }) },
	])("rejects a key shared by $name", ({ input }) => {
		expect(broken(input)).toEqual(["unique_keys"]);
	});
});

describe("gold_range", () => {
	test.each([CREATURE_GOLD_MIN, CREATURE_GOLD_MAX])("accepts %d", (gold) => {
		expect(broken(withCreature({ gold }))).toEqual([]);
	});

	test.each([CREATURE_GOLD_MIN - 1, CREATURE_GOLD_MAX + 1])(
		"rejects %d",
		(gold) => {
			expect(broken(withCreature({ gold }))).toEqual(["gold_range"]);
		},
	);
});

describe("creature_sprite", () => {
	test.each(CREATURE_SPRITES)("accepts %s", (sprite) => {
		expect(broken(withCreature({ sprite }))).toEqual([]);
	});

	test.each(["dragon_king", ITEM_SPRITES[0]])("rejects %s", (sprite) => {
		expect(broken(withCreature({ sprite }))).toEqual(["creature_sprite"]);
	});
});

describe("item_sprite", () => {
	test.each(ITEM_SPRITES)("accepts %s", (sprite) => {
		expect(broken(withItem({ sprite }))).toEqual([]);
	});

	test.each(["nuclear_bomb", CREATURE_SPRITES[0]])("rejects %s", (sprite) => {
		expect(broken(withItem({ sprite }))).toEqual(["item_sprite"]);
	});
});

describe("hazard", () => {
	test.each(HAZARDS)("accepts %s", (hazard) => {
		expect(broken(guardRoom({ hazard }))).toEqual([]);
	});

	test("rejects an identifier outside the catalogue", () => {
		expect(broken(guardRoom({ hazard: "lava_shark" }))).toEqual(["hazard"]);
	});
});

describe("item_effect", () => {
	test.each(ITEM_EFFECTS.filter((effect) => effect !== "key"))(
		"accepts %s",
		(effect) => {
			expect(broken(withItem({ effect }))).toEqual([]);
		},
	);

	test("accepts key on a lock's item", () => {
		expect(broken(lockRoom())).toEqual([]);
	});

	test("rejects an identifier outside the catalogue", () => {
		expect(broken(withItem({ effect: "teleport" }))).toEqual(["item_effect"]);
	});
});

describe("health_tier", () => {
	test.each(Object.keys(HEALTH_TIER_HP))("accepts %s", (tier) => {
		expect(broken(withCreature({ tier }))).toEqual([]);
	});

	test.each(["mighty", "toString"])("rejects %s", (tier) => {
		expect(broken(withCreature({ tier }))).toEqual(["health_tier"]);
	});
});

describe("obstacle_ref", () => {
	test("accepts a guard naming a creature and a lock naming an item", () => {
		expect(broken(guardRoom())).toEqual([]);
		expect(broken(lockRoom())).toEqual([]);
	});

	test.each(["nobody", "brew"])("rejects a guard naming %s", (ref) => {
		const input = guardRoom({ obstacle: { kind: "guard", ref } });
		expect(broken(input)).toEqual(["obstacle_ref"]);
	});

	test.each(["nothing", "grim"])("rejects a lock naming %s", (ref) => {
		const input = lockRoom({
			items: [spareItem, item()],
			obstacle: { kind: "lock", ref },
		});
		expect(broken(input)).toEqual(["obstacle_ref"]);
	});
});

describe("guard_hostile", () => {
	test("accepts a hostile guard beside a friendly creature", () => {
		expect(broken(guardRoom())).toEqual([]);
	});

	test.each(["neutral", "friendly"] as const)(
		"rejects a %s guard",
		(disposition) => {
			expect(broken(withCreature({ disposition }))).toEqual(["guard_hostile"]);
		},
	);
});

describe("lock_item_key", () => {
	test("accepts a lock whose item is a key", () => {
		expect(broken(lockRoom())).toEqual([]);
	});

	test("rejects a lock whose item is not a key", () => {
		const items = [spareItem, rustyKey({ effect: "trinket" })];
		const input = lockRoom({ items });
		expect(broken(input)).toEqual(["lock_item_key"]);
	});
});

describe("extra_key", () => {
	test("accepts other items beside the lock's key", () => {
		expect(broken(lockRoom())).toEqual([]);
	});

	test("rejects a second key in a lock room", () => {
		const items = [spareItem, rustyKey(), rustyKey({ key: "spare" })];
		expect(broken(lockRoom({ items }))).toEqual(["extra_key"]);
	});

	test("rejects a key in a guard room", () => {
		const input = guardRoom({ items: [spareItem, rustyKey()] });
		expect(broken(input)).toEqual(["extra_key"]);
	});
});

describe("item_holder", () => {
	test("accepts a holder that is a creature of the manifest", () => {
		expect(broken(withItem({ holder: "grim" }))).toEqual([]);
	});

	test.each(["nobody", "brew", ""])("rejects the holder %j", (holder) => {
		expect(broken(withItem({ holder }))).toEqual(["item_holder"]);
	});
});

describe("key_held", () => {
	test("accepts a held item beside an unheld key", () => {
		const items = [item({ holder: "grim" }), rustyKey()];
		expect(broken(lockRoom({ items }))).toEqual([]);
	});

	test("rejects a held key", () => {
		const items = [spareItem, rustyKey({ holder: "grim" })];
		expect(broken(lockRoom({ items }))).toEqual(["key_held"]);
	});
});

const finalRoom = withCreature({ tier: FINAL_GUARDIAN_TIER });

describe("final_guard", () => {
	test("accepts a guard in the final room", () => {
		expect(broken(finalRoom, ROOMS_PER_RUN)).toEqual([]);
	});

	test("accepts a lock in the room before it", () => {
		expect(broken(lockRoom(), ROOMS_PER_RUN - 1)).toEqual([]);
	});

	test("rejects a lock in the final room", () => {
		expect(broken(lockRoom(), ROOMS_PER_RUN)).toEqual(["final_guard"]);
	});
});

describe("final_guard_tier", () => {
	test("accepts a final guard of the guardian tier beside a weaker creature", () => {
		expect(broken(finalRoom, ROOMS_PER_RUN)).toEqual([]);
	});

	test("accepts a weaker guard in the room before the final one", () => {
		const input = withCreature({ tier: "weak" });
		expect(broken(input, ROOMS_PER_RUN - 1)).toEqual([]);
	});

	test("rejects a weaker guard in the final room", () => {
		const input = guardRoom({
			creatures: [
				bystander({ tier: FINAL_GUARDIAN_TIER }),
				creature({ tier: "weak" }),
			],
		});
		expect(broken(input, ROOMS_PER_RUN)).toEqual(["final_guard_tier"]);
	});
});

test("lists every broken rule", () => {
	const input = withCreature({ gold: -1, sprite: "potion" });
	expect(broken({ ...input, hazard: "lava" })).toEqual([
		"gold_range",
		"creature_sprite",
		"hazard",
	]);
});
