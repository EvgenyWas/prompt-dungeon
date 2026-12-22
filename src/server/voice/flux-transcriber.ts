import type { Transcriber, TranscriberSessionOptions } from "agents/voice";

import {
	createFluxTimings,
	type EagerEndOfTurn,
	type EndOfTurn,
	type TurnResumed,
} from "./flux-timings.ts";

/** The part of a Flux WebSocket the transcriber uses, already accepted. */
export type FluxSocket = {
	send(data: ArrayBuffer): void;
	close(): void;
	addEventListener(
		type: "message",
		listener: (event: { data: unknown }) => void,
	): void;
	addEventListener(
		type: "close",
		listener: (event: { code: number; reason: string }) => void,
	): void;
	addEventListener(type: "error", listener: () => void): void;
};

export type OpenFlux = () => Promise<FluxSocket>;

/** How long a socket lasted and what it was sent, for measurements 7 and 12. */
type SocketLife = {
	/** Since the socket opened. */
	openForMs: number;
	/** Since the last audio frame; `null` if none was sent. */
	sinceAudioMs: number | null;
	/** Audio fed to the session, in ms. */
	audioMs: number;
	/** The part of `audioMs` in frames no louder than `SILENCE_THRESHOLD`. */
	quietMs: number;
};

export type FluxRecord =
	| EagerEndOfTurn
	| TurnResumed
	| EndOfTurn
	| {
			kind: "socket_open";
			/** How long the upgrade took. */
			openMs: number;
	  }
	| { kind: "socket_failed"; error: string }
	| ({ kind: "socket_error" } & SocketLife)
	| ({
			kind: "socket_closed";
			/** `flux` when the far end closed it, which measurement 7 looks for. */
			by: "us" | "flux";
			/** WebSocket close code; `null` when we closed it. */
			code: number | null;
			reason: string;
	  } & SocketLife)
	/** Any Flux message that is not a turn event, such as an error. */
	| { kind: "flux_message"; data: string };

type FluxMessage = {
	event?: string;
	turn_index?: number;
	transcript?: string;
	end_of_turn_confidence?: number;
};

function createSession(
	open: OpenFlux,
	report: (record: FluxRecord) => void,
	now: () => number,
	options: TranscriberSessionOptions,
) {
	const timings = createFluxTimings(now);
	const startedAt = now();
	let openedAt = startedAt;
	let lastAudioAt: number | null = null;
	let socket: FluxSocket | null = null;
	let held: ArrayBuffer[] = [];
	let closed = false;
	let failed = false;

	const life = (): SocketLife => ({
		openForMs: now() - openedAt,
		sinceAudioMs: lastAudioAt === null ? null : now() - lastAudioAt,
		...timings.audio(),
	});
	const closedRecord = (
		by: "us" | "flux",
		code: number | null,
		reason: string,
	): FluxRecord => ({
		kind: "socket_closed",
		by,
		code,
		reason,
		...life(),
	});

	const fail = (message: string) => {
		socket = null;
		if (closed || failed) return;
		failed = true;
		options.onFatalError?.(new Error(message));
	};

	const onMessage = ({ data }: { data: unknown }) => {
		if (closed || typeof data !== "string") return;
		let message: FluxMessage;
		try {
			message = JSON.parse(data);
		} catch {
			report({ kind: "flux_message", data: data.slice(0, 500) });
			return;
		}
		const turn = message.turn_index ?? 0;
		const transcript = message.transcript ?? "";
		const confidence = message.end_of_turn_confidence ?? null;
		switch (message.event) {
			case "Update":
				if (transcript) options.onInterim?.(transcript);
				break;
			case "StartOfTurn":
				options.onSpeechStart?.();
				break;
			case "EagerEndOfTurn":
				report(timings.eagerEndOfTurn(turn, transcript, confidence));
				break;
			case "TurnResumed":
				report(timings.turnResumed(turn));
				break;
			case "EndOfTurn":
				report(timings.endOfTurn(turn, transcript, confidence));
				options.onUtterance?.(transcript);
				break;
			default:
				report({ kind: "flux_message", data: data.slice(0, 500) });
		}
	};

	const ready = open().then(
		(opened) => {
			if (closed) {
				opened.close();
				return;
			}
			opened.addEventListener("message", onMessage);
			opened.addEventListener("close", ({ code, reason }) => {
				if (closed) return;
				report(closedRecord("flux", code, reason));
				fail(`Flux closed the socket: ${code} ${reason}`);
			});
			opened.addEventListener("error", () => {
				if (closed) return;
				report({ kind: "socket_error", ...life() });
				fail("Flux socket error");
			});
			openedAt = now();
			report({ kind: "socket_open", openMs: openedAt - startedAt });
			for (const frame of held) opened.send(frame);
			held = [];
			socket = opened;
		},
		(error: unknown) => {
			report({ kind: "socket_failed", error: String(error) });
			throw error;
		},
	);
	ready.catch(() => {});

	return {
		feed(frame: ArrayBuffer) {
			if (closed || failed) return;
			timings.hear(frame);
			lastAudioAt = now();
			if (socket) socket.send(frame);
			else held.push(frame);
		},
		waitUntilReady: () => ready,
		close() {
			if (closed) return;
			closed = true;
			held = [];
			if (!socket) return;
			report(closedRecord("us", null, ""));
			socket.close();
			socket = null;
		},
	};
}

/**
 * The custom Flux transcriber of ADR 0009. Unlike the SDK's, it keeps the early events apart from
 * interim text: they go to `report`, with the timings of each turn.
 */
export function fluxTranscriber(
	open: OpenFlux,
	report: (record: FluxRecord) => void,
	now: () => number = Date.now,
): Transcriber {
	return {
		createSession: (options = {}) => createSession(open, report, now, options),
	};
}
