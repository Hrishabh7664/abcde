import { Prisma } from "@prisma/client";
import {
  BRANCH_CODES,
  currentAcademicYearStart,
} from "@guild/shared/src/branches";
import { db, atomic } from "./users";
import { badgeSelect, flairs } from "./profile";
import { academicYearFromAdmission } from "@guild/shared/src/auth";
import type { Row } from "@guild/shared/src/leaderboards";
const sql = Prisma.sql;
type Ranked = {
  board: string;
  userId: string;
  value: Prisma.Decimal;
  rank: number;
  verified: boolean;
};
type Candidate = { userId: string; key: string };
export const colleges = () => db().college.findMany({ select: { id: true } });
function academicBase(collegeId: string) {
  return sql`
 SELECT u.id AS "userId",p.branch,${currentAcademicYearStart()}-p."admissionYear"+1 AS year,
 COALESCE(record."gpaOrPercent",self.sgpa) AS value,record.id IS NOT NULL AS verified
 FROM "User" u JOIN "StudentProfile" p ON p."userId"=u.id
 LEFT JOIN LATERAL (SELECT a.id,a."gpaOrPercent" FROM "AcademicRecord" a WHERE a."userId"=u.id ORDER BY a."verifiedAt" DESC,a.semester DESC,a.id DESC LIMIT 1) record ON true
 LEFT JOIN "StudentAcademicSelfReport" self ON self."userId"=u.id
 WHERE u."collegeId"=${collegeId} AND COALESCE(record."gpaOrPercent",self.sgpa) IS NOT NULL`;
}
async function academic(collegeId: string) {
  const base = academicBase(collegeId);
  const rows = await db().$queryRaw<Ranked[]>`
 WITH base AS (${base}), expanded AS (
 SELECT "userId",value,verified,'ACADEMIC_ALL_TIME' AS board FROM base
 UNION ALL SELECT "userId",value,verified,'ACADEMIC_BRANCH_'||branch||'_ALL_TIME' FROM base
 UNION ALL SELECT "userId",value,verified,'ACADEMIC_YEAR_'||year||'_ALL_TIME' FROM base WHERE year BETWEEN 1 AND CASE WHEN branch='mca' THEN 2 ELSE 4 END
 ), ranked AS (SELECT *,row_number() OVER(PARTITION BY board ORDER BY value DESC,"userId" ASC)::int AS rank FROM expanded)
 SELECT * FROM ranked WHERE rank<=50`;
  const awards = await db().$queryRaw<Candidate[]>`
 WITH base AS (${base}), eligible AS (
 SELECT "userId",row_number() OVER(ORDER BY value DESC,"userId") AS overall,row_number() OVER(PARTITION BY branch ORDER BY value DESC,"userId") AS branch FROM base WHERE verified)
 SELECT "userId",'campus_elite' AS key FROM eligible WHERE overall<=50
 UNION ALL SELECT "userId",'academic_excellence' FROM eligible WHERE branch<=10`;
  return { rows, awards };
}
export const weights = {
  helpful: 3,
  accepted: 5,
  quality: 0.5,
  cap: 20,
  minimumLength: 50,
  helpfulBadge: 5,
} as const;
function helpfulCounts(collegeId: string) {
  return sql`SELECT c."authorId" AS "userId",count(*)::int AS marks FROM "HelpfulMark" h JOIN "Comment" c ON c.id=h."commentId" JOIN "Post" p ON p.id=c."postId" JOIN "User" voter ON voter.id=h."userId"
 WHERE p."collegeId"=${collegeId} AND voter."collegeId"=${collegeId} AND h."userId"<>c."authorId" AND c."deletedAt" IS NULL AND NOT c."isAnonymous" AND p."deletedAt" IS NULL AND p.status='ACTIVE' AND p.type<>'CONFESSION' AND NOT p."isAnonymous" GROUP BY c."authorId"`;
}
async function community(collegeId: string) {
  const marks = helpfulCounts(collegeId);
  const rows = await db().$queryRaw<Ranked[]>`
 WITH helpful AS (${marks}), accepted AS (
 SELECT r."repUserId" AS "userId",count(*)::int AS responses FROM "OfficialResponse" r JOIN "QuestionMeta" q ON q."postId"=r."postId" JOIN "Post" p ON p.id=q."postId"
 WHERE p."collegeId"=${collegeId} AND p."deletedAt" IS NULL AND p.status='ACTIVE' AND q.status='RESOLVED' AND r."isVerified" GROUP BY r."repUserId"
 ), quality AS (
 SELECT p."authorId" AS "userId",sum(least(coalesce(v.net,0),${weights.cap})*${weights.quality}::numeric) AS points
 FROM "Post" p LEFT JOIN LATERAL (SELECT sum(v.value) AS net FROM "Vote" v JOIN "User" voter ON voter.id=v."userId" WHERE v."targetType"='POST' AND v."targetId"=p.id AND v."userId"<>p."authorId" AND voter."collegeId"=p."collegeId") v ON true
 WHERE p."collegeId"=${collegeId} AND p."deletedAt" IS NULL AND p.status='ACTIVE' AND p.type<>'CONFESSION' AND NOT p."isAnonymous" AND length(p.body)>=${weights.minimumLength}
 GROUP BY p."authorId"
 ), scores AS (
 SELECT u.id AS "userId",coalesce(h.marks,0)*${weights.helpful}+coalesce(a.responses,0)*${weights.accepted}+coalesce(q.points,0) AS value
 FROM "User" u LEFT JOIN helpful h ON h."userId"=u.id LEFT JOIN accepted a ON a."userId"=u.id LEFT JOIN quality q ON q."userId"=u.id WHERE u."collegeId"=${collegeId}
 ), ranked AS (SELECT "userId",value,'COMMUNITY_ALL_TIME' AS board,false AS verified,row_number() OVER(ORDER BY value DESC,"userId")::int AS rank FROM scores WHERE value>0)
 SELECT * FROM ranked WHERE rank<=50 ORDER BY rank`;
  const helpful = await db().$queryRaw<
    Candidate[]
  >`SELECT "userId",'helpful_student' AS key FROM (${marks}) h WHERE marks>=${weights.helpfulBadge}`;
  return {
    rows,
    awards: [
      ...rows
        .filter((r) => r.rank <= 20)
        .map((r) => ({ userId: r.userId, key: "community_contributor" })),
      ...helpful,
    ],
  };
}
async function gaming(collegeId: string) {
  const [exists] = await db().$queryRaw<
    { present: boolean }[]
  >`SELECT to_regclass('"GameStat"') IS NOT NULL AS present`;
  if (!exists.present) return [];
  return db().$queryRaw<
    Ranked[]
  >`WITH scores AS (SELECT g."userId",sum(g.wins)::numeric AS value FROM "GameStat" g JOIN "User" u ON u.id=g."userId" WHERE u."collegeId"=${collegeId} GROUP BY g."userId"), ranked AS (SELECT "userId",value,'GAMING_OVERALL_ALL_TIME' AS board,false AS verified,row_number() OVER(ORDER BY value DESC,"userId")::int AS rank FROM scores) SELECT * FROM ranked WHERE rank<=50`;
}
const boardKeys = [
  "ACADEMIC_ALL_TIME",
  ...BRANCH_CODES.map((b) => "ACADEMIC_BRANCH_" + b + "_ALL_TIME"),
  ...[1, 2, 3, 4].map((y) => "ACADEMIC_YEAR_" + y + "_ALL_TIME"),
  "COMMUNITY_ALL_TIME",
  "GAMING_OVERALL_ALL_TIME",
];
export function recompute(collegeId: string, actorId: string) {
  return atomic(async () => {
    await db()
      .$queryRaw`SELECT id FROM "College" WHERE id=${collegeId} FOR UPDATE`;
    const a = await academic(collegeId),
      c = await community(collegeId),
      g = await gaming(collegeId);
    await db().leaderboardSnapshot.deleteMany({
      where: { collegeId, board: { in: boardKeys } },
    });
    const computedAt = new Date();
    await db().leaderboardSnapshot.createMany({
      data: [...a.rows, ...c.rows, ...g].map((r) => ({
        ...r,
        collegeId,
        computedAt,
      })),
    });
    const badges = await db().badge.findMany({
      where: {
        key: {
          in: [
            "campus_elite",
            "academic_excellence",
            "community_contributor",
            "helpful_student",
          ],
        },
      },
    });
    const ids = new Map(badges.map((b) => [b.key, b.id]));
    const candidates = [...a.awards, ...c.awards].map((r) => {
      const badgeId = ids.get(r.key);
      if (!badgeId) throw Error("Required badge seed missing");
      return { userId: r.userId, badgeId, source: "JOB", periodKey: "" };
    });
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
        reason: "job",
      })),
    });
    return {
      computed: {
        academic: a.rows.filter((r) => r.board === "ACADEMIC_ALL_TIME").length,
        community: c.rows.length,
        gaming: g.length,
      },
      badgesAwarded: added.length,
    };
  });
}
export async function snapshot(
  collegeId: string,
  board: string,
): Promise<Row[]> {
  const rows = await db().leaderboardSnapshot.findMany({
    where: { collegeId, board, user: { collegeId } },
    orderBy: { rank: "asc" },
    take: 50,
    include: { user: { select: { profile: true, ...badgeSelect } } },
  });
  return rows.map((row) => ({
    userId: row.userId,
    rank: row.rank,
    value: Number(row.value),
    verified: row.verified,
    computedAt: row.computedAt.toISOString(),
    name: row.user.profile?.fullName ?? "Student",
    avatarUrl: row.user.profile?.avatarUrl ?? null,
    branch: row.user.profile?.branch ?? "",
    year: row.user.profile
      ? academicYearFromAdmission(
          row.user.profile.admissionYear,
          row.user.profile.branch,
        )
      : null,
    badges: flairs(row.user),
  }));
}
