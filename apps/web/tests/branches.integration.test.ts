import { it } from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import {
  BRANCH_CODES,
  BRANCHES,
  currentAcademicYearStart,
  academicYearFromAdmission,
  defaultDomain,
} from "@guild/shared/src/auth";
import { inTransaction } from "../src/server/repositories/users";
import { POST as signup } from "../src/app/api/auth/signup/route";
it("Signup accepts all five branches at their program boundary", async (t) => {
  const url = process.env.TEST_DATABASE_URL;
  assert.ok(
    url &&
      url === process.env.DATABASE_URL &&
      new URL(url).searchParams.get("schema") === "guild_test",
  );
  const db = new PrismaClient();
  t.after(() => db.$disconnect());
  const rollback = Error("rollback");
  await assert.rejects(
    db.$transaction(
      (tx) =>
        inTransaction(tx, async () => {
          await tx.college.upsert({
            where: { emailDomain: defaultDomain },
            create: { emailDomain: defaultDomain, name: "Synthetic" },
            update: {},
          });
          for (const branch of BRANCH_CODES) {
            const admissionYear =
              currentAcademicYearStart() - BRANCHES[branch].duration + 1;
            const email =
              "branch." +
              randomUUID().replace(/[^a-z]/g, "") +
              "x_" +
              branch +
              "_" +
              admissionYear +
              "@" +
              defaultDomain;
            const result = await signup(
              new NextRequest("https://localhost/api/auth/signup", {
                method: "POST",
                body: JSON.stringify({
                  email,
                  password: "Synthetic-Branch-123",
                  branch,
                  admissionYear,
                  division: "A",
                  fullName: "Branch Fixture",
                }),
              }),
              { params: Promise.resolve({}) },
            );
            assert.equal(result.status, 201);
            const user = await tx.user.findFirstOrThrow({
              where: { email },
              include: { profile: true },
            });
            assert.equal(user.profile?.branch, branch);
            assert.equal(
              academicYearFromAdmission(user.profile!.admissionYear, branch),
              BRANCHES[branch].duration,
            );
          }
          throw rollback;
        }),
      { timeout: 20000 },
    ),
    (e) => e === rollback,
  );
});
