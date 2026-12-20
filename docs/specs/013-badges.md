---
Status: APPROVED
Source: build-plan
Owner:
ADRs: 0008
---

# 013 — Badges and flair propagation

## What and why
Persist awards from [Phase 7](000-build-all.md) so each surface shows the
same recognition without recalculating eligibility on every read.

## Out of scope
Spec 007 owns ranking and snapshots. Phase 8 supplies tournament results and
connects the lobby. Community award thresholds belong to Phase 7B.

## Interface contract
Seed Badge(id, key, name, description, icon) with campus_elite, academic_excellence,
community_contributor, gaming_champion, tournament_winner and helpful_student.
Store UserBadge(userId, badgeId, awardedAt, source, periodKey?) with database
uniqueness per user, badge and period. Serialize stored awards into public DTOs
for one shared `<Flair>` component across feed, comments, lobby, leaderboards and profiles. Omit author flair on anonymous content.

## Acceptance criteria
- Phase 7A seeds the six badges, supports audited admin grants, and includes batch-loaded flair on existing surfaces.
- Phase 7B implements automatic awards and verified eligibility.

## Invariants touched
S4, S5, S7 and data integrity rules for uniqueness, ranks and verified academic records.

## Test plan
Unit-test Flair rendering and anonymous serialization. Run award jobs twice
against synthetic snapshots, checking ranks 50 and 51, period boundaries and
duplicate prevention. Verify visible awards across surfaces with Playwright.

## Affected areas
- Prisma badge models, migrations, seeds and data-model documentation
- Leaderboard jobs, award services, repositories and shared DTOs
- Shared Flair component, feed, comments, profiles, leaderboards and Phase 8 lobby
- Unit, integration and browser tests
