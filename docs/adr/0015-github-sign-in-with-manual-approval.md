---
status: accepted
date: 2026-12-21
---

# Players sign in with GitHub and are approved by hand; watching is open

Every run spends real money from a 10 dollar monthly budget, and a player's speech becomes a public replay. So playing is limited to people the owner has approved one by one, identified by their GitHub account. Watching needs no sign-in.

Players, access requests and approval status are stored in D1 ([0026](0026-d1-schema-and-run-registry.md)); the sign-in flow and the session are in [0024](0024-sign-in-session-and-connection-authorisation.md). Only the GitHub user identifier and login name are kept about a player. A minimal admin page, visible only to the owner's GitHub account, lists requests and runs.

## Considered options

- **Typing open to everyone, voice for approved players.** Turned down: typed turns still spend model budget.
- **Open voice with tight caps.** Turned down: the caps would have to be so tight that nobody could finish a run.
- **Invite codes.** Turned down: a code can be passed on, and it says nothing about who is playing.
- **Cloudflare Access only.** Turned down: there would be no request-and-approve flow, and no per-player allowance.

## Consequences

- There is no channel to tell a visitor their request was answered, since no email address is stored. The landing page shows the status when they come back.
- Abuse controls do not depend on being secret. The limits and the content check are public in these documents.
- A revoked player's live run ends at once, and revocation needs no session to be invalidated: the Worker reads approval from D1 on every request ([0024](0024-sign-in-session-and-connection-authorisation.md)), and the revoke action ends the player's live runs through their actors ([0025](0025-run-identifiers-routes-and-object-naming.md)).
