# Change review

Open the [plan](plans/README.md), [spec register](specs/README.md) and [decisions](DECISIONS.md).
Check [security](rules/security-invariants.md) and [integrity](rules/data-integrity.md).
Review [API](guidelines/api-conventions.md), [frontend](guidelines/frontend-conventions.md)
and [testing](guidelines/testing.md) guidance for the slice.

Run pnpm test for guardrails and pnpm smoke for session readiness. Product commands are planned and lint and typecheck
are placeholders. Review the diff for secrets, scope, missing migrations and ADRs.
Record unrelated work in [debt](tech-debt.md).

Add one RULES entry and paired scripts/fixtures/invariants/{pass,fail}/ID/case/
trees. Run pnpm check:invariants:selftest then pnpm check:invariants.
These static checks cannot prove runtime authorization or anonymity. Attach
test evidence for each affected rule to the handoff.
