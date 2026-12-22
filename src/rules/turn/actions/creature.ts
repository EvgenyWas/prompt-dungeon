import { MAX_GOLD_GAIN_PER_TURN } from "#config";
import type { ReasonCode } from "#contract/reason-codes.ts";
import {
	type Creature,
	findCreature,
	findRoomItem,
	isNextTo,
	isOnOrNextTo,
	type Position,
	type RoomItem,
	type RoomState,
} from "#rules/room.ts";
import { hurtCreature, overDamageCap } from "#rules/turn/effects.ts";
import { isDefeated, isKey, kindOf } from "#rules/turn/lookup.ts";
import type { ActionOf, Plan, Turn } from "#rules/turn/types.ts";

export const planChangeHp = (
	turn: Turn,
	action: ActionOf<"change_hp">,
): ReasonCode | Plan => {
	const state = turn.state;
	const player = state.player.position;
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
};

export const planChangeGold = (
	turn: Turn,
	action: ActionOf<"change_gold">,
): ReasonCode | Plan => {
	const state = turn.state;
	const player = state.player.position;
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
};

export const planSetDisposition = (
	state: RoomState,
	action: ActionOf<"set_disposition">,
): ReasonCode | Plan => {
	const player = state.player.position;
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
};

export const planRemoveEntity = (
	state: RoomState,
	action: ActionOf<"remove_entity">,
): ReasonCode | Plan => {
	const player = state.player.position;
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
			t.state.creatures = t.state.creatures.filter((c) => c.id !== creature.id);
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
};
