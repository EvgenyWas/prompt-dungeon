import type { TARGET } from "#config";
import type { Action } from "#contract/proposal.ts";
import type { ReasonCode } from "#contract/reason-codes.ts";
import type { DiceStream } from "#rules/dice.ts";
import type { Position, RoomState } from "#rules/room.ts";

/** The difficulty of a dice check; `TARGET` gives the roll each one needs. */
export type Difficulty = keyof typeof TARGET;
/** The list of the received proposal that an action was in. */
export type Location = "actions" | "setup" | "on_success" | "on_failure";
/**
 * How a turn ended. `resolved`: the run goes on in the same room. `exit_opened`: the player leaves
 * the room. `won` or `lost`: the run is over. `empty`: the proposal held no action, so nothing
 * happened and the turn is not counted.
 */
export type TurnOutcome = "resolved" | "exit_opened" | "won" | "lost" | "empty";

/** The verdict on one action of the received proposal (ADRs 0017, 0023). */
export type ActionRecord = {
	/**
	 * Order in the record, from 0, shared with `EffectRecord.seq`: what happened, in order, then the
	 * actions not evaluated, then those the size cut rejected (ADR 0023).
	 */
	seq: number;
	location: Location;
	/** Index in the `location` list as received. */
	index: number;
	/** Index in setup, success and failure joined after normalisation; `null` if the size cut it. */
	position: number | null;
	/** Whether normalisation moved it to another list; a plain action counts as setup. */
	moved: boolean;
	action: Action;
	verdict: "applied" | "rejected";
	/** `null` for an applied action. */
	reason: ReasonCode | null;
	/** The tiles an applied movement entered, without the start tile; otherwise `null`. */
	path: Position[] | null;
};

/** Something the server did during the turn, which no action asked for by itself. */
export type EffectRecord = {
	/** Order in the record, from 0, shared with `ActionRecord.seq`. */
	seq: number;
	kind:
		| "hazard"
		| "failure_cost"
		| "attack"
		| "defeat"
		| "transition"
		| "won"
		| "lost";
	/** Who it happened to; for `transition`, the key that was used up, `null` for a guard. */
	entity: string | null;
	/** The attacking creature of an `attack`. */
	attacker: string | null;
	/** Health lost, as a positive number, where the effect costs health. */
	amount: number | null;
	/** For a `hazard`, the index of its tile in the path of the movement. */
	pathIndex: number | null;
};

/** The turn's dice check, recorded whether or not it was rolled. */
export type CheckRecord = {
	/** After a gated check is raised to the room's minimum. */
	difficulty: Difficulty;
	/**
	 * The narrator's bias, which is subtracted from the target; after the clamp to
	 * `MOOD_MIN..MOOD_MAX`.
	 */
	mood: number;
	/** The model's difficulty before any raise; `null` for a server-added check. */
	proposedDifficulty: Difficulty | null;
	/** The model's mood before the clamp; `null` for a server-added check. */
	proposedMood: number | null;
	/** The proposal had a roll-needing action but no check. */
	serverAdded: boolean;
	/** The success branch holds a gated action, so failing costs health. */
	gated: boolean;
	/** The d20 value needed; above 20 the check cannot succeed. */
	target: number;
	/** `null` when there was no roll. */
	d20: number | null;
};

/** What `resolve` returns. */
export type TurnResolution = {
	/**
	 * The room after the turn. On `exit_opened` it is still the room being left, with the key
	 * removed: the caller swaps in the next room before committing.
	 */
	state: RoomState;
	/** The stream to pass to the next turn. */
	dice: DiceStream;
	outcome: TurnOutcome;
	record: {
		/** In the order received; `seq` gives the order of events. */
		actions: ActionRecord[];
		effects: EffectRecord[];
		check: CheckRecord | null;
	};
};

export type List = "setup" | "on_success" | "on_failure";

/** An action being resolved; the names it shares with `ActionRecord` mean the same. */
export type Entry = {
	location: Location;
	index: number;
	action: Action;
	/** The list normalisation put it in, which may differ from `location`. */
	list: List;
	/** `null` until numbered, and for good if the size cut it. */
	position: number | null;
	/** `null` until the action is judged. */
	verdict: "applied" | "rejected" | null;
	reason: ReasonCode | null;
	path: Position[] | null;
};

export type Event =
	| { kind: "action"; entry: Entry }
	| { kind: "effect"; effect: Omit<EffectRecord, "seq"> };

/** The working copy that applied actions change, with what the per-turn caps count. */
export type Turn = {
	/** The room as the turn has changed it so far; the caller's room is left untouched. */
	state: RoomState;
	/** Gold the player has taken from creatures. */
	gold: number;
	/** `HEAL_EFFECT` for each healing item used, even when health was already near full. */
	heal: number;
	/** Damage from `change_hp` and items, by creature id. */
	damage: Record<string, number>;
	/** Attempted actions and what the server did, in the order it happened. */
	events: Event[];
	/** Set once no further action can apply. */
	ended: "exit_opened" | "won" | "lost" | null;
};

/**
 * Applies an action that passed validation. It runs on the turn it was planned against, before
 * anything else changes it, so it may change the objects the planner found.
 */
export type Plan = (turn: Turn, entry: Entry) => void;

export type ActionOf<Type extends Action["type"]> = Extract<
	Action,
	{ type: Type }
>;
