import { withRoute, json } from "./routes";
import * as service from "./services/leaderboards";
import { query } from "@guild/shared/src/leaderboards";
export const recompute = withRoute(
  { auth: "access", roles: ["ADMIN"], userRateLimit: 5 },
  async (_, req, s) => json(await service.recompute(s.user)),
);
export const snapshot = withRoute(
  { auth: "access", roles: ["ADMIN"], schema: query },
  async (q, _, s) => json(await service.inspect(s.user, q.board)),
);
