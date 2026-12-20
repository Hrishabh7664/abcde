import { spawnSync } from "node:child_process";
import { parseEnv } from "node:util";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const [command, ...args] = process.argv.slice(2);
const env = process.env;
const secret = () => randomBytes(36).toString("hex");
function load(file) {
  if (!existsSync(file)) return;
  for (const [key, value] of Object.entries(
    parseEnv(readFileSync(file, "utf8")),
  )) {
    if (!env[key] && value) env[key] = value;
  }
}
function run(argv, database = env.DATABASE_URL) {
  const result = spawnSync(process.execPath, [env.npm_execpath, ...argv], {
    env: { ...env, DATABASE_URL: database },
    stdio: "inherit",
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
if (command === "unit") {
  run(["exec", "tsx", "apps/web/tests/run.ts", "--unit", ...args]);
  process.exit(0);
}
load(".env.local");
// Dedicated databases can omit the schema query parameter. Always pin Prisma to the expected schema.
for (const key of ["DATABASE_URL", "TEST_DATABASE_URL"]) {
  if (!env[key]) continue;
  const target = new URL(env[key]);
  if (
    ["/guild_dev", "/guild_test"].includes(target.pathname) &&
    !target.searchParams.has("schema")
  ) {
    target.searchParams.set("schema", target.pathname.slice(1));
    env[key] = target.toString();
  }
}
if (
  command === "setup" ||
  command === "dev" ||
  command === "seed" ||
  command === "prisma"
) {
  if (env.NODE_ENV === "production" || env.RAILWAY_ENVIRONMENT)
    throw Error("Local workflow only");
}
function validated(key, schema) {
  let url;
  try {
    url = new URL(env[key]);
  } catch {
    throw Error("Set " + key + " in .env.local");
  }
  if (
    !["postgresql:", "postgres:"].includes(url.protocol) ||
    url.password === "CHANGE_ME" ||
    url.searchParams.getAll("schema").length !== 1 ||
    url.searchParams.get("schema") !== schema
  ) {
    throw Error(
      key + " must use a dedicated PostgreSQL URL with schema=" + schema,
    );
  }
  return url;
}
const suite = command === "test" || command === "integration";
if (suite && !env.TEST_DATABASE_URL) {
  if (
    env.DATABASE_URL &&
    new URL(env.DATABASE_URL).searchParams.get("schema") === "guild_test"
  ) {
    env.TEST_DATABASE_URL = env.DATABASE_URL;
  } else if (!env.DATABASE_URL) {
    console.log(
      "SKIP PostgreSQL integration tests: no TEST_DATABASE_URL or DATABASE_URL configured.",
    );
    if (command === "test") {
      run(["check:invariants:selftest"]);
      run(["exec", "tsx", "apps/web/tests/run.ts", "--unit", ...args]);
    }
    process.exit(0);
  }
}
const test =
  suite ||
  command === "test:e2e" ||
  (command === "leaderboards" && args.includes("--test"));
const browser = command === "dev" && env.CAMPUS_E2E === "true";
if (browser) {
  if (!env.TEST_DATABASE_URL || env.TEST_DATABASE_URL !== env.DATABASE_URL)
    throw Error("Invalid browser database");
  validated("DATABASE_URL", "guild_test");
}
if (!test && !browser) validated("DATABASE_URL", "guild_dev");
if (test || command === "setup") validated("TEST_DATABASE_URL", "guild_test");
const generated = ".env.campus";
if (command !== "prisma") delete env.SHADOW_DATABASE_URL;
if (command === "setup") {
  if (args.includes("--dry-run")) {
    console.log(
      "Dry run: validated both schema URLs. No writes or child processes.",
    );
    console.log(
      "pnpm install --frozen-lockfile → prisma generate → migrate deploy (guild_dev, guild_test) → pnpm seed",
    );
    process.exit(0);
  }
  if (!existsSync(generated)) {
    const keys = [
      "JWT_ACCESS_SECRET",
      "JWT_REFRESH_SECRET",
      "INTERNAL_SERVICE_TOKEN",
      "ADMIN_PASSWORD",
      "MAINTAINER_PASSWORD",
      "COLLEGE_REP_PASSWORD",
    ];
    writeFileSync(
      generated,
      keys.map((k) => k + "=" + secret()).join("\n") + "\n",
      { mode: 0o600, flag: "wx" },
    );
  }
  if (!parseEnv(readFileSync(generated, "utf8")).COLLEGE_REP_SECOND_PASSWORD) {
    writeFileSync(
      generated,
      "\nCOLLEGE_REP_SECOND_PASSWORD=" + secret() + "\n",
      { flag: "a" },
    );
  }
  run(["install", "--frozen-lockfile"]);
  run(["exec", "prisma", "generate"]);
  for (const db of [env.DATABASE_URL, env.TEST_DATABASE_URL])
    run(["exec", "prisma", "migrate", "deploy"], db);
  run(["seed"]);
  process.exit(0);
}
if (test) {
  env.DATABASE_URL = env.TEST_DATABASE_URL;
  for (const key of [
    "JWT_ACCESS_SECRET",
    "JWT_REFRESH_SECRET",
    "INTERNAL_SERVICE_TOKEN",
  ])
    env[key] = secret();
} else if (command === "seed" || command === "dev") load(generated);
if (command !== "seed") {
  for (const role of [
    "ADMIN",
    "MAINTAINER",
    "COLLEGE_REP",
    "COLLEGE_REP_SECOND",
  ]) {
    delete env[role + "_PASSWORD"];
    delete env[role + "_EMAIL"];
  }
}
if (command === "dev") delete env.TEST_DATABASE_URL;
switch (command) {
  case "dev": {
    const port = env.PORT ?? "3000";
    env.WEB_URL ??= "http://localhost:" + port;
    run([
      "--parallel",
      "--filter",
      "@guild/web",
      "--filter",
      "@guild/realtime",
      "dev",
    ]);
    break;
  }
  case "leaderboards":
    run(["exec", "tsx", "apps/web/src/jobs/compute-leaderboards.ts"]);
    break;
  case "seed":
    run(["exec", "tsx", "prisma/seed.ts"]);
    break;
  case "prisma":
    run(["exec", "prisma", ...args]);
    break;
  case "integration":
    run(["exec", "tsx", "apps/web/tests/run.ts", "--integration", ...args]);
    break;
  case "test":
    run(["check:invariants:selftest"]);
    run(["exec", "tsx", "apps/web/tests/run.ts", ...args]);
    break;
  case "test:e2e":
    run(["exec", "tsx", "prisma/browser.ts"]);
    run([
      "exec",
      "playwright",
      "test",
      "-c",
      "apps/web/playwright.config.ts",
      ...args,
    ]);
    break;
  default:
    throw Error("Unknown workflow");
}
