import { setup } from "xstate";

type TurnStageEvent =
	| { type: "turn.left_queue" }
	| { type: "turn.replaced" }
	| { type: "turn.dropped" }
	| {
			type: "turn.committed";
			/** The proposal held no action in any list (ADR 0017 step 4); false for a shrug that was not cut off. */
			empty: boolean;
	  }
	/** Cut off at `TURN_RESOLVE_LIMIT` or an immediate end; stored as a shrug. */
	| { type: "turn.abandoned" }
	| { type: "turn.narration_ended" }
	| {
			type: "turn.check_finished";
			/** The content check blocked the text; a failed or late check counts too (ADR 0013). */
			blocked: boolean;
	  };

const types: { events?: TurnStageEvent } = {};

const turnStageSetup = setup({
	types,
	guards: {
		isEmpty: ({ event }) => event.type === "turn.committed" && event.empty,
		isBlocked: ({ event }) =>
			event.type === "turn.check_finished" && event.blocked,
	},
});

/**
 * Where one turn stands, from its lock to the end of its content check (ADRs 0011, 0023). Every turn
 * starts `queued`; one that had nothing to wait for is sent `turn.left_queue` at once.
 */
export const turnStageMachine = turnStageSetup.createMachine({
	id: "turn-stage",
	initial: "queued",
	states: {
		queued: {
			on: {
				"turn.left_queue": "resolving",
				"turn.replaced": "replaced",
				"turn.dropped": "dropped",
			},
		},
		resolving: {
			on: {
				"turn.committed": [
					{ guard: "isEmpty", target: "empty" },
					{ target: "narrating" },
				],
				"turn.abandoned": "narrating",
			},
		},
		narrating: { on: { "turn.narration_ended": "checking" } },
		checking: {
			on: {
				"turn.check_finished": [
					{ guard: "isBlocked", target: "blocked" },
					{ target: "released" },
				],
			},
		},
		released: { type: "final" },
		blocked: { type: "final" },
		empty: { type: "final" },
		replaced: { type: "final" },
		dropped: { type: "final" },
	},
});
