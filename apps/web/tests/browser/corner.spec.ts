import { test, expect } from "@playwright/test";
import {
  currentAcademicYearStart,
  defaultDomain,
} from "../../../../packages/shared/src/auth";
test("College Corner: sign, comment, official response, resolve and rank", async ({
  page,
}) => {
  const admissionYear = currentAcademicYearStart();
  const headers = { "x-real-ip": "192.0.2.21" };
  const data = {
    email: "corner.representative_it_" + admissionYear + "@" + defaultDomain,
    password: "Synthetic-Corner-123",
  };
  expect(
    (await page.request.post("/api/auth/login", { data, headers })).ok(),
  ).toBeTruthy();
  await page.goto("/corner");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("+ Ask a question").click();
  const title = "Library hours " + Date.now();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill(title);
  await dialog
    .getByLabel("Details")
    .fill("Can we keep the library open after labs?");
  await dialog.getByLabel("Post anonymously").check();
  await dialog.getByRole("button", { name: "Publish question" }).click();
  const card = page.locator("article").filter({ hasText: title });
  const act = (name: string) => card.getByRole("button", { name, exact: true });
  await expect(card.locator("strong").first()).toHaveText(
    /^[A-Z][a-z]+ [A-Z][a-z]+$/,
    { timeout: 15000 },
  );
  await expect(card).not.toContainText("Test Representative");
  await act("Add your signature").click();
  await expect(card).toContainText("1 vote");
  await card
    .getByLabel("Comment", { exact: true })
    .fill("Evening labs end at six.");
  await act("Add comment").click();
  await expect(act("1 signature")).toBeVisible();
  await card.getByText("Official response", { exact: true }).click();
  await card.getByLabel("Response text").fill("Extended hours begin Monday.");
  await act("Post official response").click();
  await expect(card.locator(".official")).toContainText("Test Representative");
  await expect(card.locator(".official")).toContainText("Verified");
  await expect(card.locator(".students")).toContainText("Evening labs");
  for (const state of ["Under Review", "Response Received", "Resolved"]) {
    await act("Mark " + state).click();
    await expect(card.locator(".stamp")).toHaveText(state);
  }
  const board = page.getByRole("complementary", {
    name: "Support leaderboard",
  });
  const row = board.getByRole("listitem").filter({ hasText: title });
  await expect(row).toContainText("Resolved");
  await expect(row.locator("strong")).toHaveText("2");
  await button("Resolved").click();
  await expect(card).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
});
