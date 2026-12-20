import ts from "typescript-eslint";
import next from "@next/eslint-plugin-next";
import { fileURLToPath } from "node:url";
export default [
  {
    ignores: [
      "scripts/fixtures/**",
      ".github/modernize/.runtime/**",
      "**/.next/**",
      "**/dist/**",
      "**/next-env.d.ts",
    ],
  },
  ...ts.configs.recommended,
  {
    files: ["apps/web/src/**/*.{ts,tsx}"],
    plugins: { "@next/next": next },
    settings: {
      next: { rootDir: fileURLToPath(new URL("apps/web/", import.meta.url)) },
    },
    rules: {
      ...next.configs.recommended.rules,
      ...next.configs["core-web-vitals"].rules,
    },
  },
];
