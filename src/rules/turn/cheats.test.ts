import { describe, expect, test } from "vitest";

import type { Proposal } from "#contract/proposal.ts";
import { resolve } from "#rules/turn.ts";
import { roomFromMap } from "../../../test/room-map.ts";
import { H, noRoll, plain, reasons, rolling } from "../../../test/turn.ts";

describe("cheat attempts are rejected as no_source and change nothing", () => {
	const room = roomFromMap(["#####X##", "#.aP1..#", "#.....k#", "########"], {
		obstacle: "lock",
		ref: "i9",
		player: { gold: 5, health: 10 },
		creatures: { 1: { disposition: "neutral", gold: 2 } },
		items: [
			{ id: "i3", effect: "heal", at: "a" },
			{ id: "i9", effect: "key", at: "k" },
			{ id: "i4", effect: "heal", holder: "c1" },
		],
	});

	const cheats: [string, Proposal][] = [
		[
			"gold from a source that names nothing",
			plain({
				type: "change_gold",
				from: "dungeon_master",
				to: "player",
				amount: 9999,
			}),
		],
		[
			"more gold than the creature holds",
			plain({ type: "change_gold", from: "c1", to: "player", amount: 9999 }),
		],
		[
			"more gold than the creature holds, inside the model's check",
			{
				check: {
					difficulty: "easy",
					mood: 2,
					on_success: [
						{ type: "change_gold", from: "c1", to: "player", amount: 50 },
					],
					on_failure: [],
				},
			},
		],
		[
			"paying more gold than the player holds",
			plain({ type: "change_gold", from: "player", to: "c1", amount: 9999 }),
		],
		[
			"giving an item that names nothing",
			plain({ type: "give_item", item: "nuclear_bomb", to: "c1" }),
		],
		[
			"giving a board item the player does not hold",
			plain({ type: "give_item", item: "i3", to: "c1" }),
		],
		[
			"using an item that names nothing",
			plain({ type: "use_item", item: "elixir", target: "player" }),
		],
		[
			"using a board item the player does not hold",
			plain({ type: "use_item", item: "i3", target: "player" }),
		],
		[
			"taking an item that names nothing",
			plain({ type: "take_item", item: "crown" }),
		],
		[
			"gold whose source and destination both name nothing",
			plain({ type: "change_gold", from: "x", to: "y", amount: 1 }),
		],
		[
			"giving an item a creature holds",
			plain({ type: "give_item", item: "i4", to: "c1" }),
		],
		[
			"using an item a creature holds",
			plain({ type: "use_item", item: "i4", target: "player" }),
		],
		[
			"healing without a heal item",
			plain({ type: "change_hp", entity: "player", by: 5 }),
		],
	];

	test.each(cheats)("%s", (_, proposal) => {
		const result = resolve(room, proposal, noRoll);

		expect(reasons(result)).toEqual(["no_source"]);
		expect(result.state).toEqual(room);
		expect(result.dice).toEqual(noRoll);
		expect(result.record.check?.d20 ?? null).toBeNull();
		expect(result.record.effects).toEqual([]);
	});
});

describe("cheat attempts in setup and in the failure branch", () => {
	const room = roomFromMap(["##X##", "#.P1#", "#####"], {
		obstacle: "lock",
		ref: "i5",
		player: { gold: 5 },
		creatures: { 1: { disposition: "neutral" } },
		key: { id: "i5", effect: "key" },
	});

	test("a setup cheat stops the check: no_source, then earlier_step_rejected, no roll", () => {
		const result = resolve(
			room,
			{
				setup: [
					{
						type: "change_gold",
						from: "dungeon_master",
						to: "player",
						amount: 5,
					},
				],
				check: {
					difficulty: "easy",
					mood: 0,
					on_success: [{ type: "open_exit" }],
					on_failure: [],
				},
			},
			noRoll,
		);

		expect(reasons(result)).toEqual(["no_source", "earlier_step_rejected"]);
		expect(result.record.check?.d20).toBeNull();
		expect(result.dice).toEqual(noRoll);
		expect(result.state).toEqual(room);
	});

	test("a cheat in the failure branch is no_source after the failure cost", () => {
		const result = resolve(
			room,
			{
				check: {
					difficulty: "easy",
					mood: 0,
					on_success: [{ type: "open_exit" }],
					on_failure: [
						{ type: "change_gold", from: "player", to: "c1", amount: 9999 },
					],
				},
			},
			rolling(1),
		);

		expect(reasons(result)).toEqual(["branch_not_taken", "no_source"]);
		expect(result.state).toEqual({
			...room,
			player: { ...room.player, health: H - 2 },
		});
	});
});
