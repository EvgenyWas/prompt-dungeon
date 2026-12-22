import { describe, expect, test } from "vitest";
import type { AnyStateMachine, AnyStateNode } from "xstate";
import { getStateNodes } from "xstate/graph";

import { runMachine } from "./run.ts";
import { turnStageMachine } from "./turn-stage.ts";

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
		const nodes = [machine.root, ...getStateNodes(machine)];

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
				(action) => typeof action === "function" && "resolve" in action,
			);
			expect(inline).toEqual([]);
			expect(builtIn).toEqual([]);
			expect(Object.keys(machine.implementations.actors)).toEqual([]);
		});
	},
);
