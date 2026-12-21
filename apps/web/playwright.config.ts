import { defineConfig } from "@playwright/test";

import { existsSync } from "node:fs";

const baseURL = "http://localhost:3217";
export default defineConfig({
  testDir: "./tests/browser",
  timeout: 120000,
  workers: 1,
  use: {
    baseURL,
    channel: existsSync("C:/Program Files/Google/Chrome/Application/chrome.exe")
      ? "chrome"
      : undefined,
  },
  webServer: {
    command: "pnpm -w dev",

    url: baseURL + "/login",
    timeout: 150000,
    env: {
      NEXT_TELEMETRY_DISABLED: "1",
      PORT: "3217",
      REALTIME_PORT: "4217",
      REALTIME_URL: "http://localhost:4217",
      REALTIME_PUBLIC_URL: "http://localhost:4217",
      CAMPUS_E2E: "true",
      // The isolated test server simulates a proxy so separate students have independent quotas.
      TRUST_PROXY: "true",
      WEB_URL: baseURL,
      ALLOWED_EMAIL_DOMAIN: "tsdcem.ac.in",
    },
  },
});
