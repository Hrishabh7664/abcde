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
const args = process.argv.slice(2);
const filterIndex = args.indexOf("--filter");
const filter = filterIndex === -1 ? "" : args[filterIndex + 1];
if (filter === undefined) throw Error("--filter requires a test name");
function isIntegration(path: string) {
  return (
    path.endsWith(".integration.test.ts") ||
    path === join("apps", "web", "tests", "auth.test.ts")
  );
}
const files = ["apps", "packages"].flatMap(find).filter((path) => {
  if (!path.includes(filter)) return false;
  if (args.includes("--unit")) return !isIntegration(path);
  if (args.includes("--integration")) return isIntegration(path);
  return true;
});
if (!files.length) throw Error("No matching tests");
const result = spawnSync(
  process.execPath,
  [
    "--import",
    "tsx",
    "--test",
    "--test-concurrency=1",
    "--test-reporter=spec",
    ...files,
  ],
  { stdio: "inherit" },
);
process.exitCode = result.status ?? 1;
