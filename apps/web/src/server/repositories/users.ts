import { PrismaClient, Prisma } from "@prisma/client";
import { defaultDomain, type Signup } from "@campus/shared/src/auth";
import type { Actor } from "@campus/shared/src/session";
import { enroll } from "./enrollment";
import { AsyncLocalStorage } from "node:async_hooks";
const domain = process.env.ALLOWED_EMAIL_DOMAIN ?? defaultDomain;
const cols = { roles: true, profile: true } as const;
export type Account = Prisma.UserGetPayload<{ include: typeof cols }>;
const globalStore = globalThis as typeof globalThis & {
  campusDB?: PrismaClient;
};
const transactions = new AsyncLocalStorage<Prisma.TransactionClient>();
const rootClient = () => (globalStore.campusDB ??= new PrismaClient());
export const db = () => transactions.getStore() ?? rootClient();
export function atomic<T>(work: () => Promise<T>) {
  if (transactions.getStore()) return work();
  return rootClient().$transaction((tx) => inTransaction(tx, work));
}
export function inTransaction<T>(
  tx: Prisma.TransactionClient,
  work: () => Promise<T>,
) {
  return transactions.run(tx, work);
}
export const scopeFilter = (collegeId: string) => ({
  collegeId,
  college: { emailDomain: domain },
});
export async function byEmail(email: string) {
  return db().user.findFirst({
    where: { email, college: { emailDomain: domain } },
    include: cols,
  });
}
export async function byActor(actor: Actor) {
  return db().user.findFirst({
    where: { ...scopeFilter(actor.collegeId), id: actor.sub, ver: actor.ver },
    include: cols,
  });
}
export async function insert(
  email: string,
  profile: Omit<Signup, "email" | "password">,
  passwordHash: string,
) {
  if (await byEmail(email)) return;
  try {
    await atomic(async () => {
      const created = await db().user.create({
        data: {
          email,
          passwordHash,
          college: { connect: { emailDomain: domain } },
          roles: { create: { role: "STUDENT" } },
          profile: { create: profile },
        },
        select: { id: true, collegeId: true },
      });
      await enroll(db(), created.collegeId, created.id, profile);
    });
  } catch (e) {
    if (!(
      e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002"
    ))
      throw e;
  }
}
export async function bump(actor: Actor) {
  return (
    (
      await db().user.updateMany({
        where: {
          ...scopeFilter(actor.collegeId),
          id: actor.sub,
          ver: actor.ver,
        },
        data: { ver: { increment: 1 } },
      })
    ).count === 1
  );
}
export async function confirm(collegeId: string, id: string) {
  return (
    (
      await db().user.updateMany({
        where: { ...scopeFilter(collegeId), id },
        data: { emailVerifiedAt: new Date() },
      })
    ).count === 1
  );
}
