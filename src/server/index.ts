import { routeAgentRequest } from "agents";

export { SessionActor } from "./session-actor.ts";

export default {
	fetch: async (request, env) => {
		// Another site open in the owner's browser must not start a billed call (ADR 0024).
		const origin = request.headers.get("Origin");
		if (origin && origin !== new URL(request.url).origin) {
			return new Response(null, { status: 403 });
		}
		return (
			(await routeAgentRequest(request, env)) ??
			new Response(null, { status: 404 })
		);
	},
} satisfies ExportedHandler<Env>;
