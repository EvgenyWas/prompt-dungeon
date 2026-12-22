import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Workers AI has no local simulation, and a remote binding opens a session with the account. It is
// opened only when the owner has asked for real calls (ADR 0027).
const devVars = existsSync(".dev.vars")
	? parseEnv(readFileSync(".dev.vars", "utf8"))
	: {};

export default defineConfig({
	plugins: [
		react(),
		cloudflare({ remoteBindings: devVars.AI_CLIENT === "workers-ai" }),
	],
});
