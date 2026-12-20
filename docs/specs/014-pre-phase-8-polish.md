---
Status: APPROVED
Source: human confirmation
---
# Pre-Phase-8 polish
Human-confirmed changes to specs 001, 002, 004 and 007.
- All five canonical branch display names selectable; duration and email cross-check stay enforced.
- Readable random aliases unique per thread; existing aliases preserved.
- Profile first on desktop and mobile; four primary links plus More on mobile.
- Optional college-unique secret name, case-insensitive claims and real-name conflict checks. Snapshot new posts and confessions. Owner-only edit/read; private author serialization.
- Integration and browser acceptance tests per confirmation.
Affected areas include shared schemas, auth/profile/feed/confessions, shell, relevant server services and repositories, Prisma, docs and tests. ADR-0024 governs secret names. Human-approved lint ignore covers only generated .github/modernize/.runtime files.
