import { expect, test } from "vitest";

import { createTurnStats, type EndOfTurn, rms } from "./flux-timings.ts";

test("the level of a frame is its root mean square scaled to -1..1", () => {
	expect(rms(new Int16Array([16384, -16384]).buffer)).toBe(0.5);
	expect(rms(new ArrayBuffer(0))).toBe(0);
});

test("the summary holds median, p95 and the share of resumed turns", () => {
	const stats = createTurnStats();
	const turn = (
		heardMs: number | null,
		eagerLeadMs: number | null,
		resumeCount: number,
	): EndOfTurn => ({
		kind: "end_of_turn",
		turnIndex: 0,
		transcript: "",
		confidence: null,
		heardMs,
		heardWallMs: heardMs,
		eagerCount: eagerLeadMs === null ? 0 : 1,
		resumeCount,
		eagerLeadMs,
		eagerLeadAudioMs: eagerLeadMs,
		eagerTranscriptMatches: null,
	});

	stats.add(turn(100, 150, 0));
	stats.add(turn(300, null, 0));
	stats.add(turn(null, null, 1));
	const summary = stats.add(turn(200, 250, 2));

	expect(summary).toEqual({
		turns: 4,
		eagerTurns: 2,
		resumedTurns: 2,
		heardMs: { n: 3, median: 200, p95: 300 },
		eagerLeadMs: { n: 2, median: 200, p95: 250 },
	});
});
