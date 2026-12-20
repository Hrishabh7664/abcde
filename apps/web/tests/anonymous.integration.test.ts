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
import * as profiles from "../src/server/profileRoutes";
import * as posts from "../src/server/feedRoutes";
import * as confessions from "../src/server/confessionRoutes";
import { adjectives, nouns } from "@guild/shared/src/anonymous";
import { readableAlias } from "../src/server/repositories/anonymous";
const pattern = /^[A-Z][a-z]+ [A-Z][a-z]+$/;
it("Readable aliases have at least 2000 possible names", () => {
  assert.ok(
    new Set(adjectives.flatMap((a) => nouns.map((n) => a + " " + n))).size >=
      2000,
  );
  for (let i = 0; i < 100; i++) assert.match(readableAlias(), pattern);
});
it("Secret claims, profile privacy, random aliases, stable snapshots and feed/confession S5", async (t) => {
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
          async function student(fullName: string) {
            const user = await tx.user.create({
              data: {
                collegeId: college.id,
                email:
                  "alias." +
                  randomUUID().replace(/[^a-z]/g, "") +
                  "x_it_" +
                  currentAcademicYearStart() +
                  "@" +
                  defaultDomain,
                passwordHash: "disabled",
                roles: { create: { role: "STUDENT" } },
                profile: {
                  create: {
                    fullName,
                    branch: "it",
                    division: "A",
                    admissionYear: currentAcademicYearStart(),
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
                  ver: 0,
                  roles: ["STUDENT"],
                },
                "access",
              ),
            };
          }
          const a = await student("Secret Fixture"),
            b = await student("Rahul Sharma");
          function call(
            fn: typeof profiles.secretName,
            token: string,
            method: string,
            path: string,
            body?: unknown,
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
          const put = (token: string, secretName: unknown, query = "") =>
            call(
              profiles.secretName,
              token,
              "PUT",
              "/api/profile/secret-name" + query,
              { secretName },
            );
          assert.equal(
            (await put(b.token, "NightOwl", "?userId=" + a.id)).status,
            403,
          );
          for (const invalid of ["ab", "has space", "has-dash"])
            assert.equal((await put(a.token, invalid)).status, 400);
          assert.equal((await put(a.token, "RahulSharma")).status, 409);
          assert.deepEqual(await (await put(a.token, "NightOwl")).json(), {
            secretName: "NightOwl",
          });
          for (const name of ["NightOwl", "nightowl"])
            assert.equal((await put(b.token, name)).status, 409);
          const other = await (
            await call(
              profiles.get,
              b.token,
              "GET",
              "/api/profile?userId=" + a.id,
            )
          ).json();
          assert.ok(!("secretName" in other));
          assert.ok(!JSON.stringify(other).includes("NightOwl"));
          const publish = (token: string, useSecretName: boolean) =>
            call(posts.publish, token, "POST", "/api/posts", {
              type: "TEXT",
              body: "Anonymous fixture",
              visibility: "COLLEGE",
              isAnonymous: true,
              useSecretName,
            });
          async function verify(
            token: string,
            secret: boolean,
            expected?: string,
          ) {
            const response = await publish(token, secret);
            assert.equal(response.status, 201);
            const created = await response.json();
            const res = await call(
              posts.detail,
              b.token,
              "GET",
              "/api/posts/" + created.id,
              undefined,
              created.id,
            );
            assert.equal(res.status, 200);
            const data = await res.json();
            const row = await tx.post.findUniqueOrThrow({
              where: { id: created.id },
              include: { alias: true },
            });
            assert.ok(row.alias);
            assert.equal(data.author.name, row.alias.displayName);
            if (expected) assert.equal(data.author.name, expected);
            else {
              assert.match(data.author.name, pattern);
              assert.doesNotMatch(data.author.name, /[0-9a-f]{8}/);
            }
            assert.ok(!JSON.stringify(data).includes(row.authorId));
            assert.ok(!JSON.stringify(data).includes(row.alias.id));
            return data;
          }
          const first = await verify(a.token, true, "NightOwl");
          await verify(a.token, true, "NightOwl");
          const random = await verify(a.token, false);
          for (const [token, expectName] of [
            [a.token, random.author.name],
            [b.token, null],
          ] as const) {
            const response = await call(
              posts.reply,
              token,
              "POST",
              "/api/posts/" + random.id + "/comments",
              { body: "Anonymous reply", isAnonymous: true },
              random.id,
            );
            assert.equal(response.status, 201);
            const result = await response.json();
            if (expectName) assert.equal(result.author.name, expectName);
            else assert.notEqual(result.author.name, random.author.name);
            assert.match(result.author.name, pattern);
          }
          const thread = await (
            await call(
              posts.comments,
              b.token,
              "GET",
              "/api/posts/" + random.id + "/comments",
              undefined,
              random.id,
            )
          ).json();
          for (const c of thread.data) {
            const row = await tx.comment.findUniqueOrThrow({
              where: { id: c.id },
            });
            assert.ok(!JSON.stringify(c).includes(row.authorId));
            assert.ok(!JSON.stringify(c).includes(row.aliasId!));
          }
          assert.equal((await put(a.token, "ShadowFox")).status, 200);
          await verify(a.token, true, "ShadowFox");
          assert.equal(
            (
              await (
                await call(
                  posts.detail,
                  b.token,
                  "GET",
                  "/api/posts/" + first.id,
                  undefined,
                  first.id,
                )
              ).json()
            ).author.name,
            "NightOwl",
          );
          assert.equal((await put(b.token, "nightowl")).status, 200);
          const confession = await call(
            confessions.publish,
            a.token,
            "POST",
            "/api/confessions",
            { body: "Private confession", useSecretName: true },
          );
          assert.equal(confession.status, 201);
          assert.equal((await confession.json()).author.name, "ShadowFox");
          const ordinary = await call(
            confessions.publish,
            a.token,
            "POST",
            "/api/confessions",
            { body: "Random confession" },
          );
          assert.equal(ordinary.status, 201);
          const p = await ordinary.json();
          assert.match(p.author.name, pattern);
          const row = await tx.post.findUniqueOrThrow({ where: { id: p.id } });
          assert.ok(!JSON.stringify(p).includes(row.authorId));
          assert.ok(!JSON.stringify(p).includes(row.aliasId!));
          assert.deepEqual(await (await put(a.token, null)).json(), {
            secretName: null,
          });
          assert.equal((await publish(a.token, true)).status, 400);
          assert.equal(
            (
              await call(
                confessions.publish,
                a.token,
                "POST",
                "/api/confessions",
                { body: "Missing", useSecretName: true },
              )
            ).status,
            400,
          );
          throw rollback;
        }),
      { timeout: 20000 },
    ),
    (e) => e === rollback,
  );
});
