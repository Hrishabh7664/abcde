# ADR-0020: Self-reported academic data for the academic leaderboard

Status: Accepted
Supersedes: none
Amends: data-integrity.md ("Academic data is imported and verified; never
        self-reported" — now "verified takes precedence; self-reported is
        a fallback when no verified record exists")

## Context
Phase 7 spec currently states that academic leaderboard data comes only from
`AcademicRecord`, imported by ADMIN. This is the right rule for integrity —
students can't game the "Campus Elite — Top 50" flair — but it creates
friction: until an admin manually imports a CSV, no student appears on the
leaderboard, which kills participation.

Students asked to self-report their SGPA so they can appear on the board
immediately. Admin import remains the source of truth when present.

## Decision

1. Add `StudentAcademicSelfReport` — one row per user, upsertable:
     - userId (PK, FK)
     - sgpa: Decimal(3,2) — 0.00 to 10.00, 2 decimal places
     - semester: Int, nullable — which semester sgpa refers to, if known
     - reportedAt: DateTime
     - updatedAt: DateTime

2. Add `ProfileVisibility` flags on StudentProfile (or a new table — pick
   whichever is cheaper to migrate):
     - showSgpaOnProfile: Boolean, default false

3. Leaderboard precedence (compute-leaderboards job):
     - For each user, pick academic value in this order:
         1. Latest verified `AcademicRecord.gpaOrPercent` — mark as "verified"
         2. `StudentAcademicSelfReport.sgpa` — mark as "self-reported"
         3. No value — user not ranked
     - Ranked snapshot records a `verified: boolean` flag per row.
     - Rank ordering does not distinguish verified vs self-reported users
       for position (a self-reported 9.5 beats a verified 9.0). BUT the
       Campus Elite — Top 50 flair is awarded **only** to verified users.
       A self-reported user can occupy a top-50 position in the table and
       still not receive the flair.

4. API surface (all under /api/profile/academic):
     - GET  /api/profile/academic — returns own self-reported record + whether
       a verified record exists (verified wins if present)
     - PUT  /api/profile/academic { sgpa, semester? } — upsert self-report
     - Validation: 0 <= sgpa <= 10, at most 2 decimals; semester optional
       (1..12)
     - Rate limit: 5/min/user
     - Student can edit anytime; if a verified AcademicRecord exists, the
       self-reported value is still stored but not used for leaderboard

5. Profile visibility:
     - SGPA visible on leaderboard (that's the feature)
     - SGPA visible on /u/[userId] profile page only if
       showSgpaOnProfile = true (for self-reported) OR a verified
       AcademicRecord exists (verified always shows)

6. Admin verification (already exists as Phase 7 spec):
     - POST /api/admin/academic/import (CSV) creates/updates
       AcademicRecord rows. When it runs, verified takes precedence
       silently. No notification to the student in v1.

7. Data integrity:
     - Self-reported sgpa is NOT trusted for any security/authorization
       decision — only for display.
     - Any future "verified academic" workflow (e.g., degree audit, honor
       roll) must read AcademicRecord only, never self-reported.

## Consequences
- Students appear on the leaderboard the moment they self-report. No more
  waiting for admin CSV.
- Verified data remains the only path to Campus Elite flair.
- Students can correct their own data without emailing an admin.
- Prone to inflation if there is no enforcement — mitigations: the leaderboard
  shows a "self-reported" indicator, and the top-50 flair can only be earned
  by verified users. If inflation becomes a problem in practice, admins can
  prioritize CSV imports for the top N users.
- Reversing this ADR (removing self-reported data entirely) is a trivial
  migration: drop StudentAcademicSelfReport, restore the verified-only rule.

## Scope
["prisma/schema.prisma", "docs/data-model.md",
 "apps/web/src/app/api/profile/academic/**",
 "apps/web/src/features/profile/**",
 "apps/web/src/jobs/compute-leaderboards.ts",
 "packages/shared/src/profile.ts"]
