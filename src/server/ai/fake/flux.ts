import { SILENCE_THRESHOLD } from "#config";
import { rms } from "#server/voice/flux-timings.ts";
import type { FluxSocket } from "#server/voice/flux-transcriber.ts";

/** Quiet audio after which the fake reports a likely end of turn, in ms. */
export const FAKE_EAGER_AFTER = 300;
/** Quiet audio after which the fake confirms the end of turn, in ms. */
export const FAKE_END_AFTER = 600;

export const FAKE_SENTENCES = [
	"I walk over to the goblin",
	"I offer him two gold pieces",
	"I open the door",
];

/**
 * A Flux socket played by the audio it is sent: loud frames are speech, quiet ones end the turn,
 * and the words come from `FAKE_SENTENCES` in order.
 */
export function fakeFlux(): FluxSocket {
	let listener: ((event: { data: unknown }) => void) | null = null;
	let turn = 0;
	let words = 0;
	let quietMs = 0;
	let eager = false;

	const emit = (event: string, transcript: string) =>
		listener?.({
			data: JSON.stringify({ event, turn_index: turn, transcript }),
		});

	return {
		send(frame) {
			const sentence = FAKE_SENTENCES[turn % FAKE_SENTENCES.length] ?? "";
			if (rms(frame) > SILENCE_THRESHOLD) {
				if (words === 0) emit("StartOfTurn", "");
				else if (eager) emit("TurnResumed", "");
				eager = false;
				quietMs = 0;
				words += 1;
				emit("Update", sentence.split(" ").slice(0, words).join(" "));
				return;
			}
			if (words === 0) return;
			quietMs += frame.byteLength / 32;
			if (quietMs >= FAKE_END_AFTER) {
				emit("EndOfTurn", sentence);
				turn += 1;
				words = 0;
				quietMs = 0;
				eager = false;
			} else if (quietMs >= FAKE_EAGER_AFTER && !eager) {
				eager = true;
				emit("EagerEndOfTurn", sentence);
			}
		},
		close() {},
		addEventListener(type: string, added: (event: never) => void) {
			if (type === "message") listener = added as typeof listener;
		},
	};
}
