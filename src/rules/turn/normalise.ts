import { dropWhile, takeWhile } from "es-toolkit";

import type { Action, FlatProposal, Proposal } from "#contract/proposal.ts";
import type { RoomState } from "#rules/room.ts";
import { classify } from "#rules/turn/classify.ts";
import { reject } from "#rules/turn/record.ts";
import type { Difficulty, Entry, List, Location } from "#rules/turn/types.ts";

/** A proposal after ADR 0017 step 2. */
export type Normalised = {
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
export const normalise = (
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

export const cut = (list: Entry[], room: number) => {
	for (const entry of list.slice(Math.max(0, room))) {
		reject(entry, "too_many_actions");
	}
	return list.slice(0, Math.max(0, room));
};
