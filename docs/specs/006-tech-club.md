---
Status: APPROVED
Source: build-plan
---
# 006 Tech Club
[Phase 6](000-build-all.md) uses ADRs 0003, 0007, 0009, 0018 and 0022.
Affected areas include apps/web, packages/shared, Prisma schema, migrations and browser fixtures, workspace lockfile and docs.

- Authenticated students can page through active posts and read one by ID within their college.
- Only maintainers may publish, patch or soft-delete through /api/tech-club/posts and /api/tech-club/posts/:id. S8 applies to admins too.
- ADMIN can grant MAINTAINER to an existing student in their college via POST /api/admin/users/:id/roles. Record grants and mutations in AuditLog.
- Render a terminal-themed board with Markdown, a non-maintainer read-only banner and maintainer-only composer, edit and delete controls.
- Verify the existing development maintainer seed. Test each endpoint on PostgreSQL and a maintainer-to-student flow in Playwright.
