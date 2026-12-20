import { runJob } from "../server/services/leaderboards";
import { PrismaClient } from "@prisma/client";
runJob()
  .then((result) => console.info(JSON.stringify(result)))
  .catch(() => {
    console.error("Leaderboard job failed");
    process.exitCode = 1;
  })
  .finally(async () => {
    const client = (
      globalThis as typeof globalThis & { guildDB?: PrismaClient }
    ).guildDB;
    await client?.$disconnect();
  });
