import { sortBy } from "es-toolkit";

import {
	CREATURE_ATTACK_DAMAGE,
	MAX_DAMAGE_PER_CREATURE_PER_TURN,
} from "#config";
import { PLAYER_ID } from "#contract/catalogues.ts";
import { type Creature, findCreature, isNextTo } from "#rules/room.ts";
import type { EffectRecord, Event, Turn } from "#rules/turn/types.ts";

export const overDamageCap = (turn: Turn, id: string, amount: number) =>
	(turn.damage[id] ?? 0) + amount > MAX_DAMAGE_PER_CREATURE_PER_TURN;

export const effect = (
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

export const hurtCreature = (turn: Turn, id: string, amount: number) => {
	turn.damage[id] = (turn.damage[id] ?? 0) + amount;
	const creature = findCreature(turn.state, id) as Creature;
	creature.health = Math.max(0, creature.health - amount);
	defeatIfDown(turn, creature);
};

export const defeatIfDown = (turn: Turn, creature: Creature) => {
	if (creature.health > 0 || creature.defeated) return;
	creature.defeated = true;
	turn.events.push(effect("defeat", creature.id));
};

export const checkLoss = (turn: Turn) => {
	if (turn.state.player.health > 0 || turn.ended === "lost") return;
	turn.events.push(effect("lost", PLAYER_ID));
	turn.ended = "lost";
};

export const hurtPlayer = (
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

const creatureNumber = (id: string) => Number(id.slice(1));

/** Each hostile creature next to the player attacks, in identifier order, until the run is lost. */
export const attackPlayer = (turn: Turn) => {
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
};
