# ADR-0016: Branch codes and program durations

Status: Accepted
Supersedes: ADR-0013
Amends: ADR-0003 (S1), ADR-0001 (this ADR is the first superseding ADR in the repo)

## Context
ADR-0013 specified three branch codes (`it`, `comp`, `extc`) and modelled every
program as 4 years. The confirmed TSDCEM deployment uses five codes
(`it`, `ce`, `ecs`, `aids`, `mca`) and includes a 2-year postgraduate program
(MCA). ADR-0013's year-derivation logic assumed a uniform 4-year duration and
would incorrectly accept MCA applicants in their 3rd year, or reject B.Tech
applicants in their 4th year depending on which formula was applied.

ADR-0013 is Accepted. Per ADR-0001, accepted ADRs are immutable — reversing a
decision requires a new ADR that supersedes it. This is that ADR.

## Decision

1. Canonical branch codes and program durations:

   | Code | Duration (years) | Level |
   |---|---|---|
   | `it` | 4 | UG |
   | `ce` | 4 | UG |
   | `ecs` | 4 | UG |
   | `aids` | 4 | UG |
   | `mca` | 2 | PG |

   The UI uses branch codes only.

2. `academicYearFromAdmission(admissionYear, branch)` returns an integer in
   `1..duration(branch)` or `null`. `currentAcademicYearStart()` still rolls
   over in July (UTC month >= 7). Formula:

     year = currentAcademicYearStart() - admissionYear + 1
     if 1 <= year <= duration(branch): return year, else return null

   `duration(branch)` is read from the table in rule 1. Unknown branches
   return null immediately.

3. Signup validates all of:
   - `admissionYear >= ADMISSION_YEAR_MIN` (2019)
   - `branch` is in the canonical whitelist
   - `academicYearFromAdmission(admissionYear, branch) !== null`
   - parsed branch and admissionYear from the email match the submitted
     `StudentProfile` values (unchanged from ADR-0013)

4. Every other ADR-0013 rule stands: the structural regex shape
   `^[a-z]+\.[a-z]+_[a-z]+_(20\d{2})@<domain>$`, the domain from
   `ALLOWED_EMAIL_DOMAIN`, lowercase-at-boundary, signup cross-check,
   `User.emailVerifiedAt` gate, and email-as-PII redaction in logs.

5. The fixture matrix in ADR-0013 §Fixture matrix is superseded by the matrix
   below. ADR-0013 remains in the repository for history; do not edit it.

## Consequences
- B.Tech branches are rejected at academic year 5 (admitted Y-4); MCA at year
  3 (admitted Y-2). This is deliberate for a current-students-only platform.
- If TSDCEM later admits alumni, a new ADR adds a separate pathway. The
  current regex-based gate does not support alumni.
- If the college renames a display name without changing its code, that is a
  UI label change, not an ADR. If the college changes a code or a duration,
  another ADR supersedes this one.
- Adding a new branch code (e.g. `mech`, `eee`) requires a new ADR and a
  migration to update `packages/shared`. There is no runtime branch-creation
  path; the whitelist is code, not data. This is intentional — a single
  college's branch list changes rarely and a DB-backed branch table would be
  premature at current scale.
- Pre-existing User rows (none yet at the time of this ADR) do not need
  migration because `branch` and `admissionYear` are stored as their canonical
  values from signup, and the code whitelist check happens at signup only.
  Any historical `comp` or `extc` values from draft data must be migrated to
  `ce`/`ecs` before the first real deploy.

## Scope
["packages/shared/src/auth.ts", "packages/shared/src/branches.ts",
 "apps/web/src/app/api/auth/**", "apps/web/src/features/auth/**",
 "prisma/schema.prisma"]

## Fixture matrix (supersedes ADR-0013 §Fixture matrix)

Let `Y = currentAcademicYearStart()` at test time.

PASS — 4-year branches, all four years:
  `a.b_it_${Y}@tsdcem.ac.in`              — IT, year 1
  `a.b_ce_${Y - 1}@tsdcem.ac.in`          — CE, year 2
  `a.b_ecs_${Y - 2}@tsdcem.ac.in`         — ECS, year 3
  `a.b_aids_${Y - 3}@tsdcem.ac.in`        — AIDS, year 4

PASS — 2-year MCA branch, both years:
  `a.b_mca_${Y}@tsdcem.ac.in`             — MCA, year 1
  `a.b_mca_${Y - 1}@tsdcem.ac.in`         — MCA, year 2

FAIL — format (unchanged from ADR-0013):
  `A.b_it_${Y}@tsdcem.ac.in`              — uppercase first name
  `a.B_it_${Y}@tsdcem.ac.in`              — uppercase last name
  `a-b.c_it_${Y}@tsdcem.ac.in`            — hyphen in name
  `a.b.it_${Y}@tsdcem.ac.in`              — extra dot
  `a.b_it-${Y}@tsdcem.ac.in`              — hyphen before year
  `a.b_it_${String(Y).slice(2)}@tsdcem.ac.in` — 2-digit year
  `ab_it_${Y}@tsdcem.ac.in`               — missing last name
  `.b_it_${Y}@tsdcem.ac.in`               — empty first name
  `a.b_${Y}@tsdcem.ac.in`                 — missing branch segment

FAIL — semantic, unknown branch:
  `a.b_mech_${Y}@tsdcem.ac.in`            — not in whitelist
  `a.b_comp_${Y}@tsdcem.ac.in`            — old ADR-0013 code, no longer valid
  `a.b_extc_${Y}@tsdcem.ac.in`            — old ADR-0013 code, no longer valid

FAIL — semantic, duration exceeded:
  `a.b_it_${Y - 4}@tsdcem.ac.in`          — IT year 5 (graduated)
  `a.b_ce_${Y - 4}@tsdcem.ac.in`          — CE year 5 (graduated)
  `a.b_ecs_${Y - 4}@tsdcem.ac.in`         — ECS year 5 (graduated)
  `a.b_aids_${Y - 4}@tsdcem.ac.in`        — AIDS year 5 (graduated)
  `a.b_mca_${Y - 2}@tsdcem.ac.in`         — MCA year 3 (graduated)

FAIL — semantic, year bounds:
  `a.b_it_2018@tsdcem.ac.in`              — below ADMISSION_YEAR_MIN
  `a.b_it_${Y + 1}@tsdcem.ac.in`          — future admission year

FAIL — semantic, domain:
  `a.b_it_${Y}@tsdcem.edu.in`             — wrong domain
  `a.b_it_${Y}@gmail.com`                 — wrong domain
  `a.b_it_${Y}@sub.tsdcem.ac.in`          — subdomain rejected

FAIL — signup cross-check (unchanged from ADR-0013):
  email=`a.b_it_${Y}@tsdcem.ac.in`, submitted branch=`ce`      → 400, fieldErrors.branch
  email=`a.b_it_${Y}@tsdcem.ac.in`, submitted admissionYear=Y-1 → 400, fieldErrors.admissionYear

PASS — signup cross-check:
  email=`a.b_it_${Y}@tsdcem.ac.in`, submitted branch=`it`, admissionYear=Y  → 201
  email=`a.b_mca_${Y}@tsdcem.ac.in`, submitted branch=`mca`, admissionYear=Y → 201

Calendar boundary:
  August of year N: currentAcademicYearStart() == N
  March  of year N: currentAcademicYearStart() == N - 1

Duration-boundary test (essential — this is what ADR-0013 got wrong):
  For each branch b with duration d, at any date:
    academicYearFromAdmission(Y, b)           === 1
    academicYearFromAdmission(Y - (d - 1), b) === d
    academicYearFromAdmission(Y - d, b)       === null
  This must pass for all five branches. A test that only checks `it` at
  year 4 will not catch the MCA regression.
