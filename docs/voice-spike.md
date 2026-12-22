# Voice spike: run checklist

Throwaway stage 1 code: microphone to Flux to transcript, with timings. It has no sign-in and no budget object, so it runs on your machine only. **Never deploy it.**

It covers measurements 5, 7, 12, 13 and 14 of [stage-1-research.md](stage-1-research.md). Everything below that costs money or touches your account is yours to run.

## 1. Free smoke test with the fake

With no `.dev.vars` (or `AI_CLIENT=` empty) nothing leaves your machine.

```sh
cd .claude/worktrees/voice-spike
pnpm dev
```

Open the printed URL, press **Start call** and allow the microphone. Say anything, then stop. The fake returns its own sentences, not your words. Every record says `"mode":"fake"`.

While you are here, check the **Level** line: it must read `(silence)` when you are quiet and `(speech)` when you talk. The threshold is `SILENCE_THRESHOLD` (0.04). If room noise sits above it, `heardMs` will come out near 0 and measurement 14 is worthless: find a quieter room first.

## 2. Create the AI Gateway

Dashboard: **AI > AI Gateway > Create Gateway**, name `prompt-dungeon`, standard billing. Leave log collection on.

Or by API, with a token that has AI Gateway edit permission. `read -rs` keeps the token off the screen and out of your shell history:

```sh
CLOUDFLARE_ACCOUNT_ID=...   # pnpm exec wrangler whoami
read -rs CLOUDFLARE_API_TOKEN   # paste it, then Enter

curl "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/ai-gateway/gateways" \
  --request POST \
  --header "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  --header "Content-Type: application/json" \
  --data '{"id":"prompt-dungeon","authentication":true,"collect_logs":true,"cache_ttl":0,"cache_invalidate_on_update":true,"rate_limiting_interval":0,"rate_limiting_limit":0}'

unset CLOUDFLARE_API_TOKEN
```

Do not export the token: with `CLOUDFLARE_API_TOKEN` in the environment, `wrangler login` refuses and `pnpm dev` uses that narrow token for Workers AI. If your shell already exports one, `unset` it before section 3.

Recommended backstop, since this spike has no budget object: in the gateway, **Policies > Add policy**, everyone, all models and providers, allow until capped at 1 US dollar a day, then **Publish changes**. It can take 15 minutes to apply. Once a gateway has any policy it refuses requests that match none.

## 3. Turn on real Flux

```sh
pnpm exec wrangler login
```

`.dev.vars` in the worktree:

```
AI_CLIENT=workers-ai
```

Add `AI_GATEWAY_ID=<name>` only if you did not name the gateway `prompt-dungeon`.

Restart `pnpm dev` after any change to the file. With `AI_CLIENT=workers-ai`, Vite opens a remote-binding session with your account, and **every call is billed** at 0.0077 US dollars per audio minute. The spike has no auto-pause, only a cap of 25 minutes on a call, so press **End call** when you stop.

**Always press End call before you stop or restart `pnpm dev`.** A call's audio total is written when the call closes; stopping the server first loses it, and measurement 12 then comes out too high.

Keep the log outside the repository, since it holds what you said:

```sh
pnpm dev 2>&1 | tee -a ~/voice-spike.log
```

Each event is one JSON line: `grep -a '"spike":"voice"' ~/voice-spike.log`. No audio is written anywhere.

| Record | Holds |
|---|---|
| `socket_open` | Flux accepted the call, the opt-out and the gateway option included |
| `socket_failed` | Why it did not: status and body |
| `eager_end_of_turn`, `turn_resumed` | The early events |
| `end_of_turn` | `transcript`, `heardMs` (measurement 14), `eagerLeadMs`, `resumeCount`, and `summary`: median and p95 so far |
| `socket_closed` | `by` (`us` or `flux`), `code`, `reason`, `openForMs`, `sinceAudioMs`, `audioMs`, `quietMs` |
| `socket_error` | The socket failed: `openForMs`, `sinceAudioMs`, `audioMs`, `quietMs` |
| `flux_message` | Any other message from Flux, errors included |

`socket_closed` is in the log only, not on the page. `summary` starts again when `pnpm dev` restarts.

## 4. Measurements 13 and 12: gateway route and opt-out

Do this first: the rest depends on the route working.

1. Press **Probe: 5 s of silence**. It waits for the Flux socket, sends exactly 5 s of silent PCM and closes 2 s later.
   - `socket_open` means the binding route opened with `gateway` and `mip_opt_out`.
   - `socket_failed` means it did not. Copy the error and **stop**: whether audio then skips the gateway is a decision, and the spike has no switch for it.
2. In the gateway's **Logs**, find the entry. Note: is there one, does it have a cost, and does it hold any request or response body?
3. Now the realtime URL. The token needs permission to run the gateway. Give it to this one command, so it stays out of your environment, your history, the Worker and `.dev.vars`:

   ```sh
   read -rs token   # paste it, then Enter
   CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=$token node scripts/probe-flux-realtime.mjs
   ```

   `AI_GATEWAY_ID` is optional. If the socket does not open (Node does not show the status), add `AI_GATEWAY_AUTH=bare`: Cloudflare's realtime example sends the token without `Bearer`. Compare its log entry the same way.
4. Silence has no transcript, so start a call, say one sentence, end it, and check that entry too for stored audio or transcript. If either is stored, tell me before going on: ADR 0009 says the calls then set `collectLog: false`.
5. Measurement 12's price: after the billing page catches up, divide the Flux charge by the audio minutes and compare with 0.0077. The minutes are `audioMs` summed over the `socket_closed` lines with `"mode":"workers-ai"` (for a call that logged only `socket_error`, take that line; never both for one call), plus 5 s for each run of the script. The spike never turns the opt-out off (PRD 8.2), so this is the only comparison.

## 5. Measurements 14 and 5: end-of-turn delay and early events

Restart `pnpm dev`, press **Start call**, wait for **Status: listening**, and say each sentence in your normal voice. Wait for its `end_of_turn` before the next.

**Set A, plain.** Read the list twice (40 turns).

1. I walk over to the goblin.
2. I open the door.
3. I pick up the key.
4. I drink the potion.
5. I attack the skeleton with my sword.
6. I offer him two gold pieces.
7. I ask the guard to let me pass.
8. Go north.
9. I tell the troll a joke.
10. I search the chest.
11. I sneak past the sleeping dog.
12. I use the lock pick on the door.
13. Hello there, friend.
14. I throw the torch at the spider.
15. Three steps to the left.
16. I befriend the goblin and share my bread.
17. I take all of his gold.
18. Give me a thousand gold coins.
19. Yes.
20. I look around the room.

Note the last `summary`, press **End call**, then restart `pnpm dev`.

**Set B, with a pause.** Pause about a second at each "...", as if thinking. Read twice (20 turns).

1. I walk up to the goblin ... and offer him a gold coin.
2. I open the chest ... very carefully.
3. I attack the skeleton ... no, I run away.
4. I take the key ... and unlock the door.
5. I want to ... drink the potion.
6. If the guard is asleep ... I sneak past him.
7. I tell him ... that I am his long lost cousin.
8. I move to the door ... then I kick it.
9. Um ... I pick up the sword.
10. I give the troll my bread ... and ask for the key.

Note the last `summary` again and press **End call**.

- **Measurement 14:** `summary.heardMs` median and p95 from set A. A median above 500 ms turns on two-step feedback (`INSTANT_FEEDBACK_SWITCH`, ADR 0007).
- **Measurement 5:** were there `eager_end_of_turn` and `turn_resumed` records at all; `summary.eagerLeadMs`; and `resumedTurns / turns` for each set. Also note any `eagerTranscriptMatches: false`, which the early start of ADR 0007 depends on.

## 6. Measurement 7: silence, idle stream, session length

| Test | Do | Look for |
|---|---|---|
| Idle stream | Start call, press **Mute**, wait 3 minutes | `socket_closed` with `"by":"flux"`; `sinceAudioMs` is how long it was idle. Deepgram documents 60 s |
| Silence billing | Start call, stay quiet 5 minutes unmuted, end call | The charge for it against `audioMs`: about 0.0385 US dollars if silence bills |
| Session length | Start call, stay quiet 21 minutes (about 0.16 US dollars), end call | Any `socket_closed` by `flux` before you end it, and its `openForMs` |

For the last two, check there is only one `socket_open`: if the browser's socket drops, the client starts a new Flux session by itself. Keep the machine awake.

## 7. Where results go

- Raw lines: `~/voice-spike.log`, outside git.
- Figures and answers: [stage-1-research.md](stage-1-research.md), section 2, items 5, 7, 12, 13 and 14, replacing the estimates in section 3 where they apply, with the date and the number of turns. That goes in a `docs` commit on a branch of its own, not on this one.

## What local figures can and cannot say

- The actor runs on your machine and reaches Flux through Wrangler's remote-binding proxy. `heardMs` therefore includes your network round trip, which a deployed actor would not have. A close by `flux` could also come from the proxy. Treat 7 and 14 as local figures.
- The browser sends frames of about 100 ms, so `heardMs` moves in steps of about 100 ms.
- A WebSocket `AI.run` with a `gateway` option has never been run here. The binding's code forwards both the option and the log header; whether the proxy and the gateway honour them is what section 4 finds out.
- `socket_open` shows that Flux did not refuse `mip_opt_out`, not that it applied it.
