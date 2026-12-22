import { describe, expect, test } from "vitest";

import { TILE, tileRow } from "#contract/catalogues.ts";
import type { RoomState } from "#rules/room.ts";

describe("layout rows", () => {
	test("are built from TILE characters", () => {
		const tiles: RoomState["tiles"] = [
			tileRow([TILE.wall, TILE.floor, TILE.exit]),
		];

		expect(tiles).toEqual(["#.X"]);
	});

	test("cannot be written by hand or hold another character", () => {
		// @ts-expect-error a hand-written string is not a row
		const written: RoomState["tiles"] = ["#..#"];
		// @ts-expect-error a comma is not a tile
		const misspelt = tileRow([","]);

		expect([...written, misspelt]).toEqual(["#..#", ","]);
	});
});
