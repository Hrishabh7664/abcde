import { NextResponse } from "next/server";
import { withRoute, json } from "./routes";
import { id } from "@guild/shared/src/feed";
import { helpful } from "@guild/shared/src/leaderboards";
import { change, SelfHelpful } from "./services/helpful";
import { Denied } from "./services/auth";
function route(method: "GET" | "POST" | "DELETE") {
  return withRoute(
    { auth: "access", userRateLimit: 30 },
    async (_, req, s, c) => {
      const key = id.safeParse((await c.params).id);
      if (!key.success) throw new Denied("NOT_FOUND", 404);
      try {
        const result = await change(s.user, key.data, method);
        return result
          ? json(helpful.parse(result))
          : new NextResponse(null, { status: 204 });
      } catch (e) {
        if (e instanceof SelfHelpful)
          return json(
            {
              error: {
                code: "VALIDATION",
                message: "Cannot mark own comment helpful",
                fieldErrors: { commentId: ["cannot mark own comment helpful"] },
              },
            },
            400,
          );
        throw e;
      }
    },
  );
}
export const GET = route("GET"),
  POST = route("POST"),
  DELETE = route("DELETE");
