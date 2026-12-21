export async function getOnlineUsers(fetcher: typeof fetch = fetch) {
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  if (!token) return null;
  try {
    const response = await fetcher(
      new URL(
        "/internal/presence",
        process.env.REALTIME_URL ?? "http://localhost:4000",
      ),
      {
        headers: { "X-Service-Token": token },
        redirect: "error",
        signal: AbortSignal.timeout(2000),
      },
    );
    if (!response.ok) return null;
    const payload: unknown = await response.json();
    if (
      typeof payload !== "object" ||
      payload === null ||
      !("onlineUsers" in payload) ||
      typeof payload.onlineUsers !== "number" ||
      !Number.isInteger(payload.onlineUsers) ||
      payload.onlineUsers < 0
    )
      return null;
    return payload.onlineUsers;
  } catch {
    return null;
  }
}
