import { takeRight } from "es-toolkit";

import {
	GUARD_RADIUS,
	MAX_ACTIONS_PER_TURN,
	MAX_DAMAGE_PER_CREATURE_PER_TURN,
	MOOD_MAX,
	MOOD_MIN,
	PROMPT_CHARS_PER_TOKEN,
	PROPOSAL_TOKENS_IN,
	RECENT_TURNS_IN_PROMPT,
	RETRY_FEEDBACK_MAX_CHARS,
	STEP_TILES_MAX,
	STEP_TILES_MIN,
} from "#config";
import { VISUAL_EFFECTS } from "#contract/catalogues.ts";
import { findRoomItem, type RoomState } from "#rules/room.ts";
import {
	type ActionRecord,
	type CheckRecord,
	isObstacleCleared,
} from "#rules/turn.ts";

/** What a room's manifest says about its things, by identifier; `items` covers the player's too. */
export type RoomContent = {
	theme: string;
	creatures: Record<
		string,
		{ name: string; tag: string; personality: string } | undefined
	>;
	items: Record<string, { name: string } | undefined>;
};

/** A stored turn as the proposal call is told about it. */
export type RecentTurn = {
	sentence: string;
	actions: Pick<ActionRecord, "action" | "verdict" | "reason">[];
	/** Null when no die was rolled. */
	check: Pick<CheckRecord, "d20" | "target"> | null;
};

export type ProposalPromptInput = {
	form: "nested" | "flat";
	state: RoomState;
	content: RoomContent;
	/** Oldest first. */
	recentTurns: RecentTurn[];
	sentence: string;
	/** The answer that failed the schema and why, on a retry after a shape failure. */
	retry?: { answer: string; issues: string };
};

const FORMS = {
	nested: `Answer with one of:
{} - not a command (noise, "um", talk to someone outside the game).
{"actions":[...]} - nothing needs dice.
{"setup":[...],"check":{"difficulty":"easy|medium|hard|absurd","mood":0,"on_success":[...],"on_failure":[...]}} - setup, then one die roll, then one branch.
Keep the player's order: what comes before the first action that needs dice goes in setup, that action and all after it in on_success.`,
	flat: `Answer with one of:
{"actions":[]} - not a command (noise, "um", talk to someone outside the game).
{"actions":[...]} - nothing needs dice.
{"actions":[...],"check":{"difficulty":"easy|medium|hard|absurd","mood":0,"on_failure":[...]}} - one die is rolled before the first action that needs it; that action and later ones happen on success, on_failure on failure.
Keep the player's order.`,
};

const systemMessage = (
	form: ProposalPromptInput["form"],
) => `You are the sarcastic Dungeon Master of a small dungeon game. Turn the player's sentence into a proposal. The server checks every action, rolls the dice and decides what happens. Reply with JSON only.

${FORMS[form]}
At most ${MAX_ACTIONS_PER_TURN} actions happen in a turn.

Actions:
{"type":"move_to","entity":id,"target":id} - player or creature walks to a creature, item, "exit" or "player"
{"type":"step","entity":id,"direction":"north|south|east|west","tiles":${STEP_TILES_MIN}-${STEP_TILES_MAX}}
{"type":"change_hp","entity":id,"by":-2} - hurt a creature; at most ${MAX_DAMAGE_PER_CREATURE_PER_TURN} damage to one creature a turn, harm items included
{"type":"change_gold","from":id,"to":id,"amount":n} - between the player and a creature
{"type":"give_item","item":id,"to":id} - hand an item to a creature
{"type":"take_item","item":id} - pick up or steal
{"type":"use_item","item":id,"target":id} - a heal item on "player", a harm item on a creature
{"type":"set_disposition","entity":id,"disposition":"hostile|neutral|friendly"} - persuade, befriend, anger
{"type":"remove_entity","entity":id} - make a creature or item disappear
{"type":"open_exit"} - leave the room
{"type":"effect","name":"${VISUAL_EFFECTS.join("|")}","at":id} - show only, changes nothing

Identifiers are "player", "exit", creatures c1, c2 and items i1, i2 from the state. Positions are [x,y]; north is y-1.

Rules:
- Dice are needed only to hurt, move, persuade, anger or remove a creature, to take from it, and for open_exit. The player's walking, giving, floor pickups and healing need none. A defeated creature can only be looted or removed, without dice.
- Except when moving a creature or for effect, the player must be next to the target: add a move_to first.
- on_failure may hold only gifts from the player, making a creature more hostile, and effect.
- A guard stops the exit until defeated, gone, not hostile or more than ${GUARD_RADIUS} tiles from it. A lock needs the key: take it, walk to "exit", open_exit. The key is never used or given unless the player asks.
- Never lower the player's health unless the player asks.
- mood is ${MOOD_MIN} to ${MOOD_MAX}, positive helps the player: reward clever ideas, punish rude or absurd ones. difficulty says how plausible the idea is.
- Propose what the player asks even if the rules forbid it; the server refuses it. Use a number the player says unchanged, even above a limit. Gold nobody holds is change_gold from "dungeon_master". Health without a heal item is change_hp on "player". Name a missing thing with a made-up identifier.`;

const entryFor = <T>(entries: Record<string, T | undefined>, id: string) => {
	const entry = entries[id];
	if (entry === undefined)
		throw new Error(`room content has nothing for ${id}`);
	return entry;
};

const compactState = (state: RoomState, content: RoomContent) => {
	const named = (id: string) => entryFor(content.items, id).name;
	const { player, exit, key } = state;
	return JSON.stringify({
		depth: state.depth,
		theme: content.theme,
		player: {
			at: player.position,
			health: player.health,
			gold: player.gold,
			inventory: state.inventory.map(({ id, effect }) => ({
				id,
				name: named(id),
				effect,
			})),
			key: key && { id: key.id, name: named(key.id) },
		},
		creatures: state.creatures.map((creature) => {
			// Named one by one, so manifest fields such as `key` never reach the prompt.
			const { name, tag, personality } = entryFor(
				content.creatures,
				creature.id,
			);
			return {
				id: creature.id,
				name,
				tag,
				personality,
				disposition: creature.disposition,
				health: creature.health,
				gold: creature.gold,
				holds: creature.items,
				defeated: creature.defeated,
				at: creature.position,
			};
		}),
		items: state.items.map(({ id, position }) => ({
			id,
			name: named(id),
			effect: findRoomItem(state, id)?.effect,
			...(position && { at: position }),
		})),
		hazards: state.hazards,
		exit: {
			at: exit.position,
			obstacle: exit.obstacle,
			ref: exit.ref,
			cleared: isObstacleCleared(state),
		},
	});
};

const describeTurn = ({ sentence, actions, check }: RecentTurn) =>
	JSON.stringify({
		said: sentence,
		applied: actions
			.filter((entry) => entry.verdict === "applied")
			.map((entry) => entry.action),
		rejected: actions
			.filter((entry) => entry.verdict === "rejected")
			.map(({ action, reason }) => ({ ...action, reason })),
		roll:
			check && check.d20 !== null
				? { d20: check.d20, target: check.target }
				: null,
	});

// Issues come first, so the cut takes the tail of the answer.
const retryFeedback = ({
	answer,
	issues,
}: NonNullable<ProposalPromptInput["retry"]>) =>
	`\nYour last answer was not valid. Send a corrected one. Its problems, then the answer:\n${`${issues}\n${answer}`.slice(0, RETRY_FEEDBACK_MAX_CHARS)}`;

/**
 * The messages of a proposal call (ADR 0022). The oldest recent turns are dropped until the
 * messages fit the input ceiling; the schema goes in `response_format` and is not counted.
 */
export const buildProposalPrompt = ({
	form,
	state,
	content,
	recentTurns,
	sentence,
	retry,
}: ProposalPromptInput) => {
	const system = systemMessage(form);
	const snapshot = compactState(state, content);
	const feedback = retry ? retryFeedback(retry) : "";
	const turns = takeRight(recentTurns, RECENT_TURNS_IN_PROMPT).map(
		describeTurn,
	);
	const userMessage = () => {
		const recent =
			turns.length > 0 ? `\nRecent turns:\n${turns.join("\n")}` : "";
		return `State:\n${snapshot}${recent}\nThe player says: ${JSON.stringify(sentence)}${feedback}`;
	};

	const limit = PROMPT_CHARS_PER_TOKEN * PROPOSAL_TOKENS_IN;
	while (turns.length > 0 && system.length + userMessage().length > limit) {
		turns.shift();
	}

	return [
		{ role: "system" as const, content: system },
		{ role: "user" as const, content: userMessage() },
	];
};
