import { test, expect } from "@playwright/test";
import { currentAcademicYearStart } from "../../../../packages/shared/src/branches";
import { defaultDomain } from "../../../../packages/shared/src/auth";
test("Feed: create, change vote, rollback, comment, reply, report, save and poll", async ({
  page,
}) => {
  const admissionYear = currentAcademicYearStart();
  const login = {
    email: "feed.student_it_" + admissionYear + "@" + defaultDomain,
    password: "Synthetic-Only-123",
  };
  expect(
    (
      await page.request.post("/api/auth/signup", {
        data: {
          ...login,
          admissionYear,
          branch: "it",
          division: "A",
          fullName: "Feed Student",
        },
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (await page.request.post("/api/auth/login", { data: login })).ok(),
  ).toBeTruthy();
  await page.goto("/feed");
  const body = "Study circle " + Date.now();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.getByLabel("Post body").fill(body);
  await page.getByLabel("Anonymous").check();
  await button("Post").click();
  const card = page.locator("article").filter({ hasText: body });
  const act = (name: string) => card.getByRole("button", { name, exact: true });
  await expect(card.locator("strong").first()).toHaveText(
    /^[A-Z][a-z]+ [A-Z][a-z]+$/,
    { timeout: 20000 },
  );
  await expect(card).not.toContainText("Feed Student");
  await act("Upvote").click();
  await expect(act("Downvote")).toBeEnabled({ timeout: 15000 });
  await expect(card.getByLabel("Score")).toHaveText("1");
  await act("Downvote").click();
  await expect(act("Upvote")).toBeEnabled();
  await expect(card.getByLabel("Score")).toHaveText("-1");
  await page.route("**/vote", (r) => r.fulfill({ status: 503 }), { times: 1 });
  await act("Upvote").click();
  await expect(card.getByRole("alert")).toBeVisible();
  await expect(card.getByLabel("Score")).toHaveText("-1");
  await act("Comments (0)").click();
  const input = card.getByLabel("Comment", { exact: true });
  await input.fill("At noon?");
  await act("Add comment").click();
  await act("Reply").click();
  await input.fill("See you then");
  await act("Send reply").click();
  await expect(card.locator(".reply .reply")).toContainText("See you then");
  await act("Report").click();
  await act("Submit report").click();
  await expect(card).toContainText("Report submitted");
  await act("Bookmark").click();
  await expect(act("Bookmarked")).toBeEnabled();
  await button("Saved").click();
  await expect(act("Bookmarked")).toBeVisible();
  await act("Bookmarked").click();
  await expect(card).toHaveCount(0);
  await button("Saved").click();
  await button("Poll").click();
  await page.getByLabel("Post body").fill("When " + body);
  await page.getByLabel("Option 1").fill("Monday");
  await page.getByLabel("Option 2").fill("Tuesday");
  await button("Post").click();
  const poll = page.locator("article").filter({ hasText: "When " + body });
  await poll.getByText("Monday · 0").click();
  await poll.getByRole("button", { name: "Vote", exact: true }).click();
  await expect(poll).toContainText("Vote recorded");
  await page.setViewportSize({ width: 375, height: 800 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
});
