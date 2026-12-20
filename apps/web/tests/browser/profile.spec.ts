import { test, expect } from "@playwright/test";
import {
  currentAcademicYearStart,
  defaultDomain,
} from "../../../../packages/shared/src/auth";
test("Profile editing, privacy, verified CSV and badge propagation", async ({
  page,
}) => {
  const year = currentAcademicYearStart(),
    headers = { "x-real-ip": "192.0.2.40" },
    password = "Synthetic-Profile-123";
  const suffix = Array.from(Date.now().toString(), (n) =>
    String.fromCharCode(97 + Number(n)),
  ).join("");
  const email = "profile." + suffix + "_it_" + year + "@" + defaultDomain;
  const admin = "profile.admin_it_" + year + "@" + defaultDomain;
  let ip = 40;
  async function login(address: string) {
    headers["x-real-ip"] = "192.0.2." + ++ip;
    await page.request.post("/api/auth/logout", { headers });
    expect(
      (
        await page.request.post("/api/auth/login", {
          headers,
          data: { email: address, password },
        })
      ).ok(),
    ).toBeTruthy();
  }
  expect(
    (
      await page.request.post("/api/auth/signup", {
        headers,
        data: {
          email,
          password,
          fullName: "Profile Fixture",
          branch: "it",
          admissionYear: year,
          division: "A",
        },
      })
    ).ok(),
  ).toBeTruthy();
  await login(email);
  await page.goto("/profile");
  await page.getByLabel("Bio", { exact: true }).fill("Learning TypeScript");
  await page.getByRole("button", { name: "Save bio" }).click();
  await expect(
    page.locator("p").filter({ hasText: "Learning TypeScript" }),
  ).toBeVisible();
  await page.getByLabel("SGPA", { exact: true }).fill("8.23");
  await page.getByRole("button", { name: "Save SGPA" }).click();
  await expect(page.getByText("Self-reported", { exact: false })).toBeVisible();
  await page.reload();
  await expect(page.getByText("8.23", { exact: true })).toBeVisible();
  const id = (await (await page.request.get("/api/profile")).json()).id;
  await page.getByLabel("Show SGPA on profile").click();
  await expect(page.getByLabel("Show SGPA on profile")).toBeChecked();
  await expect(page.getByLabel("Show SGPA on profile")).toBeEnabled();
  await login(admin);
  await page.goto("/u/" + id);
  await expect(page.getByText("8.23", { exact: true })).toBeVisible();
  await login(email);
  await page.goto("/profile");
  await page.getByLabel("Show SGPA on profile").click();
  await expect(page.getByLabel("Show SGPA on profile")).not.toBeChecked();
  await expect(page.getByLabel("Show SGPA on profile")).toBeEnabled();
  await login(admin);
  await page.goto("/u/" + id);
  await expect(page.getByText("Not shown", { exact: true })).toBeVisible();
  const imported = await page.request.post("/api/admin/academic/import", {
    multipart: {
      file: {
        name: "grades.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(
          "email,semester,gpaOrPercent\n" + email + ",2,9.50\n",
        ),
      },
    },
  });
  expect(imported.status()).toBe(200);
  expect(
    (
      await page.request.post("/api/admin/users/" + id + "/badges", {
        data: { badgeKey: "campus_elite" },
      })
    ).ok(),
  ).toBeTruthy();
  await page.reload();
  await expect(page.getByText("9.50", { exact: true })).toBeVisible();
  await expect(page.getByText("Verified", { exact: false })).toBeVisible();
  await expect(page.getByText("Campus Elite", { exact: false })).toBeVisible();
  await login(email);
  const body = "Flair fixture " + Date.now();
  expect(
    (
      await page.request.post("/api/posts", {
        data: { body, type: "TEXT", visibility: "COLLEGE" },
      })
    ).ok(),
  ).toBeTruthy();
  await page.goto("/feed");
  await page.getByRole("button", { name: "Latest", exact: true }).click();
  await expect(page.locator("article").filter({ hasText: body })).toContainText(
    "Campus Elite",
  );
});
