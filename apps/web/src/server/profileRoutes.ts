import { secretNameInput, secretNameResult } from "@guild/shared/src/anonymous";
import { claim } from "./services/anonymous";
import { getSecret } from "./repositories/anonymous";
import * as schema from "@guild/shared/src/profile";
import { id } from "@guild/shared/src/feed";
import { json, withRoute } from "./routes";
import * as service from "./services/profile";
import { Denied } from "./services/auth";
const auth = "access";
export const get = withRoute({ auth, schema: schema.query }, async (q, _, s) =>
  json(await service.view(s.user, q.userId)),
);
export const getAcademic = withRoute({ auth }, async (_, req, s) => {
  owner(req, s.user);
  return json(await service.view(s.user));
});
function owner(
  req: import("next/server").NextRequest,
  user: Parameters<typeof service.assertCanEditProfile>[0],
) {
  service.assertCanEditProfile(
    user,
    req.nextUrl.searchParams.get("userId") ?? undefined,
  );
}
export const edit = withRoute(
  { auth, schema: schema.edit, userRateLimit: 10 },
  async (input, req, s) => {
    owner(req, s.user);
    return json(await service.edit(s.user, input));
  },
);
export const academic = withRoute(
  { auth, schema: schema.academic, userRateLimit: 5 },
  async (input, req, s) => {
    owner(req, s.user);
    return json(await service.academic(s.user, input));
  },
);
export const privacy = withRoute(
  { auth, schema: schema.privacy, userRateLimit: 10 },
  async (input, req, s) => {
    owner(req, s.user);
    return json(await service.edit(s.user, input));
  },
);
export const award = withRoute(
  { auth, roles: ["ADMIN"], schema: schema.grant },
  async (input, _, s, c) => {
    const key = id.safeParse((await c.params).id);
    if (!key.success) throw new Denied("NOT_FOUND", 404);
    return json(await service.award(s.user, key.data, input));
  },
);
export const getSecretName = withRoute({ auth }, async (_, req, s) => {
  owner(req, s.user);
  return json(
    secretNameResult.parse({
      secretName: await getSecret(s.user.collegeId, s.user.id),
    }),
  );
});
export const secretName = withRoute(
  { auth, schema: secretNameInput, userRateLimit: 10 },
  async (input, req, s) => {
    owner(req, s.user);
    return json(secretNameResult.parse(await claim(s.user, input.secretName)));
  },
);
export const imports = withRoute(
  {
    auth,
    roles: ["ADMIN"],
    schema: schema.importInput,
    userRateLimit: 5,
    academicImport: true,
  },
  async (input, _, s) => json(await service.imports(s.user, input)),
);
