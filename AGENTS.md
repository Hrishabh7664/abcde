# AGENTS.md — CampusHub operating contract

Read this file first. It is the contract for any agent working in this repo.
If a chat prompt conflicts with this file, this file wins.
If this file conflicts with a reviewed spec, STOP and ask.

## Product
CampusHub — private, college-only social + gaming hub for TSDCEM students.
Require the ADR-0016 student email format. Manual verification is optional for access.
Surfaces: Feed, Communities, Personal (DM + group chat), Gaming, Confessions,
College Corner, Tech Club, Leaderboards. One app shell whose theme changes per section.

## Stack (ADR-0002)
pnpm workspace: apps/web (Next.js App Router, TS, Tailwind),
apps/realtime (Node + Socket.IO), packages/shared (zod schemas, DTO types, constants),
packages/game-engine (pure deterministic game rules).
PostgreSQL + Prisma. Auth: JWT in httpOnly cookies. Validation: Zod at every boundary.

## Reading order before editing
1. ARCHITECTURE.md — layers, module map, boundaries, landmines.
2. docs/rules/ — non-negotiable invariants (hard blockers).
3. Relevant ADR in docs/adr/ for the area you touch.
4. The spec in docs/specs/ for the task.
5. docs/data-model.md before any schema or query change.

No APPROVED spec for the task? Write a draft spec and STOP for approval. Exception: specs referenced by docs/specs/000-build-all.md (the active build plan) may be promoted DRAFT → APPROVED by the agent, provided the spec gains a `Source: build-plan` frontmatter line. Any spec not referenced by the build plan still requires explicit human approval. Never implement from a chat prompt alone.

## Commands
pnpm install
pnpm dev              # web + realtime
pnpm typecheck
pnpm lint
pnpm test             # unit + integration
pnpm test:e2e         # Playwright critical paths
pnpm db:migrate
pnpm check:invariants
pnpm check:invariants:selftest

## Hard rules (never violate)
1. Apply S1 and ADR-0016 to every college email. Use the shared ALLOWED_EMAIL_DOMAIN default.
2. Every read and write is scoped by collegeId and visibility via shared scope helpers.
3. Anonymous content: real authorId is stored but NEVER serialized to a non-moderator
   client. Enforce anonymity in the serializer, never in the UI.
4. Votes: one per user per target. Enforced by a DB unique constraint, not app code.
5. Gaming: server-authoritative. Client never submits a score, winner, or match result.
6. Tech Club writes require role MAINTAINER, enforced server-side per mutation.
7. No raw SQL or prisma.$queryRaw outside src/server/repositories/.
8. No new dependency without an ADR. No schema change without a migration and a
   docs/data-model.md update.
9. Never commit secrets, .env, or real student data. Use fixtures/factories.
10. Do not refactor outside the spec's scope. Log it in docs/tech-debt.md instead.

## Definition of done
- Every spec acceptance criterion has a passing test.
- pnpm typecheck && pnpm lint && pnpm test && pnpm check:invariants pass,
  zero new warnings.
- docs/data-model.md updated if schema changed; ADR added if a boundary changed.
- No new TODO without an entry in docs/tech-debt.md.

## Stop and ask
- A field, route, role, or game rule needed for the task is missing from the spec.
- The change would weaken anything in docs/rules/.
- A migration would drop or rewrite existing data.
- Two docs disagree.

## Session ritual
Start: read the reading order, open docs/plans/active/current.md, restate the
current slice in 3 lines, then implement.
During: one vertical slice at a time. Run tests after each slice.
End: update current.md with done / next / blockers / new facts.
