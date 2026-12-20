---
Status: APPROVED
Source: build-plan
---
# 002 Feed
Applies [Phase 2](000-build-all.md) with ADRs 0007, 0011, 0016, 0019.
Affected areas include apps/web, packages/shared, prisma, lockfile and docs.
- Scope list, detail, search and all interactions by college and audience snapshot.
- Publish text, question, image, link and poll posts. Hide anonymous identities in all DTOs.
- Rank and paginate in SQL. Support college, branch, year, division and joined communities.
- Enforce vote and poll uniqueness and atomic scores and comment counts.
- Nest replies, bookmark, share and record reports with audit entries.
- Show branch names in signup and test the create through report flow.
Community management follows in Phase 3. Use /poll-vote as the canonical poll route.
