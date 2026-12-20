---
Status: APPROVED
Source: build-plan
---
# 005 College Corner
[Phase 5](000-build-all.md) uses ADRs 0004, 0007, 0008, 0009 and 0018.
Affected areas include apps/web, shared contracts, Prisma schema, migrations, browser fixtures, seed, local workflow and docs.
The approved checker change covers Prisma DateTime fields with @db.Date and regression fixtures for the domain rule.

- Publish titled college questions with optional anonymous attribution. Only questions with QuestionMeta belong to Corner.
- Use /api/corner/questions for creation and filtered cursor lists. Also expose the /feed list and both specified response paths under /api/corner.
- Only COLLEGE_REP can respond. Representatives and moderators advance OPEN → UNDER_REVIEW → RESPONSE_RECEIVED → RESOLVED. Only moderators may reopen resolved questions. Responses and status changes are separate audited actions.
- Show pinned cards, distinct status stamps and verified representative replies above student threads. Signing casts an upvote and opens an optional comment prompt.
- Rank by vote score plus comment count, breaking ties by latest then ID. Refresh the college's UTC daily top 50 SQL snapshot on leaderboard reads.
- Seed two development representatives. Verify scope, roles, anonymous DTOs, invalid transitions, signing and the resolved leaderboard flow with PostgreSQL and Playwright.
