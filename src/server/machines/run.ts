import { setup } from "xstate";

/** The `cause` of `game.run_ended` (ADR 0023), listed here until the contract defines that message. */
type Cause =
	| "won"
	| "lost"
	| "turns"
	| "microphone"
	| "run_clock"
	| "model_calls"
	| "never_connected"
	| "ended_by_player"
	| "ended_by_owner"
	| "revoked"
	| "deleted";

type RunEvent =
	| { type: "run.player_connected" }
	| { type: "run.outcome_recorded"; cause: Cause }
	| { type: "run.archive_written" };

const types: { events?: RunEvent } = {};

const runSetup = setup({
	types,
	actions: {
		/** Settles the run's cost and archives it, in the steps of ADR 0011. */
		finishRun: () => {},
	},
	guards: {
		isDeletion: ({ event }) =>
			event.type === "run.outcome_recorded" && event.cause === "deleted",
		/** Before the player connects nothing can be won or lost. */
		isClockOrEndAction: ({ event }) =>
			event.type === "run.outcome_recorded" &&
			event.cause !== "won" &&
			event.cause !== "lost",
		/** `never_connected` counts only until the first connect, so a late timer changes nothing. */
		isNotNeverConnected: ({ event }) =>
			event.type === "run.outcome_recorded" &&
			event.cause !== "never_connected",
	},
});

/** The lifecycle of one run, the table of ADR 0008. */
export const runMachine = runSetup.createMachine({
	id: "run",
	initial: "created",
	states: {
		created: {
			on: {
				"run.player_connected": "active",
				"run.outcome_recorded": [
					// `deleteRun()` runs its own steps, so a deleted run is not finished here.
					{ guard: "isDeletion", target: "ended" },
					{
						guard: "isClockOrEndAction",
						target: "ended",
						actions: "finishRun",
					},
				],
			},
		},
		active: {
			on: {
				"run.outcome_recorded": [
					{ guard: "isDeletion", target: "ended" },
					{
						guard: "isNotNeverConnected",
						target: "ended",
						actions: "finishRun",
					},
				],
			},
		},
		ended: { on: { "run.archive_written": "archived" } },
		archived: { type: "final" },
	},
});
