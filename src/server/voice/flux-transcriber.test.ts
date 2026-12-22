import { describe, expect, test } from "vitest";

import {
	FAKE_EAGER_AFTER,
	FAKE_END_AFTER,
	FAKE_SENTENCES,
	fakeFlux,
} from "#server/ai/fake/flux.ts";
import {
	type FluxRecord,
	type FluxSocket,
	fluxTranscriber,
} from "./flux-transcriber.ts";

/** 100 ms of 16 kHz linear16 with every sample at `level`, as a share of full scale. */
function frame(level: number): ArrayBuffer {
	return new Int16Array(1600).fill(Math.round(level * 32767)).buffer;
}
const loud = () => frame(0.2);
const quiet = () => frame(0.01);

function controlled() {
	const listeners: Record<string, (event: never) => void> = {};
	const sent: ArrayBuffer[] = [];
	let closes = 0;
	const socket: FluxSocket = {
		send: (data) => {
			sent.push(data);
		},
		close: () => {
			closes += 1;
		},
		addEventListener: (type: string, listener: (event: never) => void) => {
			listeners[type] = listener;
		},
	};
	const fire = (type: string, event: unknown) =>
		listeners[type]?.(event as never);
	return {
		socket,
		sent,
		closes: () => closes,
		flux: (message: object) =>
			fire("message", { data: JSON.stringify(message) }),
		remoteClose: (code: number, reason: string) =>
			fire("close", { code, reason }),
		error: () => fire("error", undefined),
	};
}

function start(open: () => Promise<FluxSocket>) {
	const records: FluxRecord[] = [];
	const calls: [string, unknown][] = [];
	let clock = 0;
	const session = fluxTranscriber(
		open,
		(record) => records.push(record),
		() => clock,
	).createSession({
		onInterim: (text) => calls.push(["interim", text]),
		onSpeechStart: () => calls.push(["speechStart", null]),
		onUtterance: (text) => calls.push(["utterance", text]),
		onFatalError: (error) => calls.push(["fatal", error.message]),
	});
	return {
		session,
		records,
		calls,
		advance: (ms: number) => {
			clock += ms;
		},
		ofKind: <K extends FluxRecord["kind"]>(kind: K) =>
			records.filter(
				(record): record is Extract<FluxRecord, { kind: K }> =>
					record.kind === kind,
			),
	};
}

async function opened() {
	const fake = controlled();
	const run = start(async () => fake.socket);
	await run.session.waitUntilReady?.();
	return { ...run, fake };
}

describe("event mapping", () => {
	test("Update is interim text and StartOfTurn is speech start", async () => {
		const { fake, calls } = await opened();

		fake.flux({ event: "StartOfTurn", turn_index: 0, transcript: "I" });
		fake.flux({ event: "Update", turn_index: 0, transcript: "I walk" });
		fake.flux({ event: "Update", turn_index: 0, transcript: "" });

		expect(calls).toEqual([
			["speechStart", null],
			["interim", "I walk"],
		]);
	});

	test("the early events reach the actor, not the interim text", async () => {
		const { fake, calls, records } = await opened();

		fake.flux({
			event: "EagerEndOfTurn",
			turn_index: 2,
			transcript: "I walk",
			end_of_turn_confidence: 0.55,
		});
		fake.flux({ event: "TurnResumed", turn_index: 2, transcript: "I walk" });

		expect(calls).toEqual([]);
		expect(records.slice(1)).toEqual([
			{
				kind: "eager_end_of_turn",
				turnIndex: 2,
				transcript: "I walk",
				confidence: 0.55,
			},
			{ kind: "turn_resumed", turnIndex: 2, afterEagerMs: 0 },
		]);
	});

	test("EndOfTurn is the utterance", async () => {
		const { fake, calls, ofKind } = await opened();

		fake.flux({ event: "EndOfTurn", turn_index: 0, transcript: "I walk" });

		expect(calls).toEqual([["utterance", "I walk"]]);
		expect(ofKind("end_of_turn")).toMatchObject([{ transcript: "I walk" }]);
	});

	test("a message that is no turn event is logged as it came", async () => {
		const { fake, calls, ofKind } = await opened();

		fake.flux({ type: "Error", code: "BAD_OPTION" });

		expect(calls).toEqual([]);
		expect(ofKind("flux_message")).toEqual([
			{
				kind: "flux_message",
				data: '{"type":"Error","code":"BAD_OPTION"}',
			},
		]);
	});
});

describe("delay calculation", () => {
	test("heardMs is the audio received after the last loud frame", async () => {
		const { session, fake, advance, ofKind } = await opened();

		session.feed(loud());
		session.feed(loud());
		advance(100);
		session.feed(quiet());
		session.feed(quiet());
		session.feed(quiet());
		advance(250);
		fake.flux({ event: "EndOfTurn", turn_index: 0, transcript: "go" });

		expect(ofKind("end_of_turn")).toMatchObject([
			{ heardMs: 300, heardWallMs: 350 },
		]);
	});

	test("a turn with no frame above the threshold has no heardMs", async () => {
		const { session, fake, ofKind } = await opened();

		session.feed(loud());
		fake.flux({ event: "EndOfTurn", turn_index: 0, transcript: "one" });
		session.feed(quiet());
		fake.flux({ event: "EndOfTurn", turn_index: 1, transcript: "two" });

		expect(ofKind("end_of_turn").map((end) => end.heardMs)).toEqual([0, null]);
	});

	test("the eager lead runs from the last standing eager event", async () => {
		const { session, fake, advance, ofKind } = await opened();
		const flux = (event: string, transcript: string) =>
			fake.flux({ event, turn_index: 0, transcript });

		session.feed(loud());
		flux("EagerEndOfTurn", "I open");
		advance(400);
		flux("TurnResumed", "I open");
		session.feed(loud());
		session.feed(quiet());
		flux("EagerEndOfTurn", "I open the door");
		advance(180);
		session.feed(quiet());
		session.feed(quiet());
		flux("EndOfTurn", "I open the door");

		expect(ofKind("turn_resumed")).toMatchObject([{ afterEagerMs: 400 }]);
		expect(ofKind("end_of_turn")).toMatchObject([
			{
				heardMs: 300,
				eagerCount: 2,
				resumeCount: 1,
				eagerLeadMs: 180,
				eagerLeadAudioMs: 200,
				eagerTranscriptMatches: true,
			},
		]);
	});

	test("a turn without an eager event has no lead", async () => {
		const { fake, ofKind } = await opened();

		fake.flux({ event: "EndOfTurn", turn_index: 0, transcript: "go" });

		expect(ofKind("end_of_turn")).toMatchObject([
			{ eagerLeadMs: null, eagerTranscriptMatches: null },
		]);
	});
});

describe("socket life", () => {
	test("audio fed before the socket is open is sent in order", async () => {
		const fake = controlled();
		let resolve = (_: FluxSocket) => {};
		const { session } = start(
			() =>
				new Promise((done) => {
					resolve = done;
				}),
		);

		const frames = [loud(), quiet()];
		for (const each of frames) session.feed(each);
		expect(fake.sent).toEqual([]);

		resolve(fake.socket);
		await session.waitUntilReady?.();
		const later = loud();
		session.feed(later);

		expect(fake.sent).toEqual([...frames, later]);
	});

	test("a close from Flux is fatal once and records the idle time", async () => {
		const { session, fake, calls, advance, ofKind } = await opened();

		session.feed(quiet());
		advance(60_000);
		fake.remoteClose(1011, "INACTIVE_CLIENT");
		fake.error();

		expect(calls).toEqual([
			["fatal", "Flux closed the socket: 1011 INACTIVE_CLIENT"],
		]);
		expect(ofKind("socket_closed")).toMatchObject([
			{
				by: "flux",
				code: 1011,
				reason: "INACTIVE_CLIENT",
				openForMs: 60_000,
				sinceAudioMs: 60_000,
				audioMs: 100,
				quietMs: 100,
			},
		]);
	});

	test("an error without a close still records the idle time", async () => {
		const { session, fake, calls, advance, ofKind } = await opened();

		session.feed(quiet());
		advance(5_000);
		fake.error();

		expect(calls).toEqual([["fatal", "Flux socket error"]]);
		expect(ofKind("socket_error")).toMatchObject([
			{ openForMs: 5_000, sinceAudioMs: 5_000, audioMs: 100 },
		]);
	});

	test("our own close is not fatal and later audio is ignored", async () => {
		const { session, fake, calls, ofKind } = await opened();

		session.close();
		session.feed(loud());
		fake.remoteClose(1000, "");

		expect(calls).toEqual([]);
		expect(fake.closes()).toBe(1);
		expect(fake.sent).toEqual([]);
		expect(ofKind("socket_closed")).toMatchObject([{ by: "us", audioMs: 0 }]);
	});

	test("a socket that fails to open rejects readiness and is logged", async () => {
		const { session, ofKind } = start(async () => {
			throw new Error("Flux upgrade refused: 403");
		});

		await expect(session.waitUntilReady?.()).rejects.toThrow("403");
		expect(ofKind("socket_failed")).toEqual([
			{ kind: "socket_failed", error: "Error: Flux upgrade refused: 403" },
		]);
	});

	test("a socket that opens after close is closed at once", async () => {
		const fake = controlled();
		const { session } = start(async () => fake.socket);

		session.close();
		await session.waitUntilReady?.();

		expect(fake.closes()).toBe(1);
	});
});

test("the scripted fake plays a paused sentence through the transcriber", async () => {
	const { session, calls, ofKind } = start(async () => fakeFlux());
	await session.waitUntilReady?.();
	const frames = (make: () => ArrayBuffer, ms: number) => {
		for (let sent = 0; sent < ms; sent += 100) session.feed(make());
	};

	frames(loud, 300);
	frames(quiet, FAKE_EAGER_AFTER);
	frames(loud, 200);
	frames(quiet, FAKE_END_AFTER);

	expect(ofKind("eager_end_of_turn")).toHaveLength(2);
	expect(ofKind("turn_resumed")).toHaveLength(1);
	expect(ofKind("end_of_turn")).toMatchObject([
		{ heardMs: FAKE_END_AFTER, resumeCount: 1 },
	]);
	expect(calls.at(-1)).toEqual(["utterance", FAKE_SENTENCES[0]]);
});
