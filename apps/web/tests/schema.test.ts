import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BRANCH_CODES } from "@campus/shared/src/branches";
it("matches the database allowlist to shared codes", () => {
  const sql = readFileSync(
    "prisma/migrations/202612190002_branch_codes/migration.sql",
    "utf8",
  );
  assert.deepEqual(
    [...sql.matchAll(/'([a-z]+)'/g)].map((m) => m[1]),
    [...BRANCH_CODES],
  );
});
it("stores admission and optional verification without persisting inferred year", () => {
  const sql = readFileSync(
    "prisma/migrations/202612190001_auth/migration.sql",
    "utf8",
  );
  assert.match(sql, /"admissionYear" INTEGER NOT NULL/);
  assert.match(sql, /"emailVerifiedAt" TIMESTAMP\(3\),/);
  assert.doesNotMatch(sql, /"(year|academicYear)"/);
});
