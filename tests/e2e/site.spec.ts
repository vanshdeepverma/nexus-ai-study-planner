import { test, expect } from "@playwright/test";
test("explore the platform", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.locator("h1")).toContainText("Learn Smarter");
  await page.waitForTimeout(850);
  await page.screenshot({ path: info.outputPath("landing.png") });
  await page.locator(".hero").getByText("How it works").click();
  await expect(page).toHaveURL(/#how$/);
});
test("protected pages, recovery and registration", async ({ page }) => {
  await page.goto("/app/library");
  await expect(page).toHaveURL(/login$/);
  await page.getByText("Forgot password?").click();
  await expect(page.getByText("Send reset code")).toBeVisible();
  await page.getByText("Back to login").click();
  await page.getByRole("navigation").getByText("Sign Up").click();
  const createAccount = page.getByRole("button", {
    name: "Create an account",
    exact: true,
  });
  await expect(createAccount).toBeVisible();
  const alert = page.getByRole("alert");
  if (await alert.count()) {
    await expect(alert).toContainText("Supabase is not configured");
    await expect(createAccount).toBeDisabled();
  }
});

test("reopened confirmation link explains how to log in", async ({ page }) => {
  await page.goto(
    "/app#error=access_denied&error_code=otp_expired&error_description=invalid",
  );
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("status")).toContainText("already been used");
  await expect(page.getByRole("button", { name: "Log in" })).toBeVisible();
});

test("public practice teaches and resets without login", async ({ page }) => {
  await page.goto("/");
  for (const choice of ["Queue", "It quadruples", "Answering from memory"]) {
    const demo = page.locator("#practice");
    await demo.getByText(choice, { exact: true }).click();
    await expect(demo.getByRole("status")).toContainText("Correct!");
    await demo
      .getByRole("button", { name: /Next question|See results/ })
      .click();
  }
  await expect(page.getByText("3 of 3 correct")).toBeVisible();
  await page.getByText("Try again").click();
  await expect(page.getByText("Queue", { exact: true })).toBeEnabled();
});
test("password login never creates accounts or sends links", async ({
  page,
}, info) => {
  const actions: string[] = [];
  await page.route("https://nexus.test/**", (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      actions.push(new URL(req.url()).pathname + new URL(req.url()).search);
      return route.fulfill({
        status: 400,
        json: {
          code: "invalid_credentials",
          message: "Invalid login credentials",
        },
      });
    }
    return route.fulfill({ json: { external: { email: true } } });
  });
  await page.goto("http://localhost:5196/login");
  await page.getByLabel("Email address").fill("learner@example.test");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute(
    "type",
    "text",
  );
  await page.getByRole("button", { name: "Hide password" }).click();
  await page.screenshot({
    path: info.outputPath("login.png"),
  });
  await page.getByRole("button", { name: "Log In" }).click();
  await expect(page.getByRole("alert")).toContainText("incorrect");
  expect(actions).toEqual(["/auth/v1/token?grant_type=password"]);
});
test("registration checks passwords, requests confirmation once and offers login", async ({
  page,
}, info) => {
  const actions: string[] = [];
  await page.route("https://nexus.test/**", (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      actions.push(new URL(req.url()).pathname);
      return route.fulfill({
        json: { id: "example", email: "learner@example.test" },
      });
    }
    return route.fulfill({ json: { external: { google: true, apple: true } } });
  });
  await page.goto("http://localhost:5196/signup");
  await expect(page.getByText("Continue with Apple")).toBeVisible();
  await page.screenshot({
    path: info.outputPath("signup.png"),
    fullPage: true,
  });
  await page.getByLabel("Email address").fill("learner@example.test");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByLabel("Confirm password").fill("another-password");
  const create = page.getByRole("button", { name: "Create an account" });
  await create.click();
  await expect(page.getByRole("alert")).toContainText("do not match");
  expect(actions).toEqual([]);
  await page.getByLabel("Confirm password").fill("test-password");
  await create.click();
  await expect(page.getByRole("status")).toContainText(
    "confirm your email once",
  );
  await expect(create).toHaveCount(0);
  await page.locator("footer").getByText("Login").click();
  await expect(page.getByRole("button", { name: "Log In" })).toBeVisible();
  expect(actions).toEqual(["/auth/v1/signup"]);
});
for (const name of ["Google", "Apple", "GitHub"])
  test(name + " starts its own Supabase OAuth flow", async ({ page }) => {
    await page.route("https://nexus.test/**", (route) =>
      route.fulfill({ json: { external: { [name.toLowerCase()]: true } } }),
    );
    await page.goto("http://localhost:5196/signup");
    await page.getByText("Continue with " + name).click();
    await expect(page).toHaveURL(/nexus\.test\/auth\/v1\/authorize/);
    const params = new URL(page.url()).searchParams;
    expect(params.get("provider")).toBe(name.toLowerCase());
    expect(params.get("prompt")).toBe(
      name === "Google" ? "select_account" : null,
    );
    expect(params.get("redirect_to")).toBe("http://localhost:5196/app");
  });
test("unconfirmed login waits for an explicit resend", async ({ page }) => {
  const actions: string[] = [];
  await page.route("https://nexus.test/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === "POST") actions.push(path);
    if (path.endsWith("/token"))
      return route.fulfill({
        status: 400,
        json: {
          error_code: "email_not_confirmed",
          message: "Email not confirmed",
        },
      });
    return route.fulfill({ json: {} });
  });
  await page.goto("http://localhost:5196/login");
  await page.getByLabel("Email address").fill("learner@example.test");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Log In" }).click();
  const resend = page.getByRole("button", { name: "Resend confirmation" });
  await expect(resend).toBeVisible();
  const mailHint = page.getByText(/latest email from NEXUS AI.*Spam or Junk/);
  await expect(mailHint).toBeVisible();
  expect(actions).toEqual(["/auth/v1/token"]);
  await resend.click();
  await expect(resend).toHaveCount(0);
  await expect(mailHint).toBeVisible();
  expect(actions).toEqual(["/auth/v1/token", "/auth/v1/resend"]);
});

test("Google login returns to the app and cancellation leaves password login available", async ({
  page,
}) => {
  await page.route("https://nexus.test/**", (route) =>
    route.fulfill({ json: { external: { google: true } } }),
  );
  await page.goto("http://localhost:5196/login");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page).toHaveURL(/nexus\.test\/auth\/v1\/authorize/);
  const params = new URL(page.url()).searchParams;
  expect(params.get("provider")).toBe("google");
  expect(params.get("prompt")).toBe("select_account");
  expect(params.get("redirect_to")).toBe("http://localhost:5196/app");
  await page.goto(
    "http://localhost:5196/app#error=access_denied&error_code=provider_error&error_description=cancelled",
  );
  await expect(page.getByRole("status")).toContainText(
    "Sign-in was interrupted",
  );
  await expect(page.getByRole("button", { name: "Log In" })).toBeEnabled();
});
test("public Google branding links and support address", async ({ page }) => {
  for (const [label, slug] of [
    ["Privacy Policy", "privacy"],
    ["Terms of Service", "terms"],
  ]) {
    await page.goto("/");
    await page.getByRole("link", { name: label }).click();
    await expect(page).toHaveURL(new RegExp("/" + slug + "[.]html$"));
    await expect(page.getByRole("heading", { name: label })).toBeVisible();
    await expect(
      page.getByText("nexus-ai-study-support@googlegroups.com"),
    ).toBeVisible();
    await expect(page.locator("body")).not.toContainText("@gmail.com");
    await page.goto("/login");
    await expect(page.getByRole("link", { name: label })).toHaveAttribute(
      "href",
      "/" + slug + ".html",
    );
  }
});
