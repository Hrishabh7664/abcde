import { test, expect, type Page } from "@playwright/test";
import {
  defaultDomain,
  currentAcademicYearStart,
} from "../../../../packages/shared/src/auth";
async function login(
  page: Page,
  local: string,
  ip: number,
  password = "Synthetic-Competition-123",
) {
  expect(
    (
      await page.request.post("/api/auth/login", {
        headers: { "x-real-ip": "192.0.2." + ip },
        data: {
          email:
            local + "_it_" + currentAcademicYearStart() + "@" + defaultDomain,
          password,
        },
      })
    ).ok(),
  ).toBeTruthy();
}
async function move(page: Page, from: string, to: string) {
  await expect(page.getByText("Your turn", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: from, exact: true }).click();
  await page.getByRole("button", { name: to, exact: true }).click();
}
async function play(
  white: Page,
  black: Page,
  path: string,
  whiteWins: boolean,
) {
  await white.goto(path);
  await black.goto(path);
  await white.getByRole("link", { name: "Play Match" }).click();
  await expect(white.getByText(/Waiting for opponent/)).toBeVisible();
  await black.getByRole("link", { name: "Play Match" }).click();
  await expect(white.getByRole("group", { name: "Chess board" })).toBeVisible();
  await expect(black.getByRole("group", { name: "Chess board" })).toBeVisible();
  if (whiteWins) {
    await move(white, "e2", "e4");
    await move(black, "f7", "f6");
    await move(white, "d2", "d4");
    await move(black, "g7", "g5");
    await move(white, "d1", "h5");
  } else {
    await move(white, "f2", "f3");
    await move(black, "e7", "e5");
    await move(white, "g2", "g4");
    await move(black, "d8", "h4");
  }
  await expect(
    (whiteWins ? white : black).getByRole("heading", { name: "You won" }),
  ).toBeVisible();
  await expect(
    (whiteWins ? black : white).getByRole("heading", { name: "You lost" }),
  ).toBeVisible();
  await white.getByRole("link", { name: "Back to Bracket" }).click();
  await black.getByRole("link", { name: "Back to Bracket" }).click();
}
async function select(
  page: Page,
  names: string[],
  scope: "COLLEGE" | "FRIEND_GROUP",
) {
  await page.goto("/gaming");
  await page.getByRole("button", { name: "Create Competition" }).click();
  await page
    .getByLabel("Competition scope", { exact: true })
    .selectOption(scope);
  const modal = page.getByRole("dialog", { name: "Create Competition" });
  for (const name of names) {
    await modal.getByLabel("Find students").fill(name);
    await modal.getByRole("checkbox", { name, exact: true }).check();
  }
  await modal.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page).toHaveURL(/\/gaming\/competitions\//);
  return new URL(page.url()).pathname;
}
test("Four-player friend competition advances semis, final and third place; college victory awards badges", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(180000);
  const contexts = await Promise.all(
    Array.from({ length: 5 }, () => browser.newContext({ baseURL })),
  );
  const [a, b, c, d, admin] = await Promise.all(
    contexts.map((ctx) => ctx.newPage()),
  );
  try {
    await login(page, "competition.host", 121);
    await Promise.all([
      login(a, "competition.a", 122),
      login(b, "gaming.winner", 123, "Synthetic-Gaming-123"),
      login(c, "competition.c", 124),
      login(d, "competition.d", 125),
      login(admin, "profile.admin", 126, "Synthetic-Profile-123"),
    ]);
    await b.goto("/gaming");
    await expect(
      b.getByRole("button", { name: "Create Competition" }),
    ).toHaveCount(0);
    const before = await b.request.get("/api/profile");
    expect(before.ok()).toBeTruthy();
    const beforeBadges = (await before.json()).flairs
      .map((x: { key: string }) => x.key)
      .sort();
    const path = await select(
      page,
      ["Competition A", "Gaming winner", "Competition C", "Competition D"],
      "FRIEND_GROUP",
    );
    await expect(page.locator(".competition-match")).toHaveCount(4);
    await page.getByRole("button", { name: "Start Competition" }).click();
    await expect(page.getByText("In progress", { exact: true })).toBeVisible();
    await play(a, b, path, false);
    const semiOne = page.locator(
      '.competition-match[data-round="1"][data-slot="1"]',
    );
    await expect(semiOne).toContainText("Winner: Gaming winner");
    const final = page.locator(
      '.competition-match[data-round="2"][data-third="false"]',
    );
    const third = page.locator('.competition-match[data-third="true"]');
    await expect(final).toContainText("Gaming winner");
    await expect(third).toContainText("Competition A");
    const detail = await (
      await page.request.get("/api/competitions/" + path.split("/").at(-1))
    ).json();
    const forged = await page.request.post("/api/internal/matches/complete", {
      data: {
        matchId: detail.matches[0].matchId,
        winnerUserId: detail.matches[0].playerA.userId,
        scores: {},
      },
    });
    expect([403, 409]).toContain(forged.status());
    await play(c, d, path, true);
    await expect(final).toContainText("Competition C");
    await expect(third).toContainText("Competition D");
    await play(a, d, path, true);
    await play(b, c, path, true);
    await expect(page.locator('[data-place="1"]')).toContainText(
      "Gaming winner",
    );
    await expect(page.locator('[data-place="2"]')).toContainText(
      "Competition C",
    );
    await expect(page.locator('[data-place="3"]')).toContainText(
      "Competition A",
    );
    const after = await b.request.get("/api/profile");
    expect(
      (await after.json()).flairs.map((x: { key: string }) => x.key).sort(),
    ).toEqual(beforeBadges);
    const collegePath = await select(
      page,
      ["Competition A", "Gaming winner"],
      "COLLEGE",
    );
    await page.getByRole("button", { name: "Start Competition" }).click();
    await expect(page.getByText("In progress", { exact: true })).toBeVisible();
    await play(a, b, collegePath, false);
    await expect(page.locator('[data-place="1"]')).toContainText(
      "Gaming winner",
    );
    await b.goto("/profile");
    await expect(b.getByText(/Tournament Winner/)).toBeVisible();
    await expect(b.getByText(/Gaming Champion/)).toBeVisible();
    const job = await admin.request.post("/api/admin/leaderboards/recompute");
    expect(job.ok()).toBeTruthy();
    await b.goto("/leaderboards?tab=gaming");
    await expect(b.locator(".podium article").first()).toContainText(
      "Gaming winner",
    );
    await page.goto("/gaming/competitions");
    await expect(
      page.getByRole("navigation", { name: "Competition tabs" }),
    ).toBeVisible();
  } finally {
    await Promise.all(contexts.map((ctx) => ctx.close()));
  }
});
test("Both disconnected competition players receive a fresh match after grace", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(100000);
  const first = await browser.newContext({ baseURL }),
    second = await browser.newContext({ baseURL });
  const a = await first.newPage(),
    b = await second.newPage();
  try {
    await login(page, "recovery.host", 131);
    await login(a, "recovery.e", 132);
    await login(b, "recovery.f", 133);
    const path = await select(
      page,
      ["Recovery E", "Recovery F"],
      "FRIEND_GROUP",
    );
    await page.getByRole("button", { name: "Start Competition" }).click();
    await expect(page.getByText("In progress", { exact: true })).toBeVisible();
    const api = "/api/competitions/" + path.split("/").at(-1);
    const original = (await (await page.request.get(api)).json()).matches[0]
      .matchId;
    await a.goto(path);
    await b.goto(path);
    await a.getByRole("link", { name: "Play Match" }).click();
    await b.getByRole("link", { name: "Play Match" }).click();
    await expect(a.getByRole("group", { name: "Chess board" })).toBeVisible();
    await expect(b.getByRole("group", { name: "Chess board" })).toBeVisible();
    await Promise.all([a.close(), b.close()]);
    await expect
      .poll(
        async () => {
          const response = await page.request.get(api);
          if (!response.ok()) return -1;
          const d = await response.json();
          return d.matches[0].drawCount;
        },
        { timeout: 45000, intervals: [3000] },
      )
      .toBe(1);
    const replay = (await (await page.request.get(api)).json()).matches[0];
    expect(replay.matchId).not.toBe(original);
    expect(replay.winnerId).toBeNull();
    expect(replay.matchStatus).toBe("WAITING");
  } finally {
    await first.close();
    await second.close();
  }
});
