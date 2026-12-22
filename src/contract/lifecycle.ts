import * as v from "valibot";

/** A run's status while its session actor holds its board (ADR 0008). */
export const RunStatus = v.picklist(["created", "active", "ended"]);
export type RunStatus = v.InferOutput<typeof RunStatus>;

/** The stage of a `pending` history entry (ADR 0023). */
export const TurnStage = v.picklist([
	"queued",
	"resolving",
	"narrating",
	"checking",
]);
export type TurnStage = v.InferOutput<typeof TurnStage>;
