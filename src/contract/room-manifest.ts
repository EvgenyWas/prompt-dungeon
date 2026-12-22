import * as v from "valibot";

import { Disposition } from "#contract/proposal.ts";

/**
 * The content of one room as the model returns it (ADR 0016). Shape only: bounds, catalogue
 * identifiers and references are checked by `validateManifest` in the rules (ADR 0020).
 */
export const RoomManifest = v.strictObject({
	theme: v.string(),
	intro: v.string(),
	hazard: v.string(),
	creatures: v.array(
		v.strictObject({
			key: v.string(),
			name: v.string(),
			tag: v.string(),
			sprite: v.string(),
			disposition: Disposition,
			personality: v.string(),
			tier: v.string(),
			gold: v.pipe(v.number(), v.integer()),
		}),
	),
	items: v.array(
		v.strictObject({
			key: v.string(),
			name: v.string(),
			sprite: v.string(),
			effect: v.string(),
			holder: v.exactOptional(v.string()),
		}),
	),
	obstacle: v.strictObject({
		kind: v.picklist(["guard", "lock"]),
		ref: v.string(),
	}),
});
export type RoomManifest = v.InferOutput<typeof RoomManifest>;
