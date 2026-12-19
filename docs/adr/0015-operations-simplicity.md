# ADR-0015: Operations simplicity — development, updates, deployment

Status: Accepted
Supersedes: none
Related: ADR-0002 (stack), ADR-0005 (realtime boundary), ADR-0010 (feature flags)

## Context
Solo student developer on a Windows machine where Docker and native binary
installers are constrained (ADR-0018 documents the Application Control
constraint). Phase 2 introduces database-heavy features (feed, votes,
polls). Deployment, updates, and local development must be simple enough
that a student can do all three without ops experience. Budget is minimal.

## Decision — Development

1. **Postgres via native Windows installer.** Install from
   postgresql.org/download/windows. No Docker. Version 16. Local service
   listens on the default port.
2. **Redis is deferred.** It is only required in Phase 8 (realtime match
   state). Phases 1–7 run with Postgres only. Document the deferral in
   docs/plans/active/current.md as a Phase 8 prerequisite.
3. **Test database.** Two schemas in the same Postgres instance:
   `campushub_dev` (development) and `campushub_test` (integration tests).
   DATABASE_URL and TEST_DATABASE_URL are separate env vars.
4. **One setup command.** `pnpm setup` performs, idempotently:
   - `pnpm install --frozen-lockfile`
   - `pnpm exec prisma generate`
   - `pnpm exec prisma migrate deploy` against DATABASE_URL
   - `pnpm exec prisma migrate deploy` against TEST_DATABASE_URL
   - `pnpm seed` (creates the seeded College row and test users)
5. **One dev command.** `pnpm dev` starts `apps/web` (Next.js) and
   `apps/realtime` concurrently. Watches both. Uses DATABASE_URL.
6. **Test tiers.**
   - `pnpm test` — unit + fast integration against TEST_DATABASE_URL (real
     Postgres, per-test transaction rollback for isolation)
   - `pnpm test:e2e` — Playwright against `pnpm dev`
   - No mocks of Prisma in integration tests; the DB is the dependency.
7. **Env template.** `.env.example` is committed with every required var
   documented. Copying it to `.env.local` and filling two values
   (DATABASE_URL, TEST_DATABASE_URL) is the entire setup beyond installing
   Postgres.

## Decision — Updates

1. **Schema migrations.** Local: `pnpm prisma migrate dev --name <change>`.
   Produces a migration file in `prisma/migrations/`. Commit migration +
   schema together. Never edit a committed migration.
2. **Deploy-time migrations.** CI and production run
   `pnpm exec prisma migrate deploy` before starting the app. Rollback is
   forward-only — reversing a schema change means writing a new migration,
   not reverting an old one. Documented in docs/guidelines/migrations.md.
3. **Dependency updates.** Dependabot weekly for security + patch updates.
   Minor + major updates gated behind manual review. Each PR must pass
   typecheck, lint, test, check:invariants before merge.
4. **Feature flags.** Risky or long-running features ship behind
   `src/lib/flags.ts` per ADR-0010. Flag off = invisible to users, no
   deploy needed to disable.
5. **Breaking changes checklist** in docs/guidelines/migrations.md:
   - Additive migrations only by default (new column nullable, then
     backfill, then set NOT NULL in a second migration)
   - Renames are two-step (add new, copy, drop old in a later release)
   - Every migration has a rollback note in the migration file comment

## Decision — Deployment

1. **Primary target: Railway.** One platform, one bill, three services:
   - `apps/web` (Next.js, port 3000)
   - `apps/realtime` (Node + Socket.IO, port 4000)
   - Postgres 16 (managed)
   - Redis 7 (managed, added at Phase 8)
   Railway handles HTTPS, custom domain, and push-to-deploy from GitHub.
2. **Deploy trigger.** Push to `main` → Railway auto-deploy. Web and
   realtime deploy independently so a web-only change doesn't restart
   realtime and drop live matches.
3. **Migration on deploy.** Railway runs `pnpm exec prisma migrate deploy`
   as a pre-start hook for `apps/web`. If it fails, the deploy aborts and
   the previous version stays live.
4. **Env vars.** All in Railway dashboard. No secrets in repo (S11). The
   exact list is documented in `.env.example` and README.
5. **Custom domain.** `campushub.<college>.ac.in` CNAME → Railway.
   Certificate auto-managed by Railway.
6. **Rollback.** Railway dashboard supports one-click rollback to the
   previous deployment. Schema state: since migrations are forward-only,
   rolling back a deploy that included a migration requires either (a) not
   rolling back past the migration or (b) writing a reverse migration.
   Documented in docs/guidelines/migrations.md.
7. **Cost expectation.** ~$10–15/mo at initial scale. If that becomes a
   blocker, the documented fallback is Vercel (web) + Fly.io (realtime) +
   Neon (Postgres) + Upstash (Redis), all free tier, with a note in
   ARCHITECTURE.md that this requires resolving cross-origin cookie config
   (web and realtime on different domains).
8. **Staging environment.** Railway "pr" environment from pull requests,
   using the same Postgres. Deleted after merge. Not required at Phase 1;
   document how to enable when a second developer joins.

## Consequences
- **Simple dev:** one Postgres install, one `pnpm setup`, one `pnpm dev`.
  No Docker. No Redis until Phase 8.
- **Simple update:** push to main. Migrations auto-apply. Rollback is one
  click for code, one migration for schema.
- **Simple deploy:** Railway is the only dashboard to learn.
- **Constraint:** Dependabot + Prisma migrations are the only update
  pathways. Manual schema edits on prod are prohibited by S11.
- **Constraint:** local machine must have native Postgres 16 installed. If
  the Windows Application Control policy blocks the installer too, the
  documented fallback is a Neon free-tier database for local dev — with the
  trade-off of network latency per query during test runs.

## Scope
["package.json", "pnpm-workspace.yaml", ".env.example", "prisma/**",
 "docs/guidelines/migrations.md", ".github/**"]