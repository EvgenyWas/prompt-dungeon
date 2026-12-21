---
status: accepted
date: 2026-12-21
---

# GitHub sign-in with no scopes, a signed session cookie, and identity checked by the Worker on every request

A visitor signs in through the GitHub OAuth web flow with no scopes, `state` and PKCE. The Worker keeps the GitHub user identifier and login ([0015](0015-github-sign-in-with-manual-approval.md)), throws the access token away, and sets a signed, HttpOnly session cookie that carries only the identifier. On every request the Worker verifies the cookie and reads approval from D1 again. On a WebSocket upgrade it also checks `Origin`, removes any identity header the client sent, and passes the verified identifier to the session actor, which decides whether the connection is the run's player or a spectator.

## Sign-in

1. `GET /auth/login` draws a `state` and a PKCE code verifier, each 32 random bytes from `crypto.getRandomValues` written as unpadded base64url. It sets the cookie `oauth` (below) and answers `302` to `https://github.com/login/oauth/authorize` with `client_id` = `GITHUB_CLIENT_ID`, `redirect_uri` = `PUBLIC_ORIGIN` + `/auth/callback`, `state`, `code_challenge` (the unpadded base64url SHA-256 of the verifier) and `code_challenge_method=S256`. There is no `scope` parameter: the app asks for nothing beyond public profile data.
2. GitHub sends the browser back to `GET /auth/callback?code=...&state=...`. The Worker verifies the `oauth` cookie's signature and expiry and compares its `state` with the query's. A missing or mismatched value answers `400`. A callback carrying `error` instead of `code` (the visitor said no) answers `303` to `/`.
3. The Worker posts `client_id`, `client_secret` = `GITHUB_CLIENT_SECRET`, `code`, `redirect_uri` and `code_verifier` to `https://github.com/login/oauth/access_token` with `Accept: application/json`, then calls `GET https://api.github.com/user` with `Authorization: Bearer <token>` and a `User-Agent` header. A failure of either answers `502`.
4. From the user object it keeps `id` (a number) and `login`, and upserts the players row ([0026](0026-d1-schema-and-run-registry.md)), refreshing the login, which GitHub lets a user change. The token is never stored, logged or put in a cookie. The avatar URL and every other field are dropped.
5. It sets the session cookie, clears `oauth`, and answers `303` to `/`.

GitHub facts read on 2026-12-21 from its "Authorizing OAuth apps" and "Scopes for OAuth apps" pages: `state` is "strongly recommended" against cross-site request forgery, PKCE with `S256` is supported, the code expires after 10 minutes, and no scope grants read-only access to public information.

## Cookies

| Cookie | Value | Attributes | Lifetime |
|---|---|---|---|
| `session` | `v1.<githubId>.<expiresAt>.<sig>` | `HttpOnly; Secure; SameSite=Lax; Path=/`, no `Domain` | `SESSION_MAX_AGE` ([0018](0018-rule-numbers-are-named-starting-values.md)), not extended on use |
| `oauth` | `v1.<state>.<verifier>.<expiresAt>.<sig>` | `HttpOnly; Secure; SameSite=Lax; Path=/auth/callback`, no `Domain` | `OAUTH_STATE_MAX_AGE` ([0018](0018-rule-numbers-are-named-starting-values.md)) |

- `githubId` is the decimal user identifier, `expiresAt` Unix seconds, and `sig` the unpadded base64url HMAC-SHA-256 of everything before the last dot, keyed with the UTF-8 bytes of `SESSION_SECRET` ([0027](0027-environments-bindings-and-secrets.md)). It is checked with `crypto.subtle.verify`, which compares in constant time. A cookie with a bad signature, an unknown version or a past `expiresAt` counts as no cookie, and the answer clears it.
- `Lax` lets the cookies ride the top-level redirect back from GitHub and the link a player follows from elsewhere, and keeps them off cross-site `POST`s, sub-requests and WebSocket upgrades from other sites. `Secure` holds on the local dev server too, since browsers treat `http://localhost` as secure for cookies (MDN, `Set-Cookie`, read 2026-12-21).
- `POST /auth/logout` clears `session` with `Max-Age=0` and answers `303` to `/`. Changing `SESSION_SECRET` signs everyone out.

## Every request

- **Strip.** Before anything else the Worker deletes every request header whose name starts with `x-pd-`. Only the Worker sets those headers, and only on requests it forwards to an actor.
- **Who is asking.** A valid `session` gives a GitHub identifier. The Worker then reads the player's login and access status from D1 in one query ([0026](0026-d1-schema-and-run-registry.md)); no approval is cached in the cookie or the Worker. A cookie whose player row is gone counts as no cookie.
- **The owner** is the signed-in visitor whose identifier equals `OWNER_GITHUB_ID`. The owner counts as approved without an access request and is the only caller of the admin routes.
- **Same origin.** Every request that is not `GET` or `HEAD`, and every WebSocket upgrade, must carry an `Origin` header exactly equal to `PUBLIC_ORIGIN`; otherwise the Worker answers `403` without reaching D1 or an actor. Browsers always send `Origin` on a WebSocket handshake (RFC 6455, section 4.1), and a cookie alone would not stop another site from opening one.
- **Refusals.** A route that needs a player answers `401` `{"error":"signed_out"}` without a valid session and `403` `{"error":"not_approved"}` when the status is not approved. The routes for a visitor's own runs need a valid session only, not approval ([0025](0025-run-identifiers-routes-and-object-naming.md)). An admin route answers `403` `{"error":"not_owner"}` to anyone but the owner. The route list and the other answers are in [0025](0025-run-identifiers-routes-and-object-naming.md).

## Connections to a run

- Both sockets of a run, the state socket and the voice socket, go through `routeAgentRequest` from `agents`, with both hooks set as the Agents authentication guide asks. `onBeforeRequest` refuses every plain HTTP request to an actor with `404`: the Worker reaches actors only by RPC. `onBeforeConnect` accepts only the `SESSION_ACTOR` binding with a well-formed run identifier ([0025](0025-run-identifiers-routes-and-object-naming.md)), and answers `404` for anything else, the budget object included.
- `onBeforeConnect` reads the socket kind from the `socket` query parameter (`state` or `voice`; anything else is `400`) and returns a new request with `x-pd-socket` set to it. When the cookie is valid and the visitor is approved or the owner, it also sets `x-pd-github-id` to the decimal identifier. A voice upgrade without a verified identity is refused with `401`.
- The actor reads the two headers from the upgrade request in `onConnect`. A state socket whose `x-pd-github-id` equals the run's player is the player's; every other state socket is a spectator's and is marked read-only through `shouldConnectionBeReadonly` ([0010](0010-spectators-see-the-board-live-and-text-after-the-check.md)). A voice socket from anyone but the run's player is closed with code `4403`. So a denied or revoked player who connects to their own run takes a spectator seat; the HTTP routes for their own run are in [0025](0025-run-identifiers-routes-and-object-naming.md). What each socket then receives is in [0023](0023-session-wire-messages-and-rejoin-history.md).
- These headers can be trusted only because every route to an actor passes through the Worker's hooks and the Worker strips them first (Agents docs, "Authentication", read 2026-12-21; `agents` 0.37.1).

## Considered options

- **Storing the GitHub token and calling GitHub per request.** Turned down: the token is not needed after sign-in, and a stored token is one more secret to lose.
- **A session row in D1 instead of a signed cookie.** Turned down: approval is read from D1 anyway, and a signed identifier needs no session table or clean-up. The price is that a stolen cookie works until it expires unless `SESSION_SECRET` is changed.
- **A bearer token in the WebSocket URL.** Turned down: it lands in logs and history. The cookie already reaches same-origin upgrades.
- **`SameSite=Strict`.** Turned down: the browser would not send the `oauth` cookie on GitHub's redirect, and a shared link opened from another site would look signed out.
- **The `__Host-` cookie prefix.** Not used: the cookies are already host-only with `Path=/` or a narrower path, and the dev server runs on plain `http://localhost`.
- **Deciding the player's seat in the Worker.** Turned down: the Worker would need the run's player from D1, a read model that may lag; the actor holds the truth.

## Consequences

- Revoking takes effect on the player's next request with no session to invalidate; ending their live run is the admin action's job ([0025](0025-run-identifiers-routes-and-object-naming.md)).
- The owner watching someone else's run is a spectator like anyone else.
- No route answers with a GitHub avatar, and only the owner's admin routes and the signed-in player's own `GET /api/me` answer with a login.
