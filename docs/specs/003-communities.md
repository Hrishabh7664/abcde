---
Status: APPROVED
Source: build-plan
---
# 003 Communities

[Phase 3](000-build-all.md) follows ADRs 0007, 0010, 0016 and 0018.
Affected areas include apps/web, packages/shared, Prisma schema, migrations, seed and docs.

- Create college, branch, cohort and branch/cohort/division memberships in the signup transaction. Academic groups are private and managed by enrollment.
- Allow students to create PUBLIC groups with unique college-local slugs. Ownership survives leaving. Joining is explicit.
- List public and joined groups with cursors. Search these groups from Feed.
- Support /communities and /c/[slug] with a member count, join and leave, and a members-only feed.
- Keep group posts out of the general timeline. Reject nonmember reads and writes.
- Allow only the owner to edit details and remove posts with soft deletion and audit.
- Test creation through leaving in Playwright and permissions and uniqueness on PostgreSQL.
