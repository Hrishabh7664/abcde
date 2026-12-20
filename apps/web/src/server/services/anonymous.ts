import type { Account } from "../repositories/users";
import * as repo from "../repositories/anonymous";
import { Denied } from "./auth";
export async function forPost(user: Account, requested?: boolean) {
  if (!requested) return undefined;
  const name = await repo.getSecret(user.collegeId, user.id);
  if (!name)
    throw new Denied("VALIDATION", 400, "no secret name set on profile", {
      useSecretName: ["no secret name set on profile"],
    });
  return name;
}
export async function claim(user: Account, name: string | null) {
  const result = await repo.claim(user.collegeId, user.id, name);
  if (result === "missing") throw new Denied("NOT_FOUND", 404);
  if (result !== "ok") {
    const message =
      result === "real-name"
        ? "cannot impersonate a real user's name"
        : "secret name already taken";
    throw new Denied("CONFLICT", 409, message, { secretName: [message] });
  }
  return { secretName: name };
}
