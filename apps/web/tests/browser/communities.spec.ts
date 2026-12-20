import { test, expect } from "@playwright/test";
import {
  currentAcademicYearStart,
  defaultDomain,
} from "../../../../packages/shared/src/auth";
test("Communities: create, discover, join, publish only in the group, moderate and leave", async ({
  page,
}) => {
  const admissionYear = currentAcademicYearStart();
  const login = {
    email: "community.student_it_" + admissionYear + "@" + defaultDomain,
    password: "Synthetic-Only-123",
  };
  const headers = { "x-real-ip": "192.0.2.17" };
  expect(
    (
      await page.request.post("/api/auth/signup", {
        headers,
        data: {
          ...login,
          admissionYear,
          branch: "it",
          division: "A",
          fullName: "Club Student",
        },
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (await page.request.post("/api/auth/login", { headers, data: login })).ok(),
  ).toBeTruthy();
  await page.goto("/communities");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const name = "Art society " + Date.now(),
    body = "Bring sketchbooks " + Date.now();
  await button("Create").click();
  await page.getByLabel("Community name").fill(name);
  await page.getByLabel("Description").fill("Drawing in the courtyard");
  await button("Create community").click();
  await expect(page.getByRole("heading", { name })).toBeVisible({
    timeout: 15000,
  });
  await page.goto("/feed");
  const search = page.getByLabel("Search campus");
  await search.fill(name);
  await button("Search").click();
  await page.getByRole("link", { name, exact: true }).click();
  await button("Join").click();
  await expect(page.getByText(/public · 1 member/)).toBeVisible();
  await page.getByLabel("Post body").fill(body);
  await button("Post").click();
  await expect(page.locator("article").filter({ hasText: body })).toBeVisible({
    timeout: 15000,
  });
  const url = page.url();
  await page.goto("/feed");
  await search.fill(body);
  await button("Search").click();
  await expect(page.getByText("No posts match your search.")).toBeVisible();
  await page.goto(url);
  await expect(page.locator("article").filter({ hasText: body })).toBeVisible();
  await button("Edit community").click();
  await page.getByLabel("Community name").fill(name + " club");
  await button("Save changes").click();
  await expect(
    page.getByRole("heading", { name: name + " club" }),
  ).toBeVisible();
  await page.getByText("Remove post", { exact: true }).click();
  await page.getByLabel("Removal reason").fill("Duplicate");
  await button("Confirm removal").click();
  await expect(page.locator("article")).toHaveCount(0);
  await button("Leave").click();
  await expect(button("Join")).toBeVisible();
  await expect(page.getByLabel("Post body")).toHaveCount(0);
  await page.setViewportSize({ width: 375, height: 800 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
});
