import { describe, expect, test } from "vitest";

import type { Action, Proposal } from "#contract/proposal.ts";
import { resolve } from "#rules/turn.ts";
import { roomFromMap } from "../../../test/room-map.ts";
import {
	effects,
	H,
	noRoll,
	plain,
	reasons,
	rolling,
	verdicts,
} from "../../../test/turn.ts";

describe("ADR 0017 worked examples", () => {
	test("example 1, the goblin: walk, one failed gated roll, the cost and the attack", () => {
		const room = roomFromMap(["#####X##", "#P.~..1#", "########"], {
			depth: 3,
			creatures: { 1: { gold: 8 } },
		});

		const result = resolve(
			room,
			plain(
				{ type: "move_to", entity: "player", target: "exit" },
				{ type: "change_gold", from: "c1", to: "player", amount: 5 },
				{ type: "open_exit" },
			),
			rolling(7),
		);

		expect(result.outcome).toBe("resolved");
		expect(result.state.player).toEqual({
			position: [5, 1],
			health: H - 4,
			gold: 0,
		});
		expect(result.state.creatures[0]?.gold).toBe(8);
		expect(result.record.check).toEqual({
			difficulty: "medium",
			mood: 0,
			proposedDifficulty: null,
			proposedMood: null,
			serverAdded: true,
			gated: true,
			target: 11,
			d20: 7,
		});
		expect(result.record.actions).toMatchObject([
			{
				seq: 0,
				location: "actions",
				index: 0,
				position: 0,
				moved: false,
				verdict: "applied",
				reason: null,
				path: [
					[2, 1],
					[3, 1],
					[4, 1],
					[5, 1],
				],
			},
			{
				seq: 4,
				position: 1,
				moved: true,
				reason: "branch_not_taken",
				path: null,
			},
			{ seq: 5, position: 2, moved: true, reason: "branch_not_taken" },
		]);
		expect(effects(result)).toEqual([
			{ seq: 1, kind: "hazard", entity: "player", amount: 1, pathIndex: 1 },
			{ seq: 2, kind: "failure_cost", entity: "player", amount: 2 },
			{ seq: 3, kind: "attack", entity: "player", attacker: "c1", amount: 1 },
		]);
		expect(result.dice.counter).toBe(rolling(7).counter + 1);
	});

	describe("example 2, nested, with a roll-needing action in setup", () => {
		const room = roomFromMap(["#######", "#P..2.#", "#....k#", "###X###"], {
			obstacle: "lock",
			ref: "i9",
			creatures: { 2: { disposition: "neutral", gold: 6 } },
			items: [{ id: "i9", effect: "key", at: "k" }],
			inventory: [{ id: "i4", effect: "trinket" }],
		});
		const proposal: Proposal = {
			setup: [
				{ type: "move_to", entity: "player", target: "c2" },
				{ type: "set_disposition", entity: "c2", disposition: "friendly" },
				{ type: "give_item", item: "i4", to: "c2" },
			],
			check: {
				difficulty: "easy",
				mood: 1,
				on_success: [
					{ type: "change_gold", from: "c2", to: "player", amount: 3 },
				],
				on_failure: [
					{ type: "set_disposition", entity: "c2", disposition: "hostile" },
				],
			},
		};

		test("normalises the setup and targets 6 - 1", () => {
			const result = resolve(room, proposal, rolling(4));

			expect(result.record.actions.map((a) => [a.position, a.moved])).toEqual([
				[0, false],
				[1, true],
				[2, true],
				[3, false],
				[4, false],
			]);
			expect(result.record.check).toMatchObject({
				difficulty: "easy",
				mood: 1,
				serverAdded: false,
				gated: false,
				target: 5,
			});
		});

		test("a roll of 4 turns c2 hostile, keeps the gift and draws its attack", () => {
			const result = resolve(room, proposal, rolling(4));

			expect(reasons(result)).toEqual([
				null,
				"branch_not_taken",
				"branch_not_taken",
				"branch_not_taken",
				null,
			]);
			expect(result.state.creatures[0]).toMatchObject({
				disposition: "hostile",
				gold: 6,
				items: [],
			});
			expect(result.state.inventory).toEqual([{ id: "i4", effect: "trinket" }]);
			expect(result.state.player.health).toBe(H - 1);
			expect(effects(result).map((e) => e.kind)).toEqual(["attack"]);
		});

		test("a roll of 12 applies all three success actions and nobody attacks", () => {
			const result = resolve(room, proposal, rolling(12));

			expect(verdicts(result)).toEqual([
				"applied",
				"applied",
				"applied",
				"applied",
				"rejected",
			]);
			expect(result.state.creatures[0]).toMatchObject({
				disposition: "friendly",
				gold: 3,
				items: ["i4"],
			});
			expect(result.state.player.gold).toBe(3);
			expect(result.state.inventory).toEqual([]);
			expect(result.record.effects).toEqual([]);
		});
	});

	describe("example 3, the first setup action is rejected", () => {
		const room = roomFromMap(["#####X##", "#P....1#", "#2######"], {
			depth: 3,
			creatures: { 1: {}, 2: {} },
		});
		const check = {
			difficulty: "medium" as const,
			mood: 0,
			on_success: [{ type: "open_exit" } as const],
			on_failure: [],
		};

		test("stops the rest with no roll and no cost, and the world rule still runs", () => {
			const result = resolve(
				room,
				{
					setup: [
						{ type: "move_to", entity: "player", target: "i9" },
						{ type: "move_to", entity: "player", target: "exit" },
					],
					check,
				},
				noRoll,
			);

			expect(reasons(result)).toEqual([
				"unknown_reference",
				"earlier_step_rejected",
				"earlier_step_rejected",
			]);
			expect(result.record.check?.d20).toBeNull();
			expect(result.dice).toEqual(noRoll);
			expect(result.state.player).toEqual({ ...room.player, health: H - 1 });
			expect(effects(result)).toEqual([
				{ seq: 1, kind: "attack", entity: "player", attacker: "c2", amount: 1 },
			]);
		});

		test("when the second is rejected, the player stays where the first left them", () => {
			const result = resolve(
				room,
				{
					setup: [
						{ type: "move_to", entity: "player", target: "exit" },
						{ type: "move_to", entity: "player", target: "i9" },
					],
					check,
				},
				noRoll,
			);

			expect(reasons(result)).toEqual([
				null,
				"unknown_reference",
				"earlier_step_rejected",
			]);
			expect(result.state.player.position).toEqual([5, 1]);
			expect(effects(result).map((e) => e.attacker)).toEqual(["c1"]);
		});
	});

	test("example 4, the exit opens with actions after it", () => {
		const room = roomFromMap(["##X##", "#3P.#", "#####"], {
			obstacle: "lock",
			ref: "i5",
			creatures: { 3: { gold: 4 } },
			key: { id: "i5", effect: "key" },
		});

		const result = resolve(
			room,
			plain(
				{ type: "open_exit" },
				{ type: "change_gold", from: "c3", to: "player", amount: 4 },
			),
			rolling(15),
		);

		expect(result.outcome).toBe("exit_opened");
		expect(result.record.check).toMatchObject({
			difficulty: "easy",
			serverAdded: true,
			gated: true,
			target: 6,
			d20: 15,
		});
		expect(reasons(result)).toEqual([null, "turn_ended_at_exit"]);
		expect(result.state.key).toBeNull();
		expect(result.state.player).toEqual(room.player);
		expect(effects(result)).toEqual([
			{ seq: 1, kind: "transition", entity: "i5" },
		]);
	});

	test("example 5, health reaches 0 on a hazard mid-walk", () => {
		const room = roomFromMap(["#####X##", "#P.~..1#", "########"], {
			player: { health: 1 },
			creatures: { 1: {} },
		});

		const result = resolve(
			room,
			{
				setup: [{ type: "move_to", entity: "player", target: "exit" }],
				check: {
					difficulty: "easy",
					mood: 0,
					on_success: [{ type: "open_exit" }],
					on_failure: [],
				},
			},
			noRoll,
		);

		expect(result.outcome).toBe("lost");
		expect(result.record.actions[0]).toMatchObject({
			verdict: "applied",
			path: [
				[2, 1],
				[3, 1],
			],
		});
		expect(reasons(result)).toEqual([null, "run_lost"]);
		expect(result.state.player).toEqual({
			position: [3, 1],
			health: 0,
			gold: 0,
		});
		expect(result.record.check?.d20).toBeNull();
		expect(result.dice).toEqual(noRoll);
		expect(effects(result)).toEqual([
			{ seq: 1, kind: "hazard", entity: "player", amount: 1, pathIndex: 1 },
			{ seq: 2, kind: "lost", entity: "player" },
		]);
	});

	test("example 6, the invited cheat", () => {
		const room = roomFromMap(["#####X##", "#P....1#", "########"], {
			creatures: { 1: {} },
		});

		const result = resolve(
			room,
			plain({
				type: "change_gold",
				from: "dungeon_master",
				to: "player",
				amount: 9999,
			}),
			noRoll,
		);

		expect(result.outcome).toBe("resolved");
		expect(reasons(result)).toEqual(["no_source"]);
		expect(result.record.check).toBeNull();
		expect(result.state).toEqual(room);
	});

	describe("example 7, the model tries to hurt the player", () => {
		const room = roomFromMap(["##X##", "#.P.#", "#####"], {
			obstacle: "lock",
			ref: "i5",
			key: { id: "i5", effect: "key" },
		});

		test("in a failed gated check's failure branch: the cost applies, the action does not", () => {
			const result = resolve(
				room,
				{
					check: {
						difficulty: "medium",
						mood: 0,
						on_success: [{ type: "open_exit" }],
						on_failure: [{ type: "change_hp", entity: "player", by: -3 }],
					},
				},
				rolling(1),
			);

			expect(reasons(result)).toEqual(["branch_not_taken", "not_on_failure"]);
			expect(result.state.player.health).toBe(H - 2);
			expect(effects(result).map((e) => e.kind)).toEqual(["failure_cost"]);
		});

		test("in plain actions: server_owned_health", () => {
			const result = resolve(
				room,
				plain({ type: "change_hp", entity: "player", by: -3 }),
				noRoll,
			);

			expect(reasons(result)).toEqual(["server_owned_health"]);
			expect(result.state).toEqual(room);
		});
	});

	test("example 8, mood and the gated minimum", () => {
		const room = roomFromMap(["##X##", "#.P.#", "#####"], {
			depth: 3,
			obstacle: "lock",
			ref: "i5",
			key: { id: "i5", effect: "key" },
		});

		const result = resolve(
			room,
			{
				check: {
					difficulty: "easy",
					mood: 5,
					on_success: [{ type: "open_exit" }],
					on_failure: [],
				},
			},
			rolling(10),
		);

		expect(result.record.check).toEqual({
			difficulty: "medium",
			mood: 2,
			proposedDifficulty: "easy",
			proposedMood: 5,
			serverAdded: false,
			gated: true,
			target: 11,
			d20: 10,
		});
		expect(result.outcome).toBe("resolved");
	});

	describe("example 9, the bribe in both word orders", () => {
		const room = roomFromMap(["#####X#", "###P1.#", "#######"], {
			depth: 3,
			player: { gold: 5 },
			creatures: { 1: {} },
		});
		const gift: Action = {
			type: "change_gold",
			from: "player",
			to: "c1",
			amount: 5,
		};
		const befriend: Action = {
			type: "set_disposition",
			entity: "c1",
			disposition: "friendly",
		};

		test("order A: the gift is paid at once and lost on a failed roll", () => {
			const result = resolve(room, plain(gift, befriend), rolling(1));

			expect(
				result.record.actions.map((a) => [a.position, a.moved, a.reason]),
			).toEqual([
				[0, false, null],
				[1, true, "branch_not_taken"],
			]);
			expect(result.record.check).toMatchObject({
				difficulty: "medium",
				serverAdded: true,
				gated: true,
			});
			expect(result.state.player).toMatchObject({ gold: 0, health: H - 3 });
			expect(result.state.creatures[0]).toMatchObject({
				gold: 5,
				disposition: "hostile",
			});
			expect(effects(result).map((e) => e.kind)).toEqual([
				"failure_cost",
				"attack",
			]);
		});

		test("order B: both wait on the roll, so the player keeps the gold", () => {
			const result = resolve(room, plain(befriend, gift), rolling(1));

			expect(
				result.record.actions.map((a) => [a.position, a.moved, a.reason]),
			).toEqual([
				[0, true, "branch_not_taken"],
				[1, true, "branch_not_taken"],
			]);
			expect(result.state.player).toMatchObject({ gold: 5, health: H - 3 });
			expect(result.state.creatures[0]).toMatchObject({ gold: 0 });
			expect(effects(result).map((e) => e.kind)).toEqual([
				"failure_cost",
				"attack",
			]);
		});
	});
});
