import { io } from "socket.io-client";
import { test, expect } from "@playwright/test";
const now = new Date(),
  defaultDomain = "tsdcem.ac.in";
const admissionYear = now.getUTCFullYear() - Number(now.getUTCMonth() < 6),
  email = "demo.student_it_" + admissionYear + "@" + defaultDomain;
const password = "Synthetic-Only-123";
const profile = {
  email,
  password,
  branch: "it",
  admissionYear,
  fullName: "Test Person",
  division: "A",
};
test("email format, login, theme routes, mobile tabs and sign-out", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/"))
      requests.push(request.method());
  });
  await page.goto("/");
  await expect(page.locator(".brand")).toHaveText("Guild");
  await expect(page).toHaveTitle(/Guild/);
  await expect(
    page.getByText(
      "made for the students of tsdcem by the student of tsdcem 😉",
    ),
  ).toBeVisible();
  await expect(page.locator("article,[data-ugc]")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Welcome" })).toBeVisible();
  await expect(
    page.getByText("firstname.lastname_branch_year@" + defaultDomain),
  ).toBeVisible();
  const field = page.getByLabel("College email");
  await field.fill("Wrong");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.locator("form").getByRole("alert")).toBeVisible();
  await field.fill(email);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(
    (await page.context().cookies()).filter((c) =>
      ["gu_at", "gu_rt"].includes(c.name),
    ),
  ).toHaveLength(0);
  expect(requests).toEqual([]);
  await page.getByText("Continue to password").click();
  await page.getByText("New here?", { exact: false }).click();
  const signupPassword = page.getByLabel("Password", { exact: true });
  await expect(signupPassword).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(signupPassword).toHaveAttribute("type", "text");
  await expect(
    page.getByRole("button", { name: "Hide password" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(signupPassword).toHaveAttribute("type", "password");
  await page.getByLabel("Full name").fill(profile.fullName);
  await page.getByLabel("Division").fill("A");
  await expect(page.getByLabel("Branch")).toHaveValue("it");
  const branches = page.getByLabel("Branch");
  await expect(branches.locator("option")).toHaveCount(5);
  for (const value of ["ce", "ecs", "aids", "mca", "it"]) {
    await branches.selectOption(value);
    await expect(branches).toHaveValue(value);
    await expect(
      page.getByLabel("Admission year").locator("option"),
    ).toHaveCount(value === "mca" ? 2 : 4);
  }
  await expect(page.getByLabel("Branch")).toContainText(
    "Information Technology",
  );
  await expect(page.getByLabel("Admission year")).toHaveValue(
    String(admissionYear),
  );
  const loginPassword = page.getByLabel("Password", { exact: true });
  await expect(loginPassword).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(loginPassword).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(loginPassword).toHaveAttribute("type", "password");
  await loginPassword.fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible({
    timeout: 30000,
  });
  const loginField = page.getByLabel("Password", { exact: true });
  await expect(loginField).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(loginField).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(loginField).toHaveAttribute("type", "password");
  await loginField.fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/feed$/, { timeout: 30000 });
  const access = (await page.context().cookies()).find(
    (c) => c.name === "gu_at",
  );
  if (!access) throw Error("Missing session");
  const socket = io("http://localhost:4217", {
    transports: ["websocket"],
    reconnection: false,
    extraHeaders: {
      Cookie: "gu_at=" + access.value,
      Origin: "http://localhost:3217",
    },
  });
  try {
    await new Promise<void>((resolve, reject) => {
      socket.once("connect", () => resolve());
      socket.once("connect_error", () =>
        reject(Error("Authenticated realtime handshake failed")),
      );
    });
    expect(await socket.timeout(8000).emitWithAck("presence:ping")).toEqual({
      online: true,
    });
  } finally {
    socket.close();
  }
  const backgrounds = new Set<string>();
  for (const [path, section] of Object.entries({
    feed: "feed",
    communities: "communities",
    "c/test": "communities",
    messages: "personal",
    discover: "personal",
    "u/student": "personal",
    gaming: "gaming",
    "gaming/chess/room": "gaming",
    confessions: "confessions",
    corner: "corner",
    "tech-club": "tech-club",
    leaderboards: "leaderboards",
  })) {
    await page.goto("/" + path);
    await expect(page.locator(".shell")).toHaveAttribute(
      "data-section",
      section,
    );
    backgrounds.add(
      await page
        .locator(".shell")
        .evaluate((el) => getComputedStyle(el).getPropertyValue("--bg")),
    );
    await expect(page.getByText("Sign out", { exact: false })).toBeVisible();
  }
  expect(backgrounds.size).toBe(8);
  for (const width of [768, 767, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(page.getByRole("navigation", { name: "Sections" })).toHaveCSS(
      "flex-direction",
      width < 768 ? "row" : "column",
    );
    if (width < 768)
      await expect(
        page.getByRole("navigation", { name: "Sections" }),
      ).toHaveCSS("bottom", "0px");
  }
  await page.getByText("Sign out", { exact: false }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect((await page.request.get("/api/me")).status()).toBe(401);
  expect(
    (await page.context().cookies()).filter((c) =>
      ["gu_at", "gu_rt"].includes(c.name),
    ),
  ).toHaveLength(0);
});
test("email format, wrong domain, wrong password and signup cross-check", async ({
  request,
}) => {
  for (const [address, status] of [
    ["bad", 400],
    [email + "x", 400],
    [email, 401],
  ] as const) {
    const res = await request.post("/api/auth/login", {
      data: { email: address, password: "incorrect" },
    });
    expect(res.status()).toBe(status);
  }
  for (const key of ["branch", "admissionYear"]) {
    const res = await request.post("/api/auth/signup", {
      data: { ...profile, [key]: key === "branch" ? "ce" : admissionYear - 1 },
    });
    expect(res.status()).toBe(400);
    expect((await res.json()).error.fieldErrors[key]).toBeTruthy();
  }
});
