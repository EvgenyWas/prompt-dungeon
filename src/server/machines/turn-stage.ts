import { setup } from "xstate";

/**
 * Where one turn stands, from its lock to the end of its content check (ADRs 0011, 0023). Every turn
 * starts `queued`; one that had nothing to wait for is sent `turn.left_queue` at once.
 */
export const turnStageMachine = setup({
	types: {
		events: {} as
			| { type: "turn.left_queue" }
			| { type: "turn.replaced" }
			| { type: "turn.dropped" }
			/** A shrug that was not cut off is committed too, with `empty` false. */
			| { type: "turn.committed"; empty: boolean }
			/** Cut off at `TURN_RESOLVE_LIMIT` or an immediate end; stored as a shrug. */
			| { type: "turn.abandoned" }
			| { type: "turn.narration_ended" }
			/** A failed or late check counts as `blocked` (ADR 0013). */
			| { type: "turn.check_finished"; blocked: boolean },
	},
	guards: {
		isEmpty: ({ event }) => event.type === "turn.committed" && event.empty,
		isBlocked: ({ event }) =>
			event.type === "turn.check_finished" && event.blocked,
	},
}).createMachine({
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
