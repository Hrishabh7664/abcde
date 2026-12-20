import { it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient, type Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import {
  currentAcademicYearStart,
  defaultDomain,
} from "@guild/shared/src/auth";
import { issue } from "@guild/shared/src/session";
import * as c from "@guild/shared/src/corner";
import * as users from "../src/server/repositories/users";
import * as service from "../src/server/services/corner";
import * as feed from "../src/server/services/feed";
import { Denied } from "../src/server/services/auth";
import * as routes from "../src/server/cornerRoutes";
const url = process.env.TEST_DATABASE_URL;
if (
  !url ||
  url !== process.env.DATABASE_URL ||
  new URL(url).searchParams.get("schema") !== "guild_test"
)
  throw Error("Dedicated test schema required");
const input = c.create.parse({
  title: "Longer hours",
  body: "Can the library stay open?",
  isAnonymous: true,
});
const denied = (status: number) => (e: unknown) =>
  e instanceof Denied && e.status === status;
function scenario(
  name: string,
  run: (tx: Prisma.TransactionClient, a: users.Account) => Promise<void>,
  realDomain = false,
) {
  it(name, async (t) => {
    const client = new PrismaClient();
    t.after(() => client.$disconnect());
    const rollback = Error("Expected rollback");
    await assert.rejects(
      client.$transaction(
        (tx) =>
          users.inTransaction(tx, async () => {
            const emailDomain = realDomain
              ? (process.env.ALLOWED_EMAIL_DOMAIN ?? defaultDomain)
              : randomUUID();
            const college = await tx.college.upsert({
              where: { emailDomain },
              create: { name: "Synthetic", emailDomain },
              update: {},
            });
            const admissionYear = currentAcademicYearStart();
            const a = await tx.user.create({
              data: {
                collegeId: college.id,
                email:
                  "test." +
                  randomUUID().replace(/[^a-z]/g, "") +
                  "x_it_" +
                  admissionYear +
                  "@" +
                  emailDomain,
                passwordHash: "disabled",
                roles: { create: { role: "STUDENT" } },
                profile: {
                  create: {
                    fullName: "Test Student",
                    division: "A",
                    admissionYear,
                    branch: "it",
                  },
                },
              },
              include: { roles: true, profile: true },
            });
            await run(tx, a);
            throw rollback;
          }),
        { timeout: 20000 },
      ),
      (e) => e === rollback,
    );
  });
}
scenario(
  "S3 student receives 403 from both routes and services, cross-college questions are hidden",
  async (tx, a) => {
    const q = await service.ask(a, input),
      id = q.post.id;
    const token = await issue(
      { sub: a.id, roles: ["STUDENT"], collegeId: a.collegeId, ver: a.ver },
      "access",
    );
    const submit = (handler: typeof routes.respond, body: unknown) =>
      handler(
        new NextRequest("https://localhost/api/corner/questions/" + id, {
          method: "POST",
          headers: { cookie: "gu_at=" + token },
          body: JSON.stringify(body),
        }),
        { params: Promise.resolve({ id }) },
      );
    assert.equal(
      (await submit(routes.respond, { body: "Forged" })).status,
      403,
    );
    assert.equal(
      (await submit(routes.change, { status: "UNDER_REVIEW" })).status,
      403,
    );
    await assert.rejects(
      service.respond(a, id, { body: "Forged" }),
      denied(403),
    );
    await assert.rejects(
      service.change(a, id, { status: "UNDER_REVIEW" }),
      denied(403),
    );
    await tx.userRole.create({ data: { userId: a.id, role: "COLLEGE_REP" } });
    assert.equal(
      (await submit(routes.change, { status: "RESOLVED" })).status,
      400,
    );
    const outsider = {
      ...a,
      collegeId: randomUUID(),
      roles: [{ userId: a.id, role: "COLLEGE_REP" as const }],
    };
    await assert.rejects(
      service.respond(outsider, id, { body: "Bad" }),
      denied(404),
    );
    assert.deepEqual(
      (await service.list(outsider, c.query.parse({}))).data,
      [],
    );
    assert.equal(await tx.officialResponse.count({ where: { postId: id } }), 0);
  },
  true,
);
scenario(
  "S5 S12 anonymous question, verified response, ordered transitions, audit and moderator reopening",
  async (tx, a) => {
    const q = await service.ask(a, input),
      id = q.post.id;
    assert.equal(q.post.author.anonymous, true);
    for (const key of [a.id, "authorId", "email", "Test Student"])
      assert.ok(!JSON.stringify(q).includes(key));
    const rep = {
      ...a,
      roles: [{ userId: a.id, role: "COLLEGE_REP" as const }],
    };
    const mod = { ...a, roles: [{ userId: a.id, role: "MODERATOR" as const }] };
    await assert.rejects(
      service.change(rep, id, { status: "RESOLVED" }),
      denied(400),
    );
    await assert.rejects(
      service.respond(mod, id, { body: "Bad" }),
      denied(403),
    );
    const answer = await service.respond(rep, id, {
      body: "We will extend hours",
    });
    assert.equal(answer.responses[0].isVerified, true);
    assert.equal(answer.responses[0].name, a.profile?.fullName);
    assert.equal(answer.status, "OPEN");
    for (const status of [
      "UNDER_REVIEW",
      "RESPONSE_RECEIVED",
      "RESOLVED",
    ] as const) {
      const next = await service.change(rep, id, { status });
      assert.equal(next.status, status);
      assert.equal(!!next.resolvedAt, status === "RESOLVED");
    }
    await assert.rejects(
      service.change(rep, id, { status: "OPEN" }),
      denied(403),
    );
    assert.equal(
      (await service.change(mod, id, { status: "OPEN" })).resolvedAt,
      null,
    );
    assert.equal(await tx.auditLog.count({ where: { targetId: id } }), 5);
  },
);
scenario(
  "daily top 50, engagement, status filtering, cursor ordering and Feed separation",
  async (tx, a) => {
    const q = await service.ask(a, input),
      id = q.post.id;
    const ordinary = await feed.publish(a, input);
    const rep = {
      ...a,
      roles: [{ userId: a.id, role: "COLLEGE_REP" as const }],
    };
    await assert.rejects(
      service.respond(rep, ordinary.id, { body: "Wrong target" }),
      denied(404),
    );
    for (let i = 0; i < 50; i++)
      await service.ask(a, { ...input, title: "Other " + i });
    await feed.vote(a, id, { value: 1 });
    await feed.reply(a, id, { body: "Signed", isAnonymous: false });
    await service.change(rep, id, { status: "UNDER_REVIEW" });
    const page = await service.list(a, c.query.parse({ limit: 1 }));
    assert.equal(page.data[0].post.id, id);
    assert.equal(page.data[0].support, 2);
    assert.notEqual(
      (await service.list(a, c.query.parse({ cursor: page.nextCursor })))
        .data[0].post.id,
      id,
    );
    assert.equal(
      (
        await service.list(
          a,
          c.query.parse({ status: "UNDER_REVIEW", sort: "recent" }),
        )
      ).data.length,
      1,
    );
    const board = await service.board(a);
    assert.equal(board.data.length, 50);
    assert.deepEqual(board.data[0], {
      rank: 1,
      title: input.title,
      status: "UNDER_REVIEW",
      support: 2,
      postId: id,
    });
    await service.board(a);
    assert.equal(
      await tx.cornerSnapshot.count({ where: { collegeId: a.collegeId } }),
      1,
    );
  },
);
