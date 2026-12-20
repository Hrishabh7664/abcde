import { it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import {
  defaultDomain,
  currentAcademicYearStart,
} from "@campus/shared/src/auth";
import { query, createPost } from "@campus/shared/src/feed";
import {
  inTransaction,
  insert,
  byEmail,
  type Account,
} from "../src/server/repositories/users";
import * as groups from "../src/server/services/communities";
import * as feed from "../src/server/services/feed";
import { Denied } from "../src/server/services/auth";
const rejected = (status: number) => (e: unknown) =>
  e instanceof Denied && e.status === status;
const create = {
  name: "Campus Studio",
  description: "Photo walks",
  visibility: "PUBLIC" as const,
};
const q = query.parse({});
const draft = (communityId: string) =>
  createPost.parse({
    body: "Community exclusive",
    type: "TEXT",
    visibility: "COMMUNITY",
    communityId,
  });
function scenario(
  name: string,
  run: (
    a: Account,
    b: Account,
    tx: import("@prisma/client").Prisma.TransactionClient,
  ) => Promise<void>,
) {
  it(name, async (t) => {
    const url = process.env.TEST_DATABASE_URL;
    if (
      !url ||
      url !== process.env.DATABASE_URL ||
      new URL(url).searchParams.get("schema") !== "campushub_test"
    )
      throw Error("Dedicated PostgreSQL required");
    const client = new PrismaClient();
    t.after(() => client.$disconnect());
    const rollback = Error("rollback");
    await assert.rejects(
      client.$transaction(
        (tx) =>
          inTransaction(tx, async () => {
            const emailDomain =
              process.env.ALLOWED_EMAIL_DOMAIN ?? defaultDomain;
            await tx.college.upsert({
              where: { emailDomain },
              create: { emailDomain, name: "Test" },
              update: {},
            });
            async function student(division: string) {
              const admissionYear = currentAcademicYearStart();
              const email =
                "test." +
                randomUUID().replace(/[^a-z]/g, "") +
                "x_it_" +
                admissionYear +
                "@" +
                emailDomain;
              await insert(
                email,
                {
                  fullName: "Synthetic",
                  branch: "it",
                  division,
                  admissionYear,
                },
                "disabled",
              );
              return (await byEmail(email))!;
            }
            await run(await student("A"), await student("B"), tx);
            throw rollback;
          }),
        { timeout: 15000 },
      ),
      (e) => e === rollback,
    );
  });
}
scenario(
  "signup enrolls four groups and excludes other private divisions",
  async (a, b) => {
    const mine = (await groups.list(a, { limit: 20, tab: "mine" })).data;
    assert.deepEqual(mine.map((g) => g.kind).sort(), [
      "ACADEMIC",
      "BRANCH",
      "DIVISION",
      "YEAR",
    ]);
    const div = mine.find((g) => g.kind === "DIVISION")!;
    assert.ok(div.isAutoJoin && div.joined);
    await assert.rejects(groups.detail(b, div.slug), rejected(404));
    await assert.rejects(groups.membership(b, div.id, true), rejected(404));
    await assert.rejects(feed.publish(b, draft(div.id)), rejected(403));
    await assert.rejects(feed.list(b, q, div.id), rejected(404));
  },
);
scenario(
  "unique slugs, scoped discovery, owner edits and cursor pagination",
  async (a, b) => {
    const input = { ...create, name: "Studio " + randomUUID() };
    const first = await groups.create(a, input),
      second = await groups.create(a, input);
    assert.notEqual(first.slug, second.slug);
    const page = await groups.list(b, {
      tab: "discover",
      limit: 1,
      q: input.name,
    });
    assert.ok(page.nextCursor);
    assert.notEqual(
      page.data[0].id,
      (
        await groups.list(b, {
          limit: 1,
          cursor: page.nextCursor,
          q: input.name,
        })
      ).data[0].id,
    );
    assert.equal(
      (await feed.list(b, { ...q, q: input.name })).communities.length,
      2,
    );
    await assert.rejects(
      groups.detail({ ...b, collegeId: randomUUID() }, first.slug),
      rejected(404),
    );
    await assert.rejects(groups.edit(b, first.id, create), rejected(403));
    assert.equal((await groups.edit(a, first.id, create)).name, create.name);
  },
);
scenario(
  "community feed isolation, idempotent join, owner moderation and revocation",
  async (a, b, tx) => {
    const g = await groups.create(a, create);
    await groups.membership(a, g.id, true);
    await groups.membership(b, g.id, true);
    assert.equal((await groups.membership(b, g.id, true)).memberCount, 2);
    const p = await feed.publish(b, draft(g.id));
    assert.equal((await feed.list(a, q, g.id)).data[0].id, p.id);
    assert.equal(
      (await feed.list(a, { ...q, q: p.body })).data.some(
        (row) => row.id === p.id,
      ),
      false,
    );
    const removal = { postId: p.id, reason: "Off topic" };
    await assert.rejects(groups.remove(b, g.id, removal), rejected(403));
    await groups.membership(b, g.id, false);
    await assert.rejects(feed.detail(b, p.id), rejected(404));
    await assert.rejects(feed.publish(b, draft(g.id)), rejected(403));
    await groups.remove(a, g.id, removal);
    await assert.rejects(feed.detail(a, p.id), rejected(404));
    assert.ok(
      (await tx.post.findUniqueOrThrow({ where: { id: p.id } })).deletedAt,
    );
    assert.equal(await tx.auditLog.count({ where: { targetId: p.id } }), 1);
  },
);
