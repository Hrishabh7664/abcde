import type { z } from "zod";
export async function api<T>(
  schema: z.ZodType<T>,
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
  base = "/api/posts",
) {
  const response = await fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok)
    throw Error(
      response.status === 401
        ? "Session expired. Sign in again."
        : response.status === 429
          ? "Too many requests. Try again in a minute."
          : response.status === 409
            ? "You already voted in this poll."
            : response.status === 404
              ? "This post is unavailable."
              : "Request failed. Check your connection and try again.",
    );
  return schema.parse(await response.json());
}
export const message = (e: unknown) =>
  e instanceof Error ? e.message : "Try again.";
