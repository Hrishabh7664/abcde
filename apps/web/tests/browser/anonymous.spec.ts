import { test, expect } from "@playwright/test";
import {
  currentAcademicYearStart,
  defaultDomain,
} from "../../../../packages/shared/src/auth";
test("Profile-first navigation and opt-in secret names preserve earlier aliases", async ({
  page,
}) => {
  const admissionYear = currentAcademicYearStart(),
    password = "Synthetic-Polish-123";
  const a = "polish.student_it_" + admissionYear + "@" + defaultDomain,
    b = "polish.observer_it_" + admissionYear + "@" + defaultDomain;
  let serial = 80;
  const headers = () => ({ "x-real-ip": "192.0.2." + serial++ });
  for (const [email, fullName] of [
    [a, "Polish Student"],
    [b, "Polish Observer"],
  ]) {
    expect(
      (
        await page.request.post("/api/auth/signup", {
          headers: headers(),
          data: {
            email,
            password,
            admissionYear,
            branch: "it",
            division: "A",
            fullName,
          },
        })
      ).ok(),
    ).toBeTruthy();
  }
  async function login(email: string) {
    await page.request.post("/api/auth/logout", { headers: headers() });
    expect(
      (
        await page.request.post("/api/auth/login", {
          headers: headers(),
          data: { email, password },
        })
      ).ok(),
    ).toBeTruthy();
  }
  await login(a);
  await page.goto("/feed");
  const nav = page.getByRole("navigation", { name: "Sections" });
  await expect(nav.getByRole("link").first()).toHaveText("Profile");
  await nav.getByRole("link", { name: "Profile", exact: true }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await page.setViewportSize({ width: 375, height: 800 });
  await expect(nav.getByRole("link").first()).toHaveText("Profile");
  await expect(nav).toHaveCSS("bottom", "0px");
  await expect(nav.getByRole("link")).toHaveCount(4);
  await page.setViewportSize({ width: 1280, height: 800 });
  async function setName(value: string) {
    await page.goto("/profile");
    await page.getByLabel("Secret name", { exact: true }).fill(value);
    await page.getByRole("button", { name: "Save secret name" }).click();
    await expect(
      page.getByText("Secret name saved.", { exact: true }),
    ).toBeVisible();
  }
  await setName("NightOwl");
  const userId = (await (await page.request.get("/api/profile")).json()).id;
  async function post(expected: string | RegExp, random = false) {
    await page.goto("/feed");
    const body = "Alias fixture " + Date.now();
    await page.getByLabel("Post body").fill(body);
    await page.getByLabel("Anonymous", { exact: true }).check();
    if (random)
      await page
        .getByRole("radio", { name: "Post as random anonymous" })
        .check();
    else
      await expect(
        page.getByRole("radio", {
          name: "Post with my secret name",
          exact: false,
        }),
      ).toBeChecked();
    await page.getByRole("button", { name: "Post", exact: true }).click();
    const card = page.locator("article").filter({ hasText: body });
    await expect(card.locator("strong").first()).toHaveText(expected);
    return body;
  }
  const first = await post("NightOwl");
  await login(b);
  await page.goto("/feed");
  await page.getByRole("button", { name: "Latest", exact: true }).click();
  await expect(
    page
      .locator("article")
      .filter({ hasText: first })
      .locator("strong")
      .first(),
  ).toHaveText("NightOwl");
  await page.goto("/u/" + userId);
  await expect(page.getByText("Polish Student", { exact: true })).toBeVisible();
  await expect(page.getByText("NightOwl", { exact: false })).toHaveCount(0);
  await login(a);
  await setName("ShadowFox");
  await post("ShadowFox");
  await expect(
    page
      .locator("article")
      .filter({ hasText: first })
      .locator("strong")
      .first(),
  ).toHaveText("NightOwl");
  await post(/^[A-Z][a-z]+ [A-Z][a-z]+$/, true);
  await page.goto("/profile");
  await page.getByRole("button", { name: "Clear secret name" }).click();
  await expect(
    page.getByText("Secret name cleared.", { exact: true }),
  ).toBeVisible();
  await page.goto("/feed");
  await page.getByLabel("Anonymous", { exact: true }).check();
  await expect(
    page.getByRole("radio", { name: "Post as random anonymous" }),
  ).toBeChecked();
  await expect(page.getByRole("radio")).toHaveCount(1);
});
