import {
	type VoiceAudioInput,
	VoiceClient,
	type VoiceStatus,
} from "agents/voice/client";
import { useEffect, useRef, useState } from "react";

import { SILENCE_THRESHOLD } from "#config";

/** 100 ms frames of silence that the gateway probe of measurement 13 sends: 5 s. */
const PROBE_FRAMES = 50;
/** How long the probe waits for replies after its last frame, as the realtime script does. */
const PROBE_SETTLE = 2_000;
/** Longest a call stays open, so a forgotten one stops billing. Past measurement 7's 21 minutes. */
const CALL_CAP = 25 * 60_000;

type SpikeRecord = { kind: string; at: string; transcript?: string };

const voiceClient = (audioInput?: VoiceAudioInput) =>
	new VoiceClient({
		agent: "SessionActor",
		name: "spike",
		...(audioInput && { audioInput }),
	});

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export function VoiceSpike() {
	const client = useRef<VoiceClient>(null);
	const cap = useRef<ReturnType<typeof setTimeout>>(undefined);
	const [connected, setConnected] = useState(false);
	const [status, setStatus] = useState<VoiceStatus>("idle");
	const [muted, setMuted] = useState(false);
	const [probing, setProbing] = useState(false);
	const [level, setLevel] = useState(0);
	const [interim, setInterim] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [records, setRecords] = useState<{ id: string; record: SpikeRecord }[]>(
		[],
	);

	const [collect] = useState(() => (message: unknown) => {
		const { type, record } = message as {
			type?: string;
			record?: SpikeRecord;
		};
		if (type === "spike_record" && record) {
			const id = crypto.randomUUID();
			setRecords((earlier) => [{ id, record }, ...earlier]);
		}
	});

	useEffect(() => {
		const voice = voiceClient();
		voice.addEventListener("connectionchange", setConnected);
		voice.addEventListener("statuschange", setStatus);
		voice.addEventListener("mutechange", setMuted);
		voice.addEventListener("audiolevelchange", setLevel);
		voice.addEventListener("interimtranscript", setInterim);
		voice.addEventListener("error", setError);
		voice.addEventListener("custommessage", collect);
		voice.connect();
		client.current = voice;
		return () => voice.disconnect();
	}, [collect]);

	const startCall = () => {
		const voice = client.current;
		if (!voice) return;
		// The client stays muted across calls, which would send a later call no audio at all.
		if (voice.isMuted) voice.toggleMute();
		// Counted from the click, so a call the client restarts on reconnecting is capped too.
		clearTimeout(cap.current);
		cap.current = setTimeout(() => voice.endCall(), CALL_CAP);
		void voice.startCall();
	};

	const probe = () => {
		setProbing(true);
		// Stands in for the microphone, so the probe sends the same bytes every time. The client sets
		// `onAudioData` before it calls `start`, and either that or `listening` can come first.
		let started = () => {};
		const taking = new Promise<void>((done) => {
			started = done;
		});
		const input: VoiceAudioInput = {
			onAudioLevel: null,
			onAudioData: null,
			start: async () => started(),
			stop: () => {},
		};
		const voice = voiceClient(input);
		let finished = false;
		// Once only: after an error the send loop must not end the next probe.
		const finish = () => {
			if (finished) return;
			finished = true;
			voice.disconnect();
			setProbing(false);
		};
		let sending = false;
		voice.addEventListener("custommessage", collect);
		voice.addEventListener("voiceerror", (failure) => {
			setError(failure.message);
			finish();
		});
		voice.addEventListener("connectionchange", (open) => {
			if (open) void voice.startCall();
		});
		// `listening` means the Flux socket is open, so none of the silence waits to be sent.
		voice.addEventListener("statuschange", async (next) => {
			if (next !== "listening" || sending) return;
			sending = true;
			await taking;
			for (let sent = 0; sent < PROBE_FRAMES && !finished; sent += 1) {
				input.onAudioData?.(new ArrayBuffer(3200));
				await wait(100);
			}
			await wait(PROBE_SETTLE);
			finish();
		});
		voice.connect();
	};

	const inCall = status !== "idle";
	return (
		<main>
			<button
				type="button"
				disabled={!connected || inCall || probing}
				onClick={startCall}
			>
				Start call
			</button>
			<button
				type="button"
				disabled={!inCall}
				onClick={() => client.current?.endCall()}
			>
				End call
			</button>
			<button
				type="button"
				disabled={!inCall}
				onClick={() => client.current?.toggleMute()}
			>
				{muted ? "Unmute" : "Mute (keeps the stream open, sends nothing)"}
			</button>
			<button type="button" disabled={inCall || probing} onClick={probe}>
				Probe: 5 s of silence
			</button>
			<p>
				Status: {probing ? "probing" : status}. Level: {level.toFixed(3)}{" "}
				{level > SILENCE_THRESHOLD ? "(speech)" : "(silence)"}
			</p>
			{error && <p role="alert">{error}</p>}
			<p>Hearing: {interim}</p>
			<ol reversed>
				{records.map(({ id, record }) => (
					<li key={id}>
						{record.kind === "end_of_turn" && (
							<strong>{record.transcript}</strong>
						)}
						<pre style={{ whiteSpace: "pre-wrap" }}>
							{JSON.stringify(record)}
						</pre>
					</li>
				))}
			</ol>
		</main>
	);
}
