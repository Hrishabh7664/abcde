import { it } from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { issue } from "@guild/shared/src/session";
import {
  defaultDomain,
  currentAcademicYearStart,
} from "@guild/shared/src/auth";
import { inTransaction } from "../src/server/repositories/users";
import { seedBadges } from "../../../prisma/badges";
import * as api from "../src/server/profileRoutes";
import { hydrate } from "../src/server/repositories/feed";
import { audience } from "../src/server/services/feed";
import { byEmail } from "../src/server/repositories/users";
it("Profile ownership, precision, privacy, verified imports and idempotent badges", async (t) => {
  const url = process.env.TEST_DATABASE_URL;
  assert.ok(
    url &&
      url === process.env.DATABASE_URL &&
      new URL(url).searchParams.get("schema") === "guild_test",
  );
  const db = new PrismaClient({ log: [{ emit: "event", level: "query" }] });
  let queries = 0;
  db.$on("query", () => queries++);
  t.after(() => db.$disconnect());
  const rollback = Error("rollback");
  await assert.rejects(
    db.$transaction(
      (tx) =>
        inTransaction(tx, async () => {
          await seedBadges(tx);
          const college = await tx.college.upsert({
            where: { emailDomain: defaultDomain },
            create: { emailDomain: defaultDomain, name: "Synthetic" },
            update: {},
          });
          async function account(role: "STUDENT" | "ADMIN") {
            const year = currentAcademicYearStart(),
              email =
                "test." +
                randomUUID().replace(/[^a-z]/g, "") +
                "x_it_" +
                year +
                "@" +
                defaultDomain;
            const user = await tx.user.create({
              data: {
                email,
                collegeId: college.id,
                passwordHash: "disabled",
                roles: { create: [{ role }] },
                profile: {
                  create: {
                    fullName: "Test",
                    branch: "it",
                    admissionYear: year,
                    division: "A",
                  },
                },
              },
            });
            return {
              ...user,
              token: await issue(
                {
                  sub: user.id,
                  collegeId: college.id,
                  ver: user.ver,
                  roles: [role],
                },
                "access",
              ),
            };
          }
          const a = await account("STUDENT"),
            b = await account("STUDENT"),
            admin = await account("ADMIN");
          function call(
            fn: typeof api.edit,
            token: string,
            method: string,
            body?: unknown,
            path = "/api/profile",
            id = "",
          ) {
            return fn(
              new NextRequest("https://localhost" + path, {
                method,
                headers: { cookie: "gu_at=" + token },
                body: JSON.stringify(body),
              }),
              { params: Promise.resolve({ id }) },
            );
          }
          assert.equal(
            (
              await call(
                api.edit,
                b.token,
                "PUT",
                { bio: "Forged" },
                "/api/profile?userId=" + a.id,
              )
            ).status,
            403,
          );
          assert.equal(
            (
              await call(
                api.academic,
                a.token,
                "PUT",
                { sgpa: 8.235 },
                "/api/profile/academic",
              )
            ).status,
            400,
          );
          assert.equal(
            (
              await call(
                api.academic,
                a.token,
                "PUT",
                { sgpa: 11 },
                "/api/profile/academic",
              )
            ).status,
            400,
          );
          assert.equal(
            (
              await call(
                api.academic,
                a.token,
                "PUT",
                { sgpa: 8.23 },
                "/api/profile/academic",
              )
            ).status,
            200,
          );
          assert.equal(
            Number(
              (
                await tx.studentAcademicSelfReport.findUniqueOrThrow({
                  where: { userId: a.id },
                })
              ).sgpa,
            ),
            8.23,
          );
          const own = await (await call(api.get, a.token, "GET")).json();
          assert.equal(own.email, a.email);
          assert.deepEqual(own.roles, ["STUDENT"]);
          const other = async () =>
            await (
              await call(
                api.get,
                b.token,
                "GET",
                undefined,
                "/api/profile?userId=" + a.id,
              )
            ).json();
          assert.equal((await other()).academic, null);
          assert.ok(!("email" in (await other())));
          assert.ok(!("roles" in (await other())));
          assert.equal(
            (
              await call(
                api.privacy,
                a.token,
                "PUT",
                { showSgpaOnProfile: true },
                "/api/profile/privacy",
              )
            ).status,
            200,
          );
          assert.equal((await other()).academic.sgpa, 8.23);
          const batch = [
            { email: a.email, semester: 1, gpaOrPercent: 9.5 },
            { email: b.email, semester: 2, gpaOrPercent: 10 },
            { email: "invalid", semester: 1, gpaOrPercent: 7 },
          ];
          assert.equal(
            (
              await call(
                api.imports,
                a.token,
                "POST",
                batch,
                "/api/admin/academic/import",
              )
            ).status,
            403,
          );
          const imported = await call(
            api.imports,
            admin.token,
            "POST",
            batch,
            "/api/admin/academic/import",
          );
          assert.equal(imported.status, 200);
          const result = await imported.json();
          assert.equal(result.imported, 2);
          assert.equal(result.skipped, 1);
          assert.equal(result.errors.length, 1);
          assert.equal(
            (
              await call(
                api.imports,
                admin.token,
                "POST",
                [{ email: a.email, semester: 3, gpaOrPercent: 11 }],
                "/api/admin/academic/import",
              )
            ).status,
            400,
          );
          assert.equal((await other()).academic.verified, true);
          assert.equal((await other()).academic.sgpa, 9.5);
          for (let i = 0; i < 2; i++)
            assert.equal(
              (
                await call(
                  api.award,
                  admin.token,
                  "POST",
                  { badgeKey: "campus_elite" },
                  "/api/admin/users/" + a.id + "/badges",
                  a.id,
                )
              ).status,
              200,
            );
          assert.equal(
            await tx.userBadge.count({ where: { userId: a.id } }),
            1,
          );
          assert.equal((await other()).flairs[0].name, "Campus Elite");
          await tx.studentProfile.update({
            where: { userId: b.id },
            data: { division: "B" },
          });
          const ctx = (await audience((await byEmail(a.email))!)).viewer;
          const posts = await Promise.all(
            ["COLLEGE", "DIVISION", "COLLEGE", "COLLEGE"].map((visibility, i) =>
              tx.post.create({
                data: {
                  collegeId: college.id,
                  authorId: a.id,
                  type: "TEXT",
                  visibility: visibility as "COLLEGE" | "DIVISION",
                  branch: "it",
                  academicYear: 1,
                  division: "A",
                  body: "Scoped " + i,
                },
              }),
            ),
          );
          const privateId = posts[1].id;
          assert.ok(
            !(await other()).activity.some(
              (r: { id: string }) => r.id === privateId,
            ),
          );
          const before = queries;
          const one = await hydrate(ctx, [posts[0].id]);
          const singleQueries = queries - before;
          assert.ok(singleQueries > 0);
          const start = queries;
          const many = await hydrate(
            ctx,
            posts.map((p) => p.id),
          );
          assert.equal(queries - start, singleQueries);
          assert.equal(one[0].author.badges[0].badge.key, "campus_elite");
          assert.equal(many.length, 4);
          throw rollback;
        }),
      { timeout: 20000 },
    ),
    (e) => e === rollback,
  );
});
