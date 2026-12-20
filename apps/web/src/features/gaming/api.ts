import type { z } from "zod";
export async function api<T>(
  schema: z.ZodType<T>,
  path: string,
  method = "GET",
  body?: unknown,
) {
  const response = await fetch("/api/gaming/" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw Error(data?.error?.message ?? "Gaming request failed.");
  return schema.parse(data);
}
export const errorMessage = (e: unknown) =>
  e instanceof Error ? e.message : "Request failed.";
