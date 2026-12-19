# 001 — Auth and shell

## Status
APPROVED

## Owner
CampusHub maintainers

## ADRs
0002, 0003, 0005, 0007, [0016](../adr/0016-branch-codes-and-program-durations.md), 0017

## What and why
Gate student access by college email format and credentials. Show a logo, tagline, email input and Continue button on the public landing.

## Out of scope
Live OTP delivery, password reset UI and section content.

## Interface contract
POST /api/auth/signup and POST /api/auth/login use email and password.
Signup also accepts fullName, branch, admissionYear and division. Use signupSchema
to cross-check the selected branch and admission year against the email.
Reject uppercase input before normalization. Apply collegeEmailSchema before
password checks. Return 400 VALIDATION for malformed addresses without revealing
account existence. Never log the email.
Default new users to STUDENT with emailVerifiedAt null. Allow access while null.
Only ADMIN may set the timestamp via POST /api/admin/users/:id/verify-email
after checking enrollment records.
AUTH_OTP_ENABLED=false by default. The OTP pop-up is presentational only.
POST /api/auth/refresh rotates the refresh cookie. POST /api/auth/logout revokes
the session and clears cookies. GET /api/me returns a serialized current user.
Use 15m access JWT and 30d rotating refresh in httpOnly Secure SameSite=Lax
cookies. Follow [API conventions](../guidelines/api-conventions.md).

## Acceptance criteria
- Given a guest, when / leads to /login, then show landing controls and no UGC.
- Given a disallowed domain, when signing up or logging in, then deny access without cookies.
- Given OTP disabled, when Continue opens the mock pop-up, then it sends no code and grants no access.
- Given a format-valid eligible signup, when the account is created, then its role is STUDENT.
- Given valid credentials and a null emailVerifiedAt, when login succeeds, then issue both protected cookies and allow GET /api/me.
- Given a refresh cookie, when rotated, then reject replay of the old value.
- Given a signed-in student, when navigating, then AppShell updates data-section and shows bottom tabs only below 768px.
- Given any signed-in width, when top-right sign-out is clicked, then clear cookies and deny subsequent GET /api/me.
- Given failed auth, when logging the event, then omit credentials and personal identifiers.
- Given a branch or admissionYear that differs from the parsed email, when signing up, then return 400 VALIDATION with fieldErrors for each mismatched field.
- Given a branch outside BRANCH_CODES in the email or submitted profile, when signing up, then return 400 VALIDATION.
- Given an email whose admissionYear implies year 5 for UG or year 3 for MCA (graduated), when signing up, then return 400 VALIDATION.
- Given a successful or failed signup, login or refresh, when capturing every log line, then no line contains an email address or email field (S11).
- Given an unverified account, when an ADMIN records verification, then set emailVerifiedAt. Deny other roles.
- Given the landing form, when signing up, then show the format hint and constrained branch and admission year selects.
- Given the workspace, when starting the services, then verify authenticated presence and service-token-only internal ping per the [build plan](000-build-all.md).

## Invariants touched
S1, S2, S3, S4, S10, S11, S15

## Test plan
Run the ADR-0016 fixture matrix and March/August checks in packages/shared/src/auth.test.ts.
Use Node route tests for cookies, roles, revocation and logs. Use Playwright for landing, domain rejection, login, navigation at 767px and 768px and logout.

## Affected areas
- Approved guardrails workflow installation, Prisma generation and native-type checker regression fixtures
- Workspace lockfile, ignore rules, lint and test configuration, dependency ADRs
- apps/web landing, auth routes, services and repositories
- AppShell and section tokens
- packages/shared schemas and user DTO
- User and session persistence
- `pnpm-workspace.yaml`, root `package.json`, `tsconfig.base.json`
- `apps/web/**`, `apps/realtime/**`, `packages/shared/**`, `packages/game-engine/**`
- `.env.example` and native PostgreSQL workflow per ADR-0015
- `prisma/schema.prisma`, migrations, seed and `docs/data-model.md`
