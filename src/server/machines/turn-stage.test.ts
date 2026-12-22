import { describe, expect, test } from "vitest";
import {
	type EventFromLogic,
	initialTransition,
	type StateValueFrom,
	transition,
} from "xstate";
import { getShortestPaths } from "xstate/graph";

import { TurnStage } from "#contract/lifecycle.ts";
import { turnStageMachine } from "./turn-stage.ts";

type State = StateValueFrom<typeof turnStageMachine>;
type MachineEvent = EventFromLogic<typeof turnStageMachine>;

const leftQueue: MachineEvent = { type: "turn.left_queue" };
const replaced: MachineEvent = { type: "turn.replaced" };
const dropped: MachineEvent = { type: "turn.dropped" };
const committed: MachineEvent = { type: "turn.committed", empty: false };
const committedEmpty: MachineEvent = { type: "turn.committed", empty: true };
const abandoned: MachineEvent = { type: "turn.abandoned" };
const narrationEnded: MachineEvent = { type: "turn.narration_ended" };
const released: MachineEvent = { type: "turn.check_finished", blocked: false };
const blocked: MachineEvent = { type: "turn.check_finished", blocked: true };

const events = [
	leftQueue,
	replaced,
	dropped,
	committed,
	committedEmpty,
	abandoned,
	narrationEnded,
	released,
	blocked,
];

const transitions: [State, MachineEvent, State][] = [
	["queued", leftQueue, "resolving"],
	["queued", replaced, "replaced"],
	["queued", dropped, "dropped"],
	["resolving", committed, "narrating"],
	["resolving", committedEmpty, "empty"],
	["resolving", abandoned, "narrating"],
	["narrating", narrationEnded, "checking"],
	["checking", released, "released"],
	["checking", blocked, "blocked"],
];

/** The states XState can get to from the initial one with these events. */
const reached = getShortestPaths(turnStageMachine, { events }).map(
	({ state }) => state,
);

const send = (from: State, event: MachineEvent) => {
	const snapshot = turnStageMachine.resolveState({ value: from, context: {} });
	const [next, actions] = transition(turnStageMachine, snapshot, event);
	return {
		changed: next !== snapshot,
		state: next.value,
		actions: actions.map((action) => action.type),
	};
};

test("starts every turn in queued", () => {
	const [snapshot, actions] = initialTransition(turnStageMachine);
	expect(snapshot.value).toBe("queued");
	expect(actions).toEqual([]);
});

describe("transitions", () => {
	test.each(transitions)("%s takes %o to %s", (from, event, to) => {
		expect(send(from, event)).toEqual({
			changed: true,
			state: to,
			actions: [],
		});
	});
});

test("can reach every state it declares", () => {
	expect(new Set(reached.map(({ value }) => value))).toEqual(
		new Set(Object.keys(turnStageMachine.states)),
	);
});

test("is done in each of its ends and nowhere else", () => {
	const done = reached.filter(({ status }) => status === "done");
	expect(new Set(done.map(({ value }) => value))).toEqual(
		new Set(["released", "blocked", "empty", "replaced", "dropped"]),
	);
});

describe("refused machine events", () => {
	const refusals = reached.flatMap(({ value: from }) =>
		events
			.filter(
				(event) =>
					!transitions.some(
						([accepting, accepted]) => accepting === from && accepted === event,
					),
			)
			.map((event): [State, MachineEvent] => [from, event]),
	);

	test.each(refusals)("%s refuses %o", (from, event) => {
		expect(send(from, event)).toEqual({
			changed: false,
			state: from,
			actions: [],
		});
	});
});

test.each(TurnStage.options)("has a state named %s, a turn stage", (stage) => {
	expect(Object.keys(turnStageMachine.states)).toContain(stage);
});
