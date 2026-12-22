import { FLUX_EAGER_EOT_THRESHOLD, FLUX_EOT_THRESHOLD } from "#config";
import type { OpenFlux } from "#server/voice/flux-transcriber.ts";

/** Opens hosted Flux through the AI Gateway, as ADR 0009 describes. A real, billed call. */
export function workersAiFlux(ai: Ai, gatewayId: string): OpenFlux {
	return async () => {
		if (!gatewayId) throw new Error("AI_GATEWAY_ID is not set");
		const response = await ai.run(
			"@cf/deepgram/flux",
			{
				encoding: "linear16",
				sample_rate: "16000",
				eot_threshold: String(FLUX_EOT_THRESHOLD),
				eager_eot_threshold: String(FLUX_EAGER_EOT_THRESHOLD),
				mip_opt_out: "true",
			},
			{
				websocket: true,
				gateway: { id: gatewayId },
				extraHeaders: { "cf-aig-collect-log-payload": "false" },
			},
		);
		const socket = response.webSocket;
		if (!socket) {
			const body = await response.text();
			throw new Error(
				`Flux upgrade refused: ${response.status} ${body.slice(0, 500)}`,
			);
		}
		socket.accept();
		return socket;
	};
}
