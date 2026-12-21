# Guild architecture

See [ADR-0021](docs/adr/0021-product-rename-guild.md) for terminology in historical ADRs.

## System context
Browser <-> apps/web <-> PostgreSQL via Prisma. Web sends files to S3-compatible storage.
Browser <-> apps/realtime (Socket.IO) for presence, chat, lobby and match events.
Both apps depend on packages/shared and packages/game-engine.

## Layers
Under apps/web/src, dependencies go one way from thin app/** handlers through
features/<section>/** to server/services/** to server/repositories/**.
Features never import other features. Services receive validated inputs and actors,
never req/res. Repositories get scope and data, never roles.

## Module map
Routes are planning defaults until [spec approval](docs/specs/README.md).
See [decisions](docs/DECISIONS.md) and the [agent playbook](docs/agent-playbook.md).

Section | Route | Feature dir | Spec | ADRs
---|---|---|---|---
Auth+shell | /login | auth | 001 | 0002, 0003, 0007, 0016, 0017
Feed | /feed | feed | 002 | 0007, 0011, [0019](docs/adr/0019-feed-media.md)
Communities | /communities, /c/[slug] | communities | 003 | 0010
Confessions | /confessions | confessions | 004 | 0004, 0009
College Corner | /corner | corner | 005 | 0007
Tech Club | /tech-club | tech-club | 006 | 0003, [0022](docs/adr/0022-tech-club-markdown.md)
Leaderboards | /leaderboards | leaderboards | 007 | 0008, [0023](docs/adr/0023-leaderboard-snapshots.md)
Gaming lobby | /gaming | gaming | 008 | 0005
Games+competition | /gaming/[game]/[roomId], /gaming/competitions, /gaming/competitions/[id] | gaming | 009 | 0006, 0026
Personal | /messages | personal | 010 | 0005
Discovery | /discover | discovery | 011 | 0012
Student profile | /u/[userId] | profile | 007, 013 | 0008

## Auth, roles and session
STUDENT, MAINTAINER, COLLEGE_REP, MODERATOR and ADMIN are server roles.
Use httpOnly, Secure, SameSite=Lax cookies for a 15m access JWT and rotating
30d refresh token. Check User.ver on every use. A bump revokes sessions.
Guests at / reach /login. Apply the [college email gate](docs/adr/0016-branch-codes-and-program-durations.md)
before password checks. With AUTH_OTP_ENABLED=false, emailVerifiedAt may remain
null during normal use. Only an ADMIN can record a manual enrollment check.

## Visibility
Intersect collegeId with COLLEGE, BRANCH, YEAR, DIVISION or COMMUNITY.
Repositories apply scopeFilter(user) and services check canView(user, entity).

## Anonymous identity
Store authorId and key AnonymousAlias by (threadKey, authorId).
toPublicPost and toPublicComment strip authorId and identifying relations when isAnonymous. ADR-0024 adds optional persistent secret names and readable random thread aliases.

## Realtime boundary
apps/realtime owns sockets, presence, lobby and match state. It calls apps/web
internal endpoints with a service token. Web persists then broadcasts via realtime.
Web may read a best-effort authenticated socket count from realtime over the
service-token internal presence endpoint per [ADR-0027](docs/adr/0027-realtime-presence-polling.md).

## Gaming
Pure createState, applyIntent, isTerminal and getResult live in packages/game-engine.
Realtime decides outcomes. Web updates Match, MatchParticipant and GameStat
in one transaction. Competition is data linked by CompetitionMatch.winnerNextMatchId and loserNextMatchId. [ADR-0026](docs/adr/0026-competition-advancement.md) governs advancement, retries, auto-start and recovery.
The host cannot force an outcome. [ADR-0014](docs/adr/0014-chess-js.md) selects chess.js; [ADR-0025](docs/adr/0025-gaming-room-persistence.md) defines persistent rooms and single-instance realtime recovery.

## Theming
One AppShell maps sectionForPath() to the root data-section for section CSS
variables. No component hex colors. Show bottom tabs below 768px and keep
sign-out top-right at every width in the signed-in shell.

## Future modules
Use feature directories behind flags for DM extras, clubs,
hackathon teams, lost & found, marketplace, calendar, polls beyond feed,
notifications, project showcase and inter-branch tournaments.

## Known landmines
Serverless cannot host our persistent Socket.IO process. Update denormalized
Post.score in the vote transaction. Rank with SQL window functions, never
full-table JS. The unauthenticated landing renders no UGC.
## Operations and deployment

[ADR-0015](docs/adr/0015-operations-simplicity.md) sets the operational baseline.
Use native PostgreSQL 16 for development and tests. Through Phase 8a-S1, run one web
instance with process-local minute counters and one persistent Socket.IO instance.
Restarting web resets counters. Before scaling out in Phase 8 provision Redis 7,
wire shared quotas and the socket adapter and verify cross-instance behavior.

Railway runs web, realtime and PostgreSQL independently. The web pre-deploy hook
applies reviewed migrations. See the [setup guide](README.md) and
[migration checklist](docs/guidelines/migrations.md). Risky releases use a
server-side runtime flag from apps/web/src/lib/flags.ts for both navigation
and service access. A disabled release must not expose routes or UI.

If cost requires splitting services across Vercel, Fly.io, Neon and Upstash,
verify available quotas first. Resolve cross-origin cookie delivery before
cutover. Host-only cookies do not cross subdomains. Prefer a same-origin
socket proxy, keep Secure and httpOnly flags, and check credentialed origins,
refresh, reconnect and logout end to end.
