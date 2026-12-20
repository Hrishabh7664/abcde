import { test, expect } from "@playwright/test";
import {
  currentAcademicYearStart,
  defaultDomain,
} from "../../../../packages/shared/src/auth";
test("Leaderboards: verified badges, self-reported labels, community and gaming tabs", async ({
  page,
}) => {
  const year = currentAcademicYearStart(),
    headers = { "x-real-ip": "192.0.2.77" };
  const admin = {
    email: "profile.admin_it_" + year + "@" + defaultDomain,
    password: "Synthetic-Profile-123",
  };
  expect(
    (await page.request.post("/api/auth/login", { headers, data: admin })).ok(),
  ).toBeTruthy();
  const result = await page.request.post("/api/admin/leaderboards/recompute");
  expect(result.status()).toBe(200);
  const summary = await result.json();
  expect(summary.computed.academic).toBeGreaterThanOrEqual(6);
  expect(summary.computed.gaming).toBeGreaterThanOrEqual(0);
  await page.request.post("/api/auth/logout", { headers });
  const student = {
    email: "ranking.f_it_" + year + "@" + defaultDomain,
    password: "Synthetic-Ranking-123",
  };
  expect(
    (
      await page.request.post("/api/auth/login", { headers, data: student })
    ).ok(),
  ).toBeTruthy();
  await page.goto("/leaderboards");
  await expect(page.locator(".podium article")).toHaveCount(3);
  const self = page
    .locator(".podium article,.rank-table tbody tr")
    .filter({ hasText: "Ranking Student F" });
  await expect(self).toContainText("Self-reported");
  await expect(self).not.toContainText("Campus Elite");
  const verified = page
    .locator(".podium article,.rank-table tbody tr")
    .filter({ hasText: "Ranking Student A" });
  await expect(verified).toContainText("Campus Elite");
  await expect(verified).not.toContainText("Self-reported");
  await page.getByRole("link", { name: "Community", exact: true }).click();
  await expect(page).toHaveURL(/tab=community/);
  await expect(page.locator(".podium article")).toHaveCount(3);
  await page
    .getByRole("navigation", { name: "Leaderboard tabs" })
    .getByRole("link", { name: "Gaming", exact: true })
    .click();
  if (summary.computed.gaming === 0)
    await expect(
      page.getByText("No gaming data yet — play a game to appear here"),
    ).toBeVisible();
  else await expect(page.locator(".podium article").first()).toBeVisible();
  await page.goto("/profile");
  await expect(page.getByText("Campus Elite", { exact: false })).toHaveCount(0);
  expect(
    (await page.request.post("/api/admin/leaderboards/recompute")).status(),
  ).toBe(403);
});
