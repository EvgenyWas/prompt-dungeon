import { median, percentile } from "es-toolkit";

import { SILENCE_THRESHOLD } from "#config";

/** 16 kHz mono 16-bit PCM (ADR 0009). */
const BYTES_PER_MS = 32;

/** Root mean square of a linear16 frame, samples scaled to -1..1. */
export function rms(frame: ArrayBuffer): number {
	const samples = new Int16Array(frame, 0, Math.floor(frame.byteLength / 2));
	if (samples.length === 0) return 0;
	let sum = 0;
	for (const sample of samples) sum += (sample / 32768) ** 2;
	return Math.sqrt(sum / samples.length);
}

export type EagerEndOfTurn = {
	kind: "eager_end_of_turn";
	/** Flux's turn number, counted within one socket. */
	turnIndex: number;
	transcript: string;
	/** Flux's end-of-turn confidence, 0 to 1. */
	confidence: number | null;
};

export type TurnResumed = {
	kind: "turn_resumed";
	/** Flux's turn number, counted within one socket. */
	turnIndex: number;
	/** Wall time since the eager event it withdraws; `null` if none was seen. */
	afterEagerMs: number | null;
};

export type EndOfTurn = {
	kind: "end_of_turn";
	/** Flux's turn number, counted within one socket. */
	turnIndex: number;
	transcript: string;
	confidence: number | null;
	/**
	 * Audio received after the last frame above `SILENCE_THRESHOLD`, in ms: measurement 14. `null`
	 * if the turn had no such frame.
	 */
	heardMs: number | null;
	/** The same span in wall time, as a cross-check. */
	heardWallMs: number | null;
	/** Eager events seen for this turn. */
	eagerCount: number;
	/** `TurnResumed` events seen for this turn. */
	resumeCount: number;
	/** Wall time from the last standing eager event to this one; `null` if none stands. */
	eagerLeadMs: number | null;
	/** The same lead as audio received between the two events, in ms. */
	eagerLeadAudioMs: number | null;
	/** Whether the standing eager transcript equals the final one; `null` if none stands. */
	eagerTranscriptMatches: boolean | null;
};

export function createFluxTimings(now: () => number) {
	let bytes = 0;
	let quietBytes = 0;
	let lastLoud: { bytes: number; at: number } | null = null;
	let eager: { bytes: number; at: number; transcript: string } | null = null;
	let eagerCount = 0;
	let resumeCount = 0;

	return {
		hear(frame: ArrayBuffer): void {
			bytes += frame.byteLength;
			if (rms(frame) > SILENCE_THRESHOLD) lastLoud = { bytes, at: now() };
			else quietBytes += frame.byteLength;
		},

		audio: () => ({
			audioMs: bytes / BYTES_PER_MS,
			quietMs: quietBytes / BYTES_PER_MS,
		}),

		eagerEndOfTurn(
			turnIndex: number,
			transcript: string,
			confidence: number | null,
		): EagerEndOfTurn {
			eager = { bytes, at: now(), transcript };
			eagerCount += 1;
			return {
				kind: "eager_end_of_turn",
				turnIndex,
				transcript,
				confidence,
			};
		},

		turnResumed(turnIndex: number): TurnResumed {
			const afterEagerMs = eager && now() - eager.at;
			eager = null;
			resumeCount += 1;
			return { kind: "turn_resumed", turnIndex, afterEagerMs };
		},

		endOfTurn(
			turnIndex: number,
			transcript: string,
			confidence: number | null,
		): EndOfTurn {
			const at = now();
			const record: EndOfTurn = {
				kind: "end_of_turn",
				turnIndex,
				transcript,
				confidence,
				heardMs: lastLoud && (bytes - lastLoud.bytes) / BYTES_PER_MS,
				heardWallMs: lastLoud && at - lastLoud.at,
				eagerCount,
				resumeCount,
				eagerLeadMs: eager && at - eager.at,
				eagerLeadAudioMs: eager && (bytes - eager.bytes) / BYTES_PER_MS,
				eagerTranscriptMatches: eager && eager.transcript === transcript,
			};
			lastLoud = null;
			eager = null;
			eagerCount = 0;
			resumeCount = 0;
			return record;
		},
	};
}

function spread(values: readonly number[]) {
	if (values.length === 0) return null;
	return {
		n: values.length,
		median: median(values),
		p95: percentile(values, 95),
	};
}

/** Running figures for measurements 5 and 14 over the turns seen so far. */
export function createTurnStats() {
	let turns = 0;
	let eagerTurns = 0;
	let resumedTurns = 0;
	const heard: number[] = [];
	const lead: number[] = [];

	return {
		add(end: EndOfTurn) {
			turns += 1;
			if (end.eagerCount > 0) eagerTurns += 1;
			if (end.resumeCount > 0) resumedTurns += 1;
			if (end.heardMs !== null) heard.push(end.heardMs);
			if (end.eagerLeadMs !== null) lead.push(end.eagerLeadMs);
			return {
				turns,
				eagerTurns,
				resumedTurns,
				heardMs: spread(heard),
				eagerLeadMs: spread(lead),
			};
		},
	};
}
