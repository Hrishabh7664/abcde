import { PrismaClient } from "@prisma/client";
import { seedGames } from "./games";
import { seedBadges } from "./badges";
import { seedLeaderboardFixtures } from "./leaderboard-fixtures";
import argon2 from "argon2";
import {
  currentAcademicYearStart,
  defaultDomain,
} from "../packages/shared/src/auth";
async function prepare() {
  const url = process.env.TEST_DATABASE_URL;
  if (
    !url ||
    url !== process.env.DATABASE_URL ||
    new URL(url).searchParams.get("schema") !== "guild_test"
  )
    throw Error("Invalid test database");
  const client = new PrismaClient({ datasourceUrl: url });
  try {
    await seedBadges(client);
    await seedGames(client);
    const college = await client.college.upsert({
      where: { emailDomain: defaultDomain },
      create: { name: "Synthetic", emailDomain: defaultDomain },
      update: {},
    });
    const admissionYear = currentAcademicYearStart();
    const email =
      "corner.representative_it_" + admissionYear + "@" + defaultDomain;
    const collegeId = college.id;
    await client.user.upsert({
      where: {
        collegeId_email: {
          collegeId,
          email: "profile.admin_it_" + admissionYear + "@" + defaultDomain,
        },
      },
      update: {},
      create: {
        collegeId,
        email: "profile.admin_it_" + admissionYear + "@" + defaultDomain,
        passwordHash: await argon2.hash("Synthetic-Profile-123"),
        profile: {
          create: {
            admissionYear,
            branch: "it",
            division: "A",
            fullName: "Test Admin",
          },
        },
        roles: { create: [{ role: "STUDENT" }, { role: "ADMIN" }] },
      },
    });
    await client.user.upsert({
      where: {
        collegeId_email: {
          collegeId,
          email: "tech.maintainer_it_" + admissionYear + "@" + defaultDomain,
        },
      },
      update: {},
      create: {
        collegeId,
        email: "tech.maintainer_it_" + admissionYear + "@" + defaultDomain,
        passwordHash: await argon2.hash("Synthetic-Tech-123"),
        profile: {
          create: {
            admissionYear,
            branch: "it",
            division: "A",
            fullName: "Test Maintainer",
          },
        },
        roles: { create: [{ role: "STUDENT" }, { role: "MAINTAINER" }] },
      },
    });
    await client.user.upsert({
      where: { collegeId_email: { collegeId, email } },
      update: {},
      create: {
        email,
        collegeId,
        passwordHash: await argon2.hash("Synthetic-Corner-123"),
        profile: {
          create: {
            admissionYear,
            fullName: "Test Representative",
            branch: "it",
            division: "A",
          },
        },
        roles: { create: [{ role: "STUDENT" }, { role: "COLLEGE_REP" }] },
      },
    });
    await seedLeaderboardFixtures(client, collegeId);
    const competitionUsers = [];
    for (const [local, fullName, password, host] of [
      [
        "competition.host",
        "Competition Host",
        "Synthetic-Competition-123",
        true,
      ],
      ["competition.a", "Competition A", "Synthetic-Competition-123", false],
      ["gaming.winner", "Gaming winner", "Synthetic-Gaming-123", false],
      ["competition.c", "Competition C", "Synthetic-Competition-123", false],
      ["competition.d", "Competition D", "Synthetic-Competition-123", false],
      ["recovery.host", "Recovery Host", "Synthetic-Competition-123", true],
      ["recovery.e", "Recovery E", "Synthetic-Competition-123", false],
      ["recovery.f", "Recovery F", "Synthetic-Competition-123", false],
    ] as const) {
      const email = local + "_it_" + admissionYear + "@" + defaultDomain;
      competitionUsers.push(
        await client.user.upsert({
          where: { collegeId_email: { collegeId, email } },
          update: {},
          create: {
            collegeId,
            email,
            passwordHash: await argon2.hash(password),
            profile: {
              create: { admissionYear, branch: "it", division: "A", fullName },
            },
            roles: {
              create: [
                { role: "STUDENT" },
                ...(host ? [{ role: "MAINTAINER" as const }] : []),
              ],
            },
          },
        }),
      );
    }
    for (const group of [
      competitionUsers.slice(0, 5),
      competitionUsers.slice(5),
    ])
      for (const player of group.slice(1)) {
        const [userAId, userBId] = [group[0].id, player.id].sort();
        await client.friendship.upsert({
          where: { userAId_userBId: { userAId, userBId } },
          create: { userAId, userBId },
          update: {},
        });
      }
  } finally {
    await client.$disconnect();
  }
}
prepare().catch(() => {
  console.error(
    "Could not prepare the browser test schema. Run pnpm run setup.",
  );
  process.exitCode = 1;
});
