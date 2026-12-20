import { Prisma, type Post } from "@prisma/client";
import { randomUUID } from "node:crypto";
import type { Query, Draft, Reply } from "@guild/shared/src/feed";
export { atomic } from "./users";
import { db } from "./users";
export type Viewer = {
  userId: string;
  collegeId: string;
  branch: string;
  academicYear: number;
  division: string;
  groups: string[];
};
export function memberships(userId: string, collegeId: string) {
  return db().community.findMany({
    where: { collegeId, members: { some: { userId, leftAt: null } } },
    select: { id: true, name: true, slug: true },
  });
}
// Hold the active membership through a community write, including after media processing.
export async function lockMembership(u: Viewer, communityId: string) {
  const rows = await db().$queryRaw<{ userId: string }[]>`
 SELECT m."userId" FROM "CommunityMember" m JOIN "Community" c ON c.id=m."communityId"
 WHERE c."collegeId"=${u.collegeId} AND c.id=${communityId}
 AND m."userId"=${u.userId} AND m."leftAt" IS NULL FOR SHARE OF m`;
  return rows.length === 1;
}
export function people(collegeId: string, q: string) {
  return db().studentProfile.findMany({
    where: {
      user: { collegeId },
      fullName: { contains: q, mode: "insensitive" },
    },
    select: { userId: true, fullName: true },
    take: 10,
  });
}
const sql = Prisma.sql;
export function scopeFilter(u: Viewer) {
  const branch = sql`branch=${u.branch}`;
  const year = sql`"academicYear"=${u.academicYear}`;
  const division = sql`${branch} AND ${year} AND division=${u.division}`;
  const community = u.groups.length
    ? sql`"communityId" IN (${Prisma.join(u.groups)})`
    : sql`false`;
  return {
    branch,
    year,
    division,
    college: sql`true`,
    visible: sql`"collegeId"=${u.collegeId} AND status='ACTIVE' AND "deletedAt" IS NULL AND
 (visibility='COLLEGE' OR (visibility='YEAR' AND ${year}) OR (visibility='BRANCH' AND ${branch}) OR (visibility='DIVISION' AND ${division}) OR (visibility='COMMUNITY' AND ${community}))`,
  };
}
export async function visible(u: Viewer, id: string, lock = false) {
  const rows = await db().$queryRaw<
    Post[]
  >`SELECT * FROM "Post" WHERE id=${id} AND ${scopeFilter(u).visible} ${lock ? sql`FOR UPDATE` : Prisma.empty}`;
  return rows[0];
}
export async function ranked(u: Viewer, q: Query, communityId?: string) {
  const destination = communityId
    ? sql`p."communityId"=${communityId}`
    : sql`p."communityId" IS NULL AND p.type <> 'CONFESSION' AND NOT EXISTS (SELECT 1 FROM "QuestionMeta" m WHERE m."postId"=p.id)`;
  const filter = scopeFilter(u);
  const rank =
    q.sort === "new"
      ? Prisma.empty
      : q.sort === "top"
        ? sql`score DESC,`
        : sql`score / power(2 + greatest(0,extract(epoch from (timezone('UTC',now())-"createdAt"))/3600),1.5) DESC,`;
  const search = q.q
    ? sql`AND strpos(lower(concat_ws(' ',title,body)),lower(${q.q}))>0`
    : Prisma.empty;
  const saved = q.saved
    ? sql`AND EXISTS(SELECT 1 FROM "Bookmark" b WHERE b."postId"=p.id AND b."userId"=${u.userId} AND b."deletedAt" IS NULL)`
    : Prisma.empty;
  return db().$queryRaw<{ id: string }[]>`WITH ranked AS (
 SELECT id,row_number() OVER (ORDER BY ${rank} "createdAt" DESC,id DESC) AS n
 FROM "Post" p WHERE ${destination} AND ${filter.visible} AND ${filter[q.scope]} ${search} ${saved})
 SELECT id FROM ranked WHERE n > ${q.cursor ? sql`(SELECT n FROM ranked WHERE id=${q.cursor})` : sql`0`} ORDER BY n LIMIT ${q.limit + 1}`;
}
const attribution = {
  author: {
    select: {
      profile: { select: { fullName: true } },
      badges: {
        select: { badge: { select: { key: true, name: true, icon: true } } },
      },
    },
  },
  alias: { select: { displayName: true } },
} as const;
export async function hydrate(u: Viewer, ids: string[]) {
  const userId = u.userId;
  const { branch, academicYear, division } = u;
  const rows = await db().post.findMany({
    where: {
      collegeId: u.collegeId,
      id: { in: ids },
      deletedAt: null,
      status: "ACTIVE",
      OR: [
        { visibility: "COLLEGE" },
        { visibility: "BRANCH", branch },
        { visibility: "YEAR", academicYear },
        { visibility: "DIVISION", branch, academicYear, division },
        { visibility: "COMMUNITY", communityId: { in: u.groups } },
      ],
    },
    include: {
      ...attribution,
      bookmarks: { where: { userId, deletedAt: null } },
      options: {
        orderBy: { order: "asc" },
        include: {
          _count: { select: { votes: true } },
          votes: { where: { userId } },
        },
      },
    },
  });
  const votes = await db().vote.findMany({
    where: {
      targetType: "POST",
      userId,
      targetId: { in: rows.map((r) => r.id) },
    },
  });
  return rows
    .map((p) => ({
      ...p,
      myVote: votes.find((v) => v.targetId === p.id)?.value ?? 0,
    }))
    .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}
async function aliasFor(
  threadKey: string,
  authorId: string,
  anonymous: boolean,
) {
  if (!anonymous) return null;
  const key = { threadKey, authorId };
  return (
    await db().anonymousAlias.upsert({
      where: { threadKey_authorId: key },
      create: {
        ...key,
        displayName: "Anonymous · " + randomUUID().slice(0, 8),
      },
      update: {},
    })
  ).id;
}
export async function publish(
  u: Viewer,
  id: string,
  input: Draft | (Omit<Draft, "type"> & { type: "CONFESSION" }),
  bytes?: Uint8Array<ArrayBuffer>,
) {
  const { userId: authorId, collegeId, branch, academicYear, division } = u;
  const { type, body, title, visibility, communityId, isAnonymous, options } =
    input;
  return db().post.create({
    data: {
      id,
      authorId,
      collegeId,
      branch,
      division,
      academicYear,
      type,
      title,
      body,
      visibility,
      communityId,
      isAnonymous,
      aliasId: await aliasFor(id, authorId, isAnonymous),
      attachment: type === "IMAGE" ? { create: { bytes } } : undefined,
      options: options
        ? { create: options.map((label, order) => ({ label, order })) }
        : undefined,
    },
  });
}
export const attachment = (postId: string) =>
  db().attachment.findUnique({ where: { postId } });
export async function comments(
  postId: string,
  limit: number,
  cursor?: string,
  userId?: string,
) {
  const where = { postId, deletedAt: null };
  if (
    cursor &&
    !(await db().comment.findFirst({ where: { ...where, id: cursor } }))
  )
    return [];
  return db().comment.findMany({
    where,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: {
      ...attribution,
      _count: { select: { helpfulMarks: true } },
      helpfulMarks: {
        where: { userId: userId ?? "" },
        select: { userId: true },
      },
    },
  });
}
export async function reply(
  postId: string,
  authorId: string,
  {
    body,
    parentId,
    isAnonymous,
  }: Pick<Reply, "body" | "isAnonymous"> & { parentId?: string },
) {
  if (
    parentId &&
    !(await db().comment.findFirst({
      where: { id: parentId, postId, deletedAt: null },
    }))
  )
    return;
  const row = await db().comment.create({
    data: {
      postId,
      authorId,
      body,
      parentId,
      isAnonymous,
      aliasId: await aliasFor(postId, authorId, isAnonymous),
    },
    include: {
      ...attribution,
      _count: { select: { helpfulMarks: true } },
      helpfulMarks: { where: { userId: authorId }, select: { userId: true } },
    },
  });
  await db().post.update({
    where: { id: postId },
    data: { commentCount: { increment: 1 } },
  });
  return row;
}
// The enclosing transaction locks the visible post before reading the old vote.
export async function vote(userId: string, targetId: string, value: number) {
  const key = { userId, targetType: "POST" as const, targetId };
  const where = { userId_targetType_targetId: key };
  const old = await db().vote.findUnique({ where });
  await db().vote.upsert({
    where,
    create: { ...key, value },
    update: { value },
  });
  await db().post.update({
    where: { id: targetId },
    data: { score: { increment: value - (old?.value ?? 0) } },
  });
}
export async function choose(userId: string, postId: string, optionId: string) {
  if (!(await db().pollOption.findFirst({ where: { postId, id: optionId } })))
    return "invalid";
  const result = await db().pollVote.createMany({
    data: [{ postId, userId, optionId }],
    skipDuplicates: true,
  });
  return result.count ? "ok" : "duplicate";
}
export async function bookmark(userId: string, postId: string, save: boolean) {
  const key = { userId, postId };
  if (!save)
    return db().bookmark.updateMany({
      where: key,
      data: { deletedAt: new Date() },
    });
  return db().bookmark.upsert({
    where: { userId_postId: key },
    create: key,
    update: { deletedAt: null },
  });
}
export async function report(
  u: Viewer,
  targetId: string,
  reason: string,
  note?: string,
) {
  const row = await db().report.create({
    data: { reporterId: u.userId, targetId, targetType: "POST", reason, note },
  });
  await db().auditLog.create({
    data: {
      collegeId: u.collegeId,
      actorId: u.userId,
      targetId: row.id,
      action: "REPORT",
    },
  });
}
export function confessions(
  collegeId: string,
  sort: "top" | "recent",
  limit: number,
  cursor?: string,
  day?: Date,
) {
  const rank = sort === "top" ? sql`score DESC,` : Prisma.empty;
  const since = day
    ? sql`AND "createdAt" >= ${new Date(day.getTime() - 86400000)} AND "createdAt" <= ${day}`
    : Prisma.empty;
  const where = sql`"collegeId"=${collegeId} AND type='CONFESSION' AND "isAnonymous" AND visibility='COLLEGE' AND status='ACTIVE' AND "deletedAt" IS NULL ${since}`;
  const order = sql`${rank} "createdAt" DESC,id DESC`;
  if (!cursor)
    return db().$queryRaw<
      { id: string }[]
    >`SELECT id FROM "Post" WHERE ${where} ORDER BY ${order} LIMIT ${limit}`;
  return db().$queryRaw<
    { id: string }[]
  >`WITH page AS (SELECT id,row_number() OVER (ORDER BY ${order}) AS n FROM "Post" WHERE ${where})
 SELECT id FROM page WHERE n>(SELECT n FROM page WHERE id=${cursor}) ORDER BY n LIMIT ${limit}`;
}
