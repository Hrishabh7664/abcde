import { Prisma, type QuestionStatus } from "@prisma/client";
import type { Query } from "@guild/shared/src/corner";
import { db, atomic } from "./users";
import { scopeFilter, type Viewer } from "./feed";
const sql = Prisma.sql;
// Only questions published through Corner have a QuestionMeta row.
function ranked(u: Viewer, q: Query) {
  const order =
    q.sort === "recent" ? Prisma.empty : sql`(p.score+p."commentCount") DESC,`;
  const filter = q.status ? sql`AND m.status::text=${q.status}` : Prisma.empty;
  return sql`SELECT p.id AS "postId",p.title,m.status::text AS status,p.score+p."commentCount" AS support,
 (ROW_NUMBER() OVER (ORDER BY ${order} p."createdAt" DESC,p.id DESC))::int AS rank
 FROM (SELECT * FROM "Post" WHERE ${scopeFilter(u).visible} AND type='QUESTION' AND visibility='COLLEGE' AND "communityId" IS NULL) p
 JOIN "QuestionMeta" m ON m."postId"=p.id WHERE true ${filter}`;
}
export function ids(u: Viewer, q: Query) {
  return db().$queryRaw<{ postId: string }[]>`WITH ranked AS (${ranked(u, q)})
 SELECT "postId" FROM ranked WHERE rank > ${q.cursor ? sql`(SELECT rank FROM ranked WHERE "postId"=${q.cursor})` : sql`0`}
 ORDER BY rank LIMIT ${q.limit + 1}`;
}
export function snapshot(u: Viewer) {
  return atomic(async () => {
    const { collegeId } = u;
    // Serialize today's refreshes per college so an older read cannot overwrite a newer snapshot.
    await db()
      .$queryRaw`SELECT id FROM "College" WHERE id=${collegeId} FOR UPDATE`;
    const day = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
    const rows = await db().$queryRaw<
      {
        postId: string;
        title: string;
        status: QuestionStatus;
        support: number;
        rank: number;
      }[]
    >`${ranked(u, { sort: "most_supported", limit: 50 })} ORDER BY rank LIMIT 50`;
    const rankings = rows.map(({ postId, rank, support }) => ({
      postId,
      rank,
      support,
    }));
    await db().cornerSnapshot.upsert({
      where: { collegeId_day: { collegeId, day } },
      create: { collegeId, day, rankings },
      update: { rankings },
    });
    return { day: day.toISOString().slice(0, 10), data: rows };
  });
}
export function metadata(u: Viewer, ids: string[]) {
  return db().questionMeta.findMany({
    where: {
      postId: { in: ids },
      post: {
        collegeId: u.collegeId,
        status: "ACTIVE",
        type: "QUESTION",
        deletedAt: null,
        communityId: null,
        visibility: "COLLEGE",
      },
    },
    include: {
      responses: {
        where: { rep: { collegeId: u.collegeId } },
        orderBy: { createdAt: "asc" },
        include: {
          rep: {
            select: {
              profile: { select: { fullName: true } },
              badges: {
                select: {
                  badge: { select: { key: true, name: true, icon: true } },
                },
              },
            },
          },
        },
      },
    },
  });
}
export function create(postId: string) {
  return db().questionMeta.create({ data: { postId } });
}
export async function change(
  u: Viewer,
  postId: string,
  status: QuestionStatus,
) {
  await db().questionMeta.update({
    where: { postId },
    data: { status, resolvedAt: status === "RESOLVED" ? new Date() : null },
  });
  await audit(u, postId, "CORNER_STATUS_" + status);
}
export async function respond(u: Viewer, postId: string, body: string) {
  await db().officialResponse.create({
    data: { postId, repUserId: u.userId, body, isVerified: true },
  });
  await db().questionMeta.update({
    where: { postId },
    data: { isOfficial: true },
  });
  await audit(u, postId, "CORNER_RESPONSE");
}
function audit(u: Viewer, targetId: string, action: string) {
  return db().auditLog.create({
    data: { collegeId: u.collegeId, actorId: u.userId, targetId, action },
  });
}
