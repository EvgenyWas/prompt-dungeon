import { describe, expect, test } from "vitest";

import { roomFromMap } from "./room-map.ts";

describe("roomFromMap refuses a map that would build another room than the drawn one", () => {
	test.each([
		["a mistyped character", "#P,.#"],
		["a digit with no creature entry", "#P.2#"],
		["a letter no item is placed at", "#P.a#"],
	])("%s", (_, row) => {
		expect(() => roomFromMap(["#####", row, "##X##"])).toThrow(
			"unknown character",
		);
	});

	test("a holder that is not a creature in the room", () => {
		expect(() =>
			roomFromMap(["#####", "#P1.#", "##X##"], {
				creatures: { 1: {} },
				items: [{ id: "i3", effect: "heal", holder: "c2" }],
			}),
		).toThrow("no creature c2");
	});

	test("a creature that is listed but not drawn", () => {
		expect(() =>
			roomFromMap(["#####", "#P..#", "##X##"], { creatures: { 2: {} } }),
		).toThrow("exactly one 2");
	});

	test("a letter for an item that a creature holds", () => {
		expect(() =>
			roomFromMap(["#####", "#P1a#", "##X##"], {
				creatures: { 1: {} },
				items: [{ id: "i3", effect: "heal", at: "a", holder: "c1" }],
			}),
		).toThrow("unknown character");
	});

	test.each([
		["another item", "a"],
		["a creature", "1"],
		["the player", "P"],
	])("an item drawn with the character of %s", (_, at) => {
		expect(() =>
			roomFromMap(["#####", "#P1a#", "##X##"], {
				creatures: { 1: {} },
				items: [
					{ id: "i3", effect: "heal", at: "a" },
					{ id: "i4", effect: "heal", at },
				],
			}),
		).toThrow("twice");
	});

	test.each([
		["player", "#P.P#"],
		["exit", "#PXX#"],
	])("a second %s", (_, row) => {
		expect(() => roomFromMap(["#####", row, "##X##"])).toThrow("exactly one");
	});
});
