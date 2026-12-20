export class InternalError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function internalFetch(
  path: string,
  body: unknown,
  access?: string,
) {
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  if (!token) throw Error("Missing service token");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Service-Token": token,
  };
  if (access) headers.cookie = "gu_at=" + access;
  const response = await fetch(
    new URL(path, process.env.WEB_URL ?? "http://localhost:3000"),
    {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    },
  );
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new InternalError(
      response.status,
      error?.error?.message ?? "Room request failed",
    );
  }
  return response.json() as Promise<unknown>;
}
