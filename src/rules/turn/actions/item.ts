import {
	HARM_EFFECT,
	HEAL_EFFECT,
	INVENTORY_SLOTS,
	MAX_HEAL_PER_TURN,
	PLAYER_MAX_HP,
} from "#config";
import type { ReasonCode } from "#contract/reason-codes.ts";
import {
	type Creature,
	findCreature,
	findRoomItem,
	type HeldItem,
	holderOf,
	isNextTo,
	isOnOrNextTo,
	type RoomItem,
	type RoomState,
} from "#rules/room.ts";
import { hurtCreature, overDamageCap } from "#rules/turn/effects.ts";
import {
	inInventory,
	isDefeated,
	isItemKind,
	isKey,
	itemEffect,
	kindOf,
} from "#rules/turn/lookup.ts";
import type { ActionOf, Plan, Turn } from "#rules/turn/types.ts";

export const planGiveItem = (
	state: RoomState,
	action: ActionOf<"give_item">,
): ReasonCode | Plan => {
	const player = state.player.position;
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
};

export const planTakeItem = (
	state: RoomState,
	action: ActionOf<"take_item">,
): ReasonCode | Plan => {
	const player = state.player.position;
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
};

export const planUseItem = (
	turn: Turn,
	action: ActionOf<"use_item">,
): ReasonCode | Plan => {
	const state = turn.state;
	const player = state.player.position;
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
		t.state.inventory = t.state.inventory.filter((i) => i.id !== action.item);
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
};
