import { clamp, dropWhile, maxBy, sortBy, takeWhile } from "es-toolkit";

import {
	CREATURE_ATTACK_DAMAGE,
	DEFAULT_ADDED_DIFFICULTY,
	FAILED_GATED_CHECK_COST,
	GUARD_RADIUS,
	HARM_EFFECT,
	HAZARD_DAMAGE,
	HEAL_EFFECT,
	INVENTORY_SLOTS,
	MAX_ACTIONS_PER_TURN,
	MAX_DAMAGE_PER_CREATURE_PER_TURN,
	MAX_GOLD_GAIN_PER_TURN,
	MAX_HEAL_PER_TURN,
	MIN_DIFFICULTY_BY_ROOM,
	MOOD_MAX,
	MOOD_MIN,
	PLAYER_MAX_HP,
	ROOMS_PER_RUN,
	STEP_TILES_MAX,
	STEP_TILES_MIN,
	TARGET,
} from "#config";
import { EXIT_ID, PLAYER_ID, VISUAL_EFFECTS } from "#contract/catalogues.ts";
import type { Action, FlatProposal, Proposal } from "#contract/proposal.ts";
import { NOT_EVALUATED, type ReasonCode } from "#contract/reason-codes.ts";
import { type DiceStream, rollD20 } from "#rules/dice.ts";
import { findPath, stepPath, walk, wouldTrapPlayer } from "#rules/movement.ts";
import {
	type Creature,
	type Disposition,
	findCreature,
	findRoomItem,
	type HeldItem,
	holderOf,
	isNextTo,
	isOnOrNextTo,
	manhattan,
	type Position,
	type RoomItem,
	type RoomState,
} from "#rules/room.ts";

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

type List = "setup" | "on_success" | "on_failure";

/** An action being resolved; the names it shares with `ActionRecord` mean the same. */
type Entry = {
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

type Event =
	| { kind: "action"; entry: Entry }
	| { kind: "effect"; effect: Omit<EffectRecord, "seq"> };

/** The working copy that applied actions change, with what the per-turn caps count. */
type Turn = {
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

const HOSTILITY: Record<Disposition, number> = {
	friendly: 0,
	neutral: 1,
	hostile: 2,
};
const DIFFICULTY_ORDER: Difficulty[] = ["easy", "medium", "hard", "absurd"];

const creatureNumber = (id: string) => Number(id.slice(1));

const isLiveCreature = (state: RoomState, id: string) => {
	const creature = findCreature(state, id);
	return creature !== undefined && !creature.defeated;
};

const isGuard = (state: RoomState, id: string) =>
	state.exit.obstacle === "guard" &&
	state.exit.ref === id &&
	isLiveCreature(state, id);

/** ADR 0017 classification, read from the state at the start of the turn. */
const classify = (start: RoomState, action: Action) => {
	switch (action.type) {
		case "move_to":
		case "step":
		case "change_hp":
		case "set_disposition":
		case "remove_entity":
			return {
				rollNeeding: isLiveCreature(start, action.entity),
				gated: isGuard(start, action.entity),
			};
		case "use_item":
			return {
				rollNeeding: isLiveCreature(start, action.target),
				gated: isGuard(start, action.target),
			};
		case "change_gold":
			return { rollNeeding: isLiveCreature(start, action.from), gated: false };
		case "take_item": {
			const holder = holderOf(start, action.item);
			return {
				rollNeeding: holder !== undefined && !holder.defeated,
				gated: false,
			};
		}
		case "open_exit":
			return { rollNeeding: true, gated: true };
		case "give_item":
		case "effect":
			return { rollNeeding: false, gated: false };
	}
};

type Kind =
	| "player"
	| "exit"
	| "creature"
	| "board_item"
	| "held_item"
	| "inventory_item";

const kindOf = (state: RoomState, id: string): Kind | null => {
	if (id === PLAYER_ID) return "player";
	if (id === EXIT_ID) return "exit";
	if (findCreature(state, id)) return "creature";
	const item = findRoomItem(state, id);
	if (item) return item.position ? "board_item" : "held_item";
	if (state.key?.id === id || state.inventory.some((held) => held.id === id)) {
		return "inventory_item";
	}
	return null;
};

const isKey = (state: RoomState, id: string) =>
	state.key?.id === id || findRoomItem(state, id)?.effect === "key";

const itemEffect = (state: RoomState, id: string) =>
	findRoomItem(state, id)?.effect ??
	state.inventory.find((held) => held.id === id)?.effect;

const inInventory = (state: RoomState, id: string) =>
	state.inventory.some((held) => held.id === id);

const isDefeated = (state: RoomState, id: string) =>
	findCreature(state, id)?.defeated === true;

const allowedOnFailure = (state: RoomState, action: Action) => {
	switch (action.type) {
		case "give_item":
		case "effect":
			return true;
		case "change_gold":
			return (
				action.from === PLAYER_ID &&
				findCreature(state, action.to) !== undefined
			);
		case "set_disposition": {
			const creature = findCreature(state, action.entity);
			return (
				!creature ||
				HOSTILITY[action.disposition] >= HOSTILITY[creature.disposition]
			);
		}
		default:
			return false;
	}
};

/**
 * Whether nothing stops the exit from opening: for a lock, the player holds the key; for a guard,
 * it is gone, defeated, not hostile or more than `GUARD_RADIUS` from the exit tile. The player
 * being next to the exit is tested separately.
 */
export const isObstacleCleared = (state: RoomState) => {
	if (state.exit.obstacle === "lock") return state.key !== null;
	const guard = findCreature(state, state.exit.ref);
	return (
		!guard ||
		guard.defeated ||
		guard.disposition !== "hostile" ||
		manhattan(guard.position, state.exit.position) > GUARD_RADIUS
	);
};

type Plan = (turn: Turn, entry: Entry) => void;

const moverStop = (state: RoomState, mover: string, path: Position[]) => {
	const walked = walk(state, mover, path);
	const start =
		mover === PLAYER_ID
			? state.player.position
			: (findCreature(state, mover) as Creature).position;
	return { walked, stop: walked.path.at(-1) ?? start };
};

/** ADR 0017 "Validating one action": the first failing test's code, or the plan that applies it. */
const evaluate = (
	turn: Turn,
	action: Action,
	onFailure: boolean,
): ReasonCode | Plan => {
	const state = turn.state;
	if (onFailure && !allowedOnFailure(state, action)) return "not_on_failure";
	const player = state.player.position;

	switch (action.type) {
		case "move_to":
		case "step": {
			const mover = action.entity;
			const moverKind = kindOf(state, mover);
			if (!moverKind) return "unknown_reference";
			if (action.type === "move_to") {
				const targetKind = kindOf(state, action.target);
				if (!targetKind) return "unknown_reference";
				if (
					targetKind === "inventory_item" ||
					action.target === mover ||
					holderOf(state, action.target)?.id === mover
				) {
					return "invalid_value";
				}
			}
			if (moverKind !== "player" && moverKind !== "creature") {
				return "invalid_value";
			}
			if (isDefeated(state, mover)) return "invalid_value";
			if (
				action.type === "step" &&
				(action.tiles < STEP_TILES_MIN || action.tiles > STEP_TILES_MAX)
			) {
				return "invalid_value";
			}
			const path =
				action.type === "move_to"
					? findPath(state, mover, action.target)
					: stepPath(state, mover, action.direction, action.tiles);
			if (!path) return "no_path";
			const { walked, stop } = moverStop(state, mover, path);
			if (moverKind === "creature" && wouldTrapPlayer(state, mover, stop)) {
				return "would_trap_player";
			}
			return (t, entry) => {
				entry.path = walked.path;
				const moved =
					mover === PLAYER_ID
						? t.state.player
						: (findCreature(t.state, mover) as Creature);
				moved.position = stop;
				for (const pathIndex of walked.hazardEntries) {
					t.events.push(
						effect("hazard", mover, { amount: HAZARD_DAMAGE, pathIndex }),
					);
				}
				moved.health = walked.health;
				if (mover === PLAYER_ID) checkLoss(t);
				else defeatIfDown(t, moved as Creature);
			};
		}

		case "change_hp": {
			const kind = kindOf(state, action.entity);
			if (!kind) return "unknown_reference";
			if (kind !== "player" && kind !== "creature") return "invalid_value";
			if (action.by === 0) return "invalid_value";
			if (kind === "creature" && action.by > 0) return "invalid_value";
			if (isDefeated(state, action.entity)) return "invalid_value";
			if (kind === "player" && action.by < 0) return "server_owned_health";
			if (kind === "player") return "no_source";
			const creature = findCreature(state, action.entity) as Creature;
			if (!isNextTo(player, creature.position)) return "out_of_reach";
			const damage = -action.by;
			if (overDamageCap(turn, creature.id, damage)) return "over_damage_cap";
			return (t) => hurtCreature(t, creature.id, damage);
		}

		case "change_gold": {
			const fromKind = kindOf(state, action.from);
			if (!fromKind) return "no_source";
			const toKind = kindOf(state, action.to);
			if (!toKind) return "unknown_reference";
			const giving = fromKind === "player" && toKind === "creature";
			const taking = fromKind === "creature" && toKind === "player";
			if (!giving && !taking) return "invalid_value";
			if (action.amount <= 0) return "invalid_value";
			if (giving && isDefeated(state, action.to)) return "invalid_value";
			const creature = findCreature(
				state,
				giving ? action.to : action.from,
			) as Creature;
			const sourceGold = giving ? state.player.gold : creature.gold;
			if (sourceGold < action.amount) return "no_source";
			if (!isNextTo(player, creature.position)) return "out_of_reach";
			if (taking && turn.gold + action.amount > MAX_GOLD_GAIN_PER_TURN) {
				return "over_cap";
			}
			return (t) => {
				const target = findCreature(t.state, creature.id) as Creature;
				const sign = giving ? 1 : -1;
				target.gold += sign * action.amount;
				t.state.player.gold -= sign * action.amount;
				if (taking) t.gold += action.amount;
			};
		}

		case "give_item": {
			const itemKind = kindOf(state, action.item);
			if (!itemKind) return "no_source";
			const toKind = kindOf(state, action.to);
			if (!toKind) return "unknown_reference";
			const key = isKey(state, action.item);
			if (!key && !isItemKind(itemKind)) return "invalid_value";
			if (toKind !== "creature" || isDefeated(state, action.to)) {
				return "invalid_value";
			}
			if (key) return "key_rule";
			if (!inInventory(state, action.item)) return "no_source";
			const creature = findCreature(state, action.to) as Creature;
			if (!isNextTo(player, creature.position)) return "out_of_reach";
			return (t) => {
				const held = t.state.inventory.find(
					(i) => i.id === action.item,
				) as HeldItem;
				t.state.inventory = t.state.inventory.filter((i) => i !== held);
				(findCreature(t.state, creature.id) as Creature).items.push(held.id);
				t.state.items.push({ ...held, position: null });
			};
		}

		case "take_item": {
			const itemKind = kindOf(state, action.item);
			if (!itemKind) return "no_source";
			if (itemKind === "inventory_item") return "invalid_value";
			if (!isItemKind(itemKind)) return "invalid_value";
			const item = findRoomItem(state, action.item) as RoomItem;
			const holder = holderOf(state, item.id);
			const reachable = item.position
				? isOnOrNextTo(player, item.position)
				: holder !== undefined && isNextTo(player, holder.position);
			if (!reachable) return "out_of_reach";
			if (item.effect !== "key" && state.inventory.length >= INVENTORY_SLOTS) {
				return "inventory_full";
			}
			return (t) => {
				t.state.items = t.state.items.filter((i) => i.id !== item.id);
				for (const creature of t.state.creatures) {
					creature.items = creature.items.filter((id) => id !== item.id);
				}
				const held = { id: item.id, effect: item.effect };
				if (item.effect === "key") t.state.key = held;
				else t.state.inventory.push(held);
			};
		}

		case "use_item": {
			const itemKind = kindOf(state, action.item);
			if (!itemKind) return "no_source";
			const targetKind = kindOf(state, action.target);
			if (!targetKind) return "unknown_reference";
			const key = isKey(state, action.item);
			if (!key && !isItemKind(itemKind)) return "invalid_value";
			if (targetKind !== "player" && targetKind !== "creature") {
				return "invalid_value";
			}
			if (isDefeated(state, action.target)) return "invalid_value";
			const kindOfEffect = itemEffect(state, action.item);
			if (!key) {
				const fits =
					(kindOfEffect === "heal" && targetKind === "player") ||
					(kindOfEffect === "harm" && targetKind === "creature");
				if (!fits) return "invalid_value";
			}
			if (key) return "key_rule";
			if (!inInventory(state, action.item)) return "no_source";
			if (targetKind === "creature") {
				const creature = findCreature(state, action.target) as Creature;
				if (!isNextTo(player, creature.position)) return "out_of_reach";
				if (overDamageCap(turn, creature.id, HARM_EFFECT)) {
					return "over_damage_cap";
				}
			} else if (turn.heal + HEAL_EFFECT > MAX_HEAL_PER_TURN) {
				return "over_cap";
			}
			return (t) => {
				t.state.inventory = t.state.inventory.filter(
					(i) => i.id !== action.item,
				);
				if (targetKind === "creature") {
					hurtCreature(t, action.target, HARM_EFFECT);
				} else {
					t.heal += HEAL_EFFECT;
					t.state.player.health = Math.min(
						PLAYER_MAX_HP,
						t.state.player.health + HEAL_EFFECT,
					);
				}
			};
		}

		case "set_disposition": {
			const kind = kindOf(state, action.entity);
			if (!kind) return "unknown_reference";
			if (kind !== "creature" || isDefeated(state, action.entity)) {
				return "invalid_value";
			}
			const creature = findCreature(state, action.entity) as Creature;
			if (!isNextTo(player, creature.position)) return "out_of_reach";
			return (t) => {
				(findCreature(t.state, creature.id) as Creature).disposition =
					action.disposition;
			};
		}

		case "remove_entity": {
			const kind = kindOf(state, action.entity);
			if (!kind) return "unknown_reference";
			const key = isKey(state, action.entity);
			if (!key && kind !== "creature" && kind !== "board_item") {
				return "invalid_value";
			}
			if (key) return "key_rule";
			if (kind === "creature") {
				const creature = findCreature(state, action.entity) as Creature;
				if (!isNextTo(player, creature.position)) return "out_of_reach";
				return (t) => {
					t.state.creatures = t.state.creatures.filter(
						(c) => c.id !== creature.id,
					);
					t.state.items = t.state.items.filter(
						(i) => !creature.items.includes(i.id),
					);
				};
			}
			const item = findRoomItem(state, action.entity) as RoomItem;
			if (!isOnOrNextTo(player, item.position as Position)) {
				return "out_of_reach";
			}
			return (t) => {
				t.state.items = t.state.items.filter((i) => i.id !== item.id);
			};
		}

		case "open_exit": {
			if (!isNextTo(player, state.exit.position)) return "out_of_reach";
			if (!isObstacleCleared(state)) return "obstacle_not_cleared";
			return (t) => {
				if (t.state.depth >= ROOMS_PER_RUN) {
					t.events.push(effect("won", PLAYER_ID));
					t.ended = "won";
					return;
				}
				const key = t.state.exit.obstacle === "lock" ? t.state.key : null;
				t.state.key = key ? null : t.state.key;
				t.events.push(effect("transition", key?.id ?? null));
				t.ended = "exit_opened";
			};
		}

		case "effect": {
			if (!(VISUAL_EFFECTS as readonly string[]).includes(action.name)) {
				return "unknown_reference";
			}
			const kind = kindOf(state, action.at);
			if (!kind) return "unknown_reference";
			if (kind === "inventory_item" || kind === "held_item") {
				return "invalid_value";
			}
			return () => {};
		}
	}
};

const isItemKind = (kind: Kind) =>
	kind === "board_item" || kind === "held_item" || kind === "inventory_item";

const overDamageCap = (turn: Turn, id: string, amount: number) =>
	(turn.damage[id] ?? 0) + amount > MAX_DAMAGE_PER_CREATURE_PER_TURN;

const effect = (
	kind: EffectRecord["kind"],
	entity: string | null,
	extra: { attacker?: string; amount?: number; pathIndex?: number } = {},
): Event => ({
	kind: "effect",
	effect: {
		kind,
		entity,
		attacker: extra.attacker ?? null,
		amount: extra.amount ?? null,
		pathIndex: extra.pathIndex ?? null,
	},
});

const hurtCreature = (turn: Turn, id: string, amount: number) => {
	turn.damage[id] = (turn.damage[id] ?? 0) + amount;
	const creature = findCreature(turn.state, id) as Creature;
	creature.health = Math.max(0, creature.health - amount);
	defeatIfDown(turn, creature);
};

const defeatIfDown = (turn: Turn, creature: Creature) => {
	if (creature.health > 0 || creature.defeated) return;
	creature.defeated = true;
	turn.events.push(effect("defeat", creature.id));
};

const checkLoss = (turn: Turn) => {
	if (turn.state.player.health > 0 || turn.ended === "lost") return;
	turn.events.push(effect("lost", PLAYER_ID));
	turn.ended = "lost";
};

const hurtPlayer = (
	turn: Turn,
	kind: "failure_cost" | "attack",
	amount: number,
	attacker?: string,
) => {
	turn.state.player.health = Math.max(0, turn.state.player.health - amount);
	turn.events.push(
		effect(kind, PLAYER_ID, attacker ? { attacker, amount } : { amount }),
	);
	checkLoss(turn);
};

// A function, so TypeScript does not keep a narrowing of `ended` across calls that change it.
const isLost = (turn: Turn) => turn.ended === "lost";

const reject = (entry: Entry, reason: ReasonCode) => {
	entry.verdict = "rejected";
	entry.reason = reason;
};

/** Validates and applies one action in place, recording it; returns whether it was applied. */
const attempt = (turn: Turn, entry: Entry, onFailure: boolean) => {
	if (turn.ended === "lost") {
		reject(entry, "run_lost");
		return false;
	}
	if (turn.ended) {
		reject(entry, "turn_ended_at_exit");
		return false;
	}
	const result = evaluate(turn, entry.action, onFailure);
	turn.events.push({ kind: "action", entry });
	if (typeof result === "string") {
		reject(entry, result);
		return false;
	}
	entry.verdict = "applied";
	result(turn, entry);
	return true;
};

const isMoved = (list: List, location: Location) =>
	list !== (location === "actions" ? "setup" : location);

/** A proposal after ADR 0017 step 2. */
type Normalised = {
	setup: Entry[];
	onSuccess: Entry[];
	onFailure: Entry[];
	/** The model's values, `null` where it gave none; `null` as a whole when there is no check. */
	check: {
		difficulty: Difficulty | null;
		mood: number | null;
	} | null;
	/** Every entry in the order received, whichever list it ended up in. */
	received: Entry[];
};

const entries = (location: Location, actions: Action[]) =>
	actions.map(
		(action, index): Entry => ({
			location,
			index,
			action,
			list: "setup",
			position: null,
			verdict: null,
			reason: null,
			path: null,
		}),
	);

const inList = (list: List, items: Entry[]) => {
	for (const entry of items) entry.list = list;
	return items;
};

/** ADR 0017 step 2: setup plus at most one check; nothing is inserted, actions only move. */
const normalise = (
	start: RoomState,
	proposal: Proposal | FlatProposal,
): Normalised => {
	const rollNeeding = (entry: Entry) =>
		classify(start, entry.action).rollNeeding;

	if ("actions" in proposal) {
		const actions = entries("actions", proposal.actions);
		const flatCheck = "check" in proposal ? proposal.check : undefined;
		const failures = entries("on_failure", flatCheck?.on_failure ?? []);
		const received = [...actions, ...failures];
		const first = actions.findIndex(rollNeeding);
		if (first < 0) {
			return {
				setup: inList("setup", actions),
				onSuccess: [],
				onFailure: inList("on_failure", failures),
				check: null,
				received,
			};
		}
		return {
			setup: inList("setup", actions.slice(0, first)),
			onSuccess: inList("on_success", actions.slice(first)),
			onFailure: inList("on_failure", failures),
			check: {
				difficulty: flatCheck?.difficulty ?? null,
				mood: flatCheck?.mood ?? null,
			},
			received,
		};
	}

	const setup = entries("setup", proposal.setup ?? []);
	const success = entries("on_success", proposal.check?.on_success ?? []);
	const failures = entries("on_failure", proposal.check?.on_failure ?? []);
	const received = [...setup, ...success, ...failures];
	const rollFree = (entry: Entry) => !rollNeeding(entry);
	const moving = dropWhile(setup, rollFree);
	const onSuccess = inList("on_success", [...moving, ...success]);
	const hasCheck = proposal.check !== undefined || moving.length > 0;
	return {
		setup: inList("setup", takeWhile(setup, rollFree)),
		onSuccess,
		onFailure: inList("on_failure", failures),
		check: hasCheck
			? {
					difficulty: proposal.check?.difficulty ?? null,
					mood: proposal.check?.mood ?? null,
				}
			: null,
		received,
	};
};

const cut = (list: Entry[], room: number) => {
	for (const entry of list.slice(Math.max(0, room))) {
		reject(entry, "too_many_actions");
	}
	return list.slice(0, Math.max(0, room));
};

const clone = <T>(value: T): T => structuredClone(value);

/**
 * ADR 0017 steps 2 to 14: resolves one shape-valid proposal against the room the player is in.
 * Pure: the inputs are not changed, and the returned state and record share no objects with them.
 * The returned dice stream has advanced by the draws the one roll consumed, if there was a roll.
 */
export const resolve = (
	start: RoomState,
	proposal: Proposal | FlatProposal,
	dice: DiceStream,
): TurnResolution => {
	const normalised = normalise(start, proposal);
	if (normalised.received.length === 0) {
		return {
			state: clone(start),
			dice,
			outcome: "empty",
			record: { actions: [], effects: [], check: null },
		};
	}

	const setup = cut(normalised.setup, MAX_ACTIONS_PER_TURN);
	const onSuccess = cut(
		normalised.onSuccess,
		MAX_ACTIONS_PER_TURN - setup.length,
	);
	const onFailure = cut(
		normalised.onFailure,
		MAX_ACTIONS_PER_TURN - setup.length,
	);
	for (const [position, entry] of [
		...setup,
		...onSuccess,
		...onFailure,
	].entries()) {
		entry.position = position;
	}

	const turn: Turn = {
		state: clone(start),
		gold: 0,
		heal: 0,
		damage: {},
		events: [],
		ended: null,
	};
	let nextDice = dice;
	let check: CheckRecord | null = null;

	const notEvaluated = (list: Entry[], reason: ReasonCode) => {
		for (const entry of list) if (!entry.verdict) reject(entry, reason);
	};

	const proposed = onSuccess.length > 0 ? normalised.check : null;
	if (!proposed) notEvaluated(onFailure, "check_not_possible");
	else {
		const gated = onSuccess.some(
			(entry) => classify(start, entry.action).gated,
		);
		const minimum: Difficulty =
			MIN_DIFFICULTY_BY_ROOM[
				start.depth as keyof typeof MIN_DIFFICULTY_BY_ROOM
			];
		const asked =
			proposed.difficulty ?? (gated ? minimum : DEFAULT_ADDED_DIFFICULTY);
		const difficulty = gated
			? maxBy([asked, minimum], (d) => DIFFICULTY_ORDER.indexOf(d))
			: asked;
		const mood = clamp(proposed.mood ?? 0, MOOD_MIN, MOOD_MAX);
		const target = gated
			? Math.max(TARGET[difficulty] - mood, TARGET[minimum])
			: TARGET[difficulty] - mood;
		check = {
			difficulty,
			mood,
			proposedDifficulty: proposed.difficulty,
			proposedMood: proposed.mood,
			serverAdded: proposed.difficulty === null,
			gated,
			target,
			d20: null,
		};
	}

	const resolveTurn = () => {
		for (const entry of setup) {
			if (!attempt(turn, entry, false) && check && turn.ended !== "lost") {
				notEvaluated(
					[...setup, ...onSuccess, ...onFailure],
					"earlier_step_rejected",
				);
				return;
			}
		}
		if (!check) return;
		if (turn.ended === "lost") {
			notEvaluated([...onSuccess, ...onFailure], "run_lost");
			return;
		}

		const trial = clone({ ...turn, events: [] });
		const trialEntries = onSuccess.map((entry) => ({ ...entry }));
		const possible = trialEntries
			.map((entry) => attempt(trial, entry, false))
			.some(Boolean);
		if (!possible) {
			for (const [i, entry] of onSuccess.entries()) {
				const found = trialEntries[i] as Entry;
				reject(entry, found.reason as ReasonCode);
				turn.events.push({ kind: "action", entry });
			}
			notEvaluated(onFailure, "check_not_possible");
			return;
		}

		const roll = rollD20(nextDice);
		nextDice = roll.stream;
		check.d20 = roll.d20;
		if (check.target <= 20 && roll.d20 >= check.target) {
			for (const entry of onSuccess) attempt(turn, entry, false);
			notEvaluated(onFailure, "branch_not_taken");
			return;
		}
		if (check.gated) {
			hurtPlayer(turn, "failure_cost", FAILED_GATED_CHECK_COST);
			if (isLost(turn)) {
				notEvaluated(onSuccess, "branch_not_taken");
				notEvaluated(onFailure, "run_lost");
				return;
			}
		}
		for (const entry of onFailure) attempt(turn, entry, true);
		notEvaluated(onSuccess, "branch_not_taken");
	};

	resolveTurn();

	if (!turn.ended) {
		const attackers = sortBy(
			turn.state.creatures.filter(
				(creature) =>
					creature.disposition === "hostile" &&
					!creature.defeated &&
					isNextTo(creature.position, turn.state.player.position),
			),
			[(creature) => creatureNumber(creature.id)],
		);
		for (const attacker of attackers) {
			if (turn.ended) break;
			hurtPlayer(turn, "attack", CREATURE_ATTACK_DAMAGE, attacker.id);
		}
	}

	return {
		state: turn.state,
		dice: nextDice,
		outcome: turn.ended ?? "resolved",
		record: buildRecord(turn.events, normalised.received, check),
	};
};

/** Sequences the record as ADR 0023 orders it: what happened, then not evaluated, then cut. */
const buildRecord = (
	events: Event[],
	received: Entry[],
	check: CheckRecord | null,
) => {
	const isNotEvaluated = (entry: Entry) =>
		entry.reason !== null && NOT_EVALUATED.includes(entry.reason);
	const ordered: Event[] = [
		...events.filter(
			(event) => event.kind === "effect" || !isNotEvaluated(event.entry),
		),
		...sortBy(received.filter(isNotEvaluated), [
			(entry) => entry.position ?? 0,
		]).map((entry): Event => ({ kind: "action", entry })),
		...received
			.filter((entry) => entry.reason === "too_many_actions")
			.map((entry): Event => ({ kind: "action", entry })),
	];

	const actions = new Map<Entry, ActionRecord>();
	const effects: EffectRecord[] = [];
	for (const [seq, event] of ordered.entries()) {
		if (event.kind === "effect") {
			effects.push({ seq, ...event.effect });
			continue;
		}
		const { entry } = event;
		actions.set(entry, {
			seq,
			location: entry.location,
			index: entry.index,
			position: entry.position,
			moved: isMoved(entry.list, entry.location),
			action: clone(entry.action),
			verdict: entry.verdict ?? "rejected",
			reason: entry.reason,
			path: entry.verdict === "applied" ? entry.path : null,
		});
	}
	return {
		actions: received.map((entry) => actions.get(entry) as ActionRecord),
		effects,
		check,
	};
};
