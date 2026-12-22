import { describe, expect, test } from "vitest";
import type { AnyStateMachine, AnyStateNode } from "xstate";

import { runMachine } from "./run.ts";
import { turnStageMachine } from "./turn-stage.ts";

const withDescendants = (node: AnyStateNode): AnyStateNode[] => [
	node,
	...Object.values(node.states).flatMap(withDescendants),
];

const actionsOf = (node: AnyStateNode) => [
	...(node.initial?.actions ?? []),
	...node.entry,
	...node.exit,
	...[...node.transitions.values()].flat().flatMap((t) => t.actions),
	...(node.always ?? []).flatMap((t) => t.actions),
];

// The session actor has no live actor to run a delay or a child (ADR 0028).
describe.each<AnyStateMachine>([runMachine, turnStageMachine])(
	"the $id machine",
	(machine) => {
		const nodes = withDescendants(machine.root);

		test("declares no after and no invoke", () => {
			expect(nodes.flatMap((node) => node.after)).toEqual([]);
			expect(nodes.flatMap((node) => node.invoke)).toEqual([]);
		});

		// A built-in such as `spawnChild` is a function with a `resolve`; a machine action is a name.
		test("spawns nothing", () => {
			const inline = nodes
				.flatMap(actionsOf)
				.filter((action) => typeof action === "function");
			const builtIn = Object.values(machine.implementations.actions).filter(
				(action) => "resolve" in (action as object),
			);
			expect(inline).toEqual([]);
			expect(builtIn).toEqual([]);
			expect(Object.keys(machine.implementations.actors)).toEqual([]);
		});
	},
);
