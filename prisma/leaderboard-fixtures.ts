import type { PrismaClient } from "@prisma/client";
import argon2 from "argon2";
import {
  currentAcademicYearStart,
  defaultDomain,
} from "../packages/shared/src/auth";
export async function seedLeaderboardFixtures(
  db: PrismaClient,
  collegeId: string,
) {
  const year = currentAcademicYearStart();
  const admin = await db.user.findUniqueOrThrow({
    where: {
      collegeId_email: {
        collegeId,
        email: "profile.admin_it_" + year + "@" + defaultDomain,
      },
    },
  });
  const hash = await argon2.hash("Synthetic-Ranking-123");
  const users = [];
  for (let i = 0; i < 6; i++) {
    const email =
      "ranking." +
      String.fromCharCode(97 + i) +
      "_it_" +
      year +
      "@" +
      defaultDomain;
    const user = await db.user.upsert({
      where: { collegeId_email: { collegeId, email } },
      update: {},
      create: {
        email,
        collegeId,
        passwordHash: hash,
        roles: { create: { role: "STUDENT" } },
        profile: {
          create: {
            fullName: "Ranking Student " + String.fromCharCode(65 + i),
            branch: "it",
            admissionYear: year,
            division: "A",
          },
        },
      },
    });
    users.push(user);
    if (i === 5)
      await db.studentAcademicSelfReport.upsert({
        where: { userId: user.id },
        create: { userId: user.id, sgpa: 9.99 },
        update: { sgpa: 9.99 },
      });
    else
      await db.academicRecord.upsert({
        where: { userId_semester: { userId: user.id, semester: 2 } },
        create: {
          userId: user.id,
          semester: 2,
          gpaOrPercent: 9.8 - i * 0.2,
          verifiedById: admin.id,
        },
        update: { gpaOrPercent: 9.8 - i * 0.2 },
      });
  }
  const post = await db.post.upsert({
    where: { id: "ranking-fixture-" + year },
    update: {},
    create: {
      id: "ranking-fixture-" + year,
      collegeId,
      authorId: users[0].id,
      type: "TEXT",
      body: "Synthetic ranking fixture for helpful comments and verified student recognition.",
      visibility: "COLLEGE",
      branch: "it",
      academicYear: 1,
      division: "A",
    },
  });
  for (let i = 0; i < 3; i++) {
    const comment = await db.comment.upsert({
      where: { id: post.id + "-" + i },
      update: {},
      create: {
        id: post.id + "-" + i,
        postId: post.id,
        authorId: users[i].id,
        body: "Synthetic helpful comment",
      },
    });
    await db.helpfulMark.createMany({
      data: users
        .slice(3, 6)
        .map((u) => ({ userId: u.id, commentId: comment.id })),
      skipDuplicates: true,
    });
  }
  await db.post.update({ where: { id: post.id }, data: { commentCount: 3 } });
}
