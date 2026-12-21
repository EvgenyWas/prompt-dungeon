---
status: accepted
date: 2026-12-21
---

# One unguessable run identifier names the run's link, its actor and its replay; the Worker owns a fixed route list

The Worker mints one public run identifier when a run is created. The same identifier names the session actor, the run's row in D1, the replay object in R2 and the run's one link, `/runs/<runId>`. That link shows the live run while it lasts and the replay after it. Every path the Worker answers is in the table below; anything else is the single-page app.

## The run identifier

- 20 bytes from `crypto.getRandomValues`, written as 32 characters of lowercase RFC 4648 base32 (`a` to `z`, `2` to `7`) with no padding. It matches `^[a-z2-7]{32}$`; every route checks that before touching D1, R2 or an actor, and answers `404` otherwise.
- 160 random bits make the link unguessable, which is the only thing standing between a run and the public: a spectator link is open to anyone who has it (PRD 5.11). The identifier is never sequential and carries no time, player or count.
- Only the Worker mints identifiers, at run creation. A client never names a new run.

## Object naming

- **Session actor:** the `SESSION_ACTOR` instance named by the run identifier (`getAgentByName(env.SESSION_ACTOR, runId)` from the Worker; the socket path `/agents/session-actor/<runId>`, the kebab-case form `routeAgentRequest` gives the binding).
- **Budget object:** the one `BUDGET` instance named `global`. Clients never reach it ([0024](0024-sign-in-session-and-connection-authorisation.md)).
- **Replay object:** `replays/<runId>.json` in `REPLAYS`, and `pinned/<runId>.json` while pinned ([0011](0011-event-log-in-the-actor-replays-in-r2.md)).
- **Run row:** primary key `run_id` in D1 ([0026](0026-d1-schema-and-run-registry.md)).

## What an actor answers

- **Not initialised.** An actor becomes a run only through the Worker's initialisation call at run creation ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)). Until then, and after a deletion has wiped its storage, it refuses everything: a socket is closed with code `4404` in `onConnect`, an RPC other than initialisation throws, and it writes nothing to storage while refusing. A stray name therefore never becomes a run.
- **Archived.** After the archive the actor deletes its storage and keeps one marker that it is archived ([0011](0011-event-log-in-the-actor-replays-in-r2.md)). A socket is then closed with code `4410`, and the browser asks `GET /api/runs/<runId>` again, which now names the replay; the Worker serves it from R2 without waking the actor.
- **Live.** Who gets the player's seat and who is a spectator is decided as in [0024](0024-sign-in-session-and-connection-authorisation.md); a voice socket from anyone else is closed with `4403`. Other close reasons are wire messages ([0023](0023-session-wire-messages-and-rejoin-history.md)).

## Routes

Errors are JSON `{"error":"<code>"}`. "Player" means a signed-in visitor who is approved, or the owner; "owner" means the owner only ([0024](0024-sign-in-session-and-connection-authorisation.md)); "own runs" means a signed-in visitor, approved or not (below).

| Method | Path | Who | Handled by and answers |
|---|---|---|---|
| `GET` | `/`, `/runs/<runId>`, `/admin` | anyone | Static assets: the single-page app. `/admin` shows nothing until `GET /api/me` says the caller is the owner |
| `GET` | `/auth/login` | anyone | Worker: starts sign-in ([0024](0024-sign-in-session-and-connection-authorisation.md)) |
| `GET` | `/auth/callback` | anyone | Worker: finishes sign-in; `400` on a bad `state`, `502` if GitHub fails |
| `POST` | `/auth/logout` | anyone | Worker: clears the session cookie |
| `GET` | `/api/me` | anyone | Worker: the landing page's state (below) |
| `POST` | `/api/access-request` | signed in | Worker: inserts a `waiting` request; `201`, or `409` `already_requested` if any request exists |
| `GET` | `/api/my-runs` | own runs | Worker: the caller's own runs, newest first, as run list items (below) |
| `POST` | `/api/runs` | player | Worker: creates a run (below) |
| `GET` | `/api/runs/<runId>` | anyone | Worker: `{ view, held }` from the run row (below), or `404` when there is no row or the run must not be shown to this caller (deleted or expired, or held, as in [0011](0011-event-log-in-the-actor-replays-in-r2.md); a held run stays visible to its own player, and once archived also to the owner) |
| `POST` | `/api/runs/<runId>/end` | the run's player | Worker, then the actor: ends the live run as a timeout (`end`, [0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)); `204`, `404` if not theirs or not live, `503` `actor_unreachable` |
| `DELETE` | `/api/runs/<runId>` | own runs, owner | Worker: a live run is ended and wiped by its actor; an archived run's R2 objects and row are deleted by the Worker ([0011](0011-event-log-in-the-actor-replays-in-r2.md)); `204`, `404` if not theirs or unknown, or `503` `delete_failed` when the R2 call fails or the actor cannot be reached, after which trying again is safe |
| `GET` | `/api/replays/<runId>` | anyone | Worker from R2: the replay JSON, under the same visibility rule as `GET /api/runs/<runId>`; a held run's replay goes only to the owner and its own player, with `Cache-Control: no-store` |
| `GET` | `/api/demo` | anyone | Worker from R2: the replay of the run marked as the demo; `404` if none, or if it is held |
| `GET` (upgrade) | `/agents/session-actor/<runId>?socket=state` | anyone | `routeAgentRequest`, then the actor: the state socket of the player or a spectator |
| `GET` (upgrade) | `/agents/session-actor/<runId>?socket=voice` | the run's player | `routeAgentRequest`, then the actor: the voice socket |
| `GET` | `/api/admin/requests` | owner | Worker: every access request, as request list items (below) |
| `POST` | `/api/admin/players/<githubId>/<action>` | owner | Worker: `approve`, `deny` or `revoke` ([0026](0026-d1-schema-and-run-registry.md)); `revoke` also ends each live run of the player through its actor |
| `GET` | `/api/admin/runs` | owner | Worker: every run, as run list items with `login: string` added |
| `POST` | `/api/admin/runs/<runId>/<action>` | owner | `end`, `hold`, `release`, `pin`, `unpin`, `demo`: through the actor until the run is archived, on the run row after it; `pin`, `unpin` and `demo` need an archived run and answer `409` `not_archived` before; `pin` answers `404` once the run is past its retention date and `409` `pin_limit` at `MAX_PINNED_RUNS`; `demo` answers `409` `not_pinned` for a run that is not pinned ([0026](0026-d1-schema-and-run-registry.md), [0011](0011-event-log-in-the-actor-replays-in-r2.md)) |

- **`GET /api/me`** answers `signedIn`, and for a signed-in caller `login`, `isOwner`, `access` (`none`, `waiting`, `approved`, `denied` or `revoked`; `approved` for the owner, who needs no request) and `liveRunId` (the newest row of theirs whose status is `created`, or `null`); for a player also `runsLeftToday`, `onStrike` and `nextDayStartsAt`, read from the budget object ([0012](0012-budget-reserve-and-settle.md)). It is the only route that tells a signed-in visitor their own login.
- **Run list items** are `{ runId: string, status: "live" | "ended" | "archived" | "expired", outcome: "won" | "lost" | "timeout" | null, createdAt: number, endedAt: number | null, held: boolean, pinned: boolean, demo: boolean }`. `live` is the row status `created`; `expired` is derived by the Worker from the row date for an archived run that is no longer served by date ([0011](0011-event-log-in-the-actor-replays-in-r2.md)).
- **A visitor's own runs.** `GET /api/my-runs` and `DELETE /api/runs/<runId>` need only a valid session whose identifier is the row's `player_id`; approval is not required. So a denied or revoked visitor can still list and delete their own runs, as the first-run notice promises (PRD 5.2, 8.2), and the app shows any signed-in visitor who has runs their run list with delete. On every HTTP route, "the run's own player" means the same: a valid session whose identifier is the row's `player_id`, approved or not, so a denied or revoked visitor still gets `GET /api/runs/<runId>` and `GET /api/replays/<runId>` of their own held run. On a socket the rule of [0024](0024-sign-in-session-and-connection-authorisation.md) stands: a visitor who is not approved gets no verified identity there, and so a spectator seat.
- **`GET /api/runs/<runId>`** answers `{ view: "live" | "replay", held: boolean }`: `live` for a row whose status is `created` or `ended`, `replay` for an archived one. `held` is true only in answers to the owner or the run's own player, since nobody else gets an answer for a held run.
- **Request list items** are `{ githubId: number, login: string, status: "waiting" | "approved" | "denied" | "revoked", requestedAt: number, decidedAt: number | null }`.
- **`revoke`** writes the status `revoked` first, then ends each of the player's runs whose row status is `created` through its actor, with `end("revoked")`. A repeat on a player already revoked runs the end step again, so a run that a failed first call left live is still ended. It answers `204` only when every end succeeded or answered `not_live`, and `503` `actor_unreachable` otherwise.
- **Admin and run actions** answer `204` on success and on a repeat that changes nothing, `revoke` as above. A player status move that [0026](0026-d1-schema-and-run-registry.md) does not allow answers `409` `invalid_transition`, and an unknown player `404`. A run that is not the caller's, or is unknown, answers `404`; `end` on a run that is no longer live answers `404` too. When the actor cannot be reached for `end`, `hold`, `release` or the runs of a `revoke`, the route answers `503` `actor_unreachable`, and trying again is safe; deletion keeps `delete_failed`. `demo` on a held run answers `409` `held`. Routes that go through the actor use its RPC methods ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)).
- **`POST /api/runs`** must carry the JSON body `{"noticeAccepted": true}` and answers `403` `notice_required` without it, on every run. The app shows the first-run notice (PRD 5.2) before a player's first run from that browser, remembers the acceptance in the browser's local storage, and sends the flag with each run creation; the server keeps no record of it ([0026](0026-d1-schema-and-run-registry.md)). Otherwise the Worker mints the identifier, reserves with the budget object and initialises the actor in the creation order of [0008](0008-one-session-actor-per-run-on-the-agents-sdk.md). A refused reservation answers `409` with the budget object's reason ([0012](0012-budget-reserve-and-settle.md)). A `409` `live_run` while `GET /api/me` gives `liveRunId` `null` means the player's last run is still closing or its reservation has not expired yet; the app says so and offers a retry. A failed initialisation answers `503` `init_failed` after the money reservation is released, and the run still counts against the player's day. Success answers `201` `{"runId":"..."}`, and the app opens `/runs/<runId>`.
- **Before an upgrade** the Worker reads the run row: no row answers `404`, an archived row `410`. Only then does it forward to the actor, so a guessed or expired link wakes no Durable Object. A browser sees a refused upgrade only as close code `1006`, so before it reconnects it asks `GET /api/runs/<runId>` and follows the answer ([0023](0023-session-wire-messages-and-rejoin-history.md)).

## Worker-first paths

`assets.run_worker_first` is `["/auth/*", "/api/*", "/agents/*"]` ([0027](0027-environments-bindings-and-secrets.md)). With the array form, browser navigations to these paths reach the Worker, and every other path falls back to the app's `index.html` (Workers static assets docs, "Single Page Application", read 2026-12-21). Without `/auth/*` the GitHub callback, a navigation, would be served the app instead.

## Considered options

- **A separate spectator link and replay link.** Turned down: two identifiers per run, and a shared link would break when the run ends. One link that changes what it shows is what PRD 5.11 describes.
- **A UUID.** Turned down: 122 random bits is enough, but the hyphenated form is longer and gives nothing a plain random string does not.
- **Naming the actor from the client's URL with the identifier checked only in the actor.** Turned down: every guessed link would wake a Durable Object; the Worker checks the row first.
- **The default navigation rule without `run_worker_first`.** Turned down: navigations would never reach the Worker, so sign-in could not work.

## Consequences

- Leaking a link exposes one run to watching, never to playing: the player's seat needs the player's cookie.
- A run whose initialisation failed has an identifier that leads nowhere: no row, no actor state, and `404` everywhere.
