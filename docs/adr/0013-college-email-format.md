# ADR-0013: College email format as a structural validation gate

Status: Accepted
Supersedes: none
Amends: ADR-0003 (S1 is now format-based, not domain-only)

## Context
TSDCEM issues student emails in the format
`firstname.lastname_branch_admissionyear@tsdcem.ac.in`, all lowercase ASCII.
A plain domain allowlist admits addresses that do not belong to a real student
and does not encode branch or admission year — both of which the platform
needs for visibility scoping, auto-joined academic communities, and academic
leaderboard eligibility.

## Decision
1. Signup, login, and every endpoint that accepts a college email validate
   against the regex
     ^[a-z]+\.[a-z]+_[a-z]+_(20\d{2})@<domain>$
   All characters are lowercase. No hyphens, spaces, apostrophes, or digits
   outside the admission year.
2. The domain comes from `ALLOWED_EMAIL_DOMAIN` (default `tsdcem.ac.in`).
   The structural part of the regex is hard-coded.
3. The branch segment must be in the canonical whitelist (see below).
   The admission year must be an integer in
   [ADMISSION_YEAR_MIN = 2019, currentAcademicYearStart()].
4. `currentAcademicYearStart()` rolls over in July (UTC month ≥ 7).
   `academicYearFromAdmission(y)` returns 1–4 or null.
   A null result is a validation failure.
5. Signup parses the email into `{ firstName, lastName, branch, admissionYear }`
   and cross-checks branch and admissionYear against the values the user
   submits in `StudentProfile`. A mismatch returns `400 VALIDATION` with
   `fieldErrors`. Users cannot type a mismatch because the signup form
   renders branch and admissionYear as selects.
6. `StudentProfile` stores `branch` (canonical code) and `admissionYear`
   (int). "Academic year" (First/Second/Third/Fourth) is derived from
   `admissionYear` + today. It is never stored raw except as a snapshot on
   entities that need it for visibility scoping.
7. Format validation is a **gate**, not identity proof. `User.emailVerifiedAt`
   exists in schema, starts `null`, and is set by an ADMIN endpoint
   `POST /api/admin/users/:id/verify-email` after manual cross-check against
   enrollment records. OTP verification, when implemented post-MVP, will
   also set this field. The platform is fully usable while `emailVerifiedAt`
   is null; admins can suspend fakes retroactively.
8. Email is PII with structure — logging it leaks branch and batch. S11
   prohibits logging `email`; log `user.id` or a hash instead.

## Consequences
- Stronger gate than domain-only; branch and admission year available at
  write time for auto-join, scoping, and leaderboard eligibility.
- Signup fields become constrained selects; users cannot typo into a mismatch.
- If the college changes its email convention (middle initials, hyphenated
  names, different branch codes), a new ADR supersedes this one.
- Alumni (admission year older than 4 years) are rejected by
  `academicYearFromAdmission`. Enabling alumni access later requires a new
  ADR with a separate pathway — the current release is current-students only.
- Pre-OTP accounts have `emailVerifiedAt = null`. When OTP is enabled, they
  must be grandfathered or re-verified via a documented migration.

## Canonical branch codes
| Code | Display name |
|---|---|
| `it` | Information Technology |
| `comp` | Computer Engineering |
| `extc` | Electronics and Telecommunication |

Adding a branch code requires a superseding ADR. Do not extend inline.

## Scope
["packages/shared/src/auth.ts", "apps/web/src/app/api/auth/**",
 "apps/web/src/app/api/admin/**", "apps/web/src/features/auth/**",
 "prisma/schema.prisma"]

## Fixture matrix (authoritative for packages/shared/src/auth.test.ts)

Let `Y = currentAcademicYearStart()` at test time.

PASS (format + semantic valid as of any date):
  `a.b_it_${Y}@tsdcem.ac.in`             — 1st year
  `a.b_comp_${Y - 1}@tsdcem.ac.in`       — 2nd year
  `a.b_extc_${Y - 2}@tsdcem.ac.in`       — 3rd year
  `a.b_it_${Y - 3}@tsdcem.ac.in`         — 4th year

FAIL — format:
  `A.b_it_${Y}@tsdcem.ac.in`             — uppercase first name
  `a.B_it_${Y}@tsdcem.ac.in`             — uppercase last name
  `a-b.c_it_${Y}@tsdcem.ac.in`           — hyphen in name
  `a.b.it_${Y}@tsdcem.ac.in`             — extra dot (three segments)
  `a.b_it-${Y}@tsdcem.ac.in`             — hyphen before year
  `a.b_it_${String(Y).slice(2)}@tsdcem.ac.in` — 2-digit year
  `ab_it_${Y}@tsdcem.ac.in`              — missing last name
  `.b_it_${Y}@tsdcem.ac.in`              — empty first name
  `a.b_${Y}@tsdcem.ac.in`                — missing branch segment

FAIL — semantic:
  `a.b_mech_${Y}@tsdcem.ac.in`           — branch not in whitelist
  `a.b_it_2018@tsdcem.ac.in`             — below ADMISSION_YEAR_MIN
  `a.b_it_${Y + 1}@tsdcem.ac.in`         — future year
  `a.b_it_${Y - 4}@tsdcem.ac.in`         — academic year 5 (graduated)
  `a.b_it_${Y}@tsdcem.edu.in`            — wrong domain
  `a.b_it_${Y}@gmail.com`                — wrong domain
  `a.b_it_${Y}@sub.tsdcem.ac.in`         — subdomain rejected

FAIL — signup cross-check:
  email=`a.b_it_${Y}@tsdcem.ac.in`, submitted branch=`comp`     → 400 VALIDATION, fieldErrors.branch
  email=`a.b_it_${Y}@tsdcem.ac.in`, submitted admissionYear=Y-1 → 400 VALIDATION, fieldErrors.admissionYear

PASS — signup cross-check:
  email=`a.b_it_${Y}@tsdcem.ac.in`, submitted branch=`it`, admissionYear=Y → 201

Calendar boundary:
  August of year N: currentAcademicYearStart() == N
  March  of year N: currentAcademicYearStart() == N - 1