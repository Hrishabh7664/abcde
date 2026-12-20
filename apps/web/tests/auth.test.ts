import { it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  currentAcademicYearStart,
  defaultDomain,
} from "@guild/shared/src/auth";
import { randomBytes } from "node:crypto";
const secret = () => randomBytes(36).toString("hex");
Object.assign(process.env, {
  TRUST_PROXY: "true",

  ALLOWED_EMAIL_DOMAIN: defaultDomain,
  JWT_ACCESS_SECRET: secret(),
  JWT_REFRESH_SECRET: secret(),
  INTERNAL_SERVICE_TOKEN: secret(),
  WEB_URL: "https://localhost",
});
it("S1 S2 S3 S11 auth routes in a rolled back PostgreSQL transaction", async (t) => {
  const { PrismaClient } = await import("@prisma/client");
  const url = process.env.TEST_DATABASE_URL;
  if (
    !url ||
    new URL(url).searchParams.get("schema") !== "guild_test" ||
    process.env.DATABASE_URL !== url
  )
    throw Error("Test schema required");
  const client = new PrismaClient({ datasourceUrl: url });
  t.after(() => client.$disconnect());
  const rollback = new Error("ROLLBACK");
  const { inTransaction } = await import("../src/server/repositories/users");
  const before = await client.user.count();
  try {
    await client.$transaction(
      async (tx) =>
        inTransaction(tx, async () => {
          await tx.college.upsert({
            where: { emailDomain: defaultDomain },
            create: { name: "Synthetic", emailDomain: defaultDomain },
            update: {},
          });
          const api = await import("../src/server/routes");
          const users = await import("../src/server/repositories/users");
          const logs = ["log", "warn", "error", "info", "debug"].map((k) =>
            t.mock.method(console, k as "log", () => {}),
          );
          const admissionYear = currentAcademicYearStart(),
            email = "test.person_it_" + admissionYear + "@" + defaultDomain;
          const creds = { email, password: secret() };
          const body = {
            ...creds,
            branch: "it",
            admissionYear,
            division: "A",
            fullName: "Test Person",
          };
          let n = 0;
          const call = (
            fn: typeof api.login,
            data?: unknown,
            cookie = "",
            id = "",
            token = "",
          ) =>
            fn(
              new NextRequest("https://localhost/api", {
                method: fn === api.me ? "GET" : "POST",
                body: JSON.stringify(data),
                headers: {
                  cookie,
                  "x-real-ip": "test" + Math.floor(n++ / 8),
                  authorization: "Bearer " + token,
                },
              }),
              { params: Promise.resolve({ id }) },
            );
          for (const key of ["branch", "admissionYear"]) {
            const response = await call(api.signup, {
              ...body,
              [key]: key === "branch" ? "ce" : admissionYear - 1,
            });
            assert.equal(response.status, 400);
            assert.ok((await response.json()).error.fieldErrors[key]);
          }
          for (const address of [
            email.toUpperCase(),
            email + "x",
            email.replace("_it_", "_unknown_"),
            email
              .replace("_it_", "_mca_")
              .replace(String(admissionYear), String(admissionYear - 2)),
          ]) {
            for (const fn of [api.signup, api.login]) {
              const res = await call(fn, {
                ...(fn === api.signup ? body : creds),
                email: address,
              });
              assert.equal(res.status, 400);
              assert.equal(res.cookies.getAll().length, 0);
            }
          }
          assert.equal((await call(api.signup, body)).status, 201);
          assert.equal((await call(api.signup, body)).status, 201);
          assert.equal(
            (
              await call(api.signup, {
                ...body,
                email: email.replace("_it_", "_mca_"),
                branch: "mca",
              })
            ).status,
            201,
          );
          const bad = await call(api.login, { ...creds, password: "bad" });
          assert.equal(bad.status, 401);
          assert.deepEqual(
            await bad.json(),
            await (
              await call(api.login, { ...creds, email: "x" + email })
            ).json(),
          );
          const login = await call(api.login, creds);
          assert.equal(login.status, 200);
          function jar(res: typeof login) {
            return res.cookies
              .getAll()
              .map((c) => c.name + "=" + c.value)
              .join("; ");
          }
          const cookie = jar(login);
          assert.deepEqual(
            login.cookies
              .getAll()
              .map((c) => c.name)
              .sort(),
            ["gu_at", "gu_rt"],
          );
          for (const c of login.cookies.getAll()) {
            assert.ok(c.httpOnly && c.secure && c.sameSite === "lax");
            assert.equal(c.maxAge, c.name === "gu_at" ? 900 : 2592000);
          }
          const me = await (await call(api.me, undefined, cookie)).json();
          assert.deepEqual(me.roles, ["STUDENT"]);
          assert.equal(me.passwordHash, undefined);
          assert.equal(
            (await call(api.verification, {}, cookie, me.id)).status,
            403,
          );
          const user = await users.byEmail(email);
          assert.equal(user?.emailVerifiedAt, null);
          await tx.userRole.create({ data: { role: "ADMIN", userId: me.id } });
          assert.equal(
            (await call(api.verification, {}, cookie, me.id)).status,
            200,
          );
          assert.ok((await users.byEmail(email))?.emailVerifiedAt);
          assert.equal((await call(api.ping)).status, 403);
          assert.equal(
            (
              await call(
                api.ping,
                {},
                "",
                "",
                process.env.INTERNAL_SERVICE_TOKEN,
              )
            ).status,
            200,
          );
          const attempts = await Promise.all([
            call(api.refresh, {}, cookie),
            call(api.refresh, {}, cookie),
          ]);
          assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 401]);
          const rotated = jar(attempts.find((r) => r.ok)!);
          assert.equal((await call(api.me, undefined, cookie)).status, 401);
          assert.equal((await call(api.logout, {}, rotated)).status, 200);
          assert.equal((await call(api.me, undefined, rotated)).status, 401);
          for (const log of logs)
            for (const entry of log.mock.calls) {
              const line = JSON.stringify(entry.arguments);
              assert.ok(
                !line.includes(email) &&
                  !line.includes(creds.password) &&
                  !/email/i.test(line),
              );
            }
          throw rollback;
        }),
      { timeout: 20000 },
    );
    assert.fail("Expected rollback");
  } catch (error) {
    if (error !== rollback) throw error;
  }
  assert.equal(await client.user.count(), before);
});
it("S10 enforces minute buckets for auth and user activity", async (t) => {
  const { limit } = await import("../src/server/services/limits");
  const clock = t.mock.method(Date, "now", () => 60000);
  for (const max of [10, 60]) {
    const identity = "quota-" + max;
    for (let i = 0; i < max; i++) await limit(identity, max);
    await assert.rejects(limit(identity, max), {
      code: "RATE_LIMITED",
      status: 429,
    });
  }
  clock.mock.mockImplementation(() => 120000);
  await limit("quota-10", 10);
});
