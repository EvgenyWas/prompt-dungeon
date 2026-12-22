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

	test.each([
		["player", "#P.P#"],
		["exit", "#PXX#"],
	])("a second %s", (_, row) => {
		expect(() => roomFromMap(["#####", row, "##X##"])).toThrow("exactly one");
	});
});
