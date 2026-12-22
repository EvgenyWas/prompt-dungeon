import { Agent, type Connection } from "agents";
import { withVoiceInput } from "agents/voice";

import { fakeFlux } from "#server/ai/fake/flux.ts";
import { workersAiFlux } from "#server/ai/workers-ai-flux.ts";
import { createTurnStats } from "#server/voice/flux-timings.ts";
import {
	type FluxRecord,
	fluxTranscriber,
} from "#server/voice/flux-transcriber.ts";

/** Stage 1 spike: transcribes and logs. It has no sign-in and no budget, so never deploy it. */
export class SessionActor extends withVoiceInput(Agent)<Env> {
	#stats = createTurnStats();

	createTranscriber(connection: Connection) {
		const open = this.#real()
			? workersAiFlux(this.env.AI, this.env.AI_GATEWAY_ID)
			: async () => fakeFlux();
		return fluxTranscriber(open, (record) => this.#log(connection, record));
	}

	#real() {
		return String(this.env.AI_CLIENT) === "workers-ai";
	}

	#log(connection: Connection, record: FluxRecord) {
		const line = {
			spike: "voice",
			mode: this.#real() ? "workers-ai" : "fake",
			call: connection.id,
			at: new Date().toISOString(),
			...record,
			...(record.kind === "end_of_turn" && {
				summary: this.#stats.add(record),
			}),
		};
		console.log(JSON.stringify(line));
		// The socket closes as the connection goes, when there is nobody left to tell.
		if (record.kind !== "socket_closed") {
			connection.send(JSON.stringify({ type: "spike_record", record: line }));
		}
	}
}
