# Phase 8a-S3A lobby stats and access polish

## Done
Lobby stats polling, realtime presence endpoint, capacity validation and seed values, password visibility toggles, tests and documentation are implemented. Unit/integration, typecheck, lint, invariant, smoke and build gates pass. All 17 browser tests reported success, though the local Playwright process stayed open during teardown and was interrupted after assertions completed.

## Next
Phase 8a-S3B 2D Tanks engine.

## Blockers
None. Capacity-valid future-game rooms can be created; joining and starting remain disabled until each game engine is available.

## New facts
Game is a seed table and has no migration. `pnpm seed` updates guild_dev; `pnpm test:e2e` runs `prisma/browser.ts` to update guild_test game seeds. 40-player Slither and Paper.io need spatial hashing before 8b. The internal presence read adds a web-to-realtime service-token request per ADR-0027.

# Phase 8a-S2 competition

## Done
Competition brackets, private auto-start rooms, persisted winner/loser advancement, placements, college-first-place flair and retry-safe recovery per ADR-0026. Migration 202612200012_competitions. Coverage in apps/web/tests/competition.integration.test.ts and browser/competition.spec.ts.

## Next
Phase 8a-S3 2D Tanks. Open registration deferred.

## Blockers
One realtime instance until shared infrastructure is provisioned.

## New facts
Competition Match rows are WAITING until started by realtime; terminal matches are processed separately using competitionProcessedAt. Three draws/abandonments in elimination resolve by user ID. Friend-group placements award zero badges. Startup preserves standalone Match status and closes interrupted rooms.

## Phase 8a-S1 gaming
Gaming schema, seeds, chess engine, college-scoped rooms, realtime authority and match completion. Migration 202612200011_gaming. Competition and friendship storage prepared.

## S1 follow-up
S2 competition complete in this slice; S3 enables 2D Tanks; 8b adds continuous engines.

ADR-0014, ADR-0025 and ADR-0026 govern chess and room persistence. Disconnect grace is 30 seconds; restart recovery follows ADR-0026. Gaming rankings use persisted wins. Run pnpm job:leaderboards --test to refresh the isolated browser test database. Tests in packages/game-engine/src, apps/web/tests/gaming.integration.test.ts and browser/gaming.spec.ts.

## Pre-Phase-8 polish
Pre-Phase-8 fixes signup branch selection, generates readable random aliases,
puts Profile first in navigation and adds opt-in secret names under ADR-0024.
Migration 202612200010_secret_names preserves historical alias rows.
Tests: apps/web/tests/branches.integration.test.ts, anonymous.integration.test.ts
and browser/anonymous.spec.ts.

## Phase 7B
Phase 7B implements helpful marks, SQL-ranked snapshots, verified-only academic
badge eligibility, community scoring, additive audited awards, admin recomputation
and the server-rendered academic/community/gaming tabs. Migration 202612200009_leaderboards.
Tests: apps/web/tests/leaderboards.integration.test.ts and browser/leaderboards.spec.ts.
The gaming board now uses S1's persisted game statistics.

## Phase 7A
Phase 7A adds profile editing, verified academic imports, private self-reports,
badge grants and batched flair attribution. Migration 202612200008_profile.
Tests in apps/web/tests/profile.integration.test.ts, flair.test.ts and browser/profile.spec.ts.
Phase 7B completed leaderboard computation, helpful marks and automatic academic/community awards.

## Phase 6
Phase 6 adds scoped Tech Club reads, maintainer CRUD, admin role grants, soft
deletion and safe Markdown rendering. Migration 202612200007_tech_club.
- apps/web/tests/tech-club.integration.test.ts checks S3, S4, S8, S12, S14.
- apps/web/tests/browser/tech-club.spec.ts checks publishing, rendering, editing,
  student read-only access and deletion.

## Phase 5
Phase 5 adds college questions, signing, official responses, audited status changes
and daily top-50 support snapshots. Migration 202612200006_corner adds three tables.
- packages/shared/src/corner.test.ts covers creation inputs and forged fields.
- apps/web/tests/corner.integration.test.ts covers S3, S4, S5 and S12, invalid
  transitions, moderator reopening, pagination and SQL ranking over 51 questions.
- apps/web/tests/browser/corner.spec.ts covers anonymous creation, support, a
  student comment, official response, status stamps, resolution and leaderboard.

## Phase 4
Phase 4 adds text-only anonymous posts and replies, scoped top and recent lists,
a rolling daily highlight and audited moderation. Migration 202612200005_confessions
extends Post and indexes the time range. The academic rules for Phase 7 are in ADR-0020.
- packages/shared/src/confessions.test.ts checks text-only input and lookup reasons.
- apps/web/tests/feed.integration.test.ts checks S4, S5, S13 and the five-post ranking fixture.
- apps/web/tests/browser/confessions.spec.ts checks S15, the student lookup denial,
  posting, voting and nested replies through collapse and expansion.

## Phase 3
Phase 3 extends existing groups and memberships in migration 202612200004_communities.
Signup and local seeding enroll students. The directory and community pages support
creation, discovery, explicit joining, leaving, scoped posts and owner moderation.
- packages/shared/src/communities.test.ts checks reserved slugs and public creation.
- apps/web/tests/communities.integration.test.ts covers signup, private groups,
  college isolation, unique slugs, paging, owner actions, audit and revocation.
- apps/web/tests/browser/communities.spec.ts covers the complete public group flow.

## Phase 2
Feed schema and migration 202612200003_feed, authenticated post routes, shared validation,
SQL ranking, anonymous aliases, search, voting, threaded replies, polls, bookmarks,
image handling, reports and audit writes are in place. Signup displays branch names.
- packages/shared/src/feed.test.ts checks audience, payload and pagination rules.
- apps/web/tests/feed.integration.test.ts covers S4–S6, S9, S12, snapshot isolation,
  concurrent votes and polls, rollback, counters, bookmarks, reports and SQL ordering.
- apps/web/tests/browser/feed.spec.ts covers posting through reporting, vote rollback,
  bookmarks, polls and narrow layouts.

## Phase 1
Implemented the Phase 1 workspace, shared rules, database migrations, auth,
shell, realtime service and local seed command. ADR-0016 supersedes ADR-0013.
ADR-0017 covers runtime choices and ADR-0018 documents the Node test runner.

## Acceptance evidence
- packages/shared/src/auth.test.ts covers the eight accepts, 24 rejects,
  five program boundaries and UTC calendar cases. An exact allowlist assertion
  and synthetic unknown codes keep superseded codes out of fixtures.
- apps/web/tests/schema.test.ts checks the migration columns and branch list.
- apps/web/tests/auth.test.ts covers S1, S2, S3, S10 and S11. It exercises
  mismatches, ineligible addresses, generic login errors, default role,
  null verification access, admin-only verification, session rotation, replay,
  logout, rate limits, log capture and the internal token boundary.
- apps/web/tests/browser/auth.spec.ts covers the public landing, mock dialog,
  form guidance, constrained selects, login, rejections, routes, responsive
  navigation and sign-out. The public page has no student content source.
- apps/realtime/src/server.test.ts checks a real Socket.IO connection with an
  injected session check, including rejection, user room, ping and revocation.

## Operations prep complete
Phase 1 operations handoff under [ADR-0015](../../adr/0015-operations-simplicity.md).
Native PostgreSQL 16 runs on localhost. Development setup seeds one College
and four synthetic role accounts. Integration tests run real Prisma queries
inside a transaction on guild_test and roll back after each test.
Playwright starts both watchers using the test schema on ports 3217 and 4217.
It also verifies an authenticated Socket.IO handshake and ping through web.

## Operating guidance
Run pnpm test:integration for isolated integration checks.
Use the [operations guide](../../../README.md) and [migration checklist](../../guidelines/migrations.md).
Both Guild database connections have been verified. Redis 7, a shared rate limiter
and the Socket.IO adapter are required before running multiple replicas.
Railway, repository branch protection and Dependabot security alert settings
require dashboard configuration before deployment.

## Infrastructure changes
Product renamed to Guild per ADR-0021. Use @guild/*, gu_at and gu_rt and dedicated guild_dev and guild_test databases. Campus Elite stays unchanged. ADRs 0001–0019 remain historical. The developer handles the local folder and database switch.

## New facts
- Run pnpm job:leaderboards to refresh development snapshots, or use the ADMIN recompute endpoint for one college. Lifetime badge grants use the existing empty period key. Latest verifiedAt wins for academic values. Gaming now uses Phase 8 GameStat.
- Local setup seeds two college representatives. Official responses and status changes
  are separate operations. Only a moderator may reopen a resolved question.
- The daily Corner snapshot refreshes on reads, keyed by college and UTC date.
- All group feeds use the shared serializers and SQL rankings. Check active membership
  (leftAt is null) before exposing posts. Admission year defines the academic cohort.
- ADR-0019 covers private feed images. Configure a private bucket before production.
  Anonymous names are scoped to one post and use the same alias across its replies.
- Run pnpm run setup, then pnpm dev. On Windows use pnpm.cmd if PowerShell
  blocks scripts. Use the development schema for dev and test schema for tests.
- One web process owns minute counters until Redis. Set TRUST_PROXY only
  behind a proxy that overwrites X-Real-IP and blocks direct access.
- Rotation and logout increment User.ver across devices. Format validation
  does not prove identity. Manual verification is optional. OTP stays off.
- The original disposable shadow database and role remain on this machine.
  PostgreSQL starts automatically and listens only on localhost.
  Migration deployment and read-only schema comparison passed. Migration
  authoring was not run because approval review prohibited a possible reset.
- Keep the existing local data intact until the new database connections have been verified.
