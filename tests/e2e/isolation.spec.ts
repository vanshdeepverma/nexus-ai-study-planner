import { test, expect, type BrowserContext, type Page } from "@playwright/test";

const base = "http://localhost:5196";
const learner = (id: string) => ({
  id,
  email: id.toLowerCase() + "@example.test",
  app_metadata: { provider: "email" },
  user_metadata: {},
  aud: "authenticated",
});
const profile = (id: string) => ({
  owner_id: id,
  name: id,
  university: id + " College",
  course: "Biology",
  semester: "1",
  subjects: [id + " subject"],
  goals: "Learn",
  target: 3,
});

async function accounts(context: BrowserContext, mismatch = "") {
  const reads: string[] = [];
  await context.route("https://nexus.test/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname;
    const reply = (json: unknown) => route.fulfill({ json });
    if (path.endsWith("/settings")) return reply({ external: { email: true } });
    if (path.endsWith("/token") || path.endsWith("/verify")) {
      const id =
        mismatch !== "login" &&
        req.postDataJSON().email === learner("Alpha").email
          ? "Alpha"
          : "Beta";
      return reply({
        user: learner(id),
        access_token: id,
        refresh_token: "fixture-" + id,
        expires_in: 3600,
        token_type: "bearer",
      });
    }
    if (path.endsWith("/logout") || path.endsWith("/recover")) return reply({});
    const id = req.headers().authorization?.split(" ")[1];
    if (!["Alpha", "Beta"].includes(id)) return route.abort();
    if (path.endsWith("/user"))
      return reply(learner(mismatch === "session" ? "Beta" : id));
    if (!path.startsWith("/rest/v1/")) return route.abort();
    reads.push(path);
    expect(url.searchParams.get("owner_id")).toBe("eq." + id);
    if (path.endsWith("/profiles"))
      return reply([profile(mismatch === "profile" ? "Beta" : id)]);
    if (path.endsWith("/tasks")) {
      const owner = mismatch === "task" ? "Beta" : id;
      return reply([
        {
          id: owner,
          owner_id: owner,
          title: owner + " private task",
          subject: owner + " subject",
          due: "2099-01-01",
          created_at: new Date().toISOString(),
        },
      ]);
    }
    return reply([]);
  });
  return reads;
}
async function login(p: Page, name: string) {
  await p.goto(base + "/login");
  await p.getByLabel("Email address").fill(learner(name).email);
  await p.getByLabel("Password", { exact: true }).fill("fixture-password");
  await p.getByRole("button", { name: "Log In", exact: true }).click();
}
const welcome = (p: Page, name: string) =>
  p.getByRole("heading", { name: "Welcome, " + name });
test("a second tab must never replace the first learner, including after reload", async ({
  context,
  page,
}) => {
  await accounts(context);
  const second = await context.newPage();
  await login(page, "Alpha");
  await expect(welcome(page, "Alpha")).toBeVisible();
  await second.goto(base + "/app/profile");
  await expect(second.getByLabel("Email address")).toBeVisible();
  await login(second, "Beta");
  await expect(welcome(second, "Beta")).toBeVisible();
  for (const [view, name, other] of [
    [page, "Alpha", "Beta"],
    [second, "Beta", "Alpha"],
  ] as const) {
    await view.reload();
    await expect(welcome(view, name)).toBeVisible();
    await expect(
      view.getByRole("link", { name: name + " private task" }),
    ).toBeVisible();
    await expect(view.locator("body")).not.toContainText(other);
    await view.getByRole("link", { name: "Profile", exact: true }).click();
    await expect(view.getByLabel("University")).toHaveValue(name + " College");
    await expect(view.locator("body")).not.toContainText(learner(other).email);
  }
});
for (const mismatch of ["login", "session", "profile", "task"]) {
  test(
    "blocks a mismatched " + mismatch + " before rendering saved data",
    async ({ context, page }) => {
      const reads = await accounts(context, mismatch);
      await login(page, "Alpha");
      await expect(page.getByRole("alert")).toContainText(
        /account|sign in|identity/i,
      );
      await expect(page.locator("body")).not.toContainText(
        /private task|Welcome,|College|Set up your profile/,
      );
      if (mismatch === "session" || mismatch === "login")
        expect(reads).toEqual([]);
    },
  );
}
test("a reset signs out only the matching learner's open tabs", async ({
  page,
  context,
}) => {
  await accounts(context);
  await login(page, "Alpha");
  await expect(welcome(page, "Alpha")).toBeVisible();
  const second = await context.newPage();
  await login(second, "Beta");
  await expect(welcome(second, "Beta")).toBeVisible();
  const reset = await context.newPage();
  await reset.goto(base + "/forgot");
  await reset.getByLabel("Email address").fill(learner("Alpha").email);
  await reset.getByText("Send reset code").click();
  await reset.getByLabel("Reset code").fill("01234567");
  await reset.getByText("Verify reset code").click();
  await reset
    .getByLabel("Password", { exact: true })
    .fill("new-fixture-password");
  await reset.getByText("Save password").click();
  await expect(
    reset.getByRole("heading", { name: "Password updated" }),
  ).toBeVisible();
  await expect(page.getByLabel("Email address")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Email address")).toBeVisible();
  await expect(welcome(second, "Beta")).toBeVisible();
  await reset.getByText("Back to login").click();
  await expect(reset.getByLabel("Email address")).toBeVisible();
  await expect(reset.locator("body")).not.toContainText("Beta");
});
