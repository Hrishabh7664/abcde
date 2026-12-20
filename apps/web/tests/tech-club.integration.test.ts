import { it } from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import {
  defaultDomain,
  currentAcademicYearStart,
} from "@guild/shared/src/auth";
import { issue } from "@guild/shared/src/session";
import { inTransaction } from "../src/server/repositories/users";
import * as routes from "../src/server/techClubRoutes";
it("Tech Club routes enforce S8, scoped reads, admin grants and soft deletion", async (t) => {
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
          const college = await tx.college.upsert({
            where: { emailDomain: defaultDomain },
            create: { emailDomain: defaultDomain, name: "Synthetic" },
            update: {},
          });
          const other = await tx.college.create({
            data: { emailDomain: randomUUID(), name: "Other" },
          });
          async function account(
            role: "STUDENT" | "MAINTAINER" | "ADMIN",
            collegeId = college.id,
          ) {
            const a = await tx.user.create({
              data: {
                collegeId,
                email:
                  "test." +
                  randomUUID().replace(/[^a-z]/g, "") +
                  "x_it_" +
                  currentAcademicYearStart() +
                  "@" +
                  defaultDomain,
                passwordHash: "disabled",
                roles: {
                  create:
                    role === "STUDENT"
                      ? [{ role }]
                      : [{ role: "STUDENT" }, { role }],
                },
              },
            });
            return {
              id: a.id,
              token: await issue(
                { sub: a.id, collegeId, ver: a.ver, roles: [role] },
                "access",
              ),
            };
          }
          const student = await account("STUDENT"),
            maintainer = await account("MAINTAINER"),
            admin = await account("ADMIN"),
            outsider = await account("STUDENT", other.id);
          const body = { title: "Markdown", body: "## Example" };
          function call(
            fn: typeof routes.create,
            token: string,
            method: string,
            input?: unknown,
            id = "",
          ) {
            return fn(
              new NextRequest("https://localhost/api/tech-club/posts", {
                method,
                headers: { cookie: "gu_at=" + token },
                body: JSON.stringify(input),
              }),
              { params: Promise.resolve({ id }) },
            );
          }
          const created = await call(
            routes.create,
            maintainer.token,
            "POST",
            body,
          );
          assert.equal(created.status, 201);
          const { id } = await created.json();
          for (const actor of [student, admin]) {
            assert.equal(
              (await call(routes.create, actor.token, "POST", body)).status,
              403,
            );
            assert.equal(
              (await call(routes.edit, actor.token, "PATCH", body, id)).status,
              403,
            );
            assert.equal(
              (await call(routes.remove, actor.token, "DELETE", undefined, id))
                .status,
              403,
            );
          }
          assert.equal(
            (await call(routes.detail, student.token, "GET", undefined, id))
              .status,
            200,
          );
          assert.equal(
            (await call(routes.detail, outsider.token, "GET", undefined, id))
              .status,
            401,
          );
          assert.equal(
            (
              await call(
                routes.grant,
                student.token,
                "POST",
                { role: "MAINTAINER" },
                student.id,
              )
            ).status,
            403,
          );
          assert.equal(
            (
              await call(
                routes.grant,
                admin.token,
                "POST",
                { role: "MAINTAINER" },
                outsider.id,
              )
            ).status,
            404,
          );
          assert.equal(
            (
              await call(
                routes.grant,
                admin.token,
                "POST",
                { role: "MAINTAINER" },
                student.id,
              )
            ).status,
            200,
          );
          assert.equal(
            (
              await call(
                routes.edit,
                student.token,
                "PATCH",
                { title: "Edited" },
                id,
              )
            ).status,
            200,
          );
          assert.equal(
            (await call(routes.list, student.token, "GET")).status,
            200,
          );
          assert.equal(
            (
              await call(
                routes.remove,
                maintainer.token,
                "DELETE",
                undefined,
                id,
              )
            ).status,
            200,
          );
          assert.equal(
            (await call(routes.detail, student.token, "GET", undefined, id))
              .status,
            404,
          );
          assert.ok(
            (await tx.techClubPost.findUniqueOrThrow({ where: { id } }))
              .deletedAt,
          );
          assert.equal(await tx.auditLog.count({ where: { targetId: id } }), 3);
          throw rollback;
        }),
      { timeout: 20000 },
    ),
    (e) => e === rollback,
  );
});
