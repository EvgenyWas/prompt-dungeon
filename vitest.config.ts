import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		projects: [
			{
				test: {
					name: "unit",
					include: ["src/**/*.test.ts", "test/**/*.test.ts"],
					exclude: ["**/*.worker.test.ts", "src/app/**"],
				},
			},
			{
				test: {
					name: "app",
					include: ["src/app/**/*.test.{ts,tsx}"],
					environment: "happy-dom",
				},
			},
			{
				plugins: [
					cloudflareTest({
						wrangler: { configPath: "./wrangler.jsonc" },
						remoteBindings: false,
						// Over whatever a local `.dev.vars` says: tests only ever use the fake.
						miniflare: { bindings: { AI_CLIENT: "" } },
					}),
				],
				test: { name: "worker", include: ["src/**/*.worker.test.ts"] },
			},
		],
	},
});
