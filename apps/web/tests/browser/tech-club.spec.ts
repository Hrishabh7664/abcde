import { test, expect } from "@playwright/test";
import {
  currentAcademicYearStart,
  defaultDomain,
} from "../../../../packages/shared/src/auth";
test("Tech Club: maintainers publish, students read safely", async ({
  page,
}) => {
  const year = currentAcademicYearStart(),
    headers = { "x-real-ip": "192.0.2.33" };
  const login = {
    email: "tech.maintainer_it_" + year + "@" + defaultDomain,
    password: "Synthetic-Tech-123",
  };
  expect(
    (
      await page.request.post("/api/auth/login", { headers, data: login })
    ).status(),
  ).toBe(200);
  await page.goto("/tech-club");
  const title = "Technical notes " + Date.now();
  await page.getByLabel("Title", { exact: true }).fill(title);
  await page
    .getByLabel("Markdown body")
    .fill(
      "## Hello Guild\n\n```js\nconst demo = true;\n```\n\n[bad](javascript:alert(1))\n\n<script>alert(1)</script>",
    );
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  const card = page.locator("article").filter({ hasText: title });
  await expect(
    card.getByRole("heading", { name: "Hello Guild" }),
  ).toBeVisible();
  await expect(card.locator("pre")).toContainText("const demo = true;");
  await expect(card.locator("script")).toHaveCount(0);
  expect(
    await card.getByRole("link", { name: "bad" }).getAttribute("href"),
  ).not.toContain("javascript:");
  await card.getByRole("button", { name: "Edit" }).click();
  await page
    .getByLabel("Title", { exact: true })
    .last()
    .fill(title + " edited");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(card).toContainText(title + " edited");
  const student = {
    email: "tech.student_it_" + year + "@" + defaultDomain,
    password: "Synthetic-Tech-123",
  };
  await page.request.post("/api/auth/logout", { headers });
  expect(
    (
      await page.request.post("/api/auth/signup", {
        headers,
        data: {
          ...student,
          admissionYear: year,
          branch: "it",
          division: "A",
          fullName: "Tech Student",
        },
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (
      await page.request.post("/api/auth/login", { headers, data: student })
    ).ok(),
  ).toBeTruthy();
  await page.goto("/tech-club");
  await expect(card).toBeVisible();
  await expect(
    page.getByText("Read-only access", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Publish", exact: true }),
  ).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Delete" })).toHaveCount(0);
  await page.request.post("/api/auth/logout", { headers });
  await page.request.post("/api/auth/login", { headers, data: login });
  await page.goto("/tech-club");
  await card.getByRole("button", { name: "Delete", exact: true }).click();
  await card.getByRole("button", { name: "Confirm delete" }).click();
  await expect(card).toHaveCount(0);
});
