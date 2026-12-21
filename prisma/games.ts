import type { Prisma } from "@prisma/client";
export const gameSeeds = [
  {
    key: "chess",
    name: "Chess",
    minPlayers: 2,
    maxPlayers: 2,
    modes: ["standard"],
    available: true,
    comingSoon: false,
  },
  {
    key: "2d_tanks",
    name: "2D Tanks",
    minPlayers: 2,
    maxPlayers: 10,
    modes: ["ffa"],
    available: false,
    comingSoon: false,
  },
  {
    key: "slither",
    name: "Slither",
    minPlayers: 2,
    maxPlayers: 40,
    modes: ["ffa"],
    available: false,
    comingSoon: false,
  },
  {
    key: "paperio",
    name: "Paper.io",
    minPlayers: 2,
    maxPlayers: 40,
    modes: ["ffa"],
    available: false,
    comingSoon: false,
  },
  {
    key: "minimilitia",
    name: "Mini Militia",
    minPlayers: 0,
    maxPlayers: 0,
    modes: [],
    available: false,
    comingSoon: true,
  },
];
export async function seedGames(tx: Prisma.TransactionClient) {
  for (const game of gameSeeds)
    await tx.game.upsert({
      where: { key: game.key },
      create: game,
      update: game,
    });
}
