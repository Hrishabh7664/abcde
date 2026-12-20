import argon2 from "argon2";
import {
  collegeEmailSchema,
  type Signup,
  type UserDTO,
  type codes,
} from "@guild/shared/src/auth";
import { verify, issue, type Actor } from "@guild/shared/src/session";
import * as users from "../repositories/users";
export class Denied extends Error {
  constructor(
    readonly code: (typeof codes)[number] = "AUTH_INVALID",
    readonly status = 401,
    readonly publicMessage?: string,
    readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(code);
  }
}
function actor(u: users.Account): Actor {
  return {
    sub: u.id,
    roles: u.roles.map((r) => r.role),
    ver: u.ver,
    collegeId: u.collegeId,
  };
}
export async function signup({ email, password, ...profile }: Signup) {
  await users.insert(
    email,
    profile,
    await argon2.hash(password, { type: argon2.argon2id }),
  );
}
let dummy: Promise<string> | undefined;
export async function login({
  email,
  password,
}: Pick<Signup, "email" | "password">) {
  dummy ??= argon2.hash(crypto.randomUUID());
  const hash = await dummy;
  const user = await users.byEmail(email);
  const ok = await argon2.verify(user?.passwordHash ?? hash, password);
  if (!ok || !user) throw new Denied();
  return actor(user);
}
export async function authorize(
  token: string,
  kind: "access" | "refresh" = "access",
  required: Actor["roles"] = [],
) {
  const claim = await verify(token, kind).catch(() => {
    throw new Denied();
  });
  const user = await users.byActor(claim);
  if (!user || !collegeEmailSchema.safeParse(user.email).success)
    throw new Denied();
  const current = actor(user);
  if (required.length && !required.some((role) => current.roles.includes(role)))
    throw new Denied("FORBIDDEN", 403);
  return { current, user };
}
export async function tokens(current: Actor) {
  return {
    access: await issue(current, "access"),
    refresh: await issue(current, "refresh"),
  };
}
export async function rotate(current: Actor) {
  if (!(await users.bump(current))) throw new Denied();
  return tokens({ ...current, ver: current.ver + 1 });
}
export async function logout(access: string, refresh: string) {
  for (const [token, kind] of [
    [refresh, "refresh"],
    [access, "access"],
  ] as const) {
    if (!token) continue;
    const claim = await verify(token, kind).catch(() => null);
    if (claim && (await users.bump(claim))) break;
  }
}
export function serialize(user: users.Account): UserDTO {
  if (!user.profile) throw new Denied();
  const { fullName, division, branch, admissionYear, bio, avatarUrl } =
    user.profile;
  return {
    id: user.id,
    email: user.email,
    roles: actor(user).roles,
    badges: [],
    profile: {
      fullName,
      division,
      branch: branch as Signup["branch"],
      admissionYear,
      bio,
      avatarUrl,
    },
  };
}
export async function verifyEnrollment(current: Actor, id: string) {
  if (!current.roles.includes("ADMIN")) throw new Denied("FORBIDDEN", 403);
  if (!(await users.confirm(current.collegeId, id)))
    throw new Denied("NOT_FOUND", 404);
}
