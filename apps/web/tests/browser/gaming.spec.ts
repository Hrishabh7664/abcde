import { test, expect, type Page } from "@playwright/test";
import {
  currentAcademicYearStart,
  defaultDomain,
} from "../../../../packages/shared/src/auth";
const password = "Synthetic-Gaming-123";
async function login(page: Page, name: string, ip: string) {
  const email =
    "gaming." +
    name +
    "_it_" +
    currentAcademicYearStart() +
    "@" +
    defaultDomain;
  const headers = { "x-real-ip": ip };
  const data = {
    email,
    password,
    fullName: "Gaming " + name,
    branch: "it",
    admissionYear: currentAcademicYearStart(),
    division: "A",
  };
  await page.request.post("/api/auth/signup", { headers, data });
  expect(
    (
      await page.request.post("/api/auth/login", {
        headers,
        data: { email, password },
      })
    ).ok(),
  ).toBeTruthy();
}
async function move(page: Page, from: string, to: string) {
  await expect(page.getByText("Your turn", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: from, exact: true }).click();
  await page.getByRole("button", { name: to, exact: true }).click();
}
test("Private chess match persists stats and gaming rank", async ({
  page,
  browser,
  baseURL,
}) => {
  const ctx = await browser.newContext({ baseURL });
  const guest = await ctx.newPage();
  try {
    await login(page, "host", "192.0.2.101");
    await login(guest, "winner", "192.0.2.102");
    await page.goto("/gaming");
    await guest.goto("/gaming");
    await expect(page.getByLabel("Gaming activity")).toContainText(
      /\d+ online/,
    );
    await expect(page.locator('[data-game="chess"]')).toContainText(
      /\d+ playing · \d+ rooms/,
    );
    await page
      .locator(".gaming-actions")
      .getByRole("button", { name: "Create Room" })
      .click();
    await page.getByLabel("Visibility").selectOption("PRIVATE");
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await expect(page.getByLabel("Room code")).toBeVisible();
    const code = (await page.getByLabel("Room code").textContent())!;
    await guest.getByRole("button", { name: "Join by Code" }).click();
    await guest.getByLabel("Room code").fill(code);
    await guest.getByRole("button", { name: "Join room" }).click();
    await expect(
      guest.getByRole("button", { name: "Ready", exact: true }),
    ).toBeEnabled();
    await guest.getByRole("button", { name: "Ready", exact: true }).click();
    await page.getByRole("button", { name: "Ready", exact: true }).click();
    await page.getByRole("button", { name: "Start Match" }).click();
    await expect(
      page.getByRole("group", { name: "Chess board" }),
    ).toBeVisible();
    await expect(
      guest.getByRole("group", { name: "Chess board" }),
    ).toBeVisible();
    await move(page, "f2", "f3");
    await move(guest, "e7", "e5");
    await move(page, "g2", "g4");
    await move(guest, "d8", "h4");
    await expect(page.getByRole("heading", { name: "You lost" })).toBeVisible();
    await expect(guest.getByRole("heading", { name: "You won" })).toBeVisible();
    await guest.getByRole("link", { name: "Back to Lobby" }).click();
    await expect(guest.getByText("WIN", { exact: true }).first()).toBeVisible();
    const admin = await browser.newContext({ baseURL });
    try {
      expect(
        (
          await admin.request.post("/api/auth/login", {
            headers: { "x-real-ip": "192.0.2.103" },
            data: {
              email:
                "profile.admin_it_" +
                currentAcademicYearStart() +
                "@" +
                defaultDomain,
              password: "Synthetic-Profile-123",
            },
          })
        ).ok(),
      ).toBeTruthy();
      const run = await admin.request.post("/api/admin/leaderboards/recompute");
      expect(run.status()).toBe(200);
      expect((await run.json()).computed.gaming).toBeGreaterThan(0);
      await guest.goto("/leaderboards?tab=gaming");
      await expect(guest.locator(".podium article").first()).toContainText(
        "Gaming winner",
      );
    } finally {
      await admin.close();
    }
  } finally {
    await ctx.close();
  }
});
test("Mini Militia remains disabled", async ({ page }) => {
  await login(page, "winner", "192.0.2.104");
  await page.goto("/gaming");
  const card = page.locator('[data-game="minimilitia"]');
  await expect(
    card.getByRole("button", { name: "Coming soon" }),
  ).toBeDisabled();
  await expect(page).toHaveURL(/\/gaming$/);
});
test("lobby stats poll every ten seconds", async ({ page }) => {
  await login(page, "stats", "192.0.2.108");
  let requests = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/gaming/lobby-stats")
      requests++;
  });
  await page.goto("/gaming");
  await expect(page.getByLabel("Gaming activity")).toBeVisible();
  await expect
    .poll(() => requests, { timeout: 12000 })
    .toBeGreaterThanOrEqual(2);
});
test("Continuous games stay disabled until their engines ship", async ({
  page,
}) => {
  await login(page, "winner", "192.0.2.105");
  await page.goto("/gaming");
  for (const key of ["slither", "paperio", "2d_tanks"])
    await expect(
      page
        .locator('[data-game="' + key + '"]')
        .getByRole("button", { name: "Available soon" }),
    ).toBeDisabled();
});
test("Disconnected chess player resumes then forfeits after grace", async ({
  page,
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ baseURL });
  const guest = await context.newPage();
  try {
    await login(page, "winner", "192.0.2.106");
    await login(guest, "host", "192.0.2.107");
    await page.goto("/gaming");
    await guest.goto("/gaming");
    await page
      .locator(".gaming-actions")
      .getByRole("button", { name: "Create Room" })
      .click();
    await page.getByLabel("Visibility").selectOption("PRIVATE");
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await expect(page.getByLabel("Room code")).toBeVisible();
    const code = (await page.getByLabel("Room code").textContent())!;
    await guest.goto("/gaming#join=" + code);
    await expect(guest.getByLabel("Room code")).toHaveValue(code);
    await guest.getByRole("button", { name: "Join room" }).click();
    await guest.getByRole("button", { name: "Ready", exact: true }).click();
    await page.getByRole("button", { name: "Ready", exact: true }).click();
    await page.getByRole("button", { name: "Start Match" }).click();
    await move(page, "e2", "e4");
    await expect(guest.getByText("Your turn", { exact: true })).toBeVisible();
    await guest.reload();
    await expect(guest.getByText("Your turn", { exact: true })).toBeVisible();
    await expect(guest.getByText("Moves: e4")).toBeVisible();
    await guest.close();
    await expect(page.getByText(/Opponent disconnected/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "You won" })).toBeVisible({
      timeout: 40000,
    });
    await expect(page.getByText(/Opponent forfeited/)).toBeVisible();
    const history = await page.request.get("/api/gaming/matches?limit=1");
    expect(history.ok()).toBeTruthy();
    expect((await history.json()).data[0].result).toBe("WIN");
  } finally {
    await context.close();
  }
});
