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
					}),
				],
				test: { name: "worker", include: ["src/**/*.worker.test.ts"] },
			},
		],
	},
});
