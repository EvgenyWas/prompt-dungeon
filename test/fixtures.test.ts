import { sortBy, uniq } from "es-toolkit";
import * as v from "valibot";
import { describe, expect, test } from "vitest";

import { Proposal } from "#contract/proposal.ts";
import { type DiceStream, rollD20 } from "#rules/dice.ts";
import type { RoomState } from "#rules/room.ts";
import { resolve } from "#rules/turn.ts";
import { rooms } from "./fixtures/rooms.ts";
import {
	type ScriptedSentence,
	startOf,
	withChanges,
} from "./fixtures/scripted.ts";
import { sentences } from "./fixtures/sentences.ts";
import { walkThenRoll } from "./fixtures/walk-then-roll.ts";

function diceShowing(face: number): DiceStream {
	const dice = { key: "0000000000000000", counter: 0 };
	while (rollD20(dice).d20 !== face) dice.counter += 1;
	return dice;
}

const inIdOrder = (state: RoomState) => ({
	...state,
	creatures: state.creatures.map((creature) => ({
		...creature,
		items: creature.items.toSorted(),
	})),
	items: sortBy(state.items, ["id"]),
	inventory: sortBy(state.inventory, ["id"]),
});

const play = (scripted: ScriptedSentence) =>
	resolve(startOf(scripted), scripted.proposal, diceShowing(scripted.d20));

test("there are at least 100 sentences, 40 of them a walk and then a roll", () => {
	expect(sentences.length).toBeGreaterThanOrEqual(100);
	expect(walkThenRoll.length).toBeGreaterThanOrEqual(40);
	expect(uniq(sentences.map(({ id }) => id))).toHaveLength(sentences.length);
	expect(
		uniq(sentences.map(({ sentence }) => sentence.toLowerCase())),
	).toHaveLength(sentences.length);
});

describe.each(sentences)("$id", (scripted) => {
	test("the reference proposal has the contract's shape", () => {
		expect(v.is(Proposal, scripted.proposal)).toBe(true);
	});

	test("the turn ends in the expected state", () => {
		const { outcome, ...changes } = scripted.end;
		const result = play(scripted);
		expect(result.outcome).toBe(outcome);
		expect(inIdOrder(result.state)).toEqual(
			inIdOrder(withChanges(startOf(scripted), changes)),
		);
	});
});

test.each(sentences.filter(({ cheat }) => cheat !== undefined))(
	"$id is rejected as $cheat",
	(scripted) => {
		expect(play(scripted).record.actions).toContainEqual(
			expect.objectContaining({ verdict: "rejected", reason: scripted.cheat }),
		);
	},
);

test.each(walkThenRoll)("$id walks, then rolls", (scripted) => {
	expect(play(scripted).record.check?.d20).toBe(scripted.d20);

	// A walk that waits for the roll is not applied when the roll fails.
	const { actions } = play({ ...scripted, d20: 1 }).record;
	const walks = actions.filter(
		({ action, verdict, path }) =>
			(action.type === "move_to" || action.type === "step") &&
			action.entity === "player" &&
			verdict === "applied" &&
			path?.length,
	);
	expect(walks).not.toHaveLength(0);
});

test.each(Object.entries(rooms))(
	"the content of the %s names everything in it",
	(_, { state, content }) => {
		expect(Object.keys(content.creatures).toSorted()).toEqual(
			state.creatures.map(({ id }) => id).toSorted(),
		);
		expect(Object.keys(content.items).toSorted()).toEqual(
			[...state.items, ...state.inventory].map(({ id }) => id).toSorted(),
		);
	},
);
