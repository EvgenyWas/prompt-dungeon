import { MAX_GOLD_GAIN_PER_TURN } from "#config";
import type { ReasonCode } from "#contract/reason-codes.ts";
import { isNextTo, isOnOrNextTo, type RoomState } from "#rules/room.ts";
import { hurtCreature, overDamageCap } from "#rules/turn/effects.ts";
import { findEntity, isDefeated, isKey } from "#rules/turn/lookup.ts";
import type { ActionOf, Plan, Turn } from "#rules/turn/types.ts";

export const planChangeHp = (
	turn: Turn,
	action: ActionOf<"change_hp">,
): ReasonCode | Plan => {
	const state = turn.state;
	const target = findEntity(state, action.entity);
	if (!target) return "unknown_reference";
	if (target.kind !== "player" && target.kind !== "creature") {
		return "invalid_value";
	}
	if (action.by === 0) return "invalid_value";
	if (target.kind === "creature" && action.by > 0) return "invalid_value";
	if (isDefeated(target)) return "invalid_value";
	if (target.kind === "player") {
		return action.by < 0 ? "server_owned_health" : "no_source";
	}
	const { creature } = target;
	if (!isNextTo(state.player.position, creature.position)) {
		return "out_of_reach";
	}
	const damage = -action.by;
	if (overDamageCap(turn, creature.id, damage)) return "over_damage_cap";
	return (t) => hurtCreature(t, creature, damage);
};

export const planChangeGold = (
	turn: Turn,
	action: ActionOf<"change_gold">,
): ReasonCode | Plan => {
	const state = turn.state;
	const from = findEntity(state, action.from);
	if (!from) return "no_source";
	const to = findEntity(state, action.to);
	if (!to) return "unknown_reference";
	/** The creature being paid, or `null` if the player is not paying one. */
	const payee =
		from.kind === "player" && to.kind === "creature" ? to.creature : null;
	/** The creature being taken from, or `null` if the player is not taking. */
	const payer =
		from.kind === "creature" && to.kind === "player" ? from.creature : null;
	const creature = payee ?? payer;
	if (!creature) return "invalid_value";
	if (action.amount <= 0) return "invalid_value";
	if (payee?.defeated) return "invalid_value";
	const sourceGold = payee ? state.player.gold : creature.gold;
	if (sourceGold < action.amount) return "no_source";
	if (!isNextTo(state.player.position, creature.position)) {
		return "out_of_reach";
	}
	if (payer && turn.gold + action.amount > MAX_GOLD_GAIN_PER_TURN) {
		return "over_cap";
	}
	return (t) => {
		const sign = payee ? 1 : -1;
		creature.gold += sign * action.amount;
		t.state.player.gold -= sign * action.amount;
		if (payer) t.gold += action.amount;
	};
};

export const planSetDisposition = (
	state: RoomState,
	action: ActionOf<"set_disposition">,
): ReasonCode | Plan => {
	const target = findEntity(state, action.entity);
	if (!target) return "unknown_reference";
	if (target.kind !== "creature" || target.creature.defeated) {
		return "invalid_value";
	}
	const { creature } = target;
	if (!isNextTo(state.player.position, creature.position)) {
		return "out_of_reach";
	}
	return () => {
		creature.disposition = action.disposition;
	};
};

export const planRemoveEntity = (
	state: RoomState,
	action: ActionOf<"remove_entity">,
): ReasonCode | Plan => {
	const player = state.player.position;
	const target = findEntity(state, action.entity);
	if (!target) return "unknown_reference";
	if (isKey(state, action.entity)) return "key_rule";
	if (target.kind === "creature") {
		const { creature } = target;
		if (!isNextTo(player, creature.position)) return "out_of_reach";
		return (t) => {
			t.state.creatures = t.state.creatures.filter((c) => c !== creature);
			t.state.items = t.state.items.filter(
				(i) => !creature.items.includes(i.id),
			);
		};
	}
	if (target.kind !== "board_item") return "invalid_value";
	if (!isOnOrNextTo(player, target.position)) return "out_of_reach";
	const { item } = target;
	return (t) => {
		t.state.items = t.state.items.filter((i) => i !== item);
	};
};
