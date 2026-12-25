import { test, expect } from "@playwright/test";

// Exercise Supabase JS and the browser routes without contacting a real mailbox.
const base = "http://localhost:5196";
const learner = {
  id: "bbbafc54-f949-4d2a-8e52-f046a04e23ab",
  email: "student@example.test",
  app_metadata: { provider: "email" },
  user_metadata: {},
  aud: "authenticated",
};
function callback(type: "signup" | "recovery") {
  const params = new URLSearchParams({
    type,
    access_token: "fixture-access",
    refresh_token: "fixture-refresh",
    token_type: "bearer",
    expires_in: "3600",
  });
  return base + (type === "signup" ? "/app#" : "/reset#") + params;
}

for (const type of ["signup", "recovery"] as const) {
  test(
    type + " returns to the intended page and clears the email link",
    async ({ page }) => {
      const recovery = type === "recovery";
      const sent: string[] = [];
      let updates = 0;
      await page.route("https://nexus.test/**", async (route) => {
        const req = route.request();
        const url = new URL(req.url());
        const reply = (json: unknown) => route.fulfill({ json });
        if (url.pathname === "/auth/v1/logout") return reply({});
        if (url.pathname === "/auth/v1/settings")
          return reply({ external: { email: true } });
        if (url.pathname === "/auth/v1/user") {
          if (req.method() === "PUT") {
            expect(req.postDataJSON().password).toBe("new-fixture-pass");
            updates++;
          }
          return reply(learner);
        }
        if (
          url.pathname === "/auth/v1/recover" ||
          url.pathname === "/auth/v1/signup"
        ) {
          expect(req.postDataJSON().email).toBe(learner.email);
          expect(url.searchParams.get("redirect_to")).toBe(
            base + (recovery ? "/reset" : "/app"),
          );
          sent.push(url.pathname);
          return reply(recovery ? {} : learner);
        }
        if (url.pathname.startsWith("/rest/v1/")) return reply([]);
        return route.abort();
      });
      await page.goto(base + (recovery ? "/forgot" : "/signup"));
      await page.getByLabel("Email address").fill(learner.email);
      if (!recovery) {
        await page.getByLabel("Password", { exact: true }).fill("fixture-pass");
        await page.getByLabel("Confirm password").fill("fixture-pass");
      }
      await page
        .getByRole("button", {
          name: recovery ? "Send reset code" : "Create an account",
        })
        .click();
      await expect(
        page.getByRole("heading", { name: "Check your email" }),
      ).toBeVisible();
      await expect(
        page.getByText(/latest email from NEXUS AI.*Spam or Junk/),
      ).toBeVisible();
      await page.goto(callback(type));
      if (recovery) {
        await expect(
          page.getByRole("button", { name: "Save password" }),
        ).toBeVisible();
        await expect(page).toHaveURL(/^http:\/\/localhost:5196\/reset#?$/);
        await page
          .getByLabel("Password", { exact: true })
          .fill("new-fixture-pass");
        await page.getByRole("button", { name: "Save password" }).click();
        await expect(
          page.getByRole("heading", { name: "Password updated" }),
        ).toBeVisible();
        await expect(page).toHaveURL(/^http:\/\/localhost:5196\/reset#?$/);
      } else {
        await expect(
          page.getByRole("heading", { name: "Set up your profile" }),
        ).toBeVisible();
        await expect(page).toHaveURL(/^http:\/\/localhost:5196\/app#?$/);
      }
      expect(sent).toEqual([recovery ? "/auth/v1/recover" : "/auth/v1/signup"]);
      expect(updates).toBe(recovery ? 1 : 0);
    },
  );
}

test("expired reset link offers a new request without editing the active account", async ({
  page,
}) => {
  await page.route("https://nexus.test/**", (route) =>
    route.fulfill({
      json: route.request().url().endsWith("/auth/v1/user") ? learner : [],
    }),
  );
  await page.goto(callback("signup"));
  await expect(
    page.getByRole("heading", { name: "Set up your profile" }),
  ).toBeVisible();
  await page.goto(base + "/reset#error=access_denied&error_code=otp_expired");
  await expect(page.getByRole("status")).toContainText("fresh code");
  await expect(page.getByRole("link", { name: "Settings" })).toHaveAttribute(
    "href",
    "/app/settings",
  );
  await expect(page.getByRole("button", { name: "Save password" })).toHaveCount(
    0,
  );
  await page.goto(base + "/reset");
  await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save password" })).toHaveCount(
    0,
  );
  await page.goto(base + "/reset#type=recovery&access_token=invalid");
  await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save password" })).toHaveCount(
    0,
  );
});

test("opening a second reset link in the same tab replaces the first form", async ({
  page,
}) => {
  await page.route("https://nexus.test/**", (route) =>
    route.fulfill({ json: learner }),
  );
  await page.goto(callback("recovery"));
  const save = page.getByRole("button", { name: "Save password" });
  await expect(save).toBeVisible();
  await page.goto(base + "/reset#error=access_denied&error_code=otp_expired");
  await expect(page.getByRole("status")).toContainText("fresh code");
  await expect(save).toHaveCount(0);
  await page.goto(callback("recovery"));
  await expect(save).toBeVisible();
});

test("a signed-out learner can request another code after expiry", async ({
  page,
}) => {
  await page.goto(base + "/reset?error=access_denied&error_code=otp_expired");
  await expect(page.getByRole("status")).toContainText("fresh code");
  await page.getByRole("link", { name: "request a new one" }).click();
  await expect(
    page.getByRole("button", { name: "Send reset code" }),
  ).toBeVisible();
});

for (const flow of [
  "signup",
  "recovery",
  "wrong recipient",
  "switched identity",
  "signed in",
] as const) {
  test("emailed code isolates " + flow, async ({ page }) => {
    const signup = flow === "signup";
    const other = {
      ...learner,
      id: "different-id",
      email: "other@example.test",
    };
    const codes: string[] = [];
    let writes = 0,
      workspaceReads = 0,
      logouts = 0;
    await page.route("https://nexus.test/**", async (route) => {
      const req = route.request(),
        path = new URL(req.url()).pathname;
      const reply = (json: unknown) => route.fulfill({ json });
      if (path.endsWith("/settings"))
        return reply({ external: { email: true } });
      if (path.endsWith("/signup") || path.endsWith("/recover"))
        return reply(signup ? learner : {});
      if (path.endsWith("/verify")) {
        const { email, token, type } = req.postDataJSON();
        expect(email).toBe(learner.email);
        expect(type).toBe(signup ? "email" : "recovery");
        codes.push(token);
        if (token === "000000")
          return route.fulfill({
            status: 403,
            json: { error_code: "otp_expired", message: "Expired" },
          });
        return reply({
          access_token: "isolated-code-session",
          refresh_token: "isolated-refresh",
          expires_in: 3600,
          token_type: "bearer",
          user: flow === "wrong recipient" ? other : learner,
        });
      }
      if (path.endsWith("/logout")) {
        expect(new URL(req.url()).searchParams.get("scope")).toBe("local");
        expect(req.headers().authorization).toBe(
          "Bearer isolated-code-session",
        );
        logouts++;
        return reply({});
      }
      if (path.endsWith("/user")) {
        if (req.headers().authorization === "Bearer fixture-access")
          return reply(learner);
        expect(req.headers().authorization).toBe(
          "Bearer isolated-code-session",
        );
        if (req.method() === "PUT") {
          writes++;
          expect(req.postDataJSON().password).toBe("fixture-change");
        }
        return reply(flow === "switched identity" ? other : learner);
      }
      if (path.startsWith("/rest/v1/")) {
        workspaceReads++;
        return reply([]);
      }
      return route.abort();
    });
    if (flow === "signed in") {
      await page.goto(callback("signup"));
      await expect(
        page.getByRole("heading", { name: "Set up your profile" }),
      ).toBeVisible();
      workspaceReads = 0;
    }
    await page.goto(base + (signup ? "/signup" : "/forgot"));
    const address = page.getByLabel("Email address");
    if (flow === "signed in") {
      await expect(address).toHaveValue(learner.email);
      await expect(address).not.toBeEditable();
    } else await address.fill(learner.email);
    if (signup) {
      await page.getByLabel("Password", { exact: true }).fill("fixture-pass");
      await page.getByLabel("Confirm password").fill("fixture-pass");
    }
    await page
      .getByRole("button", {
        name: signup ? "Create an account" : "Send reset code",
      })
      .click();
    const input = page.getByLabel(signup ? "Confirmation code" : "Reset code");
    await expect(input).toHaveAttribute("autocomplete", "one-time-code");
    await input.fill("000000");
    const verify = page.getByRole("button", {
      name: signup ? "Confirm email" : "Verify reset code",
    });
    await verify.click();
    await expect(page.getByRole("alert")).toContainText("incorrect or expired");
    await input.fill("01234567");
    await verify.click();
    if (flow === "wrong recipient") {
      await expect(page.getByRole("alert")).toContainText(
        "could not be verified",
      );
      await expect(
        page.getByRole("button", { name: "Save password" }),
      ).toHaveCount(0);
    } else if (signup) {
      await expect(
        page.getByRole("heading", { name: "Email confirmed" }),
      ).toBeVisible();
    } else {
      await expect(page.getByText(learner.email)).toBeVisible();
      await page.getByLabel("Password", { exact: true }).fill("fixture-change");
      await page.getByRole("button", { name: "Save password" }).click();
      if (flow === "switched identity")
        await expect(page.getByRole("alert")).toContainText(
          "could not be verified",
        );
      else
        await expect(
          page.getByRole("heading", { name: "Password updated" }),
        ).toBeVisible();
    }
    expect(codes).toEqual(["000000", "01234567"]);
    expect(writes).toBe(flow === "recovery" || flow === "signed in" ? 1 : 0);
    expect(workspaceReads).toBe(0);
    expect(logouts).toBe(flow === "switched identity" ? 0 : 1);
    expect(page.url()).not.toContain("01234567");
    expect(
      await page.evaluate(() => JSON.stringify(localStorage)),
    ).not.toContain("isolated-code-session");
    if (flow === "signed in")
      expect(
        await page.evaluate(() => JSON.stringify(sessionStorage)),
      ).not.toContain("fixture-access");
  });
}
