import { deanonymize } from "../src/server/moderation/confessions";
import { it, after, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { currentAcademicYearStart } from "@campus/shared/src/branches";
import * as schema from "@campus/shared/src/feed";
import * as feed from "../src/server/services/feed";
import type { Account } from "../src/server/repositories/users";
import { atomic, inTransaction } from "../src/server/repositories/users";
import { Denied } from "../src/server/services/auth";
import sharp from "sharp";
// This runner starts a fresh process per file. Never use a developer's bucket.
delete process.env.S3_BUCKET_URL;
const url = process.env.TEST_DATABASE_URL;
if (
  !url ||
  url !== process.env.DATABASE_URL ||
  new URL(url).searchParams.get("schema") !== "campushub_test"
)
  throw Error("Requires dedicated test schema");
const db = new PrismaClient({ datasourceUrl: url });
const collegeId = randomUUID(),
  other = randomUUID();
let a: Account, b: Account, c: Account, d: Account;
async function account(collegeId: string, division: string, branch = "it") {
  return db.user.create({
    data: {
      collegeId,
      email: randomUUID(),
      passwordHash: "disabled",
      profile: {
        create: {
          branch,
          division,
          admissionYear: currentAcademicYearStart(),
          fullName: "Synthetic Person",
        },
      },
    },
    include: { profile: true, roles: true },
  });
}
before(async () => {
  await db.college.createMany({
    data: [collegeId, other].map((id) => ({
      id,
      name: "Synthetic",
      emailDomain: id,
    })),
  });
  a = await account(collegeId, "A");
  b = await account(collegeId, "B");
  c = await account(other, "A");
  d = await account(collegeId, "A", "ce");
});
after(async () => {
  const colleges = [collegeId, other];
  const users = {
    in: (
      await db.user.findMany({ where: { collegeId: { in: colleges } } })
    ).map((u) => u.id),
  };
  const posts = {
    in: (
      await db.post.findMany({ where: { collegeId: { in: colleges } } })
    ).map((p) => p.id),
  };
  await db.$transaction([
    db.auditLog.deleteMany({ where: { collegeId } }),
    db.report.deleteMany({ where: { reporterId: users } }),
    db.bookmark.deleteMany({ where: { userId: users } }),
    db.vote.deleteMany({ where: { userId: users } }),
    db.pollVote.deleteMany({ where: { userId: users } }),
    db.pollOption.deleteMany({ where: { postId: posts } }),
    db.comment.deleteMany({ where: { postId: posts } }),
    db.attachment.deleteMany({ where: { postId: posts } }),
    db.post.deleteMany({ where: { id: posts } }),
    db.anonymousAlias.deleteMany({ where: { authorId: users } }),
    db.communityMember.deleteMany({ where: { userId: users } }),
    db.community.deleteMany({ where: { collegeId } }),
    db.studentProfile.deleteMany({ where: { userId: users } }),
    db.user.deleteMany({ where: { id: users } }),
    db.college.deleteMany({ where: { id: { in: colleges } } }),
  ]);
  await db.$disconnect();
});
const publish = (extra: Partial<schema.Draft> = {}) =>
  feed.publish(
    a,
    schema.createPost.parse({
      visibility: "COLLEGE",
      body: randomUUID(),
      type: "TEXT",
      ...extra,
    }),
  );
const denied = (status: number) => (e: unknown) =>
  e instanceof Denied && e.status === status;
const list = (user: Account, q = {}) => feed.list(user, schema.query.parse(q));
it("S4 division, year, branch, membership, college and snapshot apply to reads and writes", async () => {
  const p = await publish({ visibility: "DIVISION" });
  for (const u of [b, c, d]) {
    await assert.rejects(feed.detail(u, p.id), denied(404));
    await assert.rejects(feed.vote(u, p.id, { value: 1 }), denied(404));
    await assert.rejects(feed.comments(u, p.id, { limit: 20 }), denied(404));
    assert.equal((await list(u, { q: p.body })).data.length, 0);
  }
  const year = await publish({ visibility: "YEAR" });
  await feed.detail(d, year.id);
  await assert.rejects(
    feed.detail(
      {
        ...d,
        profile: {
          ...d.profile!,
          admissionYear: currentAcademicYearStart() - 1,
        },
      },
      year.id,
    ),
    denied(404),
  );
  const branch = await publish({ visibility: "BRANCH" });
  await assert.rejects(feed.detail(d, branch.id), denied(404));
  await feed.detail(b, branch.id);
  const group = await db.community.create({
    data: {
      collegeId,
      name: "Robotics",
      slug: "robots",
      members: { create: { userId: a.id } },
    },
  });
  const groupPost = await publish({
    visibility: "COMMUNITY",
    communityId: group.id,
  });
  await assert.rejects(feed.detail(b, groupPost.id), denied(404));
  assert.equal((await list(a)).communities[0].name, "Robotics");
  await db.studentProfile.update({
    where: { userId: a.id },
    data: { division: "B" },
  });
  await assert.rejects(feed.detail(b, p.id), denied(404));
  await db.studentProfile.update({
    where: { userId: a.id },
    data: { division: "A" },
  });
});
it("S5 thread aliases, nested comments, actual count and rollback", async () => {
  const p = await publish({ isAnonymous: true });
  const first = await feed.reply(a, p.id, { body: "first", isAnonymous: true });
  assert.deepEqual(first.author, p.author);
  await feed.reply(b, p.id, {
    body: "nested",
    parentId: first.id,
    isAnonymous: true,
  });
  const rows = await feed.comments(b, p.id, { limit: 20 });
  assert.equal(rows.data[1].parentId, first.id);
  assert.notDeepEqual(rows.data[1].author, p.author);
  const json = JSON.stringify([p, rows]);
  for (const key of [
    "authorId",
    "email",
    "profile",
    a.id,
    b.id,
    "Synthetic Person",
  ])
    assert.ok(!json.includes(key));
  const rollback = Error("rollback");
  await assert.rejects(
    db.$transaction((tx) =>
      inTransaction(tx, async () => {
        await feed.reply(a, p.id, { body: "discard", isAnonymous: false });
        throw rollback;
      }),
    ),
    (e) => e === rollback,
  );
  assert.equal(
    (await feed.detail(b, p.id)).commentCount,
    await db.comment.count({ where: { postId: p.id } }),
  );
  assert.equal((await feed.detail(b, p.id)).commentCount, 2);
});
it("Feed transaction rolls back a nested vote and score together", async () => {
  const p = await publish();
  const rollback = Error("forced rollback");
  await assert.rejects(
    atomic(async () => {
      assert.equal((await feed.vote(b, p.id, { value: 1 })).score, 1);
      throw rollback;
    }),
    (error) => error === rollback,
  );
  assert.equal(await db.vote.count({ where: { targetId: p.id } }), 0);
  assert.equal((await feed.detail(b, p.id)).score, 0);
});
it("S6 concurrent vote upserts and changes preserve the score", async () => {
  const p = await publish();
  for (let round = 0; round < 10; round++) {
    const value = round % 2 === 0 ? 1 : -1;
    await Promise.all(
      Array.from({ length: 6 }, () => feed.vote(b, p.id, { value })),
    );
    assert.equal(await db.vote.count({ where: { targetId: p.id } }), 1);
    assert.equal((await feed.detail(a, p.id)).score, value);
  }
});
it("poll choice is unique across connections and scoped to option's post", async () => {
  const p = await publish({ type: "POLL", options: ["Yes", "No"] });
  const choices = await Promise.allSettled(
    p.options.map((o) => feed.choose(a, p.id, { optionId: o.id })),
  );
  assert.equal(choices.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(await db.pollVote.count({ where: { postId: p.id } }), 1);
  await assert.rejects(
    feed.choose(b, p.id, { optionId: randomUUID() }),
    denied(400),
  );
});
it("rank in SQL, paginate search, save, remove and audit a report", async () => {
  const term = randomUUID();
  const old = await publish({ body: term }),
    fresh = await publish({ body: term });
  await db.post.update({
    where: { id: old.id },
    data: { createdAt: new Date(Date.now() - 86400000) },
  });
  await feed.vote(a, old.id, { value: 1 });
  await feed.vote(b, old.id, { value: 1 });
  await feed.vote(b, fresh.id, { value: 1 });
  const q = { q: term, limit: 1 };
  assert.equal((await list(a, { ...q, sort: "top" })).data[0].id, old.id);
  const page = await list(a, q);
  assert.equal(page.data[0].id, fresh.id);
  assert.equal(
    (await list(a, { ...q, cursor: page.nextCursor })).data[0].id,
    old.id,
  );
  assert.equal((await list(a, { q: "Synthetic" })).people.length, 3);
  await feed.bookmark(a, old.id, true);
  assert.equal((await list(a, { saved: "1" })).data[0].id, old.id);
  await feed.bookmark(a, old.id, false);
  assert.equal((await list(a, { saved: "1" })).data.length, 0);
  await feed.report(b, fresh.id, { reason: "Spam" });
  const row = await db.report.findFirstOrThrow({
    where: { targetId: fresh.id },
  });
  assert.equal(
    await db.auditLog.count({ where: { collegeId, targetId: row.id } }),
    1,
  );
});
it("S9 re-encodes a local image, restricts its viewer and rejects spoofed content", async () => {
  await assert.rejects(
    publish({
      type: "IMAGE",
      image:
        "data:image/png;base64," + Buffer.alloc(5242881).toString("base64"),
    }),
    denied(400),
  );
  const png = await sharp({
    create: { width: 2, height: 2, channels: 3, background: "white" },
  })
    .withMetadata()
    .png()
    .toBuffer();
  const p = await publish({
    type: "IMAGE",
    image: "data:image/png;base64," + png.toString("base64"),
  });
  const query = schema.signed.parse(
    Object.fromEntries(new URL(p.image!, "https://localhost").searchParams),
  );
  const bytes = await feed.image(a, p.id, query);
  assert.ok(typeof bytes !== "string");
  const meta = await sharp(bytes).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(meta.exif, undefined);
  await assert.rejects(feed.image(b, p.id, query), denied(403));
  await assert.rejects(
    feed.image(a, p.id, { ...query, expires: 1 }),
    denied(403),
  );
  await assert.rejects(
    publish({
      type: "IMAGE",
      image:
        "data:image/png;base64," + Buffer.from("<svg/>").toString("base64"),
    }),
    denied(400),
  );
});
it("S5 anonymous confessions and replies have stable private aliases, even via posts", async () => {
  const p = await feed.confess(a, "A secret");
  const r = await feed.reply(a, p.id, { body: "A reply", isAnonymous: false });
  assert.deepEqual(p.author, r.author);
  const json = JSON.stringify([
    p,
    r,
    await feed.comments(b, p.id, { limit: 20 }),
  ]);
  for (const key of [a.id, "email", "authorId", "profile", "Synthetic Person"])
    assert.ok(!json.includes(key));
  await assert.rejects(feed.confession(c, p.id), denied(404));
  assert.ok(
    !(await list(a, { q: p.body })).data.some((row) => row.id === p.id),
  );
});
it("S13 requires moderator or admin, reason, scope and committed audit", async () => {
  const p = await feed.confess(a, "Check this");
  const reason = { reason: "Review report" };
  const student = { ...b, roles: [{ role: "STUDENT" as const, userId: b.id }] };
  const moderator = {
    ...b,
    roles: [{ role: "MODERATOR" as const, userId: b.id }],
  };
  await assert.rejects(deanonymize(student, p.id, reason), denied(403));
  await assert.rejects(
    deanonymize(moderator, p.id, { reason: " " }),
    denied(400),
  );
  await assert.rejects(
    deanonymize({ ...moderator, collegeId: other }, p.id, reason),
    denied(404),
  );
  assert.deepEqual(await deanonymize(moderator, p.id, reason), {
    authorId: a.id,
  });
  const logs = await db.auditLog.findMany({ where: { targetId: p.id } });
  assert.equal(logs.length, 1);
  assert.equal(logs[0].actorId, b.id);
  assert.match(logs[0].action, /Review report/);
});
it("daily winner excludes stale entries, breaks ties by recency and pages by cursor", async () => {
  const now = new Date();
  const ids = [];
  for (const [hours, score] of [
    [25, 100],
    [23, 6],
    [5, 7],
    [2, 7],
    [1, 1],
  ]) {
    const p = await feed.confess(a, "Ranking");
    ids.push(p.id);
    await db.post.update({
      where: { id: p.id },
      data: { score, createdAt: new Date(now.getTime() - hours * 3600000) },
    });
  }
  const top = { limit: 1, sort: "top" as const };
  assert.equal((await feed.confessions(b, top, now)).data[0].id, ids[3]);
  const all = await feed.confessions(b, top);
  assert.equal(all.data[0].id, ids[0]);
  assert.equal(
    (await feed.confessions(b, { ...top, cursor: all.nextCursor! })).data[0].id,
    ids[3],
  );
});
