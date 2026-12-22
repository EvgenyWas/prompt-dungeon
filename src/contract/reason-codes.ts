import * as v from "valibot";

/**
 * The reason codes of ADR 0017, in its table's order; an applied action has none. An action whose
 * final code is `no_source` counts as a rejected cheat attempt in the run's statistics (PRD 5.4).
 */
export const ReasonCode = v.picklist([
	"too_many_actions",
	"not_on_failure",
	"unknown_reference",
	"invalid_value",
	"server_owned_health",
	"key_rule",
	"no_source",
	"out_of_reach",
	"no_path",
	"would_trap_player",
	"inventory_full",
	"over_cap",
	"over_damage_cap",
	"obstacle_not_cleared",
	"earlier_step_rejected",
	"check_not_possible",
	"branch_not_taken",
	"turn_ended_at_exit",
	"run_lost",
]);
export type ReasonCode = v.InferOutput<typeof ReasonCode>;

/** Codes given to an action that was never evaluated (ADR 0017). */
export const NOT_EVALUATED: readonly ReasonCode[] = [
	"earlier_step_rejected",
	"check_not_possible",
	"branch_not_taken",
	"turn_ended_at_exit",
	"run_lost",
];
