import { isSubset } from "es-toolkit";
import * as v from "valibot";

import {
	CREATURE_GOLD_MAX,
	CREATURE_GOLD_MIN,
	CREATURES_PER_ROOM,
	FINAL_GUARDIAN_TIER,
	HEALTH_TIER_HP,
	INTRO_MAX_CHARS,
	ITEMS_PER_ROOM,
	NAME_MAX_CHARS,
	PERSONALITY_MAX_CHARS,
	ROOMS_PER_RUN,
} from "#config";
import {
	CREATURE_SPRITES,
	HAZARDS,
	ITEM_EFFECTS,
	ITEM_SPRITES,
} from "#contract/catalogues.ts";
import { RoomManifest } from "#contract/room-manifest.ts";

/** The rules of ADR 0016 beyond a manifest's shape, in the order they are reported. */
const CONTENT_RULES = [
	"creature_count",
	"item_count",
	"name_length",
	"personality_length",
	"intro_length",
	"unique_keys",
	"gold_range",
	"creature_sprite",
	"item_sprite",
	"hazard",
	"item_effect",
	"health_tier",
	"obstacle_ref",
	"guard_hostile",
	"lock_item_key",
	"extra_key",
	"item_holder",
	"key_held",
	"final_guard",
	"final_guard_tier",
] as const;
type ContentRule = (typeof CONTENT_RULES)[number];

/** A validation rule of ADR 0016 that a manifest can break; `schema` is its shape. */
export type ManifestRule = "schema" | ContentRule;

const outside = (value: number, min: number, max: number) =>
	value < min || value > max;
const longerThan = (max: number) => (text: string) => [...text].length > max;

/**
 * Checks a manifest for the room at `depth`, from 1, against its schema and then every rule of
 * ADR 0016. A shape failure reports `schema` alone; otherwise every broken rule is listed.
 */
export const validateManifest = (
	input: unknown,
	depth: number,
):
	| { ok: true; manifest: RoomManifest }
	| { ok: false; broken: ManifestRule[] } => {
	const parsed = v.safeParse(RoomManifest, input);
	if (!parsed.success) return { ok: false, broken: ["schema"] };

	const manifest = parsed.output;
	const { creatures, items, obstacle } = manifest;
	const creatureKeys = creatures.map((creature) => creature.key);
	const keys = [...creatureKeys, ...items.map((item) => item.key)];
	const guard =
		obstacle.kind === "guard"
			? creatures.find((creature) => creature.key === obstacle.ref)
			: undefined;
	const lockItem =
		obstacle.kind === "lock"
			? items.find((item) => item.key === obstacle.ref)
			: undefined;
	const final = depth === ROOMS_PER_RUN;

	const rules: Record<ContentRule, boolean> = {
		creature_count: outside(
			creatures.length,
			CREATURES_PER_ROOM.min,
			CREATURES_PER_ROOM.max,
		),
		item_count: outside(items.length, ITEMS_PER_ROOM.min, ITEMS_PER_ROOM.max),
		name_length: [
			manifest.theme,
			...keys,
			...creatures.flatMap((creature) => [creature.name, creature.tag]),
			...items.map((item) => item.name),
		].some(longerThan(NAME_MAX_CHARS)),
		personality_length: creatures
			.map((creature) => creature.personality)
			.some(longerThan(PERSONALITY_MAX_CHARS)),
		intro_length: longerThan(INTRO_MAX_CHARS)(manifest.intro),
		unique_keys: new Set(keys).size < keys.length,
		gold_range: creatures.some((creature) =>
			outside(creature.gold, CREATURE_GOLD_MIN, CREATURE_GOLD_MAX),
		),
		creature_sprite: !isSubset(
			CREATURE_SPRITES,
			creatures.map((creature) => creature.sprite),
		),
		item_sprite: !isSubset(
			ITEM_SPRITES,
			items.map((item) => item.sprite),
		),
		hazard: !isSubset(HAZARDS, [manifest.hazard]),
		item_effect: !isSubset(
			ITEM_EFFECTS,
			items.map((item) => item.effect),
		),
		health_tier: creatures.some(
			(creature) => !Object.hasOwn(HEALTH_TIER_HP, creature.tier),
		),
		obstacle_ref: !guard && !lockItem,
		guard_hostile: guard !== undefined && guard.disposition !== "hostile",
		lock_item_key: lockItem !== undefined && lockItem.effect !== "key",
		extra_key: items.some((item) => item.effect === "key" && item !== lockItem),
		item_holder: items.some(
			(item) =>
				item.holder !== undefined && !creatureKeys.includes(item.holder),
		),
		key_held: lockItem?.holder !== undefined,
		final_guard: final && obstacle.kind !== "guard",
		final_guard_tier:
			final && guard !== undefined && guard.tier !== FINAL_GUARDIAN_TIER,
	};
	const broken = CONTENT_RULES.filter((rule) => rules[rule]);

	return broken.length ? { ok: false, broken } : { ok: true, manifest };
};
