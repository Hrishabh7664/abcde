import type { Prisma } from "@prisma/client";
import { badges } from "../packages/shared/src/flair";
export async function seedBadges(tx: Prisma.TransactionClient) {
  for (const badge of badges)
    await tx.badge.upsert({
      where: { key: badge.key },
      create: badge,
      update: badge,
    });
}
