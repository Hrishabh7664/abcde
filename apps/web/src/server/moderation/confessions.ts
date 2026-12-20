import { reason, identity } from "@campus/shared/src/confessions";
import type { Account } from "../repositories/users";
import { auditedAuthor } from "../repositories/moderation";
import { Denied } from "../services/auth";
export async function deanonymize(user: Account, id: string, input: unknown) {
  if (!user.roles.some((r) => r.role === "MODERATOR" || r.role === "ADMIN"))
    throw new Denied("FORBIDDEN", 403);
  const checked = reason.safeParse(input);
  if (!checked.success) throw new Denied("VALIDATION", 400);
  const result = await auditedAuthor(
    user.collegeId,
    user.id,
    id,
    checked.data.reason,
  );
  if (!result) throw new Denied("NOT_FOUND", 404);
  return identity.parse(result);
}
