# Slice 001 — Auth and shell

## Done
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
and three synthetic role accounts. Integration tests run real Prisma queries
inside a transaction on campushub_test and roll back after each test.
Playwright starts both watchers using the test schema on ports 3217 and 4217.
It also verifies an authenticated Socket.IO handshake and ping through web.

## Next
Run pnpm test:integration for isolated signup, login and account checks.
Proceed with Feed spec 002 per the [plan](../../specs/000-build-all.md).
Use the [operations guide](../../../README.md) and [migration checklist](../../guidelines/migrations.md).

## Blockers
No local database blocker for Phase 2. Phase 8 requires Redis 7, a shared
rate limiter and the Socket.IO Redis adapter before running multiple replicas.
Railway, repository branch protection and Dependabot security alert settings
require dashboard configuration before deployment.

## New facts
- Run pnpm run setup, then pnpm dev. On Windows use pnpm.cmd if PowerShell
  blocks scripts. Use the development schema for dev and test schema for tests.
- One web process owns minute counters until Redis. Set TRUST_PROXY only
  behind a proxy that overwrites X-Real-IP and blocks direct access.
- Rotation and logout increment User.ver across devices. Format validation
  does not prove identity. Manual verification is optional. OTP stays off.
- This machine has a separate disposable campushub_shadow database and role.
  The local service starts automatically and listens only on localhost.
  Migration deployment and read-only schema comparison passed. Migration
  authoring was not run because approval review prohibited a possible reset.
