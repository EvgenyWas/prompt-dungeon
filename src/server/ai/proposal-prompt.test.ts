import { range } from "es-toolkit";
import * as v from "valibot";
import { describe, expect, test } from "vitest";

import {
	CREATURES_PER_ROOM,
	INVENTORY_SLOTS,
	ITEMS_PER_ROOM,
	LINE_MAX_CHARS,
	MAX_ACTIONS_PER_TURN,
	NAME_MAX_CHARS,
	PERSONALITY_MAX_CHARS,
	PROMPT_CHARS_PER_TOKEN,
	PROPOSAL_TOKENS_IN,
	RECENT_TURNS_IN_PROMPT,
	RETRY_FEEDBACK_MAX_CHARS,
} from "#config";
import { Action, FlatProposal, Proposal } from "#contract/proposal.ts";
import {
	buildProposalPrompt,
	type ProposalPromptInput,
	type RecentTurn,
	type RoomContent,
} from "#server/ai/proposal-prompt.ts";
import { roomFromMap } from "../../../test/room-map.ts";

const LIMIT = PROMPT_CHARS_PER_TOKEN * PROPOSAL_TOKENS_IN;

const room = roomFromMap(["#####X##", "#P.~..1#", "#..k...#", "########"], {
	obstacle: "lock",
	ref: "i3",
	creatures: { 1: { gold: 8 } },
	items: [
		{ id: "i3", effect: "key", at: "k" },
		{ id: "i4", effect: "harm", holder: "c1" },
	],
	inventory: [{ id: "i1", effect: "heal" }],
});

const content: RoomContent = {
	theme: "damp cellar",
	creatures: {
		c1: { name: "Grimjaw", tag: "bored guard", personality: "Hates Mondays." },
	},
	items: {
		i1: { name: "Red draught" },
		i3: { name: "Brass key" },
		i4: { name: "Rusty dagger" },
	},
};

const turn = (sentence: string): RecentTurn => ({
	sentence,
	actions: [
		{
			action: { type: "move_to", entity: "player", target: "c1" },
			verdict: "applied",
			reason: null,
		},
		{
			action: { type: "open_exit" },
			verdict: "rejected",
			reason: "branch_not_taken",
		},
	],
	check: { d20: 7, target: 11 },
});

const input: ProposalPromptInput = {
	form: "nested",
	state: room,
	content,
	recentTurns: [],
	sentence: "take the goblin's dagger",
};

const system = (messages: ReturnType<typeof buildProposalPrompt>) =>
	messages[0]?.content ?? "";
const user = (messages: ReturnType<typeof buildProposalPrompt>) =>
	messages[1]?.content ?? "";
const size = (messages: ReturnType<typeof buildProposalPrompt>) =>
	system(messages).length + user(messages).length;
const stateOf = (messages: ReturnType<typeof buildProposalPrompt>) =>
	JSON.parse(user(messages).split("\n")[1] ?? "");

describe("system message", () => {
	test("is fixed for a proposal form, whatever the turn", () => {
		const other = buildProposalPrompt({
			...input,
			sentence: "um",
			recentTurns: [turn("hello")],
		});

		expect(system(other)).toBe(system(buildProposalPrompt(input)));
	});

	test("describes the form it asks for", () => {
		const nested = system(buildProposalPrompt(input));
		const flat = system(buildProposalPrompt({ ...input, form: "flat" }));

		expect(nested).toContain('"setup"');
		expect(flat).not.toContain('"setup"');
		expect(flat).toContain('"on_failure"');
	});

	test.each([
		["nested", Proposal],
		["flat", FlatProposal],
	] as const)(
		"%s: asks for an empty answer its schema accepts",
		(form, schema) => {
			const text = system(buildProposalPrompt({ ...input, form }));

			const empty = /^(.*) - not a command/m.exec(text)?.[1] ?? "";

			expect(v.safeParse(schema, JSON.parse(empty)).success).toBe(true);
		},
	);

	test("lists every action of the contract with its fields", () => {
		const lines = system(buildProposalPrompt(input)).split("\n");

		for (const option of Action.options) {
			const type = option.entries.type.literal;
			const line = lines.find((l) => l.startsWith(`{"type":"${type}"`));
			for (const field of Object.keys(option.entries)) {
				expect(line, type).toContain(`"${field}":`);
			}
		}
	});
});

describe("compact state", () => {
	test("holds the board by identifier and name, without the wall tiles", () => {
		const messages = buildProposalPrompt(input);

		expect(stateOf(messages)).toEqual({
			depth: 1,
			theme: "damp cellar",
			player: {
				at: [1, 1],
				health: 16,
				gold: 0,
				inventory: [{ id: "i1", name: "Red draught", effect: "heal" }],
				key: null,
			},
			creatures: [
				{
					id: "c1",
					name: "Grimjaw",
					tag: "bored guard",
					personality: "Hates Mondays.",
					disposition: "hostile",
					health: 4,
					gold: 8,
					holds: ["i4"],
					defeated: false,
					at: [6, 1],
				},
			],
			items: [
				{ id: "i3", name: "Brass key", effect: "key", at: [3, 2] },
				{ id: "i4", name: "Rusty dagger", effect: "harm" },
			],
			hazards: [[3, 1]],
			exit: { at: [5, 0], obstacle: "lock", ref: "i3", cleared: false },
		});
		expect(user(messages)).not.toContain("###");
	});

	test("shows the key and a cleared lock once the player holds it", () => {
		const state = {
			...room,
			items: room.items.filter((item) => item.id !== "i3"),
			key: { id: "i3", effect: "key" as const },
		};

		const shown = stateOf(buildProposalPrompt({ ...input, state }));

		expect(shown.player.key).toEqual({ id: "i3", name: "Brass key" });
		expect(shown.exit.cleared).toBe(true);
	});
});

describe("room content", () => {
	test("sends only a creature's name, tag and personality", () => {
		const manifestCreature = {
			name: "Grimjaw",
			tag: "bored guard",
			personality: "Hates Mondays.",
			key: "grimjaw-key",
			sprite: "goblin",
		};

		const messages = buildProposalPrompt({
			...input,
			content: { ...content, creatures: { c1: manifestCreature } },
		});

		expect(user(messages)).not.toContain("grimjaw-key");
		expect(user(messages)).not.toContain("sprite");
	});

	test.each([
		["a creature", { creatures: {} }, "c1"],
		["an item", { items: {} }, "i1"],
	])("refuses content with nothing for %s", (_, missing, id) => {
		expect(() =>
			buildProposalPrompt({ ...input, content: { ...content, ...missing } }),
		).toThrow(`room content has nothing for ${id}`);
	});
});

describe("recent turns and the sentence", () => {
	test("the sentence is quoted last", () => {
		expect(user(buildProposalPrompt(input))).toMatch(
			/\nThe player says: "take the goblin's dagger"$/,
		);
	});

	test("keeps the last turns, oldest first, with verdicts, reasons and the roll", () => {
		const messages = buildProposalPrompt({
			...input,
			recentTurns: range(RECENT_TURNS_IN_PROMPT + 2).map((n) => turn(`t${n}`)),
		});

		const lines = user(messages)
			.split("\n")
			.filter((line) => line.startsWith('{"said"'));
		expect(lines.map((line) => JSON.parse(line).said)).toEqual(
			range(RECENT_TURNS_IN_PROMPT).map((n) => `t${n + 2}`),
		);
		expect(JSON.parse(lines[0] ?? "")).toMatchObject({
			applied: [{ type: "move_to", entity: "player", target: "c1" }],
			rejected: [{ type: "open_exit", reason: "branch_not_taken" }],
			roll: { d20: 7, target: 11 },
		});
	});

	test("shows no roll for a check that was not rolled", () => {
		const messages = buildProposalPrompt({
			...input,
			recentTurns: [{ ...turn("t"), check: { d20: null, target: 11 } }],
		});

		expect(user(messages)).toContain('"roll":null');
	});

	test("drops the oldest turns first when the prompt is too long", () => {
		const long = "a".repeat(LIMIT / 3);

		const messages = buildProposalPrompt({
			...input,
			recentTurns: [turn(`old ${long}`), turn(`new ${long}`)],
		});

		expect(user(messages)).not.toContain("old a");
		expect(user(messages)).toContain("new a");
		expect(size(messages)).toBeLessThanOrEqual(LIMIT);
	});
});

describe("retry feedback", () => {
	test("is absent on a first attempt", () => {
		expect(user(buildProposalPrompt(input))).not.toContain("not valid");
	});

	test("appends the issues and the answer, cut together", () => {
		const messages = buildProposalPrompt({
			...input,
			retry: { answer: "A".repeat(5_000), issues: "I".repeat(100) },
		});

		const feedback = user(messages).split("then the answer:\n")[1] ?? "";
		expect(feedback).toBe(
			`${"I".repeat(100)}\n${"A".repeat(RETRY_FEEDBACK_MAX_CHARS - 101)}`,
		);
	});
});

// Items only move between the player and the room, so the most a room can hold is its manifest's
// plus a full inventory given away. Held entries are the longer ones.
const largest = (filler: string): ProposalPromptInput => {
	const text = (length: number) => filler.repeat(length);
	const creatures = range(1, CREATURES_PER_ROOM.max + 1);
	const boardIds = range(ITEMS_PER_ROOM.max).map((n) => `i${900 + n}`);
	const heldIds = range(INVENTORY_SLOTS).map((n) => `i${910 + n}`);
	const state = roomFromMap(
		["##########X#", "#P....~....#", "#.123.abc..#", "############"],
		{
			depth: 5,
			player: { gold: 9_999 },
			creatures: Object.fromEntries(
				creatures.map((n) => [n, { disposition: "friendly", gold: 9_999 }]),
			),
			items: [
				...boardIds.map((id, n) => ({
					id,
					effect: "trinket" as const,
					at: "abc"[n] ?? "",
				})),
				...heldIds.map((id, n) => ({
					id,
					effect: "trinket" as const,
					holder: `c${(n % CREATURES_PER_ROOM.max) + 1}`,
				})),
			],
		},
	);
	const sentence = text(LINE_MAX_CHARS);
	const record: RecentTurn = {
		sentence,
		actions: range(MAX_ACTIONS_PER_TURN * 2).map(() => ({
			action: { type: "change_gold", from: "c1", to: "player", amount: 9_999 },
			verdict: "rejected",
			reason: "earlier_step_rejected",
		})),
		check: { d20: 20, target: 19 },
	};
	return {
		form: "nested",
		state,
		content: {
			theme: text(NAME_MAX_CHARS),
			creatures: Object.fromEntries(
				creatures.map((n) => [
					`c${n}`,
					{
						name: text(NAME_MAX_CHARS),
						tag: text(NAME_MAX_CHARS),
						personality: text(PERSONALITY_MAX_CHARS),
					},
				]),
			),
			items: Object.fromEntries(
				[...boardIds, ...heldIds].map((id) => [
					id,
					{ name: text(NAME_MAX_CHARS) },
				]),
			),
		},
		recentTurns: range(RECENT_TURNS_IN_PROMPT).map(() => record),
		sentence,
	};
};

describe("the largest prompt (ADR 0022)", () => {
	const retry = {
		answer: "x".repeat(RETRY_FEEDBACK_MAX_CHARS),
		issues: "x".repeat(RETRY_FEEDBACK_MAX_CHARS),
	};

	// A quote doubles when it is JSON-encoded, the worst a printable name can do.
	test.each([
		["nested", "first attempt", "x", undefined],
		["nested", "retry", "x", retry],
		["flat", "first attempt", "x", undefined],
		["flat", "retry", "x", retry],
		["nested", "retry with quotes for every name", '"', retry],
		["flat", "retry with quotes for every name", '"', retry],
	] as const)("%s, %s, fits the input ceiling", (form, _, filler, again) => {
		const prompt = largest(filler);

		const messages = buildProposalPrompt({
			...prompt,
			form,
			...(again && { retry: again }),
		});

		expect(size(messages)).toBeLessThanOrEqual(LIMIT);
		expect(stateOf(messages).creatures).toHaveLength(CREATURES_PER_ROOM.max);
		expect(user(messages)).toContain(
			`The player says: ${JSON.stringify(prompt.sentence)}`,
		);
	});
});
