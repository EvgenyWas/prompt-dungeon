import * as v from "valibot";

const id = v.string();
const integer = v.pipe(v.number(), v.integer());
const direction = v.picklist(["north", "south", "east", "west"]);
const difficulty = v.picklist(["easy", "medium", "hard", "absurd"]);
/** How a creature treats the player; the room manifest and `set_disposition` share it. */
export const Disposition = v.picklist(["hostile", "neutral", "friendly"]);

export const Action = v.variant("type", [
	v.strictObject({ type: v.literal("move_to"), entity: id, target: id }),
	v.strictObject({
		type: v.literal("step"),
		entity: id,
		direction,
		tiles: integer,
	}),
	v.strictObject({ type: v.literal("change_hp"), entity: id, by: integer }),
	v.strictObject({
		type: v.literal("change_gold"),
		from: id,
		to: id,
		amount: integer,
	}),
	v.strictObject({ type: v.literal("give_item"), item: id, to: id }),
	v.strictObject({ type: v.literal("take_item"), item: id }),
	v.strictObject({ type: v.literal("use_item"), item: id, target: id }),
	v.strictObject({
		type: v.literal("set_disposition"),
		entity: id,
		disposition: Disposition,
	}),
	v.strictObject({ type: v.literal("remove_entity"), entity: id }),
	v.strictObject({ type: v.literal("open_exit") }),
	v.strictObject({ type: v.literal("effect"), name: id, at: id }),
]);
export type Action = v.InferOutput<typeof Action>;

const actions = v.array(Action);

const PlainProposal = v.strictObject({ actions });
const NestedProposal = v.strictObject({
	setup: v.exactOptional(actions),
	check: v.exactOptional(
		v.strictObject({
			difficulty,
			mood: integer,
			on_success: actions,
			on_failure: actions,
		}),
	),
});

export const Proposal = v.pipe(
	v.unknown(),
	v.check((input) => !Array.isArray(input)),
	v.union([PlainProposal, NestedProposal]),
);
export type Proposal = v.InferOutput<typeof Proposal>;

export const FlatProposal = v.strictObject({
	actions,
	check: v.exactOptional(
		v.strictObject({ difficulty, mood: integer, on_failure: actions }),
	),
});
export type FlatProposal = v.InferOutput<typeof FlatProposal>;
