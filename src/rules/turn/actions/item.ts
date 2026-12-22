import {
	HARM_EFFECT,
	HEAL_EFFECT,
	INVENTORY_SLOTS,
	MAX_HEAL_PER_TURN,
	PLAYER_MAX_HP,
} from "#config";
import type { ReasonCode } from "#contract/reason-codes.ts";
import {
	holderOf,
	isNextTo,
	isOnOrNextTo,
	type RoomState,
} from "#rules/room.ts";
import { hurtCreature, overDamageCap } from "#rules/turn/effects.ts";
import {
	findEntity,
	inInventory,
	isDefeated,
	isItem,
	isKey,
	itemEffect,
} from "#rules/turn/lookup.ts";
import type { ActionOf, Plan, Turn } from "#rules/turn/types.ts";

export const planGiveItem = (
	state: RoomState,
	action: ActionOf<"give_item">,
): ReasonCode | Plan => {
	const given = findEntity(state, action.item);
	if (!given) return "no_source";
	const to = findEntity(state, action.to);
	if (!to) return "unknown_reference";
	const key = isKey(state, action.item);
	if (!key && !isItem(given)) return "invalid_value";
	if (to.kind !== "creature" || to.creature.defeated) return "invalid_value";
	if (key) return "key_rule";
	const held = state.inventory.find((i) => i.id === action.item);
	if (!held) return "no_source";
	const { creature } = to;
	if (!isNextTo(state.player.position, creature.position)) {
		return "out_of_reach";
	}
	return (t) => {
		t.state.inventory = t.state.inventory.filter((i) => i !== held);
		creature.items.push(held.id);
		t.state.items.push({ ...held, position: null });
	};
};

export const planTakeItem = (
	state: RoomState,
	action: ActionOf<"take_item">,
): ReasonCode | Plan => {
	const player = state.player.position;
	const target = findEntity(state, action.item);
	if (!target) return "no_source";
	if (target.kind !== "board_item" && target.kind !== "held_item") {
		return "invalid_value";
	}
	const { item } = target;
	const holder = holderOf(state, item.id);
	const reachable =
		target.kind === "board_item"
			? isOnOrNextTo(player, target.position)
			: holder !== undefined && isNextTo(player, holder.position);
	if (!reachable) return "out_of_reach";
	if (item.effect !== "key" && state.inventory.length >= INVENTORY_SLOTS) {
		return "inventory_full";
	}
	return (t) => {
		t.state.items = t.state.items.filter((i) => i !== item);
		for (const creature of t.state.creatures) {
			creature.items = creature.items.filter((id) => id !== item.id);
		}
		const held = { id: item.id, effect: item.effect };
		if (item.effect === "key") t.state.key = held;
		else t.state.inventory.push(held);
	};
};

export const planUseItem = (
	turn: Turn,
	action: ActionOf<"use_item">,
): ReasonCode | Plan => {
	const state = turn.state;
	const used = findEntity(state, action.item);
	if (!used) return "no_source";
	const target = findEntity(state, action.target);
	if (!target) return "unknown_reference";
	const key = isKey(state, action.item);
	if (!key && !isItem(used)) return "invalid_value";
	if (target.kind !== "player" && target.kind !== "creature") {
		return "invalid_value";
	}
	if (isDefeated(target)) return "invalid_value";
	const kindOfEffect = itemEffect(state, action.item);
	if (!key) {
		const fits =
			(kindOfEffect === "heal" && target.kind === "player") ||
			(kindOfEffect === "harm" && target.kind === "creature");
		if (!fits) return "invalid_value";
	}
	if (key) return "key_rule";
	if (!inInventory(state, action.item)) return "no_source";
	if (target.kind === "creature") {
		const { creature } = target;
		if (!isNextTo(state.player.position, creature.position)) {
			return "out_of_reach";
		}
		if (overDamageCap(turn, creature.id, HARM_EFFECT)) {
			return "over_damage_cap";
		}
	} else if (turn.heal + HEAL_EFFECT > MAX_HEAL_PER_TURN) {
		return "over_cap";
	}
	return (t) => {
		t.state.inventory = t.state.inventory.filter((i) => i.id !== action.item);
		if (target.kind === "creature") {
			hurtCreature(t, target.creature, HARM_EFFECT);
		} else {
			t.heal += HEAL_EFFECT;
			t.state.player.health = Math.min(
				PLAYER_MAX_HP,
				t.state.player.health + HEAL_EFFECT,
			);
		}
	};
};
