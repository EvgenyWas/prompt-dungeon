import { spawnSync } from "node:child_process";
import {
	copyFileSync,
	mkdirSync,
	mkdtempSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

const root = resolve(import.meta.dirname, "..");
const biome = join(root, "node_modules", ".bin", "biome");

type Probe = { file: string; specifier: string; allowed: boolean };

const probes: Probe[] = [
	{ file: "src/contract/a.ts", specifier: "valibot", allowed: true },
	{
		file: "src/contract/sub/b.ts",
		specifier: "#contract/ids.ts",
		allowed: true,
	},
	{ file: "src/contract/c.ts", specifier: "react", allowed: false },
	{ file: "src/contract/sub/d.ts", specifier: "../ids.ts", allowed: false },

	{ file: "src/config.ts", specifier: "#contract/ids.ts", allowed: false },

	{ file: "src/rules/a.ts", specifier: "./sibling.ts", allowed: true },
	{ file: "src/rules/b.ts", specifier: "#contract/x.ts", allowed: true },
	{ file: "src/rules/c.ts", specifier: "#config", allowed: true },
	{ file: "src/rules/d.ts", specifier: "../server/index.ts", allowed: false },
	{ file: "src/rules/e.ts", specifier: "./../server/index.ts", allowed: false },
	{
		file: "src/rules/f.ts",
		specifier: "#rules/../server/index.ts",
		allowed: false,
	},
	{ file: "src/rules/g.ts", specifier: "valibot", allowed: false },
	{ file: "src/rules/h.ts", specifier: "#server/index.ts", allowed: false },
	{ file: "src/rules/i.ts", specifier: "agents", allowed: false },

	{ file: "src/app/a.tsx", specifier: "#rules/layout.ts", allowed: true },
	{ file: "src/app/b.tsx", specifier: "react", allowed: true },
	{ file: "src/app/c.tsx", specifier: "agents/react", allowed: true },
	{ file: "src/app/d.tsx", specifier: "#rules/dice.ts", allowed: false },
	{ file: "src/app/e.tsx", specifier: "#server/index.ts", allowed: false },
	{ file: "src/app/f.tsx", specifier: "../server/index.ts", allowed: false },

	{ file: "src/server/a.ts", specifier: "#rules/layout.ts", allowed: true },
	{ file: "src/server/b.ts", specifier: "agents", allowed: true },
	{ file: "src/server/c.ts", specifier: "#app/App.tsx", allowed: false },
	{ file: "src/server/d.ts", specifier: "../app/App.tsx", allowed: false },

	{ file: "src/rules/z.test.ts", specifier: "#server/index.ts", allowed: true },
];

let dir: string;
let refused: Set<string>;

beforeAll(() => {
	dir = mkdtempSync(join(tmpdir(), "boundaries-"));
	copyFileSync(join(root, "biome.json"), join(dir, "biome.json"));
	copyFileSync(join(root, "package.json"), join(dir, "package.json"));
	for (const { file, specifier } of probes) {
		mkdirSync(dirname(join(dir, file)), { recursive: true });
		writeFileSync(
			join(dir, file),
			`import { a } from "${specifier}";\nexport { a };\n`,
		);
	}
	const run = spawnSync(
		biome,
		[
			"lint",
			"--vcs-enabled=false",
			"--reporter=json",
			"--max-diagnostics=none",
			".",
		],
		{
			cwd: dir,
			encoding: "utf8",
		},
	);
	const report = JSON.parse(run.stdout) as {
		diagnostics: { category: string; location: { path: string } }[];
	};
	refused = new Set(
		report.diagnostics
			.filter((d) => d.category === "lint/style/noRestrictedImports")
			.map((d) => d.location.path),
	);
});

afterAll(() => {
	rmSync(dir, { recursive: true, force: true });
});

describe("ADR 0019 import boundaries", () => {
	test.each(probes)(
		"$file importing $specifier: allowed $allowed",
		({ file, allowed }) => {
			expect(refused.has(file)).toBe(!allowed);
		},
	);
});
