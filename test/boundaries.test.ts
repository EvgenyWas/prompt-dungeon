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

type Probe = {
	file: string;
	specifier: string;
	/** Whether the lint rule should let the import through. */
	allowed: boolean;
	/** The imported binding; defaults to `a`. */
	name?: string;
	/** Source written to the file in place of the generated named import. */
	statement?: string;
};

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
	{ file: "src/rules/g.ts", specifier: "valibot", allowed: true },
	{ file: "src/rules/h.ts", specifier: "#server/index.ts", allowed: false },
	{ file: "src/rules/i.ts", specifier: "agents", allowed: false },

	{ file: "src/app/a.tsx", specifier: "#rules/layout.ts", allowed: true },
	{ file: "src/app/b.tsx", specifier: "react", allowed: true },
	{ file: "src/app/c.tsx", specifier: "agents/react", allowed: true },
	{ file: "src/app/d.tsx", specifier: "#rules/dice.ts", allowed: false },
	{ file: "src/app/e.tsx", specifier: "#server/index.ts", allowed: false },
	{ file: "src/app/f.tsx", specifier: "../server/index.ts", allowed: false },
	{ file: "src/app/g.tsx", specifier: "agents/client", allowed: true },
	{ file: "src/app/h.tsx", specifier: "agents/voice/client", allowed: true },
	{ file: "src/app/i.tsx", specifier: "agents/voice/react", allowed: true },
	{ file: "src/app/j.tsx", specifier: "agents", allowed: false },
	{ file: "src/app/k.tsx", specifier: "agents/voice", allowed: false },

	{ file: "src/server/a.ts", specifier: "#rules/layout.ts", allowed: true },
	{ file: "src/server/b.ts", specifier: "agents", allowed: true },
	{ file: "src/server/c.ts", specifier: "#app/App.tsx", allowed: false },
	{ file: "src/server/d.ts", specifier: "../app/App.tsx", allowed: false },
	{ file: "src/server/e.ts", specifier: "./sibling.ts", allowed: true },
	{ file: "src/server/f.ts", specifier: "cloudflare:workers", allowed: true },
	{ file: "src/server/g.ts", specifier: "node:crypto", allowed: true },
	{ file: "src/server/h.ts", specifier: "node:fs/promises", allowed: true },
	{
		file: "src/server/i.ts",
		specifier: "@valibot/to-json-schema",
		allowed: true,
	},
	{ file: "src/server/j.ts", specifier: "agents/voice", allowed: true },
	{ file: "src/server/k.ts", specifier: "react", allowed: false },
	{ file: "src/server/l.ts", specifier: "react-dom/client", allowed: false },
	{ file: "src/server/m.ts", specifier: "..", allowed: false },
	{ file: "src/server/n.ts", specifier: "./..", allowed: false },
	{ file: "src/server/o.ts", specifier: "agents/react", allowed: false },
	{
		file: "src/server/p.ts",
		specifier: "agents/voice/client",
		allowed: false,
	},

	{ file: "src/contract/g.ts", specifier: "any-pure-library", allowed: true },
	{ file: "src/contract/h.ts", specifier: "#config", allowed: false },
	{ file: "src/contract/i.ts", specifier: "#rules/dice.ts", allowed: false },
	{ file: "src/contract/j.ts", specifier: "node:crypto", allowed: false },
	{ file: "src/contract/k.ts", specifier: "agents", allowed: false },

	{ file: "src/rules/s.ts", specifier: "any-pure-library", allowed: true },
	{ file: "src/rules/t.ts", specifier: "node:crypto", allowed: false },
	{ file: "src/rules/u.ts", specifier: "cloudflare:workers", allowed: false },
	{ file: "src/rules/v.ts", specifier: "react", allowed: false },
	{ file: "src/rules/w.ts", specifier: "agents/client", allowed: false },
	{ file: "src/rules/x.ts", specifier: "#app/App.tsx", allowed: false },

	{ file: "src/app/o.tsx", specifier: "any-pure-library", allowed: true },
	{ file: "src/app/p.tsx", specifier: "#rules/place.ts", allowed: true },
	{ file: "src/app/q.tsx", specifier: "node:fs", allowed: false },
	{ file: "src/app/r.tsx", specifier: "cloudflare:workers", allowed: false },

	{ file: "src/server/s.ts", specifier: "any-pure-library", allowed: true },
	{ file: "src/server/t.ts", specifier: "react", allowed: false },
	{ file: "src/server/u.ts", specifier: "react-dom", allowed: false },

	{ file: "src/contract/e.ts", specifier: "es-toolkit", allowed: true },
	{ file: "src/rules/j.ts", specifier: "es-toolkit", allowed: true },
	{ file: "src/rules/k.ts", specifier: "es-toolkit/array", allowed: true },
	{ file: "src/app/l.tsx", specifier: "es-toolkit", allowed: true },
	{ file: "src/server/q.ts", specifier: "es-toolkit/object", allowed: true },
	{ file: "src/rules/l.ts", specifier: "es-toolkit/compat", allowed: true },

	{
		file: "src/contract/f.ts",
		specifier: "es-toolkit",
		name: "shuffle",
		allowed: false,
	},
	{
		file: "src/rules/m.ts",
		specifier: "es-toolkit",
		name: "random",
		allowed: false,
	},
	{
		file: "src/rules/n.ts",
		specifier: "es-toolkit",
		name: "randomInt",
		allowed: false,
	},
	{
		file: "src/rules/o.ts",
		specifier: "es-toolkit/array",
		name: "sample",
		allowed: false,
	},
	{
		file: "src/rules/p.ts",
		specifier: "es-toolkit/compat",
		name: "sampleSize",
		allowed: false,
	},
	{
		file: "src/app/m.tsx",
		specifier: "es-toolkit",
		name: "shuffle",
		allowed: false,
	},
	{
		file: "src/server/r.ts",
		specifier: "es-toolkit/math",
		name: "random",
		allowed: false,
	},
	{
		file: "src/rules/q.ts",
		specifier: "es-toolkit",
		name: "partition",
		allowed: true,
	},

	{
		file: "src/rules/r.ts",
		specifier: "es-toolkit",
		statement: 'import * as toolkit from "es-toolkit";\nexport { toolkit };\n',
		allowed: false,
	},
	{
		file: "src/app/n.tsx",
		specifier: "es-toolkit/compat",
		statement:
			'import toolkit from "es-toolkit/compat";\nexport { toolkit };\n',
		allowed: false,
	},

	{ file: "src/rules/z.test.ts", specifier: "#server/index.ts", allowed: true },

	{
		file: "src/app/xstate.ts",
		specifier: "xstate",
		name: "createActor",
		allowed: true,
	},
	{
		file: "src/rules/xstate.ts",
		specifier: "xstate",
		name: "setup",
		allowed: true,
	},

	{
		file: "src/server/live/a.ts",
		specifier: "xstate",
		name: "transition",
		allowed: true,
	},
	{
		file: "src/server/live/b.ts",
		specifier: "xstate",
		name: "initialTransition",
		allowed: true,
	},
	{
		file: "src/server/live/c.ts",
		specifier: "xstate",
		statement:
			'import type {\n\tEventFromLogic,\n\tExecutableActionsFrom,\n\tSnapshotFrom,\n\tStateValueFrom,\n} from "xstate";\nexport type { EventFromLogic, ExecutableActionsFrom, SnapshotFrom, StateValueFrom };\n',
		allowed: true,
	},
	{
		file: "src/server/live/d.ts",
		specifier: "xstate",
		name: "createActor",
		allowed: false,
	},
	{
		file: "src/server/live/e.ts",
		specifier: "xstate",
		name: "Actor",
		allowed: false,
	},
	{
		file: "src/server/live/f.ts",
		specifier: "xstate",
		name: "setup",
		allowed: false,
	},
	{
		file: "src/server/live/g.ts",
		specifier: "xstate",
		statement: 'import * as xstate from "xstate";\nexport { xstate };\n',
		allowed: false,
	},
	{
		file: "src/server/live/h.ts",
		specifier: "xstate",
		statement: 'import xstate from "xstate";\nexport { xstate };\n',
		allowed: false,
	},
	{
		file: "src/server/live/i.ts",
		specifier: "xstate",
		statement: 'export * from "xstate";\n',
		allowed: false,
	},
	{
		file: "src/server/live/j.ts",
		specifier: "xstate",
		statement: 'export const xstate = await import("xstate");\n',
		allowed: false,
	},
	{
		file: "src/server/live/k.ts",
		specifier: "xstate/actors",
		name: "createEmptyActor",
		allowed: false,
	},

	{
		file: "src/server/machines/a.ts",
		specifier: "xstate",
		name: "setup",
		allowed: true,
	},
	{
		file: "src/server/machines/b.ts",
		specifier: "xstate",
		statement:
			'import type { SnapshotFrom } from "xstate";\nexport type { SnapshotFrom };\n',
		allowed: true,
	},
	{
		file: "src/server/machines/c.ts",
		specifier: "#contract/x.ts",
		allowed: true,
	},
	{ file: "src/server/machines/d.ts", specifier: "#config", allowed: true },
	{
		file: "src/server/machines/e.ts",
		specifier: "./sibling.ts",
		allowed: true,
	},
	{
		file: "src/server/machines/f.ts",
		specifier: "any-pure-library",
		allowed: true,
	},
	{
		file: "src/server/machines/g.ts",
		specifier: "xstate",
		name: "createActor",
		allowed: false,
	},
	{
		file: "src/server/machines/h.ts",
		specifier: "xstate",
		name: "transition",
		allowed: false,
	},
	{
		file: "src/server/machines/i.ts",
		specifier: "xstate",
		statement: 'import * as xstate from "xstate";\nexport { xstate };\n',
		allowed: false,
	},
	{
		file: "src/server/machines/j.ts",
		specifier: "xstate/actions",
		name: "spawnChild",
		allowed: false,
	},
	{
		file: "src/server/machines/k.ts",
		specifier: "#server/index.ts",
		allowed: false,
	},
	{
		file: "src/server/machines/l.ts",
		specifier: "#rules/dice.ts",
		allowed: false,
	},
	{ file: "src/server/machines/m.ts", specifier: "agents", allowed: false },
	{
		file: "src/server/machines/n.ts",
		specifier: "cloudflare:workers",
		allowed: false,
	},
	{
		file: "src/server/machines/o.ts",
		specifier: "node:crypto",
		allowed: false,
	},
	{ file: "src/server/machines/p.ts", specifier: "react", allowed: false },
	{
		file: "src/server/machines/q.ts",
		specifier: "#app/App.tsx",
		allowed: false,
	},
	{
		file: "src/server/machines/r.ts",
		specifier: "../index.ts",
		allowed: false,
	},
	{
		file: "src/server/machines/s.ts",
		specifier: "es-toolkit",
		name: "shuffle",
		allowed: false,
	},
	{
		file: "src/server/machines/t.ts",
		specifier: "es-toolkit",
		statement: 'import * as toolkit from "es-toolkit";\nexport { toolkit };\n',
		allowed: false,
	},
];

let dir: string;
let refused: Set<string>;

beforeAll(() => {
	dir = mkdtempSync(join(tmpdir(), "boundaries-"));
	copyFileSync(join(root, "biome.json"), join(dir, "biome.json"));
	copyFileSync(join(root, "package.json"), join(dir, "package.json"));
	for (const { file, specifier, name = "a", statement } of probes) {
		mkdirSync(dirname(join(dir, file)), { recursive: true });
		writeFileSync(
			join(dir, file),
			statement ??
				`import { ${name} } from "${specifier}";\nexport { ${name} };\n`,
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
	if (run.error) {
		throw run.error;
	}
	if (!run.stdout.trim()) {
		throw new Error(
			`biome lint produced no JSON output (status ${String(run.status)}): ${run.stderr}`,
		);
	}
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

describe("import boundaries", () => {
	test.each(probes)(
		"$file importing $specifier: allowed $allowed",
		({ file, allowed }) => {
			expect(refused.has(file)).toBe(!allowed);
		},
	);
});
