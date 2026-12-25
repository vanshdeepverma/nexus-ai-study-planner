import { test, expect } from "@playwright/test";
import { sourceLabel } from "../../packages/shared/index";

test("attach, label, reopen and ask, then switch to a general conversation", async ({
  page,
}) => {
  const base = "http://localhost:5196";
  const user = {
    id: crypto.randomUUID(),
    email: "student@example.test",
    app_metadata: {},
    user_metadata: {},
    aud: "authenticated",
  };
  const id = crypto.randomUUID();
  const name = "class-notes.txt";
  const body = "The field trip counted 38 snow leopards.";
  const tables: Record<string, Record<string, unknown>[]> = {
    profiles: [
      {
        owner_id: user.id,
        name: "Lee",
        course: "Art",
        university: "Example",
        semester: "2",
      },
    ],
    turns: [],
    documents: [],
    study_records: [],
    chunks: [],
  };
  const now = new Date().toISOString();
  await page.route("https://nexus.test/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname;
    const send = (json: unknown) => route.fulfill({ json });
    if (path.endsWith("/settings")) return send({ external: { email: true } });
    if (path.endsWith("/token"))
      return send({
        user,
        token_type: "bearer",
        access_token: "student-session",
        refresh_token: "fixture",
        expires_in: 3600,
      });
    if (path.endsWith("/user")) return send(user);
    if (path === "/api/documents") {
      const payload = req.postDataBuffer()!.toString();
      expect(payload).toContain(name);
      expect(payload).toContain(body);
      expect(payload).toContain("Wildlife");
      tables.documents.push({ id, owner_id: user.id, name, created_at: now });
      tables.study_records.push({
        id: crypto.randomUUID(),
        owner_id: user.id,
        label: sourceLabel(id),
        kind: "material",
        payload: { subject: "Wildlife" },
        created_at: now,
      });
      tables.chunks.push({ owner_id: user.id, document_id: id, page: 1, body });
      return send({ id });
    }
    if (path === "/rest/v1/turns" && req.method() === "POST") {
      const local = req.postDataJSON();
      expect(local.owner_id).toBe(user.id);
      tables.turns.unshift({ ...local, created_at: now });
      return send(local);
    }
    if (path === "/api/tutor") {
      const question = req.postDataJSON();
      tables.turns.unshift({
        ...question,
        id: question.turnId,
        owner_id: user.id,
        created_at: now,
        answer: question.doc ? "38 leopards" : "Mars",
      });
      return route.fulfill({
        // Simulate a committed answer whose last stream frame was lost.
        body: question.doc ? '{"text":"38"}\n' : '{"done":true}\n',
        contentType: "application/x-ndjson",
      });
    }
    if (path === "/rest/v1/study_records" && req.method() === "POST") {
      const value = req.postDataJSON();
      expect(value.owner_id).toBe(user.id);
      if (value.kind === "chat" || value.kind === "resource") {
        const row = tables.study_records.find(
          (r) => r.label === value.label && r.kind === value.kind,
        );
        if (row) Object.assign(row, value);
        else
          tables.study_records.push({
            ...value,
            created_at: now,
            id: crypto.randomUUID(),
          });
        return send({ id });
      }
      expect(value.label).toBe(sourceLabel(id));
      Object.assign(tables.study_records[0], value);
      return send({ id });
    }
    if (path.endsWith("/rpc/delete_tutor_thread")) {
      const target = req.postDataJSON().target;
      expect(target).toBe(tables.turns[0].thread);
      tables.turns = tables.turns.filter((t) => t.thread !== target);
      return send(null);
    }
    if (path.startsWith("/rest/v1/")) {
      if (path.endsWith("/documents") && req.method() !== "GET") {
        expect(url.searchParams.get("owner_id")).toBe("eq." + user.id);
        expect(url.searchParams.get("id")).toBe("eq." + id);
        if (req.method() === "PATCH")
          Object.assign(tables.documents[0], req.postDataJSON());
        if (req.method() === "DELETE") tables.documents = [];
        return send({ id });
      }
      expect(url.searchParams.get("owner_id")).toBe("eq." + user.id);
      if (path.endsWith("/turns") && url.searchParams.has("id")) {
        const t = tables.turns[0];
        expect(url.searchParams.get("thread")).toBe("eq." + t.thread);
        expect(url.searchParams.get("id")).toBe("eq." + t.id);
        return send([t]);
      }
      if (path.endsWith("/chunks"))
        expect(url.searchParams.get("document_id")).toBe("eq." + id);
      return send(tables[path.split("/").pop()!] ?? []);
    }
    return route.abort();
  });
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const link = (name: string) =>
    page.getByRole("link", { name, exact: true }).click();
  const question = page.getByLabel("Question", { exact: true });
  await page.goto(base + "/login");
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill("test-only");
  await click("Log In");
  await page
    .locator("aside")
    .getByRole("link", { name: "AI Tutor", exact: true })
    .click();
  await question.fill("How many snow leopards?");
  await expect(
    page.getByRole("button", { name: "Ask tutor", exact: true }),
  ).toBeEnabled();
  await click("Upload document");
  await page
    .locator("input[type=file]")
    .setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from(body) });
  await page.getByLabel("Subject (optional)").fill("Wildlife");
  await click("Upload and attach");
  await expect(page.locator("select[name=doc]")).toHaveValue(id);
  const engine = page.getByLabel("Answer with");
  await engine.selectOption("search");
  await click("Find passages");
  await expect(page.getByText(body)).toBeVisible();
  expect(tables.turns).toHaveLength(0);
  await question.fill("Tigers");
  await click("Find passages");
  await expect(page.getByText(/No matching passages/)).toBeVisible();
  await engine.selectOption("device");
  await expect(
    page.getByRole("button", { name: "Download & start" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Ask tutor", exact: true }),
  ).toBeDisabled();
  await page
    .getByLabel("Local Qwen model")
    .setInputFiles({
      name: "wrong.gguf",
      mimeType: "application/octet-stream",
      buffer: Buffer.from("bad model"),
    });
  await expect(page.getByText(/Model verification failed/)).toBeVisible();
  expect(tables.turns).toHaveLength(0);
  await engine.selectOption("cloud");
  await question.fill("How many snow leopards?");
  await expect(question).toHaveValue("How many snow leopards?");
  await click("Ask tutor");
  await expect(page.getByText("38 leopards", { exact: true })).toBeVisible();
  expect(tables.turns[0]).toMatchObject({ doc: id, subject: "Wildlife" });
  expect(tables.turns).toHaveLength(1);
  await expect(question).toHaveValue("");
  await expect(page.getByText("Stream interrupted. Please retry.")).toHaveCount(
    0,
  );
  page.once("dialog", (dialog) => dialog.accept("Wild cats"));
  await click("Rename");
  await expect(page.getByRole("button", { name: "Wild cats" })).toBeVisible();
  await page.getByLabel("Search conversations").fill("invisible");
  await expect(page.getByRole("button", { name: "Wild cats" })).toHaveCount(0);
  await page.getByLabel("Search conversations").fill("");
  await click("＋ New conversation");
  await expect(page.locator("select[name=doc]")).toHaveValue("");
  await question.fill("What is the red planet?");
  await click("Ask tutor");
  await expect(page.getByText("Mars", { exact: true })).toBeVisible();
  expect(tables.turns[0]).not.toHaveProperty("doc");
  expect(tables.turns[0].subject).toBe("General");
  await page
    .getByRole("combobox", { name: "Save as" })
    .selectOption("Study notes");
  await expect(page.getByText("Saved in Library.")).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await click("Delete chat");
  await expect(page.getByText("Mars", { exact: true })).toHaveCount(0);
  expect(tables.turns).toHaveLength(1);
  await link("Library");
  await page.getByText("Wildlife", { exact: true }).click();
  await page
    .locator("details")
    .getByLabel("Subject (optional)")
    .fill("Ecology");
  await page.getByLabel("Category", { exact: true }).fill("Research");
  await click("Save subject");
  await expect(page.getByText("Subject saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Ecology", { exact: true })).toBeVisible();
  await page.getByLabel("Search library").fill("astronomy");
  await expect(page.getByText("No matching documents.")).toBeVisible();
  await page.getByLabel("Search library").fill("Research");
  await link("Read text");
  await expect(page.getByText(body)).toBeVisible();
  await link("← Library");
  await link("Ask tutor");
  await expect(page.locator("select[name=doc]")).toHaveValue(id);
  await expect(page.locator("select[name=doc] option:checked")).toContainText(
    "Ecology",
  );
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  if (process.env.NEXUS_TEST_GGUF && test.info().project.name === "desktop") {
    test.setTimeout(120000);
    await engine.selectOption("device");
    await page
      .getByLabel("Local Qwen model")
      .setInputFiles(process.env.NEXUS_TEST_GGUF);
    await expect(page.getByText("Qwen is ready on this device")).toBeVisible({
      timeout: 30000,
    });
    await question.fill(
      "How many snow leopards were counted? Answer with just the number.",
    );
    const n = tables.turns.length;
    await click("Ask tutor");
    await expect(page.getByText(/On this device · Qwen/)).toBeVisible({
      timeout: 60000,
    });
    expect(tables.turns.length).toBe(n + 1);
    expect(tables.turns[0].answer).toMatch(/38.*[\s\S]*Retrieved sections 1/);
    await page.reload();
    await expect(engine).toHaveValue("device");
    await expect(page.getByText("Start saved model")).toBeVisible();
    await click("Start saved model");
    await expect(page.getByText("Qwen is ready on this device")).toBeVisible({
      timeout: 30000,
    });
    page.once("dialog", (d) => d.accept());
    await click("Remove model from browser");
    await expect(page.getByText("Download & start")).toBeVisible();
  }
  await link("Library");
  await link("Study kit");
  await link("Create practice exam");
  await expect(page.locator("input[name=subject]")).toHaveValue("Ecology");
  await link("Library");
  await expect(page.getByText("Saved from Tutor")).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept("Animals"));
  await click("Rename");
  await expect(page.getByText("Animals.txt")).toBeVisible();
  const file = page.waitForEvent("download");
  await click("Download text");
  expect((await file).suggestedFilename()).toBe("Animals.txt");
  page.once("dialog", (dialog) => dialog.dismiss());
  await click("Delete document");
  expect(tables.documents).toHaveLength(1);
  page.once("dialog", (dialog) => dialog.accept());
  await click("Delete document");
  await expect(page.getByText("No documents yet.")).toBeVisible();
  await expect(page.getByText("Saved from Tutor")).toBeVisible();
});
