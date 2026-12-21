# Security invariants

Test paths below are planned suites. See [static fixtures](data-integrity.md).

## S1 — Signup, login, and every endpoint accepting a college email validate
    against the structural regex
      ^[a-z]+\.[a-z]+_[a-z]+_(20\d{2})@<domain>$
    with branch in the canonical whitelist per ADR-0016 (it | ce | ecs |
    aids | mca) and admission year satisfying BOTH:
      admissionYear >= ADMISSION_YEAR_MIN (2019)
      academicYearFromAdmission(admissionYear, branch) !== null
    where duration is branch-aware (4 years for it/ce/ecs/aids, 2 years for
    mca) and rolls over in July (UTC month >= 7).
    Domain from ALLOWED_EMAIL_DOMAIN; the structural regex is hard-coded.
    Signup cross-checks parsed branch and admissionYear against StudentProfile
    inputs; mismatch returns 400 VALIDATION with fieldErrors.
    Input is lowercased once at the boundary; all downstream comparisons are
    case-sensitive.
    Enforced: packages/shared/src/auth.ts (collegeEmailSchema, signupSchema)
              and packages/shared/src/branches.ts (BRANCHES table, duration
              lookup); auth route handler returns 400 (not 401) on format
              failure so wrong-password and wrong-format are not
              distinguishable to the caller.
    Test: full pass/fail matrix in ADR-0016 §Fixture matrix, implemented in
          packages/shared/src/auth.test.ts. Must include the duration-boundary
          test for all five branches — a test that only checks one 4-year
          branch will not catch the MCA regression.
    Test: S11 — email is PII; assert no `email` string in structured logs
          for signup, login, and refresh paths.

## S2 — Keep JWTs only in httpOnly Secure SameSite=Lax cookies with 15m access and rotating 30d refresh.
Enforced: Cookie issuer and session verifier.  
Test: `tests/integration/S2.test.ts` — Inspect flags and expiry, replay old refresh and expect denial.

## S3 — Authorize in services independently of UI controls.
Enforced: Service role checks.  
Test: `tests/integration/S3.test.ts` — Call a restricted operation directly as STUDENT and expect FORBIDDEN.

Only the profile owner may PUT /api/profile, /api/profile/academic or /api/profile/privacy. Check ownership in services.
Test: another student cannot edit another student's SGPA (403).

## S4 — Scope every query by collegeId and visibility via scopeFilter.
Enforced: Repository filters plus service canView.  
Test: `tests/integration/S4.test.ts` — Try cross-college and wrong-division reads and updates.

## S5 — Never send anonymous authorId outside the server.
Enforced: Public serializers and R-ANON-LEAK heuristic.  
Test: `tests/integration/S5.test.ts` — Inspect nested API payloads, socket events and DOM for identity.

## S6 — Allow one vote per user per target.
Enforced: Database unique constraint.  
Test: `tests/integration/S6.test.ts` — Race duplicate inserts and count one row.

## S7 — Accept results only from realtime at a service-token internal endpoint.
Enforced: Internal route authentication.  
Test: `apps/web/tests/gaming.integration.test.ts` — Reject missing and wrong service tokens, reject invalid and duplicate completion, and verify persisted participants and stats. `apps/web/tests/browser/gaming.spec.ts` exercises server-authoritative play. Competition advancement and forged submissions are exercised in `apps/web/tests/competition.integration.test.ts` and `apps/web/tests/browser/competition.spec.ts`.
The realtime presence endpoint also requires the service token and counts authenticated sockets only; `apps/realtime/src/server.test.ts` verifies denial and the authenticated count.

## S8 — Require MAINTAINER for each Tech Club mutation.
Enforced: Server service guard.  
Test: `tests/integration/S8.test.ts` — Exercise every write with student and maintainer roles.

## S9 — Allowlist MIME types, cap uploads at 5MB, reject SVG, re-encode images and use presigned URLs.
Enforced: Storage service validation before publication.  
Test: `tests/integration/S9.test.ts` — Reject spoofed SVG and oversized files, check metadata removal and URL expiry.

## S10 — Rate limit auth, post, comment, vote, report and chat.
Enforced: Route and socket limiters.  
Test: `tests/integration/S10.test.ts` — Exhaust each quota and assert RATE_LIMITED.

## S11 — Keep secrets out of the repo and PII out of logs.
Enforced: Diff review and structured log redaction.  
Test: `tests/integration/S11.test.ts` — Review staged files and capture logs with synthetic identifiers.

## S12 — Append AuditLog rows for reports and moderator actions.
Enforced: Transactional append-only audit writer.  
Test: `tests/integration/S12.test.ts` — Check each row and deny edits or deletion.

## S13 — Require MODERATOR or ADMIN, a reason and an audit row for server-side de-anonymization.
Enforced: Moderation service before identity lookup is used.  
Test: `tests/integration/S13.test.ts` — Reject absent reason or role and verify audited success without public disclosure.

## S14 — Soft delete with a tombstone and reserve hard deletes for an admin job.
Enforced: Repository and job privileges.  
Test: `tests/integration/S14.test.ts` — Verify tombstone, deny direct purge and run privileged job.

## S15 — Render no UGC on unauthenticated landing.
Enforced: Public page data boundary.  
Test: `tests/e2e/S15.test.ts` — Seed a confession and inspect HTML and network responses.

## S16 — Require opt-in and mutual reveal for discovery, forbid attractiveness scoring and view counts, and always offer block and report.
Enforced: Discovery service, schema review and controls.  
Test: `tests/integration/S16.test.ts` — Verify one-sided interest hides identity, inspect DTOs and exercise both controls.
