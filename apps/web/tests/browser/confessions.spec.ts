import { test, expect } from "@playwright/test";
import {
  currentAcademicYearStart,
  defaultDomain,
} from "../../../../packages/shared/src/auth";
test("Confessions: anonymous vote, nesting, collapse and expand", async ({
  page,
}) => {
  const admissionYear = currentAcademicYearStart();
  const login = {
    email: "secret.student_it_" + admissionYear + "@" + defaultDomain,
    password: "Synthetic-Only-123",
  };
  const headers = { "x-real-ip": "192.0.2.19" };
  await page.goto("/login");
  expect((await page.request.get("/api/confessions/top-today")).status()).toBe(
    401,
  );
  await expect(page.locator(".night-strip")).toHaveCount(0);
  expect(
    (
      await page.request.post("/api/auth/signup", {
        headers,
        data: {
          ...login,
          admissionYear,
          branch: "it",
          division: "A",
          fullName: "Secret Student",
        },
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (await page.request.post("/api/auth/login", { headers, data: login })).ok(),
  ).toBeTruthy();
  expect(
    (
      await page.request.post("/api/confessions", {
        data: { body: "Photo", image: "bad" },
      })
    ).status(),
  ).toBe(400);
  await page.goto("/confessions");
  const body = "Secret " + Date.now();
  await page.getByLabel("Share anonymously").fill(body);
  const posted = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/confessions") && r.request().method() === "POST",
  );
  await page.getByText("Post confession", { exact: true }).click();
  const p = await (await posted).json();
  expect(p.author.anonymous).toBe(true);
  expect(
    (
      await page.request.post(
        "/api/admin/confessions/" + p.id + "/deanonymize",
        { data: { reason: "Review" } },
      )
    ).status(),
  ).toBe(403);
  const card = page.locator("article").filter({ hasText: body });
  const button = (name: string) =>
    card.getByRole("button", { name, exact: true });
  await button("Upvote").click();
  await expect(button("Downvote")).toBeEnabled();
  await expect(card.getByLabel("Score")).toHaveText("1");
  await button("Comments (0)").click();
  for (let i = 1; i <= 4; i++) {
    if (i > 1) await button("Reply").last().click();
    await card.getByLabel("Comment", { exact: true }).fill("Level " + i);
    await button(i === 1 ? "Add comment" : "Send reply").click();
    await expect(button("Comments (" + i + ")")).toBeVisible();
  }
  const toggle = card.getByText("More replies");
  const deep = card.getByText("Level 4");
  await expect(deep).toBeHidden();
  await toggle.click();
  await expect(deep).toBeVisible();
  await toggle.click();
  await expect(deep).toBeHidden();
  await toggle.click();
  await expect(deep).toBeVisible();
  await expect(card).not.toContainText("Secret Student");
  await page.goto("/feed");
  await expect(page.getByText("Top confession of the day")).toBeVisible();
});
