import { describe, expect, test } from "vitest";

import type { Action } from "#contract/proposal.ts";
import type { HeldItem, RoomState } from "#rules/room.ts";
import { resolve } from "#rules/turn.ts";
import { roomFromMap } from "../../../test/room-map.ts";
import {
	effects,
	H,
	noRoll,
	plain,
	reasons,
	rolling,
} from "../../../test/turn.ts";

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
		const room: RoomState = {
			...stored,
			creatures: [...stored.creatures].reverse(),
		};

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
			inventory: Array.from(
				{ length: 6 },
				(_, i): HeldItem => ({
					id: `i${i + 10}`,
					effect: "trinket",
				}),
			),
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
