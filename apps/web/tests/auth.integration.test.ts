import { it } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { PrismaClient, type Prisma } from "@prisma/client";
import {
  currentAcademicYearStart,
  defaultDomain,
} from "@guild/shared/src/auth";
import { inTransaction } from "../src/server/repositories/users";
import { POST as signup } from "../src/app/api/auth/signup/route";
import { POST as login } from "../src/app/api/auth/login/route";
import { GET as me } from "../src/app/api/me/route";

const domain = process.env.ALLOWED_EMAIL_DOMAIN ?? defaultDomain;
const profile = {
  fullName: "Synthetic Student",
  branch: "mca",
  division: "B",
  admissionYear: currentAcademicYearStart(),
};
const context = { params: Promise.resolve({ id: "" }) };

function postgresTest(
  name: string,
  check: (
    tx: Prisma.TransactionClient,
    email: string,
    password: string,
  ) => Promise<void>,
) {
  it(name, async (t) => {
    const url = process.env.TEST_DATABASE_URL;
    if (
      !url ||
      process.env.DATABASE_URL !== url ||
      new URL(url).searchParams.get("schema") !== "guild_test"
    )
      throw Error("A dedicated guild_test connection is required");
    const client = new PrismaClient({ datasourceUrl: url });
    t.after(() => client.$disconnect());
    const suffix = Array.from(randomBytes(12), (n) =>
      String.fromCharCode(97 + (n % 26)),
    ).join("");
    const email =
      "synthetic." + suffix + "_mca_" + profile.admissionYear + "@" + domain;
    const password = randomBytes(24).toString("hex");
    const rollback = new Error("Expected integration rollback");
    await assert.rejects(
      client.$transaction(
        async (tx) => {
          await tx.college.upsert({
            where: { emailDomain: domain },
            create: { name: "Synthetic", emailDomain: domain },
            update: {},
          });
          await inTransaction(tx, () => check(tx, email, password));
          throw rollback;
        },
        { timeout: 20000 },
      ),
      (error) => error === rollback,
    );
    assert.equal(
      await client.user.count({
        where: { email, college: { emailDomain: domain } },
      }),
      0,
    );
  });
}

async function register(email: string, password: string) {
  const res = await signup(
    new NextRequest("https://localhost/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({ ...profile, email, password }),
    }),
    context,
  );
  assert.equal(res.status, 201);
}
async function signIn(email: string, password: string) {
  const res = await login(
    new NextRequest("https://localhost/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
    context,
  );
  assert.equal(res.status, 200);
  const token = res.cookies.get("gu_at")?.value;
  assert.ok(token);
  return token;
}
async function find(tx: Prisma.TransactionClient, email: string) {
  return tx.user.findFirstOrThrow({
    where: { email, college: { emailDomain: domain } },
    include: { profile: true, roles: true },
  });
}

postgresTest(
  "signup persists the student, scoped profile and default role",
  async (tx, email, password) => {
    await register(email, password);
    const row = await find(tx, email);
    assert.equal(row.emailVerifiedAt, null);
    assert.match(row.passwordHash, /^\$argon2id\$/);
    assert.deepEqual(
      row.roles.map((r) => r.role),
      ["STUDENT"],
    );
    assert.deepEqual(row.profile, {
      showSgpaOnProfile: false,
      secretName: null,
      secretNameCollegeId: null,
      ...profile,
      userId: row.id,
      bio: null,
      avatarUrl: null,
    });
  },
);
postgresTest(
  "login authenticates the persisted password and rejects a changed one",
  async (tx, email, password) => {
    await register(email, password);
    await signIn(email, password);
    const row = await find(tx, email);
    await tx.user.update({
      where: { id: row.id, collegeId: row.collegeId },
      data: { ver: { increment: 1 } },
    });
    const token = await signIn(email, password);
    const response = await me(
      new NextRequest("https://localhost/api/me", {
        headers: { cookie: "gu_at=" + token },
      }),
      context,
    );
    assert.equal(response.status, 200);
    const bad = await login(
      new NextRequest("https://localhost/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password: password + "!" }),
      }),
      context,
    );
    assert.equal(bad.status, 401);
    assert.equal(bad.cookies.getAll().length, 0);
  },
);
postgresTest(
  "GET /api/me returns only the public account DTO from Postgres",
  async (tx, email, password) => {
    await register(email, password);
    const token = await signIn(email, password);
    const row = await find(tx, email);
    const res = await me(
      new NextRequest("https://localhost/api/me", {
        headers: { cookie: "gu_at=" + token },
      }),
      context,
    );
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), {
      id: row.id,
      email: row.email,
      roles: ["STUDENT"],
      profile: { ...profile, bio: null, avatarUrl: null },
      badges: [],
    });
  },
);
