import { assert, describe, expect, test } from "vitest";

import {
	flatProposalJsonSchema,
	proposalJsonSchema,
} from "#server/ai/proposal-json-schema.ts";

const forbiddenKeys = [
	"$ref",
	"$defs",
	"definitions",
	"minimum",
	"maximum",
	"exclusiveMinimum",
	"exclusiveMaximum",
	"minLength",
	"maxLength",
	"pattern",
	"minItems",
	"maxItems",
	"format",
];

type Node = Record<string, unknown>;

const isNode = (value: unknown): value is Node =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const nodes = (value: unknown): Node[] => {
	if (Array.isArray(value)) {
		return value.flatMap(nodes);
	}
	if (isNode(value)) {
		return [value, ...Object.values(value).flatMap(nodes)];
	}
	return [];
};

const actionBranches = (schema: unknown): Node[] =>
	nodes(schema).flatMap(({ items }) =>
		isNode(items) && Array.isArray(items.oneOf)
			? items.oneOf.filter(isNode)
			: [],
	);

describe.each([
	{
		name: "proposal",
		schema: proposalJsonSchema,
		file: "./__snapshots__/proposal.schema.json",
		branchCount: 44,
	},
	{
		name: "flat proposal",
		schema: flatProposalJsonSchema,
		file: "./__snapshots__/flat-proposal.schema.json",
		branchCount: 22,
	},
])("$name JSON Schema", ({ schema, file, branchCount }) => {
	test("has no reference or bound keyword", () => {
		const present = nodes(schema).flatMap((node) =>
			forbiddenKeys.filter((key) => key in node),
		);
		expect(present).toEqual([]);
	});

	test("closes every object", () => {
		const objects = nodes(schema).filter((node) => node.type === "object");
		expect(objects.length).toBeGreaterThan(0);
		for (const node of objects) {
			expect(node.additionalProperties).toBe(false);
		}
	});

	test("puts type first in every action", () => {
		const branches = actionBranches(schema);
		expect(branches).toHaveLength(branchCount);
		for (const branch of branches) {
			const { properties } = branch;
			assert(isNode(properties));
			expect(Object.keys(properties)[0]).toBe("type");
		}
	});

	test("matches the committed file", async () => {
		await expect(`${JSON.stringify(schema, null, "\t")}\n`).toMatchFileSnapshot(
			file,
		);
	});
});
