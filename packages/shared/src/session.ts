import { jwtVerify, SignJWT } from "jose";
import { z } from "zod";
import { roles } from "./auth";
const claims = z.object({
  sub: z.string().min(1),
  collegeId: z.string().min(1),
  roles: z.array(z.enum(roles)),
  ver: z.number().int(),
});
export type Actor = z.infer<typeof claims>;
type Kind = "access" | "refresh";
export const lifetime = { access: 900, refresh: 30 * 86400 };
function key(kind: Kind) {
  const { JWT_ACCESS_SECRET: a, JWT_REFRESH_SECRET: r } = process.env;
  if (!a || !r || a.length < 32 || r.length < 32 || a === r)
    throw Error("Configure distinct JWT secrets of at least 32 characters");
  return new TextEncoder().encode(kind === "access" ? a : r);
}
export async function issue(actor: Actor, kind: Kind) {
  return new SignJWT(claims.parse(actor))
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setIssuer("campus")
    .setAudience(kind)
    .setExpirationTime(Math.floor(Date.now() / 1000) + lifetime[kind])
    .sign(key(kind));
}
export async function verify(token: string, kind: Kind) {
  const { payload } = await jwtVerify(token, key(kind), {
    algorithms: ["HS256"],
    issuer: "campus",
    audience: kind,
    requiredClaims: ["exp", "iat"],
  });
  return claims.parse(payload);
}
