import { describe, expect, test } from "vitest";

import type { Action, FlatProposal } from "#contract/proposal.ts";
import { resolve } from "#rules/turn.ts";
import { roomFromMap } from "../../../test/room-map.ts";
import { noRoll, plain, reasons, rolling } from "../../../test/turn.ts";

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
