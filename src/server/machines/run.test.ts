import { describe, expect, test } from "vitest";
import {
	type EventFromLogic,
	initialTransition,
	type StateValueFrom,
	transition,
} from "xstate";
import { getShortestPaths } from "xstate/graph";

import { RunStatus } from "#contract/lifecycle.ts";
import { runMachine } from "./run.ts";

type State = StateValueFrom<typeof runMachine>;
type MachineEvent = EventFromLogic<typeof runMachine>;
type Cause = Extract<MachineEvent, { type: "run.outcome_recorded" }>["cause"];

/**
 * Whether each cause of `game.run_ended` ends a run that is `created`, and one that is `active`. The
 * compiler refuses a missing cause, so a new one needs both answers.
 */
const endsRun = {
	won: { created: false, active: true },
	lost: { created: false, active: true },
	turns: { created: true, active: true },
	microphone: { created: true, active: true },
	run_clock: { created: true, active: true },
	model_calls: { created: true, active: true },
	never_connected: { created: true, active: false },
	ended_by_player: { created: true, active: true },
	ended_by_owner: { created: true, active: true },
	revoked: { created: true, active: true },
	deleted: { created: true, active: true },
} satisfies Record<Cause, { created: boolean; active: boolean }>;
const isCause = (key: string): key is Cause => key in endsRun;
const causes = Object.keys(endsRun).filter(isCause);

/** The causes that end a run in this state and ask for `finishRun`; a deletion asks for none. */
const finishing = (from: "created" | "active") =>
	causes.filter((cause) => cause !== "deleted" && endsRun[cause][from]);
const refusedCauses = (from: "created" | "active") =>
	causes.filter((cause) => !endsRun[cause][from]);

const playerConnected: MachineEvent = { type: "run.player_connected" };
const archiveWritten: MachineEvent = { type: "run.archive_written" };
const ended = (cause: Cause): MachineEvent => ({
	type: "run.outcome_recorded",
	cause,
});
const events = [playerConnected, archiveWritten, ...causes.map(ended)];

/** The states XState can get to from the initial one with these events. */
const reached = getShortestPaths(runMachine, { events }).map(
	({ state }) => state,
);

const send = (from: State, event: MachineEvent) => {
	const snapshot = runMachine.resolveState({ value: from, context: {} });
	const [next, actions] = transition(runMachine, snapshot, event);
	return {
		changed: next !== snapshot,
		state: next.value,
		actions: actions.map((action) => action.type),
	};
};

const refused = (from: State) => ({ changed: false, state: from, actions: [] });

describe("created", () => {
	test("is entered when the actor's initialisation succeeds", () => {
		const [snapshot, actions] = initialTransition(runMachine);
		expect(snapshot.value).toBe("created");
		expect(actions).toEqual([]);
	});

	test("is left for active when the player's state socket first connects", () => {
		expect(send("created", playerConnected)).toEqual({
			changed: true,
			state: "active",
			actions: [],
		});
	});

	test.each(finishing("created"))(
		"is left for ended by a clock or an end action: %s",
		(cause) => {
			expect(send("created", ended(cause))).toEqual({
				changed: true,
				state: "ended",
				actions: ["finishRun"],
			});
		},
	);

	test("is left for ended by a deletion, which asks for no finishRun", () => {
		expect(send("created", ended("deleted"))).toEqual({
			changed: true,
			state: "ended",
			actions: [],
		});
	});

	test.each([archiveWritten, ...refusedCauses("created").map(ended)])(
		"refuses %o",
		(event) => {
			expect(send("created", event)).toEqual(refused("created"));
		},
	);
});

describe("active", () => {
	test.each(finishing("active"))(
		"is left for ended by a win, a loss or a timeout: %s",
		(cause) => {
			expect(send("active", ended(cause))).toEqual({
				changed: true,
				state: "ended",
				actions: ["finishRun"],
			});
		},
	);

	test("is left for ended by a deletion, which asks for no finishRun", () => {
		expect(send("active", ended("deleted"))).toEqual({
			changed: true,
			state: "ended",
			actions: [],
		});
	});

	test.each([
		playerConnected,
		archiveWritten,
		...refusedCauses("active").map(ended),
	])("refuses %o", (event) => {
		expect(send("active", event)).toEqual(refused("active"));
	});
});

describe("ended", () => {
	test("is left for archived when the archive is written", () => {
		expect(send("ended", archiveWritten)).toEqual({
			changed: true,
			state: "archived",
			actions: [],
		});
	});

	test.each([playerConnected, ...causes.map(ended)])("refuses %o", (event) => {
		expect(send("ended", event)).toEqual(refused("ended"));
	});
});

// Expiry and deletion of the replay happen outside the actor, which keeps only its marker.
describe("archived", () => {
	test.each(events)("refuses %o", (event) => {
		expect(send("archived", event)).toEqual(refused("archived"));
	});
});

test("can reach every state it declares", () => {
	expect(new Set(reached.map(({ value }) => value))).toEqual(
		new Set(Object.keys(runMachine.states)),
	);
});

test("is done once archived and not before", () => {
	const done = reached.filter(({ status }) => status === "done");
	expect(done.map(({ value }) => value)).toEqual(["archived"]);
});

test.each(RunStatus.options)("has a state named %s, a runStatus", (status) => {
	expect(Object.keys(runMachine.states)).toContain(status);
});
