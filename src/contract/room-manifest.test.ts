import * as v from "valibot";
import { describe, expect, test } from "vitest";

import {
	CREATURE_SPRITES,
	HAZARDS,
	ITEM_SPRITES,
} from "#contract/catalogues.ts";
import { RoomManifest } from "#contract/room-manifest.ts";

type Creature = RoomManifest["creatures"][number];
type Item = RoomManifest["items"][number];

const creature: Creature = {
	key: "grim",
	name: "Grimjaw",
	tag: "bored guard",
	sprite: "goblin",
	disposition: "hostile",
	personality: "Would rather be napping.",
	tier: "normal",
	gold: 3,
};
const item: Item = {
	key: "brew",
	name: "Red brew",
	sprite: "potion",
	effect: "heal",
};
const obstacle: RoomManifest["obstacle"] = { kind: "guard", ref: "grim" };
const manifest: RoomManifest = {
	theme: "Cellar",
	intro: "Barrels line the walls.",
	hazard: "spikes",
	creatures: [creature],
	items: [item],
	obstacle,
};

const issuePaths = (input: unknown) =>
	v
		.safeParse(RoomManifest, input)
		.issues?.map((issue) => v.getDotPath(issue)) ?? [];

const without = (object: object, field: string) =>
	Object.fromEntries(Object.entries(object).filter(([name]) => name !== field));

const levels = [
	{ level: "manifest", path: "", object: manifest, wrap: (o: object) => o },
	{
		level: "creature",
		path: "creatures.0.",
		object: creature,
		wrap: (o: object) => ({ ...manifest, creatures: [o] }),
	},
	{
		level: "item",
		path: "items.0.",
		object: item,
		wrap: (o: object) => ({ ...manifest, items: [o] }),
	},
	{
		level: "obstacle",
		path: "obstacle.",
		object: obstacle,
		wrap: (o: object) => ({ ...manifest, obstacle: o }),
	},
];

const requiredFields = levels.flatMap(({ object, ...level }) =>
	Object.keys(object).map((field) => ({ ...level, object, field })),
);

test("accepts a manifest with exactly the fields of ADR 0016", () => {
	expect(v.parse(RoomManifest, manifest)).toEqual(manifest);
});

describe("strict objects", () => {
	test.each(levels)("$level accepts its own fields", ({ object, wrap }) => {
		expect(issuePaths(wrap(object))).toEqual([]);
	});

	test.each(levels)("$level rejects an unknown key", (level) => {
		const { path, object, wrap } = level;
		expect(issuePaths(wrap({ ...object, extra: 1 }))).toEqual([`${path}extra`]);
	});
});

describe("required fields", () => {
	test.each(requiredFields)("$level.$field is required", (entry) => {
		const { path, object, wrap, field } = entry;
		expect(issuePaths(wrap(without(object, field)))).toEqual([
			`${path}${field}`,
		]);
	});

	test("an item's holder is optional", () => {
		const held = { ...item, holder: "grim" };
		expect(issuePaths({ ...manifest, items: [held] })).toEqual([]);
		expect(issuePaths({ ...manifest, items: [item] })).toEqual([]);
	});
});

describe("field types", () => {
	test.each(requiredFields)("$level.$field rejects null", (entry) => {
		const { path, object, wrap, field } = entry;
		expect(issuePaths(wrap({ ...object, [field]: null }))).toEqual([
			`${path}${field}`,
		]);
	});

	test("an item's holder is a string", () => {
		const items = [{ ...item, holder: 1 }];
		expect(issuePaths({ ...manifest, items })).toEqual(["items.0.holder"]);
	});

	test.each(["hostile", "neutral", "friendly"])(
		"accepts the disposition %s",
		(disposition) => {
			const creatures = [{ ...creature, disposition }];
			expect(issuePaths({ ...manifest, creatures })).toEqual([]);
		},
	);

	test("rejects an unknown disposition", () => {
		const creatures = [{ ...creature, disposition: "sleepy" }];
		expect(issuePaths({ ...manifest, creatures })).toEqual([
			"creatures.0.disposition",
		]);
	});

	test.each(["guard", "lock"])("accepts the obstacle kind %s", (kind) => {
		const input = { ...manifest, obstacle: { ...obstacle, kind } };
		expect(issuePaths(input)).toEqual([]);
	});

	test("rejects an unknown obstacle kind", () => {
		const input = { ...manifest, obstacle: { ...obstacle, kind: "riddle" } };
		expect(issuePaths(input)).toEqual(["obstacle.kind"]);
	});

	test.each([0, -5, 9999])("accepts the integer gold %d", (gold) => {
		const creatures = [{ ...creature, gold }];
		expect(issuePaths({ ...manifest, creatures })).toEqual([]);
	});

	test.each([1.5, "3", Number.NaN, Number.POSITIVE_INFINITY])(
		"rejects the gold %s",
		(gold) => {
			const creatures = [{ ...creature, gold }];
			expect(issuePaths({ ...manifest, creatures })).toEqual([
				"creatures.0.gold",
			]);
		},
	);

	test("has no bounds or lists of names", () => {
		const input = {
			theme: "x".repeat(1_000),
			intro: "",
			hazard: "lava_shark",
			creatures: [],
			items: Array.from({ length: 9 }, () => ({
				...item,
				sprite: "nuke",
				effect: "explode",
			})),
			obstacle: { kind: "lock", ref: "nothing" },
		};
		expect(issuePaths(input)).toEqual([]);
	});
});

test("the creature and item sprite catalogues share no identifier", () => {
	const items: readonly string[] = ITEM_SPRITES;
	expect(CREATURE_SPRITES.filter((id) => items.includes(id))).toEqual([]);
});

test.each([
	{ name: "creature sprites", catalogue: CREATURE_SPRITES },
	{ name: "item sprites", catalogue: ITEM_SPRITES },
	{ name: "hazards", catalogue: HAZARDS },
])("$name hold no identifier twice", ({ catalogue }) => {
	expect(new Set(catalogue).size).toBe(catalogue.length);
});
