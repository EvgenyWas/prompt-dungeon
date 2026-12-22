// Measurement 13, the realtime WebSockets URL: 5 s of silent PCM through the gateway to Flux.
// A real, billed call, run by the owner. The token stays in the shell, out of the Worker and
// `.dev.vars` (ADR 0027).
const {
	CLOUDFLARE_ACCOUNT_ID: account,
	CLOUDFLARE_API_TOKEN: token,
	AI_GATEWAY_ID: gateway = "prompt-dungeon",
	// Cloudflare's realtime example sends the token bare: AI_GATEWAY_AUTH=bare does the same.
	AI_GATEWAY_AUTH: auth,
} = process.env;

if (!account || !token) {
	console.error("Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN.");
	process.exit(1);
}

const url = `wss://gateway.ai.cloudflare.com/v1/${account}/${gateway}/workers-ai?model=@cf/deepgram/flux&encoding=linear16&sample_rate=16000&mip_opt_out=true`;
const socket = new WebSocket(url, {
	headers: {
		"cf-aig-authorization": auth === "bare" ? token : `Bearer ${token}`,
		"cf-aig-collect-log-payload": "false",
	},
});
const log = (line) => console.log(new Date().toISOString(), line);

socket.addEventListener("open", () => {
	log("open");
	let sent = 0;
	const timer = setInterval(() => {
		socket.send(new ArrayBuffer(3200));
		sent += 1;
		if (sent === 50) {
			clearInterval(timer);
			log("sent 5 s of silence");
			setTimeout(() => socket.close(1000), 2000);
		}
	}, 100);
});
socket.addEventListener("message", ({ data }) => log(String(data)));
socket.addEventListener("error", (event) => log(`error: ${event.message}`));
socket.addEventListener("close", ({ code, reason }) => {
	log(`closed ${code} ${reason}`);
	process.exit(code === 1000 ? 0 : 1);
});
