import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { timingSafeEqual } from "node:crypto";
import { loginSchema, signupSchema } from "@guild/shared/src/auth";
import { lifetime, type Actor } from "@guild/shared/src/session";
import * as auth from "./services/auth";
import { limit } from "./services/limits";
export const json = (data: unknown, status = 200) =>
  NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const cookieNames = { access: "gu_at", refresh: "gu_rt" } as const;
type Session = Awaited<ReturnType<typeof auth.authorize>>;
type Options<T> = {
  auth?: "access" | "refresh";
  roles?: Actor["roles"];
  schema?: z.ZodType<T, z.ZodTypeDef, unknown>;
  rateLimit?: number;
  internal?: boolean;
  userRateLimit?: number;
  academicImport?: boolean;
};
type Context = { params: Promise<{ id?: string }> };
function checkInternal(req: NextRequest) {
  const expected = process.env.INTERNAL_SERVICE_TOKEN;
  const actual = Buffer.from(
    req.headers.get("x-service-token")
      ? "Bearer " + req.headers.get("x-service-token")
      : (req.headers.get("authorization") ?? ""),
  );
  const bearer = Buffer.from("Bearer " + expected);
  if (
    !expected ||
    expected.length < 32 ||
    actual.length !== bearer.length ||
    !timingSafeEqual(actual, bearer)
  )
    throw new auth.Denied("FORBIDDEN", 403);
}
async function readJson(req: NextRequest, academicImport = false) {
  const reader = req.body?.getReader();
  if (!reader) return null;
  const limit = academicImport
    ? 1100000
    : req.nextUrl.pathname === "/api/posts"
      ? 7100000
      : 64000;
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) {
      await reader.cancel();
      throw new auth.Denied("VALIDATION", 400);
    }
    chunks.push(value);
  }
  try {
    const bytes = Buffer.concat(chunks);
    if (
      academicImport &&
      req.headers.get("content-type")?.startsWith("multipart/form-data")
    ) {
      const form = await new Response(bytes, {
        headers: { "content-type": req.headers.get("content-type")! },
      }).formData();
      const file = form.get("file");
      if (!(file instanceof File) || file.size > 1048576) return null;
      const lines = (await file.text())
        .replace(/^\uFEFF/, "")
        .trim()
        .split(/\r?\n/);
      if (lines.shift()?.trim() !== "email,semester,gpaOrPercent") return null;
      return lines.map((line) => {
        const cells = line
          .split(",")
          .map((v) => v.trim().replace(/^"(.*)"$/, "$1"));
        if (cells.length !== 3) return null;
        return {
          email: cells[0],
          semester: cells[1] ? Number(cells[1]) : null,
          gpaOrPercent: cells[2] ? Number(cells[2]) : null,
        };
      });
    }
    if (academicImport && bytes.length > 1048576) return null;
    return JSON.parse(bytes.toString("utf8")) as unknown;
  } catch {
    return null;
  }
}
export function withRoute<T = undefined>(
  opts: Options<T>,
  handler: (
    input: T,
    req: NextRequest,
    session: Session,
    ctx: Context,
  ) => Promise<NextResponse>,
) {
  return async (req: NextRequest, ctx: Context) => {
    try {
      if (opts.internal) checkInternal(req);
      if (req.method !== "GET" && !opts.internal) {
        const origin = req.headers.get("origin");
        if (origin && origin !== (process.env.WEB_URL ?? req.nextUrl.origin))
          throw new auth.Denied("FORBIDDEN", 403);
      }
      const token = (name: keyof typeof cookieNames) =>
        req.cookies.get(cookieNames[name])?.value ?? "";
      if (opts.rateLimit)
        await limit(
          "auth:" +
            (process.env.TRUST_PROXY === "true"
              ? (req.headers.get("x-real-ip") ?? "local")
              : "local"),
          opts.rateLimit,
        );
      const session = opts.auth
        ? await auth.authorize(token(opts.auth), opts.auth, opts.roles)
        : undefined;
      if (session && !opts.rateLimit) await limit(session.current.sub, 60);
      if (session && opts.userRateLimit)
        await limit(
          session.current.sub +
            ":" +
            (req.nextUrl.pathname.endsWith("/helpful")
              ? "/api/comments/helpful"
              : req.nextUrl.pathname),
          opts.userRateLimit,
        );
      let input: T | undefined;
      if (opts.schema) {
        const body: unknown =
          req.method === "GET"
            ? Object.fromEntries(req.nextUrl.searchParams)
            : await readJson(req, opts.academicImport);
        const result = opts.schema.safeParse(body);
        if (!result.success)
          return json(
            {
              error: {
                code: "VALIDATION",
                message: "Check the supplied fields.",
                fieldErrors: result.error.flatten().fieldErrors,
              },
            },
            400,
          );
        input = result.data;
      }
      return await handler(input as T, req, session!, ctx);
    } catch (e) {
      if (e instanceof auth.Denied)
        return json(
          {
            error: {
              code: e.code,
              message: e.publicMessage ?? "Request denied.",
              ...(e.fieldErrors ? { fieldErrors: e.fieldErrors } : {}),
            },
          },
          e.status,
        );
      console.error("Request unavailable");
      return json(
        { error: { code: "AUTH_INVALID", message: "Service unavailable." } },
        503,
      );
    }
  };
}
function cookies(pair?: { access: string; refresh: string }) {
  const res = json({ ok: true });
  for (const name of ["access", "refresh"] as const)
    res.cookies.set(cookieNames[name], pair?.[name] ?? "", {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: pair ? lifetime[name] : 0,
    });
  return res;
}
export const signup = withRoute(
  { schema: signupSchema, rateLimit: 10 },
  async (data) => {
    await auth.signup(data);
    return json({ ok: true }, 201);
  },
);
export const login = withRoute(
  { schema: loginSchema, rateLimit: 10 },
  async (data) => cookies(await auth.tokens(await auth.login(data))),
);
export const refresh = withRoute(
  { auth: "refresh", rateLimit: 10 },
  async (_, req, session) => cookies(await auth.rotate(session.current)),
);
export const logout = withRoute({ rateLimit: 10 }, async (_, req) => {
  await auth.logout(
    req.cookies.get("gu_at")?.value ?? "",
    req.cookies.get("gu_rt")?.value ?? "",
  );
  return cookies();
});
export const me = withRoute({ auth: "access" }, async (_, req, session) =>
  json(auth.serialize(session.user)),
);
export const verification = withRoute(
  { auth: "access", roles: ["ADMIN"] },
  async (_, req, session, ctx) => {
    const { id } = await ctx.params;
    if (!id) throw new auth.Denied("NOT_FOUND", 404);
    await auth.verifyEnrollment(session.current, id);
    return json({ ok: true });
  },
);
export const ping = withRoute({ internal: true }, async () =>
  json({ ok: true }),
);
export const presence = withRoute(
  { internal: true, auth: "access" },
  async (_, req, session) => json({ id: session.current.sub }),
);
