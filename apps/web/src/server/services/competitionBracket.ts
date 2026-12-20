import { randomUUID } from "node:crypto";
import type { Slot } from "../repositories/competition";
export function bracket(
  players: string[],
  format: "SINGLE_ELIM" | "ROUND_ROBIN",
): Slot[] {
  function row(round: number, slot: number, isThirdPlace = false): Slot {
    return {
      id: randomUUID(),
      round,
      slot,
      isThirdPlace,
      playerAId: null,
      playerBId: null,
      winnerNextMatchId: null,
      winnerNextSlot: null,
      loserNextMatchId: null,
      loserNextSlot: null,
    };
  }
  if (format === "ROUND_ROBIN") {
    return [
      [0, 1],
      [1, 2],
      [0, 2],
    ].map(([a, b], index) => ({
      ...row(1, index + 1),
      playerAId: players[a],
      playerBId: players[b],
    }));
  }
  const rounds = Math.ceil(Math.log2(players.length)),
    size = 2 ** rounds;
  const levels = Array.from({ length: rounds }, (_, r) =>
    Array.from({ length: size / 2 ** (r + 1) }, (_, i) => row(r + 1, i + 1)),
  );
  const third = players.length >= 4 ? row(rounds, 2, true) : null;
  const pairs = levels[0].length,
    full = players.length - pairs;
  let cursor = 0;
  for (let i = 0; i < pairs; i++) {
    levels[0][i].playerAId = players[cursor++];
    if (i < full) levels[0][i].playerBId = players[cursor++];
  }
  for (let r = 0; r < rounds - 1; r++)
    for (const [i, m] of levels[r].entries()) {
      m.winnerNextMatchId = levels[r + 1][Math.floor(i / 2)].id;
      m.winnerNextSlot = (i % 2) + 1;
      if (third && r === rounds - 2) {
        m.loserNextMatchId = third.id;
        m.loserNextSlot = i + 1;
      }
    }
  return [...levels.flat(), ...(third ? [third] : [])];
}
