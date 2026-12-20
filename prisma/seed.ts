import { PrismaClient } from "@prisma/client";
import {
  academicGroups,
  enroll,
} from "../apps/web/src/server/repositories/enrollment";
import { BRANCH_CODES } from "../packages/shared/src/branches";
import { seedGames } from "./games";
import { seedBadges } from "./badges";
import argon2 from "argon2";
import {
  currentAcademicYearStart,
  parsedCollegeEmail,
  defaultDomain,
  signupSchema,
} from "../packages/shared/src/auth";
async function seed() {
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (
    process.env.NODE_ENV === "production" ||
    url.searchParams.get("schema") !== "guild_dev" ||
    (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
      !url.hostname.endsWith(".neon.tech"))
  )
    throw Error("Only dedicated development schemas may be seeded");
  const emailDomain = process.env.ALLOWED_EMAIL_DOMAIN ?? defaultDomain;
  const entries = await Promise.all(
    (["ADMIN", "MAINTAINER", "COLLEGE_REP", "COLLEGE_REP_SECOND"] as const).map(
      async (key) => {
        const role = key === "COLLEGE_REP_SECOND" ? "COLLEGE_REP" : key;
        const email =
          process.env[key + "_EMAIL"] ||
          "local." +
            key.toLowerCase().replaceAll("_", "") +
            "_it_" +
            currentAcademicYearStart() +
            "@" +
            emailDomain;
        const parsed = parsedCollegeEmail.parse(email);
        const input = signupSchema.parse({
          email,
          password: process.env[key + "_PASSWORD"],
          fullName: "Local " + key,
          branch: parsed.branch,
          admissionYear: parsed.admissionYear,
          division: "A",
        });
        const { password, email: address, ...profile } = input;
        return {
          email: address,
          role,
          profile,
          passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
        };
      },
    ),
  );
  if (new Set(entries.map((e) => e.email)).size !== entries.length)
    throw Error("Use distinct synthetic accounts");
  const db = new PrismaClient();
  try {
    await db.$transaction(
      async (tx) => {
        await seedBadges(tx);
        await seedGames(tx);
        const college = await tx.college.upsert({
          where: { emailDomain },
          create: { emailDomain, name: "TSDCEM" },
          update: {},
        });
        await tx.community.createMany({
          data: BRANCH_CODES.flatMap((branch) =>
            academicGroups({
              branch,
              admissionYear: currentAcademicYearStart(),
              division: "A",
            }).map((g) => ({ ...g, collegeId: college.id })),
          ),
          skipDuplicates: true,
        });
        for (const { email, profile, passwordHash, role } of entries) {
          const collegeId = college.id;
          const existing = await tx.user.findUnique({
            where: { collegeId_email: { collegeId, email } },
            include: { roles: true },
          });
          if (existing) {
            if (!existing.roles.some((item) => item.role === role))
              throw Error("Refusing to elevate existing user");
            continue;
          }
          await tx.user.create({
            data: {
              email,
              passwordHash,
              collegeId,
              profile: { create: profile },
              roles: { create: [{ role: "STUDENT" }, { role }] },
            },
          });
        }
        const students = await tx.studentProfile.findMany({
          where: { user: { collegeId: college.id } },
        });
        for (const profile of students)
          await enroll(tx, college.id, profile.userId, profile);
      },
      { timeout: 30000 },
    );
  } finally {
    await db.$disconnect();
  }
}
seed().catch(() => {
  console.error(
    "Local seed failed. Check local database and four distinct fixture credentials.",
  );
  process.exitCode = 1;
});
