import { sortBy } from "es-toolkit";

import { NOT_EVALUATED, type ReasonCode } from "#contract/reason-codes.ts";
import type {
	ActionRecord,
	CheckRecord,
	EffectRecord,
	Entry,
	Event,
	List,
	Location,
} from "#rules/turn/types.ts";

export const reject = (entry: Entry, reason: ReasonCode) => {
	entry.verdict = "rejected";
	entry.reason = reason;
	return reason;
};

const isMoved = (list: List, location: Location) =>
	list !== (location === "actions" ? "setup" : location);

/** Sequences the record as ADR 0023 orders it: what happened, then not evaluated, then cut. */
export const buildRecord = (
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

	const actions: { entry: Entry; record: ActionRecord }[] = [];
	const effects: EffectRecord[] = [];
	for (const [seq, event] of ordered.entries()) {
		if (event.kind === "effect") {
			effects.push({ seq, ...event.effect });
			continue;
		}
		const { entry } = event;
		const record: ActionRecord = {
			seq,
			location: entry.location,
			index: entry.index,
			position: entry.position,
			moved: isMoved(entry.list, entry.location),
			action: structuredClone(entry.action),
			verdict: entry.verdict ?? "rejected",
			reason: entry.reason,
			path: entry.verdict === "applied" ? entry.path : null,
		};
		actions.push({ entry, record });
	}
	return {
		actions: sortBy(actions, [({ entry }) => received.indexOf(entry)]).map(
			({ record }) => record,
		),
		effects,
		check,
	};
};
