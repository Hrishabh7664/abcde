# Data integrity

Planned database tests use synthetic records.

## Uniqueness
DB unique keys for Vote, PollVote, Bookmark, CommunityMember, RoomMember, Friendship, GameStat and UserBadge per [model](../data-model.md).

Test: `tests/integration/data/uniqueness.test.ts` — Race inserts per key including reversed friendship.

## Counters
Update denormalized counts with source rows in one transaction.

Test: `tests/integration/data/counters.test.ts` — Inject rollback and compare counts.

## Deletion
Soft delete everywhere per S14, preserve immutable audit history.

Test: `tests/integration/data/deletion.test.ts` — Query after deletion and inspect tombstone.

## Scope
Snapshot visibility and audience keys on write.

Test: `tests/integration/data/scope.test.ts` — Change author's profile and confirm original audience.

## Ranks
Persist SQL window function snapshots.

Test: `tests/integration/data/ranks.test.ts` — Compare ties and prior snapshots after a score change.

## Academics
Verified AcademicRecord values take precedence. StudentAcademicSelfReport is a labeled display fallback per [ADR-0020](../adr/0020-self-reported-academic-data.md). Self-reported SGPA never qualifies for Campus Elite, authorization or verified academic decisions.

Test: `tests/integration/data/academics.test.ts` — Test precedence, owner edits, privacy and verified-only flair eligibility.

## Schema
Prefer additive migrations and update model with each change.

Test: `tests/integration/data/schema.test.ts` — Apply to populated test DB and compare existing data.

## Static guardrails

Run `pnpm check:invariants:selftest` for each pair below and `pnpm check:invariants` on the working tree. Review other raw SQL manually.

### R-SQL-RAW
Keep $queryRaw and $executeRaw calls inside src/server/repositories.

Test: `scripts/fixtures/invariants/{pass,fail}/R-SQL-RAW/`

### R-DOMAIN-HARDCODE
Use ALLOWED_EMAIL_DOMAIN instead of literal email domains outside tests, fixtures, docs, Markdown and .env.example.

Test: `scripts/fixtures/invariants/{pass,fail}/R-DOMAIN-HARDCODE/`

### R-ANON-LEAK
Files defining toPublicPost or toPublicComment that reference authorId must check isAnonymous. The scanner only detects the name, so also test S5.

Test: `scripts/fixtures/invariants/{pass,fail}/R-ANON-LEAK/`

### R-THEME-HEX
Use tokens instead of hex, RGB or HSL colors under src/features and src/components.

Test: `scripts/fixtures/invariants/{pass,fail}/R-THEME-HEX/`

### R-TODO-DEBT
Record each TODO(identifier) in the first column of docs/tech-debt.md.

Test: `scripts/fixtures/invariants/{pass,fail}/R-TODO-DEBT/`

### R-CONSOLE-LOG
Forbid console.log and console.debug calls in apps/web/src/features and apps/web/src/components. console.warn and console.error are allowed.

Test: `scripts/fixtures/invariants/{pass,fail}/R-CONSOLE-LOG/`

## Change review
Require an ADR for new dependencies or changed boundaries, migrations and model updates for schema edits, and a debt entry for unrelated work.

Test: Compare the diff with the approved spec, docs/adr/, migration history, docs/data-model.md and docs/tech-debt.md before merge.
