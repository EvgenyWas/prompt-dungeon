---
status: accepted
date: 2026-12-10
---

# The budget stop is our own: reserve the worst case, settle the actual cost

The budget is 10 US dollars a month with a strict stop. Cloudflare offers nothing that enforces this for Workers AI: Workers spending limits do not cover it, budget alerts only send email, and the 10,000 free Neurons a day are not a cap on the paid plan. So one dedicated Durable Object keeps an exact count of the month's and the day's usage, site-wide and per player, and decides whether a run may start.

## How

- **Reservation.** The worst case of a run is fixed by its caps: 200 model calls at the per-call token ceilings, 10 minutes of audio, and one content check per turn and per manifest, at listed prices. The budget object reserves that amount when a run starts and refuses a run the remainder cannot cover. A started run cannot exceed its reservation, so it can always finish.
- **Settlement.** The actual cost is the token counts reported with each response times the listed price, plus audio seconds sent times the Flux price. The unused part of the reservation is released when the run ends.
- **List price.** The budget counts usage at list price and ignores the free daily allowance, so the real bill is lower.
- **Caps.** 10 US dollars a month and 1 US dollar a day site-wide, and 2 runs per player per day. A day is a UTC day.
- **Second layer.** An AI Gateway policy sets a daily and a monthly dollar budget on the gateway the model calls pass through. When it is used up the gateway answers 429. It is a backstop only: its cost is estimated, it can overshoot slightly, and it lets requests through if it cannot read current spend. Once a gateway has any policy, requests that match none are refused with 403, so every model call must match one.

## Considered options

- **The AI Gateway policy alone.** Turned down: it fails open and can overshoot, which is not a strict stop. Whether it counts calls made through the Workers AI binding is also unconfirmed.
- **A flat reservation of 15 US cents a run.** Turned down: the worst case for the candidate models is higher, so a run could overspend its share.
- **Count after spending, with no reservation.** Turned down: several runs starting together could each pass the check and together exceed the cap.

## Consequences

- The reservation amount is not known until stage 1 measures the chosen models. If it is large, fewer runs fit in a month than the estimate suggests, and the run caps may have to drop.
- AI Gateway also gives request logs for every model call.
