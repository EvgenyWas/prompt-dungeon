import { expect, test, vi } from "vitest";

import { workersAiFlux } from "./workers-ai-flux.ts";

function fakeAi(response: Response) {
	const run = vi.fn(async () => response);
	return { ai: { run } as unknown as Ai, run };
}

test("Flux is opened through the gateway, opted out and without payload logs", async () => {
	const { 0: socket } = new WebSocketPair();
	const { ai, run } = fakeAi({ webSocket: socket } as unknown as Response);

	await workersAiFlux(ai, "prompt-dungeon")();

	expect(run).toHaveBeenCalledWith(
		"@cf/deepgram/flux",
		{
			encoding: "linear16",
			sample_rate: "16000",
			eot_threshold: "0.7",
			eager_eot_threshold: "0.5",
			mip_opt_out: "true",
		},
		{
			websocket: true,
			gateway: { id: "prompt-dungeon" },
			extraHeaders: { "cf-aig-collect-log-payload": "false" },
		},
	);
});

test("a refused upgrade says why, for measurement 13", async () => {
	const { ai } = fakeAi(new Response("no route", { status: 403 }));

	await expect(workersAiFlux(ai, "prompt-dungeon")()).rejects.toThrow(
		"Flux upgrade refused: 403 no route",
	);
});

test("no call is made without a gateway", async () => {
	const { ai, run } = fakeAi(new Response());

	await expect(workersAiFlux(ai, "")()).rejects.toThrow("AI_GATEWAY_ID");
	expect(run).not.toHaveBeenCalled();
});
