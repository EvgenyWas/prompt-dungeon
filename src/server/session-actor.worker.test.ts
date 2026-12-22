import { exports } from "cloudflare:workers";
import { expect, test, vi } from "vitest";

import { FAKE_SENTENCES } from "#server/ai/fake/flux.ts";

type Message = {
	type: string;
	status?: string;
	text?: string;
	record?: { kind: string; mode: string; heardMs?: number };
};

function frame(level: number): ArrayBuffer {
	return new Int16Array(1600).fill(Math.round(level * 32767)).buffer;
}

test("a socket from another origin is refused", async () => {
	const response = await exports.default.fetch(
		"https://example.com/agents/session-actor/test",
		{ headers: { Upgrade: "websocket", Origin: "https://elsewhere.example" } },
	);
	expect(response.status).toBe(403);
});

test("a spoken call reaches the fake Flux and comes back with timings", async () => {
	const response = await exports.default.fetch(
		"https://example.com/agents/session-actor/test",
		{ headers: { Upgrade: "websocket" } },
	);
	const socket = response.webSocket;
	if (!socket) throw new Error(`no upgrade: ${response.status}`);
	const received: Message[] = [];
	socket.accept();
	socket.addEventListener("message", ({ data }) => {
		received.push(JSON.parse(data as string));
	});
	const until = (matches: (message: Message) => boolean) =>
		vi.waitFor(() => {
			expect(received.some(matches)).toBe(true);
		});

	socket.send(JSON.stringify({ type: "start_call" }));
	await until((message) => message.status === "listening");
	for (const level of [0.2, 0.2, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01]) {
		socket.send(frame(level));
	}
	await until((message) => message.type === "transcript");

	expect(received).toContainEqual(
		expect.objectContaining({ type: "transcript_interim", text: "I walk" }),
	);
	expect(received).toContainEqual(
		expect.objectContaining({
			type: "transcript",
			text: FAKE_SENTENCES[0],
		}),
	);
	const records = received.flatMap((message) => message.record ?? []);
	expect(records.map((record) => record.kind)).toEqual([
		"socket_open",
		"eager_end_of_turn",
		"end_of_turn",
	]);
	expect(records.at(-1)).toMatchObject({ mode: "fake", heardMs: 600 });

	socket.close();
});
