import { it } from "node:test";
import assert from "node:assert/strict";
import {
  BRANCH_CODES,
  BRANCHES,
  emailSchemas,
  academicYearFromAdmission as year,
  currentAcademicYearStart as start,
  defaultDomain,
} from "./auth";
const Y = start(),
  {
    collegeEmailSchema: email,
    parsedCollegeEmail: parse,
    signupSchema: signup,
  } = emailSchemas(defaultDomain);
const addr = (name: string, domain = defaultDomain) => name + "@" + domain;
const valid = [
  ["it", 0],
  ["ce", 1],
  ["ecs", 2],
  ["aids", 3],
  ["mca", 0],
  ["mca", 1],
] as const;
for (const [branch, n] of valid)
  it("accept " + branch + n, () => {
    assert.deepEqual(parse.parse(addr("a.b_" + branch + "_" + (Y - n))), {
      firstName: "a",
      lastName: "b",
      branch,
      admissionYear: Y - n,
    });
  });
const invalid = [
  "A.b_it_",
  "a.B_it_",
  "a-b.c_it_",
  "a.b.it_",
  "a.b_it-",
  "ab_it_",
  ".b_it_",
  "a.b_",
  "a.b_mech_",
  "a.b_x_",
  "a.b_unknown_",
].map((s) => addr(s + Y));
invalid.push(
  ...[String(Y).slice(2), 2018, Y + 1].map((n) => addr("a.b_it_" + n)),
  ...["tsdcem.edu.in", "gmail.com", "sub." + defaultDomain].map((d) =>
    addr("a.b_it_" + Y, d),
  ),
);
const expectedDurations = { it: 4, ce: 4, ecs: 4, aids: 4, mca: 2 } as const;
it("accepts exactly the five ADR-0016 branch codes", () => {
  const expected = Object.keys(expectedDurations).sort();
  assert.deepEqual([...BRANCH_CODES].sort(), expected);
  assert.deepEqual(Object.keys(BRANCHES).sort(), expected);
});
for (const [branch, d] of Object.entries(expectedDurations)) {
  invalid.push(addr("a.b_" + branch + "_" + (Y - d)));
  it("duration " + branch, () =>
    assert.deepEqual(
      [year(Y, branch), year(Y - d + 1, branch), year(Y - d, branch)],
      [1, d, null],
    ),
  );
}
invalid.forEach((v, i) =>
  it("reject fixture " + i, () =>
    assert.deepEqual(email.safeParse(v).success, false),
  ),
);
const base = {
  email: addr("a.b_it_" + Y),
  branch: "it",
  admissionYear: Y,
  password: "fixture-only",
  fullName: "Test Student",
  division: "A",
};
for (const branch of ["it", "mca"])
  it("signup " + branch, () =>
    assert.deepEqual(
      signup.safeParse({
        ...base,
        branch,
        email: addr("a.b_" + branch + "_" + Y),
      }).success,
      true,
    ),
  );
for (const [key, value] of Object.entries({
  branch: "ce",
  admissionYear: Y - 1,
}))
  it("reject " + key, () => {
    const r = signup.safeParse({ ...base, [key]: value });
    assert.deepEqual(r.error?.issues[0].path, [key]);
  });
it("UTC July rollover", () => {
  assert.deepEqual(
    [2, 5, 6, 7].map((m) => start(new Date(Date.UTC(2026, m, 1)))),
    [2025, 2025, 2026, 2026],
  );
  assert.equal(year(Y, "unknown"), null);
});
