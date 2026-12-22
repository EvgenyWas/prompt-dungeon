import { describe, expect, test } from "vitest";

import { PLAYER_MAX_HP } from "#config";
import type { Action, FlatProposal, Proposal } from "#contract/proposal.ts";
import { type DiceStream, rollD20 } from "#rules/dice.ts";
import type { RoomState } from "#rules/room.ts";
import { resolve, type TurnResolution } from "#rules/turn.ts";
import { roomFromMap } from "../../test/room-map.ts";

const H = PLAYER_MAX_HP;
const key = "0000000000000000";

/** A dice stream whose next d20 is `face`. */
const rolling = (face: number): DiceStream => {
	for (let counter = 0; ; counter += 1) {
		if (rollD20({ key, counter }).d20 === face) return { key, counter };
	}
};
const noRoll: DiceStream = { key, counter: 0 };

const reasons = (result: TurnResolution) =>
	result.record.actions.map((a) => a.reason);
const verdicts = (result: TurnResolution) =>
	result.record.actions.map((a) => a.verdict);
const effects = (result: TurnResolution) =>
	result.record.effects.map(
		({ seq, kind, entity, attacker, amount, pathIndex }) => ({
			seq,
			kind,
			...(entity !== null && { entity }),
			...(attacker !== null && { attacker }),
			...(amount !== null && { amount }),
			...(pathIndex !== null && { pathIndex }),
		}),
	);

const plain = (...actions: Action[]): Proposal => ({ actions });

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

describe("proposal-level rules", () => {
	const room = roomFromMap(["#####X##", "#P.....#", "########"], {
		obstacle: "lock",
		ref: "i9",
	});
	const step: Action = {
		type: "step",
		entity: "player",
		direction: "east",
		tiles: 1,
	};

	test("an empty proposal changes nothing and is not counted", () => {
		const result = resolve(room, {}, noRoll);

		expect(result).toEqual({
			state: room,
			dice: noRoll,
			outcome: "empty",
			record: { actions: [], effects: [], check: null },
		});
	});

	test("setup is cut to the cap and the cut actions come last with no position", () => {
		const proposal = plain(...Array.from({ length: 10 }, () => step));

		const result = resolve(room, proposal, noRoll);

		expect(result.state.player.position).toEqual([6, 1]);
		expect(result.record.actions.slice(8)).toMatchObject([
			{ seq: 8, position: null, reason: "too_many_actions" },
			{ seq: 9, position: null, reason: "too_many_actions" },
		]);
		expect(result.record.actions.slice(5, 8).map((a) => a.reason)).toEqual([
			"no_path",
			"no_path",
			"no_path",
		]);
	});

	test("a check with an empty success branch is removed", () => {
		const result = resolve(
			room,
			{
				setup: [step],
				check: {
					difficulty: "hard",
					mood: 0,
					on_success: [],
					on_failure: [{ type: "effect", name: "smoke", at: "player" }],
				},
			},
			noRoll,
		);

		expect(result.record.check).toBeNull();
		expect(reasons(result)).toEqual([null, "check_not_possible"]);
		expect(result.outcome).toBe("resolved");
	});

	test("a flat proposal with nothing roll-needing has no check", () => {
		const flat: FlatProposal = {
			actions: [step],
			check: {
				difficulty: "easy",
				mood: 0,
				on_failure: [{ type: "effect", name: "smoke", at: "player" }],
			},
		};

		const result = resolve(room, flat, noRoll);

		expect(result.record.check).toBeNull();
		expect(result.record.actions.map((a) => [a.location, a.reason])).toEqual([
			["actions", null],
			["on_failure", "check_not_possible"],
		]);
	});

	test("a flat proposal keeps the model's difficulty, mood and failure branch", () => {
		const guarded = roomFromMap(["#####X##", "#....P1#", "########"], {
			creatures: { 1: {} },
		});
		const flat: FlatProposal = {
			actions: [{ type: "change_hp", entity: "c1", by: -1 }],
			check: {
				difficulty: "hard",
				mood: -1,
				on_failure: [{ type: "effect", name: "smoke", at: "c1" }],
			},
		};

		const result = resolve(guarded, flat, rolling(2));

		expect(result.record.check).toMatchObject({
			difficulty: "hard",
			mood: -1,
			serverAdded: false,
			gated: true,
			target: 16,
		});
		expect(result.record.actions.map((a) => a.reason)).toEqual([
			"branch_not_taken",
			null,
		]);
	});
});

describe("rules applied wherever an action is validated", () => {
	test("healing is capped per turn on the nominal effect and clamped at full health", () => {
		const room = roomFromMap(["#####X##", "#P.....#", "########"], {
			player: { health: 12 },
			inventory: [
				{ id: "i1", effect: "heal" },
				{ id: "i2", effect: "heal" },
				{ id: "i3", effect: "heal" },
			],
		});
		const heal = (item: string): Action => ({
			type: "use_item",
			item,
			target: "player",
		});

		const result = resolve(
			room,
			plain(heal("i1"), heal("i2"), heal("i3")),
			noRoll,
		);

		expect(reasons(result)).toEqual([null, null, "over_cap"]);
		expect(result.state.player.health).toBe(H);
		expect(result.state.inventory).toEqual([{ id: "i3", effect: "heal" }]);
	});

	test("damage is capped per creature, and a creature at 0 is defeated and accepts only removal or taking", () => {
		const room = roomFromMap(["#####X##", "#P1....#", "########"], {
			obstacle: "lock",
			ref: "i9",
			creatures: { 1: { health: 2, gold: 3 } },
		});

		const result = resolve(
			room,
			plain(
				{ type: "change_hp", entity: "c1", by: -2 },
				{ type: "change_hp", entity: "c1", by: -2 },
				{ type: "set_disposition", entity: "c1", disposition: "friendly" },
				{ type: "change_gold", from: "c1", to: "player", amount: 3 },
			),
			rolling(20),
		);

		expect(reasons(result)).toEqual([
			null,
			"invalid_value",
			"invalid_value",
			null,
		]);
		expect(result.state.creatures[0]).toMatchObject({
			health: 0,
			defeated: true,
			gold: 0,
		});
		expect(result.state.player.gold).toBe(3);
		expect(result.state.player.health).toBe(H);
		expect(effects(result).map((e) => e.kind)).toEqual(["defeat"]);
	});

	test("damage beyond the per-creature cap is over_damage_cap", () => {
		const room = roomFromMap(["#####X##", "#P1....#", "########"], {
			obstacle: "lock",
			ref: "i9",
			creatures: { 1: { health: 7, disposition: "neutral" } },
		});

		const result = resolve(
			room,
			plain(
				{ type: "change_hp", entity: "c1", by: -2 },
				{ type: "change_hp", entity: "c1", by: -2 },
			),
			rolling(20),
		);

		expect(reasons(result)).toEqual([null, "over_damage_cap"]);
		expect(result.state.creatures[0]?.health).toBe(5);
	});

	test("the key cannot be given, used or removed", () => {
		const room = roomFromMap(["#####X##", "#P1....#", "########"], {
			obstacle: "lock",
			ref: "i9",
			creatures: { 1: { disposition: "friendly" } },
			key: { id: "i9", effect: "key" },
		});

		const result = resolve(
			room,
			plain(
				{ type: "give_item", item: "i9", to: "c1" },
				{ type: "use_item", item: "i9", target: "player" },
				{ type: "remove_entity", entity: "i9" },
			),
			noRoll,
		);

		expect(reasons(result)).toEqual(["key_rule", "key_rule", "key_rule"]);
		expect(result.state).toEqual(room);
	});

	test("a creature's move that would trap the player is rejected", () => {
		const room = roomFromMap(["#####X##", "#P..1..#", "########"], {
			obstacle: "lock",
			ref: "i9",
			creatures: { 1: { disposition: "friendly" } },
		});

		const result = resolve(
			room,
			plain({ type: "step", entity: "c1", direction: "east", tiles: 1 }),
			rolling(20),
		);

		expect(reasons(result)).toEqual(["would_trap_player"]);
		expect(result.record.check?.d20).toBeNull();
		expect(result.state).toEqual(room);
	});

	test("attacks come in ascending identifier order and stop at a loss", () => {
		const room = roomFromMap(["#####X##", "#.2P13.#", "########"], {
			obstacle: "lock",
			ref: "i9",
			player: { health: 1 },
			creatures: { 1: {}, 2: {}, 3: { disposition: "neutral" } },
		});

		const result = resolve(
			room,
			plain({ type: "effect", name: "spark", at: "player" }),
			noRoll,
		);

		expect(result.outcome).toBe("lost");
		expect(effects(result)).toEqual([
			{ seq: 1, kind: "attack", entity: "player", attacker: "c1", amount: 1 },
			{ seq: 2, kind: "lost", entity: "player" },
		]);
	});

	test("attackers are taken by identifier whatever order the room stores its creatures in", () => {
		const stored = roomFromMap(["#####X##", "#.2P13.#", "########"], {
			obstacle: "lock",
			ref: "i9",
			creatures: { 1: {}, 2: {}, 3: { disposition: "neutral" } },
		});
		const room = { ...stored, creatures: [...stored.creatures].reverse() };

		const result = resolve(
			room,
			plain({ type: "effect", name: "spark", at: "player" }),
			noRoll,
		);

		expect(effects(result).map((e) => e.attacker)).toEqual(["c1", "c2"]);
	});

	test("opening the exit in the final room wins with no transition", () => {
		const room = roomFromMap(["##X##", "#.P.#", "#####"], {
			depth: 5,
			obstacle: "lock",
			ref: "i5",
			key: { id: "i5", effect: "key" },
		});

		const result = resolve(room, plain({ type: "open_exit" }), rolling(20));

		expect(result.outcome).toBe("won");
		expect(effects(result)).toEqual([
			{ seq: 1, kind: "won", entity: "player" },
		]);
	});

	test("a lone open_exit with the guard not cleared is never rolled and costs nothing", () => {
		const room = roomFromMap(["###X###", "#..P1.#", "#######"], {
			depth: 3,
			creatures: { 1: {} },
		});

		const result = resolve(room, plain({ type: "open_exit" }), noRoll);

		expect(reasons(result)).toEqual(["obstacle_not_cleared"]);
		expect(result.record.check).toMatchObject({ gated: true, d20: null });
		expect(result.dice).toEqual(noRoll);
		expect(effects(result).map((e) => e.kind)).toEqual(["attack"]);
	});

	test("a failure cost that brings health to 0 loses the run", () => {
		const room = roomFromMap(["##X##", "#.P.#", "#####"], {
			obstacle: "lock",
			ref: "i5",
			player: { health: 2 },
			key: { id: "i5", effect: "key" },
		});

		const result = resolve(
			room,
			{
				check: {
					difficulty: "easy",
					mood: 0,
					on_success: [{ type: "open_exit" }],
					on_failure: [{ type: "effect", name: "smoke", at: "player" }],
				},
			},
			rolling(1),
		);

		expect(result.outcome).toBe("lost");
		expect(reasons(result)).toEqual(["branch_not_taken", "run_lost"]);
		expect(effects(result)).toEqual([
			{ seq: 0, kind: "failure_cost", entity: "player", amount: 2 },
			{ seq: 1, kind: "lost", entity: "player" },
		]);
	});

	describe("in a room with a neutral creature next to the player", () => {
		const room = roomFromMap(["#####X##", "#P1....#", "#....3.#", "########"], {
			obstacle: "lock",
			ref: "i9",
			creatures: { 1: { disposition: "neutral", gold: 4 }, 3: {} },
			inventory: [{ id: "i6", effect: "harm" }],
		});
		const befriend: Action = {
			type: "set_disposition",
			entity: "c1",
			disposition: "friendly",
		};

		test("a target above 20 always fails, and the d20 is still drawn", () => {
			const result = resolve(
				room,
				{
					check: {
						difficulty: "absurd",
						mood: -2,
						on_success: [befriend],
						on_failure: [],
					},
				},
				rolling(20),
			);

			expect(result.record.check).toMatchObject({ target: 21, d20: 20 });
			expect(reasons(result)).toEqual(["branch_not_taken"]);
			expect(result.dice.counter).toBe(rolling(20).counter + 1);
		});

		test("the failure branch takes only actions that do not favour the player", () => {
			const result = resolve(
				room,
				{
					check: {
						difficulty: "hard",
						mood: 0,
						on_success: [befriend],
						on_failure: [
							befriend,
							{ type: "change_gold", from: "c1", to: "player", amount: 1 },
							{ type: "set_disposition", entity: "c1", disposition: "hostile" },
						],
					},
				},
				rolling(1),
			);

			expect(reasons(result)).toEqual([
				"branch_not_taken",
				"not_on_failure",
				"not_on_failure",
				null,
			]);
		});

		test.each(["dungeon_master", "player", "i6"])(
			"the failure branch takes no gold from the player to %s, which is not a creature",
			(to) => {
				const result = resolve(
					room,
					{
						check: {
							difficulty: "hard",
							mood: 0,
							on_success: [befriend],
							on_failure: [
								{ type: "change_gold", from: "player", to, amount: 1 },
							],
						},
					},
					rolling(1),
				);

				expect(reasons(result)).toEqual(["branch_not_taken", "not_on_failure"]);
				expect(result.state).toEqual(room);
			},
		);

		test("a harm item counts toward the damage cap", () => {
			const result = resolve(
				room,
				plain(
					{ type: "change_hp", entity: "c1", by: -1 },
					{ type: "use_item", item: "i6", target: "c1" },
				),
				rolling(20),
			);

			expect(reasons(result)).toEqual([null, "over_damage_cap"]);
			expect(result.state.inventory).toEqual([{ id: "i6", effect: "harm" }]);
		});

		test("an action on a creature that is not next to the player is out_of_reach", () => {
			const result = resolve(
				room,
				plain({
					type: "set_disposition",
					entity: "c3",
					disposition: "friendly",
				}),
				noRoll,
			);

			expect(reasons(result)).toEqual(["out_of_reach"]);
			expect(result.record.check?.d20).toBeNull();
		});
	});

	test("a full inventory refuses an item but never the key", () => {
		const room = roomFromMap(["#####X##", "#Pak...#", "########"], {
			obstacle: "lock",
			ref: "i9",
			inventory: Array.from({ length: 6 }, (_, i) => ({
				id: `i${i + 10}`,
				effect: "trinket" as const,
			})),
			items: [
				{ id: "i3", effect: "heal", at: "a" },
				{ id: "i9", effect: "key", at: "k" },
			],
		});

		const result = resolve(
			room,
			plain(
				{ type: "take_item", item: "i3" },
				{ type: "step", entity: "player", direction: "east", tiles: 1 },
				{ type: "take_item", item: "i9" },
			),
			noRoll,
		);

		expect(reasons(result)).toEqual(["inventory_full", null, null]);
		expect(result.state.key).toEqual({ id: "i9", effect: "key" });
		expect(result.state.inventory).toHaveLength(6);
	});

	test("actions after a win are turn_ended_at_exit", () => {
		const room = roomFromMap(["##X##", "#.P.#", "#####"], {
			depth: 5,
			obstacle: "lock",
			ref: "i5",
			key: { id: "i5", effect: "key" },
		});

		const result = resolve(
			room,
			plain(
				{ type: "open_exit" },
				{ type: "effect", name: "spark", at: "player" },
			),
			rolling(20),
		);

		expect(result.outcome).toBe("won");
		expect(reasons(result)).toEqual([null, "turn_ended_at_exit"]);
	});

	test("the input state is not changed", () => {
		const room = roomFromMap(["#####X##", "#P.~..1#", "########"], {
			depth: 3,
			creatures: { 1: { gold: 8 } },
		});
		const before: RoomState = structuredClone(room);

		resolve(
			room,
			plain(
				{ type: "move_to", entity: "player", target: "exit" },
				{ type: "change_gold", from: "c1", to: "player", amount: 5 },
			),
			rolling(20),
		);

		expect(room).toEqual(before);
	});
});
