import * as repo from "../repositories/leaderboards";
import type { Account } from "../repositories/users";
import { Denied } from "./auth";
import { summary, snapshot } from "@guild/shared/src/leaderboards";
function admin(user: Account) {
  if (!user.roles.some((r) => r.role === "ADMIN"))
    throw new Denied("FORBIDDEN", 403);
}
export async function recompute(user: Account) {
  admin(user);
  return summary.parse(await repo.recompute(user.collegeId, user.id));
}
export async function inspect(user: Account, board: string) {
  admin(user);
  return read(user, board);
}
export async function read(user: Account, board: string) {
  return snapshot.parse({
    board,
    data: await repo.snapshot(user.collegeId, board),
  });
}
export async function runJob() {
  const result = {
    computed: { academic: 0, community: 0, gaming: 0 },
    badgesAwarded: 0,
  };
  for (const college of await repo.colleges()) {
    const next = await repo.recompute(college.id, "SYSTEM");
    for (const key of ["academic", "community", "gaming"] as const)
      result.computed[key] += next.computed[key];
    result.badgesAwarded += next.badgesAwarded;
  }
  return summary.parse(result);
}
