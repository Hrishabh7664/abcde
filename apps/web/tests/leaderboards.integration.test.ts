import { it } from "node:test";
import assert from "node:assert/strict";
import { PrismaClient, type Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import {
  defaultDomain,
  currentAcademicYearStart,
} from "@guild/shared/src/auth";
import { issue } from "@guild/shared/src/session";
import { inTransaction } from "../src/server/repositories/users";
import { seedBadges } from "../../../prisma/badges";
import * as helpful from "../src/server/helpfulRoutes";
import { recompute, snapshot } from "../src/server/repositories/leaderboards";
import { comments } from "../src/server/services/feed";
async function scenario(
  t: import("node:test").TestContext,
  run: (tx: Prisma.TransactionClient) => Promise<void>,
) {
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
          await seedBadges(tx);
          await run(tx);
          throw rollback;
        }),
      { timeout: 30000 },
    ),
    (e) => e === rollback,
  );
}
it("Helpful mark routes are idempotent, scoped and reject self marks", async (t) =>
  scenario(t, async (tx) => {
    const college = await tx.college.upsert({
      where: { emailDomain: defaultDomain },
      create: { emailDomain: defaultDomain, name: "Test" },
      update: {},
    });
    async function student(division: string) {
      const user = await tx.user.create({
        data: {
          collegeId: college.id,
          email:
            "test." +
            randomUUID().replace(/[^a-z]/g, "") +
            "x_it_" +
            currentAcademicYearStart() +
            "@" +
            defaultDomain,
          passwordHash: "disabled",
          profile: {
            create: {
              fullName: "Fixture",
              branch: "it",
              admissionYear: currentAcademicYearStart(),
              division,
            },
          },
          roles: { create: { role: "STUDENT" } },
        },
        include: { profile: true, roles: true },
      });
      return {
        user,
        token: await issue(
          { sub: user.id, collegeId: college.id, roles: ["STUDENT"], ver: 0 },
          "access",
        ),
      };
    }
    const a = await student("A"),
      b = await student("A"),
      outsider = await student("B");
    const post = await tx.post.create({
      data: {
        collegeId: college.id,
        authorId: a.user.id,
        branch: "it",
        academicYear: 1,
        division: "A",
        visibility: "DIVISION",
        type: "TEXT",
        body: "Scoped",
      },
    });
    const c = await tx.comment.create({
      data: { postId: post.id, authorId: a.user.id, body: "Helpful" },
    });
    function call(method: "GET" | "POST" | "DELETE", token: string) {
      return helpful[method](
        new NextRequest("https://localhost/api/comments/" + c.id + "/helpful", {
          method,
          headers: { cookie: "gu_at=" + token },
        }),
        { params: Promise.resolve({ id: c.id }) },
      );
    }
    assert.equal((await call("POST", a.token)).status, 400);
    assert.equal((await call("POST", outsider.token)).status, 404);
    for (let i = 0; i < 2; i++) {
      const response = await call("POST", b.token);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
        count: 1,
        isHelpfulByMe: true,
      });
    }
    const thread = await comments(b.user, post.id, { limit: 20 });
    assert.equal(thread.data[0].helpfulCount, 1);
    assert.equal(thread.data[0].isHelpfulByMe, true);
    assert.equal(
      (await comments(a.user, post.id, { limit: 20 })).data[0].isHelpfulByMe,
      false,
    );
    assert.deepEqual(await (await call("DELETE", b.token)).json(), {
      count: 0,
      isHelpfulByMe: false,
    });
    assert.equal((await call("DELETE", b.token)).status, 204);
    await tx.comment.update({
      where: { id: c.id },
      data: { deletedAt: new Date() },
    });
    assert.equal((await call("GET", b.token)).status, 404);
  }));
it("SQL ranks verified-only badge boundaries, helpful threshold, score and additive idempotency", async (t) =>
  scenario(t, async (tx) => {
    const college = await tx.college.create({
      data: { emailDomain: randomUUID(), name: "Isolated" },
    });
    const prefix = randomUUID();
    const ids = Array.from(
      { length: 54 },
      (_, i) => prefix + "-" + String(i).padStart(2, "0"),
    );
    await tx.user.createMany({
      data: ids.map((id) => ({
        id,
        collegeId: college.id,
        email: id,
        passwordHash: "disabled",
      })),
    });
    await tx.studentProfile.createMany({
      data: ids.map((userId) => ({
        userId,
        fullName: "Fixture",
        branch: "it",
        admissionYear: currentAcademicYearStart(),
        division: "A",
      })),
    });
    const verified = ids.slice(0, 51);
    await tx.academicRecord.createMany({
      data: verified.map((userId, i) => ({
        userId,
        semester: 1,
        gpaOrPercent: 9 - i / 10,
        verifiedById: ids[53],
      })),
    });
    await tx.studentAcademicSelfReport.create({
      data: { userId: ids[51], sgpa: 9.99 },
    });
    const post = async (authorId: string, body: string, isAnonymous = false) =>
      tx.post.create({
        data: {
          collegeId: college.id,
          authorId,
          body,
          isAnonymous,
          visibility: "COLLEGE",
          type: "TEXT",
          branch: "it",
          academicYear: 1,
          division: "A",
          aliasId: isAnonymous
            ? (
                await tx.anonymousAlias.create({
                  data: {
                    authorId,
                    threadKey: randomUUID(),
                    displayName: "Anonymous",
                  },
                })
              ).id
            : null,
        },
      });
    const long = await post(ids[0], "L".repeat(60)),
      short = await post(ids[0], "S".repeat(30)),
      self = await post(ids[0], "Q".repeat(60)),
      anon = await post(ids[0], "N".repeat(60), true);
    for (const [p, n] of [
      [long, 10],
      [short, 10],
      [self, 5],
      [anon, 20],
    ] as const)
      await tx.vote.createMany({
        data: ids.slice(1, n + 1).map((userId) => ({
          userId,
          targetType: "POST",
          targetId: p.id,
          value: 1,
        })),
      });
    await tx.vote.create({
      data: { userId: ids[0], targetType: "POST", targetId: self.id, value: 1 },
    });
    const c1 = await tx.comment.create({
      data: { postId: long.id, authorId: ids[0], body: "Helpful A" },
    });
    const c2 = await tx.comment.create({
      data: { postId: long.id, authorId: ids[1], body: "Helpful B" },
    });
    for (const [c, n] of [
      [c1, 5],
      [c2, 4],
    ] as const)
      await tx.helpfulMark.createMany({
        data: ids
          .slice(2, 2 + n)
          .map((userId) => ({ userId, commentId: c.id })),
      });
    const confession = await tx.post.create({
      data: {
        collegeId: college.id,
        authorId: ids[0],
        branch: "it",
        division: "A",
        academicYear: 1,
        type: "CONFESSION",
        visibility: "COLLEGE",
        isAnonymous: true,
        aliasId: (
          await tx.anonymousAlias.create({
            data: {
              authorId: ids[0],
              threadKey: randomUUID(),
              displayName: "Anonymous",
            },
          })
        ).id,
        body: "Private ".repeat(10),
        score: 50,
      },
    });
    await tx.vote.createMany({
      data: ids
        .slice(1, 51)
        .map((userId) => ({
          userId,
          targetType: "POST",
          targetId: confession.id,
          value: 1,
        })),
    });
    const question = await tx.post.create({
      data: {
        collegeId: college.id,
        authorId: ids[2],
        branch: "it",
        division: "A",
        academicYear: 1,
        type: "QUESTION",
        visibility: "COLLEGE",
        title: "Question",
        body: "Test",
      },
    });
    await tx.questionMeta.create({
      data: {
        postId: question.id,
        status: "RESOLVED",
        resolvedAt: new Date(),
        isOfficial: true,
      },
    });
    await tx.officialResponse.createMany({
      data: [
        { postId: question.id, repUserId: ids[1], body: "Accepted" },
        { postId: question.id, repUserId: ids[1], body: "Followup" },
      ],
    });
    const result = await recompute(college.id, ids[53]);
    assert.equal(result.computed.academic, 50);
    assert.equal(result.computed.gaming, 0);
    const rows = await snapshot(college.id, "ACADEMIC_ALL_TIME");
    assert.equal(rows[0].userId, ids[51]);
    assert.equal(rows[0].verified, false);
    const count = await tx.userBadge.count({
      where: {
        user: { collegeId: college.id },
        badge: { key: "campus_elite" },
        periodKey: "",
      },
    });
    assert.equal(count, 50);
    assert.equal(
      await tx.userBadge.count({
        where: {
          userId: { in: [ids[50], ids[51]] },
          badge: { key: "campus_elite" },
        },
      }),
      0,
    );
    const communityRows = await snapshot(college.id, "COMMUNITY_ALL_TIME");
    assert.equal(communityRows.find((r) => r.userId === ids[0])?.value, 22.5);
    assert.equal(communityRows.find((r) => r.userId === ids[1])?.value, 22);
    assert.equal(
      await tx.userBadge.count({
        where: { userId: ids[0], badge: { key: "helpful_student" } },
      }),
      1,
    );
    assert.equal(
      await tx.userBadge.count({
        where: { userId: ids[1], badge: { key: "helpful_student" } },
      }),
      0,
    );
    const before = await tx.auditLog.count({
      where: { collegeId: college.id, action: "BADGE_AWARDED" },
    });
    assert.equal((await recompute(college.id, ids[53])).badgesAwarded, 0);
    assert.equal(
      await tx.auditLog.count({
        where: { collegeId: college.id, action: "BADGE_AWARDED" },
      }),
      before,
    );
    await tx.helpfulMark.create({ data: { userId: ids[6], commentId: c2.id } });
    await recompute(college.id, ids[53]);
    assert.equal(
      await tx.userBadge.count({
        where: { userId: ids[1], badge: { key: "helpful_student" } },
      }),
      1,
    );
    assert.equal(
      (await snapshot(college.id, "ACADEMIC_BRANCH_it_ALL_TIME")).length,
      50,
    );
    assert.equal(
      (await snapshot(college.id, "ACADEMIC_YEAR_1_ALL_TIME")).length,
      50,
    );
    assert.equal(
      (await snapshot(college.id, "GAMING_OVERALL_ALL_TIME")).length,
      0,
    );
  }));
