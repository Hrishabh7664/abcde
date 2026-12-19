import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
function find(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory())
      return ["node_modules", ".next", "dist"].includes(e.name)
        ? []
        : find(path);
    return path.endsWith(".test.ts") ? [path] : [];
  });
}
const [, , option, filter] = process.argv;
const files = ["apps", "packages"]
  .flatMap(find)
  .filter(
    (path) =>
      option !== "--unit" ||
      !path.endsWith(join("web", "tests", "auth.test.ts")),
  )
  .filter((path) => option !== "--filter" || path.includes(filter));
if (!files.length) throw Error("No matching tests");
const result = spawnSync(
  process.execPath,
  ["--import", "tsx", "--test", "--test-reporter=spec", ...files],
  { stdio: "inherit" },
);
process.exitCode = result.status ?? 1;
