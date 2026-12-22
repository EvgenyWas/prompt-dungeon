import { describe, expect, test } from "vitest";

import {
	findPath,
	isBlocked,
	stepPath,
	walk,
	wouldTrapPlayer,
} from "#rules/movement.ts";
import {
	isNextTo,
	isOnOrNextTo,
	type Position,
	type RoomState,
} from "#rules/room.ts";
import { roomFromMap } from "../../test/room-map.ts";

describe("blocking", () => {
	const room = roomFromMap(["#####X##", "#P..1..#", "#.~a.2.#", "########"], {
		creatures: { 1: {}, 2: { defeated: true, health: 0 } },
		items: [{ id: "i3", effect: "heal", at: "a" }],
	});

	test("walls, the exit tile, off-grid tiles, the player and every creature block", () => {
		expect(isBlocked(room, [0, 1], "c1")).toBe(true);
		expect(isBlocked(room, [5, 0], "player")).toBe(true);
		expect(isBlocked(room, [-1, 1], "player")).toBe(true);
		expect(isBlocked(room, [1, 1], "c1")).toBe(true);
		expect(isBlocked(room, [4, 1], "player")).toBe(true);
		expect(isBlocked(room, [5, 2], "player")).toBe(true);
	});

	test("items, hazards and the mover's own tile do not block", () => {
		expect(isBlocked(room, [3, 2], "player")).toBe(false);
		expect(isBlocked(room, [2, 2], "player")).toBe(false);
		expect(isBlocked(room, [1, 1], "player")).toBe(false);
		expect(isBlocked(room, [4, 1], "c1")).toBe(false);
	});
});

describe("move_to paths", () => {
	test("search north, east, south, west and take the first end tile reached", () => {
		const room = roomFromMap(["#####", "#...#", "#.P.#", "#...#", "##X##"]);

		expect(findPath(room, "player", "exit")).toEqual([[2, 3]]);
		const toCorner = roomFromMap(
			["#####", "#...#", "#.P.#", "#..1#", "##X##"],
			{ creatures: { 1: {} } },
		);
		expect(findPath(toCorner, "player", "c1")).toEqual([[3, 2]]);
	});

	test("ties between equal-length paths go to the first neighbour in search order", () => {
		const room = roomFromMap(
			["######", "#P...#", "#....#", "#...a#", "##X###"],
			{
				items: [{ id: "i3", effect: "heal", at: "a" }],
			},
		);

		expect(findPath(room, "player", "i3")).toEqual([
			[2, 1],
			[3, 1],
			[4, 1],
			[4, 2],
			[4, 3],
		]);
	});

	test("north wins a tie with east", () => {
		const room = roomFromMap(["#####", "#..1#", "#.P.#", "#...#", "##X##"], {
			creatures: { 1: {} },
		});

		expect(findPath(room, "player", "c1")).toEqual([[2, 1]]);
	});

	test("the nearest end tile wins, not the first one listed around the target", () => {
		const room = roomFromMap(
			["######", "#....#", "#P.1.#", "#....#", "###X##"],
			{
				creatures: { 1: {} },
			},
		);

		expect(findPath(room, "player", "c1")).toEqual([[2, 2]]);
	});

	test("a creature cannot move to an item it holds", () => {
		const room = roomFromMap(["######", "#P...#", "#..1.#", "###X##"], {
			creatures: { 1: {} },
			items: [{ id: "i3", effect: "trinket", holder: "c1" }],
		});

		expect(findPath(room, "c1", "i3")).toBeNull();
		expect(findPath(room, "c1", "c1")).toBeNull();
	});

	test("end on a board item's own tile, the path leaving out the start tile", () => {
		const room = roomFromMap(["#####", "#P.a#", "##X##"], {
			items: [{ id: "i3", effect: "heal", at: "a" }],
		});

		expect(findPath(room, "player", "i3")).toEqual([
			[2, 1],
			[3, 1],
		]);
	});

	test("a held item counts as its holder", () => {
		const room = roomFromMap(["######", "#P..1#", "###X##"], {
			creatures: { 1: {} },
			items: [{ id: "i3", effect: "trinket", holder: "c1" }],
		});

		expect(findPath(room, "player", "i3")).toEqual([
			[2, 1],
			[3, 1],
		]);
	});

	test("a creature moving to the player ends next to the player", () => {
		const room = roomFromMap(["######", "#P..1#", "###X##"], {
			creatures: { 1: {} },
		});

		expect(findPath(room, "c1", "player")).toEqual([
			[3, 1],
			[2, 1],
		]);
	});

	test("a mover already on an end tile gets an empty path", () => {
		const room = roomFromMap(["#####", "#P1.#", "##X##"], {
			creatures: { 1: {} },
		});

		expect(findPath(room, "player", "c1")).toEqual([]);
	});

	test("defeated creatures block the way, so there may be no path", () => {
		const room = roomFromMap(["#######", "#P#..a#", "#.1.###", "###X###"], {
			creatures: { 1: { defeated: true, health: 0 } },
			items: [{ id: "i3", effect: "heal", at: "a" }],
		});

		expect(findPath(room, "player", "i3")).toBeNull();
	});

	test("an occupied item tile is not a free end tile", () => {
		const room = roomFromMap(["#####", "#P.1#", "##X##"], {
			creatures: { 1: {} },
		});
		const onItem: RoomState = {
			...room,
			items: [
				{
					id: "i3",
					effect: "heal",
					position: [3, 1],
				},
			],
		};

		expect(findPath(onItem, "player", "i3")).toBeNull();
	});
});

describe("step paths", () => {
	const room = roomFromMap(["#######", "#P...1#", "###X###"], {
		creatures: { 1: {} },
	});

	test("go as far as free tiles allow", () => {
		expect(stepPath(room, "player", "east", 8)).toEqual([
			[2, 1],
			[3, 1],
			[4, 1],
		]);
		expect(stepPath(room, "player", "east", 2)).toEqual([
			[2, 1],
			[3, 1],
		]);
	});

	test("are null when the first tile is blocked", () => {
		expect(stepPath(room, "player", "north", 1)).toBeNull();
		expect(stepPath(room, "c1", "east", 3)).toBeNull();
	});
});

describe("walking a path", () => {
	const room = roomFromMap(["#######", "#P~.~.#", "###X###"], {
		player: { health: 2 },
	});
	const path: Position[] = [
		[2, 1],
		[3, 1],
		[4, 1],
		[5, 1],
	];

	test("costs hazard damage per entry and records each entry's path index", () => {
		const healthy: RoomState = {
			...room,
			player: { ...room.player, health: 5 },
		};

		expect(walk(healthy, "player", path)).toEqual({
			path,
			hazardEntries: [0, 2],
			health: 3,
		});
	});

	test("stops on the hazard tile where health reaches 0", () => {
		const fragile: RoomState = {
			...room,
			player: { ...room.player, health: 1 },
		};

		expect(walk(fragile, "player", path)).toEqual({
			path: [[2, 1]],
			hazardEntries: [0],
			health: 0,
		});
		expect(walk(room, "player", path).path).toEqual(path.slice(0, 3));
	});

	test("standing on a hazard at the start costs nothing", () => {
		const onHazard: RoomState = {
			...room,
			player: { ...room.player, position: [2, 1] },
		};

		expect(walk(onHazard, "player", [[3, 1]]).hazardEntries).toEqual([]);
	});

	test("hurts a creature that walks", () => {
		const withCreature = roomFromMap(["#######", "#P~.1.#", "###X###"], {
			creatures: { 1: { health: 1 } },
		});

		expect(
			walk(withCreature, "c1", [
				[3, 1],
				[2, 1],
			]),
		).toEqual({
			path: [
				[3, 1],
				[2, 1],
			],
			hazardEntries: [1],
			health: 0,
		});
	});
});

describe("no trapping", () => {
	test("a creature may not stop on the reserved exit tile", () => {
		const room = roomFromMap(["#####", "#P.1#", "#...#", "##X##"], {
			creatures: { 1: {} },
		});

		expect(wouldTrapPlayer(room, "c1", [2, 2])).toBe(true);
	});

	test("a creature may not cut the player off from the reserved exit tile", () => {
		const room = roomFromMap(["######", "#P.#1#", "##...#", "###X##"], {
			creatures: { 1: {} },
		});

		expect(wouldTrapPlayer(room, "c1", [2, 1])).toBe(true);
		expect(wouldTrapPlayer(room, "c1", [4, 2])).toBe(false);
	});

	test("a creature may not cut the player off from the key's tile, defeated creatures blocking", () => {
		const room = roomFromMap(
			["#######", "#P...k#", "#.###2#", "#..1..#", "#X#####"],
			{
				obstacle: "lock",
				ref: "i3",
				creatures: { 1: {}, 2: { defeated: true, health: 0 } },
				items: [{ id: "i3", effect: "key", at: "k" }],
			},
		);

		expect(wouldTrapPlayer(room, "c1", [4, 1])).toBe(true);
		expect(wouldTrapPlayer(room, "c1", [4, 3])).toBe(false);
	});
});

describe("reach", () => {
	test("next to is orthogonal adjacency", () => {
		expect(isNextTo([1, 1], [2, 1])).toBe(true);
		expect(isNextTo([1, 1], [2, 2])).toBe(false);
		expect(isNextTo([1, 1], [1, 1])).toBe(false);
		expect(isOnOrNextTo([1, 1], [1, 1])).toBe(true);
	});
});
