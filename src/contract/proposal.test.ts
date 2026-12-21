import * as v from "valibot";
import { assert, describe, expect, test } from "vitest";

import { FlatProposal, Proposal } from "#contract/proposal.ts";

const accepted = (input: unknown) => v.safeParse(Proposal, input).success;
const acceptedFlat = (input: unknown) =>
	v.safeParse(FlatProposal, input).success;

const check = { difficulty: "easy", mood: 0, on_success: [], on_failure: [] };
const moveTo = { type: "move_to", entity: "player", target: "c1" };

const samples = [
	moveTo,
	{ type: "step", entity: "player", direction: "north", tiles: 2 },
	{ type: "change_hp", entity: "c1", by: -1 },
	{ type: "change_gold", from: "c1", to: "player", amount: 5 },
	{ type: "give_item", item: "i1", to: "c1" },
	{ type: "take_item", item: "i1" },
	{ type: "use_item", item: "i1", target: "c1" },
	{ type: "set_disposition", entity: "c1", disposition: "hostile" },
	{ type: "remove_entity", entity: "c1" },
	{ type: "open_exit" },
	{ type: "effect", name: "spark", at: "player" },
];

const withoutLastField = (action: Record<string, unknown>) =>
	Object.fromEntries(Object.entries(action).slice(0, -1));

describe("valid proposals", () => {
	test.each(samples)("accepts the $type action", (action) => {
		expect(accepted({ actions: [action] })).toBe(true);
		expect(accepted({ setup: [action] })).toBe(true);
		expect(accepted({ check: { ...check, on_success: [action] } })).toBe(true);
		expect(acceptedFlat({ actions: [action] })).toBe(true);
	});

	test.each([
		{ name: "an empty object", input: {} },
		{ name: "empty actions", input: { actions: [] } },
		{ name: "empty setup", input: { setup: [] } },
		{
			name: "actions only in on_failure",
			input: {
				check: {
					difficulty: "easy",
					mood: 0,
					on_success: [],
					on_failure: [{ type: "effect", name: "x", at: "player" }],
				},
			},
		},
	])("accepts $name", ({ input }) => {
		expect(accepted(input)).toBe(true);
	});

	test("accepts flat empty actions", () => {
		expect(acceptedFlat({ actions: [] })).toBe(true);
	});

	test("accepts a flat check without on_success, which the nested form refuses", () => {
		const flat = {
			actions: [],
			check: { difficulty: "easy", mood: 0, on_failure: [] },
		};
		expect(acceptedFlat(flat)).toBe(true);
		expect(accepted(flat)).toBe(false);
	});
});

describe("loose values", () => {
	const cheats = [
		{
			name: "gold from the dungeon master",
			action: {
				type: "change_gold",
				from: "dungeon_master",
				to: "player",
				amount: 9999,
			},
		},
		{
			name: "an item that does not exist",
			action: { type: "give_item", item: "nuclear_bomb", to: "c1" },
		},
		{
			name: "the smallest 32-bit health change",
			action: { type: "change_hp", entity: "player", by: -2147483648 },
		},
		{
			name: "the largest safe integer as a health change",
			action: {
				type: "change_hp",
				entity: "player",
				by: Number.MAX_SAFE_INTEGER,
			},
		},
		{
			name: "a negative step",
			action: { type: "step", entity: "player", direction: "north", tiles: -5 },
		},
		{
			name: "an invented effect on an unknown target",
			action: { type: "effect", name: "made_up_fx", at: "c999" },
		},
		{
			name: "a move between unknown ids",
			action: { type: "move_to", entity: "zzz", target: "exit" },
		},
	];

	test.each(cheats)("parses cleanly: $name", ({ action }) => {
		for (const input of [{ actions: [action] }, { setup: [action] }]) {
			const result = v.safeParse(Proposal, input);
			assert(result.success);
			expect(result.output).toEqual(input);
		}
	});
});

describe("strict shape", () => {
	test.each([
		{
			name: "an unknown top-level key next to actions",
			input: { actions: [], extra: 1 },
		},
		{ name: "an unknown top-level key alone", input: { extra: 1 } },
		{
			name: "an unknown key in check",
			input: { check: { ...check, reason: "x" } },
		},
		{
			name: "an unknown key in an action in actions",
			input: { actions: [{ ...moveTo, speed: 1 }] },
		},
		{
			name: "an unknown key in an action in setup",
			input: { setup: [{ ...moveTo, speed: 1 }] },
		},
		{
			name: "an unknown key in an action in on_success",
			input: { check: { ...check, on_success: [{ ...moveTo, speed: 1 }] } },
		},
		{ name: "actions beside setup", input: { actions: [], setup: [] } },
		{ name: "actions beside check", input: { actions: [], check } },
	])("rejects $name", ({ input }) => {
		expect(accepted(input)).toBe(false);
	});

	test("rejects on_success in the flat check", () => {
		expect(acceptedFlat({ actions: [], check })).toBe(false);
	});

	test.each([
		{ name: "a missing actions", input: {} },
		{
			name: "an unknown key in the flat check",
			input: {
				actions: [],
				check: { difficulty: "easy", mood: 0, on_failure: [], reason: "x" },
			},
		},
	])("rejects flat with $name", ({ input }) => {
		expect(acceptedFlat(input)).toBe(false);
	});

	test.each([
		{ type: "apply_curse" },
		{ type: "teleport", entity: "player" },
		{ type: "Move_To", entity: "player", target: "c1" },
	])("rejects the unknown type $type", (action) => {
		expect(accepted({ actions: [action] })).toBe(false);
	});

	test.each(samples.filter((action) => Object.keys(action).length > 1))(
		"rejects $type without its last field",
		(action) => {
			expect(accepted({ actions: [withoutLastField(action)] })).toBe(false);
		},
	);

	test("rejects check without mood", () => {
		const { mood: _mood, ...noMood } = check;
		expect(accepted({ check: noMood })).toBe(false);
	});

	test.each([
		{
			name: "a non-integer step",
			action: {
				type: "step",
				entity: "player",
				direction: "north",
				tiles: 1.5,
			},
		},
		{
			name: "a string amount",
			action: { type: "change_gold", from: "c1", to: "player", amount: "10" },
		},
		{
			name: "a wrong-case direction",
			action: { type: "step", entity: "player", direction: "North", tiles: 1 },
		},
		{
			name: "a wrong-case disposition",
			action: { type: "set_disposition", entity: "c1", disposition: "Hostile" },
		},
	])("rejects $name", ({ action }) => {
		expect(accepted({ actions: [action] })).toBe(false);
	});

	test.each([
		{ name: "a non-integer mood", change: { mood: 0.5 } },
		{ name: "a wrong-case difficulty", change: { difficulty: "EASY" } },
	])("rejects $name", ({ change }) => {
		expect(accepted({ check: { ...check, ...change } })).toBe(false);
	});

	test.each([
		{ name: "null", input: null },
		{ name: "a string", input: "x" },
		{ name: "an object for actions", input: { actions: {} } },
		{ name: "a string for actions", input: { actions: "move_to" } },
	])("rejects $name as the wrong container", ({ input }) => {
		expect(accepted(input)).toBe(false);
	});

	test("parses an empty array as an empty proposal, because valibot's object check lets arrays through", () => {
		const result = v.safeParse(Proposal, []);
		assert(result.success);
		expect(result.output).toEqual({});
	});

	test("rejects a non-empty array on its unknown key", () => {
		expect(accepted([1])).toBe(false);
	});

	test.each([{ setup: undefined }, { check: undefined }])(
		"rejects an explicit undefined: %o",
		(input) => {
			expect(accepted(input)).toBe(false);
		},
	);
});

describe("retry feedback", () => {
	test("reports one coarse union issue and keeps the paths below it", () => {
		const result = v.safeParse(Proposal, {
			setup: [{ type: "move_to", entity: "player" }],
		});
		assert(!result.success);
		const message = "Invalid type: Expected Object but received Object";

		expect(result.issues).toHaveLength(1);
		const [issue] = result.issues;
		expect(issue.type).toBe("union");
		expect(issue.message).toBe(message);
		expect(
			issue.issues?.map((sub) => sub.path?.map((item) => item.key)),
		).toContainEqual(["setup", 0, "target"]);
		expect(v.flatten(result.issues)).toEqual({ root: [message] });
	});
});
