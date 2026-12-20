import { db, atomic } from "./users";
import { Prisma } from "@prisma/client";
import { scopeFilter, type Viewer } from "./feed";
import type { z } from "zod";
import * as schema from "@guild/shared/src/profile";
export const badgeSelect = {
  badges: {
    select: { badge: { select: { key: true, name: true, icon: true } } },
  },
} as const;
export function flairs(user: {
  badges: { badge: { key: string; name: string; icon: string } }[];
}) {
  return Array.from(
    new Map(user.badges.map(({ badge }) => [badge.key, badge])).values(),
  ).sort((a, b) => a.key.localeCompare(b.key));
}
export function get(collegeId: string, id: string) {
  return db().user.findFirst({
    where: { id, collegeId },
    include: {
      profile: true,
      roles: true,
      ...badgeSelect,
      selfReport: true,
      academicRecords: {
        orderBy: [{ verifiedAt: "desc" }, { semester: "desc" }, { id: "desc" }],
        take: 1,
      },
    },
  });
}
export async function activity(u: Viewer, id: string) {
  const visible = scopeFilter(u).visible;
  const sql = Prisma.sql;
  const posts = sql`SELECT id,id AS "postId",body,"createdAt",'POST' AS kind, EXISTS(SELECT 1 FROM "QuestionMeta" m WHERE m."postId"=p.id) AS corner FROM "Post" p WHERE ${visible} AND "authorId"=${id} AND NOT "isAnonymous" AND type<>'CONFESSION'`;
  const comments = sql`SELECT c.id,c."postId",c.body,c."createdAt",'COMMENT' AS kind,false AS corner FROM "Comment" c JOIN (SELECT id FROM "Post" WHERE ${visible} AND type<>'CONFESSION') p ON c."postId"=p.id WHERE c."authorId"=${id} AND NOT c."isAnonymous" AND c."deletedAt" IS NULL`;
  const [helpful, rows, stats] = await Promise.all([
    db().$queryRaw<
      { count: number }[]
    >`SELECT count(*)::int AS count FROM "HelpfulMark" h JOIN (${comments}) c ON c.id=h."commentId"`,
    db().$queryRaw<
      {
        id: string;
        postId: string;
        body: string;
        createdAt: Date;
        kind: "POST" | "COMMENT";
      }[]
    >`SELECT id,"postId",body,"createdAt",kind FROM (${posts} UNION ALL ${comments}) a ORDER BY "createdAt" DESC,id DESC LIMIT 10`,
    db().$queryRaw<
      { posts: number; comments: number; corner: number }[]
    >`SELECT count(*) FILTER(WHERE kind='POST')::int AS posts,count(*) FILTER(WHERE kind='COMMENT')::int AS comments,count(*) FILTER(WHERE corner)::int AS corner FROM (${posts} UNION ALL ${comments}) a`,
  ]);
  return { ...stats[0], rows, helpful: helpful[0].count };
}
export function edit(
  collegeId: string,
  id: string,
  input: z.infer<typeof schema.edit> | z.infer<typeof schema.privacy>,
) {
  return db().studentProfile.updateMany({
    where: { userId: id, user: { collegeId } },
    data: input,
  });
}
export function selfReport(id: string, input: z.infer<typeof schema.academic>) {
  return db().studentAcademicSelfReport.upsert({
    where: { userId: id },
    create: { userId: id, sgpa: input.sgpa, semester: input.semester ?? null },
    update: { sgpa: input.sgpa, semester: input.semester ?? null },
  });
}
export async function importRecords(
  collegeId: string,
  adminId: string,
  rows: { row: number; data: z.infer<typeof schema.importRow> }[],
) {
  return atomic(async () => {
    const users = await db().user.findMany({
      where: { collegeId, email: { in: rows.map((r) => r.data.email) } },
      select: { id: true, email: true },
    });
    const byEmail = new Map(users.map((u) => [u.email, u.id]));
    const errors: { row: number; reason: string }[] = [];
    let imported = 0;
    for (const { row, data } of rows) {
      const userId = byEmail.get(data.email);
      if (!userId) {
        errors.push({ row, reason: "Unknown student" });
        continue;
      }
      const values = {
        gpaOrPercent: data.gpaOrPercent,
        verifiedById: adminId,
        verifiedAt: new Date(),
      };
      await db().academicRecord.upsert({
        where: { userId_semester: { userId, semester: data.semester } },
        create: { userId, semester: data.semester, ...values },
        update: values,
      });
      await db().auditLog.create({
        data: {
          collegeId,
          actorId: adminId,
          targetId: userId,
          action: "ACADEMIC_IMPORT",
        },
      });
      imported++;
    }
    return { imported, errors };
  });
}
export async function awardJobBadges(
  collegeId: string,
  actorId: string,
  candidates: {
    userId: string;
    badgeId: string;
    source: string;
    periodKey: string;
  }[],
  reason: string,
) {
  const added = await db().userBadge.createManyAndReturn({
    data: candidates,
    skipDuplicates: true,
  });
  await db().auditLog.createMany({
    data: added.map((row) => ({
      collegeId,
      actorId,
      action: "BADGE_AWARDED",
      targetType: "UserBadge",
      targetId: row.userId + ":" + row.badgeId + ":" + row.periodKey,
      reason,
    })),
  });
  return added.length;
}
export function award(
  collegeId: string,
  adminId: string,
  id: string,
  input: z.infer<typeof schema.grant>,
) {
  return atomic(async () => {
    const user = await db().user.findFirst({
      where: { id, collegeId },
      select: { id: true },
    });
    const badge = await db().badge.findUnique({
      where: { key: input.badgeKey },
    });
    if (!user || !badge) return false;
    const result = await db().userBadge.createMany({
      data: [
        {
          userId: id,
          badgeId: badge.id,
          periodKey: input.periodKey ?? "",
          source: "MANUAL",
        },
      ],
      skipDuplicates: true,
    });
    if (result.count)
      await db().auditLog.create({
        data: {
          collegeId,
          actorId: adminId,
          targetId: id,
          action: "BADGE_GRANT",
        },
      });
    return true;
  });
}
