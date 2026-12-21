---
status: accepted
date: 2026-12-21
---

# Two environments, one Wrangler file, and a fixed list of bindings, variables and secrets

There are two environments: **production**, the one deployed Worker, and **local**, the same Worker run by the Vite dev server and by the tests. Both read one `wrangler.jsonc` with no `env` blocks. Local differs from production only in what `.dev.vars` overrides and in using local simulations of Durable Objects, D1 and R2. Every binding, variable and secret the code may read is listed here; adding one changes this record.

## Bindings

| Binding | Kind | Target | Used by |
|---|---|---|---|
| `AI` | Workers AI | the account's Workers AI | the session actor: model, transcription and content-check calls |
| `SESSION_ACTOR` | Durable Object | class `SessionActor`, SQLite storage | the Worker routes each run to its actor ([0008](0008-one-session-actor-per-run-on-the-agents-sdk.md)) |
| `BUDGET` | Durable Object | class `BudgetObject`, SQLite storage | the Worker and the actor ([0012](0012-budget-reserve-and-settle.md)) |
| `DB` | D1 | database `prompt-dungeon` | players, access requests and runs ([0026](0026-d1-schema-and-run-registry.md)) |
| `REPLAYS` | R2 | bucket `prompt-dungeon-replays` | the archive and replay serving ([0011](0011-event-log-in-the-actor-replays-in-r2.md)) |
| `ASSETS` | Static assets | the Vite build output | the single-page app |

- Both Durable Object classes are declared in the `exports` field with `"storage": "sqlite"`, the declarative form Cloudflare recommends for new Workers, and bound under `durable_objects.bindings`. The legacy `migrations` field is not used; the two cannot be mixed.
- Assets use `not_found_handling: "single-page-application"`. The Worker's own paths are listed in `run_worker_first`, so they never fall through to the app; the path list is in [0025](0025-run-identifiers-routes-and-object-naming.md).
- AI Gateway has no binding. Every Workers AI call passes `{ gateway: { id: env.AI_GATEWAY_ID } }` and the header that keeps bodies out of the gateway log ([0012](0012-budget-reserve-and-settle.md)).

## Variables

Plain values in `vars`, readable by anyone with access to the configuration. None is secret.

| Name | Holds |
|---|---|
| `AI_GATEWAY_ID` | The AI Gateway that every model and transcription call goes through |
| `AI_CLIENT` | `workers-ai` to use the real Workers AI binding; any other value, or none, selects the fake clients of `src/server/ai/fake.ts`, which play the scripts in `test/fixtures/` ([0019](0019-toolchain-language-and-repo-layout.md)) |
| `PUBLIC_ORIGIN` | The site's origin, for the sign-in callback and the `Origin` check on WebSocket upgrades ([0024](0024-sign-in-session-and-connection-authorisation.md)) |
| `GITHUB_CLIENT_ID` | The GitHub OAuth app's public client identifier |
| `OWNER_GITHUB_ID` | The owner's numeric GitHub user identifier ([0024](0024-sign-in-session-and-connection-authorisation.md)) |

`wrangler.jsonc` holds the production values, with `AI_CLIENT` set to `workers-ai`. Locally `.dev.vars` overrides them: `PUBLIC_ORIGIN` is the dev server's origin, `GITHUB_CLIENT_ID` belongs to a second OAuth app whose callback is local, and `AI_CLIENT` is empty unless the owner sets it.

## Secrets

| Name | Holds |
|---|---|
| `GITHUB_CLIENT_SECRET` | The GitHub OAuth app's client secret |
| `SESSION_SECRET` | The key that signs session cookies ([0024](0024-sign-in-session-and-connection-authorisation.md)) |

- Both are listed in `secrets.required`, so a deploy without them fails.
- In production they are set with `wrangler secret put`, a human-only action (`AGENTS.md`). Locally they live in `.dev.vars`, which is ignored by git. `.dev.vars.example` is committed with every secret and every overridden variable above, all with empty values.
- Values never appear in the repository, in a document, in a log line or in a replay.

## Rules

- **Real calls are opt-in locally.** Workers AI has no local simulation: a local call is a real, billed call. The real client is used only when `AI_CLIENT` is exactly `workers-ai`, and the empty value in `.dev.vars.example` keeps it off. Setting it locally is a human action, like any real model call outside the unit suite.
- **Tests never bind remotely.** The Vitest configuration sets `remoteBindings: false` ([0019](0019-toolchain-language-and-repo-layout.md)), and IO tests use the fakes.
- **Creating resources is the owner's job.** The D1 database, the R2 bucket with its lifecycle rule, the AI Gateway with its policies, and the GitHub OAuth apps are created by the owner from drafted commands.

## Considered options

- **A staging environment.** Turned down: a second set of D1, R2 and gateway resources and a second OAuth app, for one owner and a 10 dollar budget. The tests and the local server cover what staging would.
- **Wrangler `env` blocks for local and production.** Turned down: most bindings are not inherited by an environment and would be declared twice, and `.dev.vars` already overrides what differs locally.
- **Remote bindings in local development.** Turned down: local D1 and R2 simulations cost nothing and cannot touch production data.

## Consequences

- A coding agent can run the dev server and the tests without spending money or reaching production.
- Voice and model behaviour can only be seen locally once the owner turns `AI_CLIENT` on, so stage 1 is run by the owner.
