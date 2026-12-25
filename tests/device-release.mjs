// Verify the exact production mode bundle against an isolated, synthetic identity.
// Uses the public model download only with NEXUS_TEST_DOWNLOAD=1.
import { chromium, expect } from "@playwright/test";
import { build, preview } from "vite";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const hosted = process.env.NEXUS_CHECK_AI_MODE === "cloudflare";
const dir = await mkdtemp(join(tmpdir(), "nexus-device-web-"));
Object.assign(process.env, {
  VITE_SUPABASE_URL: "https://nexus.test",
  VITE_SUPABASE_ANON_KEY: "local-test",
  VITE_API_URL: "/api",
  VITE_AI_MODE: hosted ? "cloudflare" : "device",
});
const config = {
  root: "apps/web",
  build: { outDir: dir },
  preview: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
};
await build(config);
const server = await preview(config);
const origin = "http://127.0.0.1:" + server.httpServer.address().port;
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const errors = [],
    blocked = [],
    turns = [];
  const user = {
    id: crypto.randomUUID(),
    email: "test@example.test",
    aud: "authenticated",
    app_metadata: {},
    user_metadata: {},
  };
  const data = {
    profiles: [
      {
        name: "Test",
        course: "Physics",
        semester: "1",
        university: "Example",
        owner_id: user.id,
      },
    ],
    turns,
  };
  const download = !hosted && process.env.NEXUS_TEST_DOWNLOAD === "1";
  let tutorRequests = 0;
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname,
      send = (json) => route.fulfill({ json });
    if (hosted && /\.(?:gguf|wasm)(?:$|\?)/.test(path)) {
      blocked.push(path);
      return route.abort();
    }
    if (hosted && url.origin === origin && path === "/api/tutor") {
      const item = req.postDataJSON();
      assert.equal(item.hosted, true);
      assert.equal(req.headers().authorization, "Bearer example");
      assert.equal(item.context, "{}");
      if (++tutorRequests === 1)
        return route.fulfill({
          status: 429,
          json: { error: "Shared allowance reached" },
        });
      turns.unshift({
        id: item.turnId,
        owner_id: user.id,
        ...item,
        answer: "Paris",
        created_at: new Date().toISOString(),
      });
      return route.fulfill({
        contentType: "application/x-ndjson",
        body: '{"text":"Par"}\n{"text":"is"}\n{"done":true}\n',
      });
    }
    if (url.origin === origin && !path.startsWith("/api/"))
      return route.continue();
    if (
      download &&
      req.method() === "GET" &&
      (url.hostname === "huggingface.co" || url.hostname.endsWith(".hf.co"))
    ) {
      assert(
        !req.headers()["authorization"] &&
          !req.headers().cookie &&
          !req.headers().referer,
      );
      return route.continue();
    }
    if (url.hostname === "nexus.test") {
      if (path.endsWith("/token"))
        return send({
          user,
          token_type: "bearer",
          access_token: "example",
          refresh_token: "example",
          expires_in: 3600,
        });
      if (path.endsWith("/user")) return send(user);
      if (path.endsWith("/settings"))
        return send({ external: { email: true } });
      if (path === "/rest/v1/turns" && req.method() === "POST") {
        const item = req.postDataJSON();
        assert.equal(item.owner_id, user.id);
        turns.unshift({ ...item, created_at: new Date().toISOString() });
        return send(item);
      }
      if (path.startsWith("/rest/v1/") && req.method() === "GET")
        return send(data[path.split("/").at(-1)] || []);
    }
    blocked.push(url.hostname + path);
    return route.abort();
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto(origin + "/login");
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill("test-only");
  await button("Log In").click();
  await page
    .locator("aside")
    .getByRole("link", { name: "AI Tutor", exact: true })
    .click();
  if (hosted) {
    const engine = page.getByLabel("Answer with");
    await expect(engine).toHaveValue("cloud");
    await expect(engine).not.toContainText("On-device");
    await page.getByText(/Cloudflare AI · Privacy/).click();
    await expect(page.getByText(/Cloudflare processes/)).toBeVisible();
    await expect(page.getByText(/491 MB/)).toHaveCount(0);
    await page.setViewportSize({ width: 375, height: 812 });
    await expect(button("Ask tutor")).toBeVisible();
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      "Tutor overflows a small phone screen",
    );
    const input = page.getByLabel("Question", { exact: true });
    const question = "What is the capital of France?";
    await input.fill(question);
    await button("Ask tutor").click();
    await expect(page.getByText(/Shared allowance reached/)).toBeVisible();
    await expect(input).toHaveValue(question);
    await engine.selectOption("search");
    await expect(button("Find passages")).toBeVisible();
    await engine.selectOption("cloud");
    await button("Ask tutor").click();
    await expect(page.getByText("Paris", { exact: true })).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 800 });
    assert.equal(tutorRequests, 2);
    assert.equal(turns.length, 1);
    await expect(page.getByLabel(/Include up to two/)).toBeChecked();
    await button("＋ New conversation").click();
    await button(question).click();
    await expect(page.getByLabel(/Include up to two/)).not.toBeChecked();
    assert.deepEqual(blocked, []);
    assert.deepEqual(errors, []);
    console.log(
      "PASS hosted bundle, no model or third party request, quota, retry, search and chat privacy (simulated services)",
    );
  } else {
    await expect(page.getByLabel("Answer with")).toHaveValue("device");
    await expect(page.getByLabel("Answer with")).not.toContainText("Cloud AI");
    await page
      .getByLabel("Question", { exact: true })
      .fill("What is the capital of France? Answer only with the city name.");
    if (download) await button("Download & start").click();
    else
      await page
        .getByLabel("Local Qwen model")
        .setInputFiles(process.env.NEXUS_TEST_GGUF);
    await expect(button("Ask tutor")).toBeEnabled({ timeout: 200000 });
    await button("Ask tutor").click();
    await expect(page.getByText(/On this device · Qwen/)).toBeVisible({
      timeout: 40000,
    });
    assert.match(turns[0].answer, /Paris/i);
    await page
      .locator("aside")
      .getByRole("link", { name: "Practice", exact: false })
      .first()
      .click();
    await page.locator("input[name=topic]").fill("Cell biology");
    await button("Generate 5 questions").click();
    const dialog = page.getByRole("dialog", { name: "On-device study tools" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/Writing question/)).toBeVisible({
      timeout: 40000,
    });
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(dialog).toHaveCount(0, { timeout: 30000 });
    assert.deepEqual(blocked, []);
    assert.deepEqual(errors, []);
    console.log(
      "PASS production build, local tutor, saved answer, quiz startup and cancellation, no external inference",
    );
  }
} finally {
  await browser.close();
  await server.close();
}
