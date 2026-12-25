import { test, expect } from "@playwright/test";
test("study journey with isolated HTTP fixtures", async ({ page }, info) => {
  test.setTimeout(90000);
  const student = {
    id: "11111111-1111-4111-8111-111111111111",
    email: "learner@example.test",
    app_metadata: {},
    user_metadata: {},
    aud: "authenticated",
  };
  type Row = Record<string, unknown>;
  const tables: Record<string, Row[]> = {
    profiles: [],
    profile_photos: [],
    study_records: [],
    tasks: [],
    attempts: [],
    turns: [],
    documents: [],
  };
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://nexus.test/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    const json = (data: unknown) => route.fulfill({ json: data });
    if (path === "/auth/v1/token")
      return json({
        access_token: "test-session",
        refresh_token: "test-refresh",
        expires_in: 3600,
        token_type: "bearer",
        user: student,
      });
    if (path === "/auth/v1/settings")
      return json({ external: { email: true } });
    if (path === "/auth/v1/user") return json(student);
    if (path === "/auth/v1/logout") return json({});
    if (path === "/api/quiz")
      return json({
        questions: Array.from({ length: 5 }, (_, i) => ({
          question: "Pick A " + i,
          choices: ["Alpha", "Beta", "Gamma", "Delta"],
          correct: 0,
          explanation: "First letter",
        })),
      });
    if (path === "/api/tutor") {
      tables.turns.push({
        owner_id: student.id,
        ...req.postDataJSON(),
        answer: "**Worked solution** $x^2$",
        created_at: new Date().toISOString(),
        id: "1",
      });
      return route.fulfill({
        body: '{"text":"**Worked solution** $x^2$"}\n{"done":true}\n',
        contentType: "application/x-ndjson",
      });
    }
    const rows = tables[path.split("/").pop()!];
    if (!rows) return route.abort();
    if (path === "/rest/v1/study_records" && req.method() === "POST") {
      const value = req.postDataJSON();
      const existing = rows.find(
        (r) => r.label === value.label && r.kind === value.kind,
      );
      if (existing) Object.assign(existing, value);
      else
        rows.unshift({
          id: String(rows.length + 1),
          created_at: new Date().toISOString(),
          ...value,
        });
      return json({ id: "1" });
    }
    if (req.method() === "POST")
      rows.push({
        id: "1",
        created_at: new Date().toISOString(),
        ...req.postDataJSON(),
      });
    if (req.method() === "PATCH") Object.assign(rows[0], req.postDataJSON());
    return json(
      req.headers().accept?.includes("vnd.pgrst.object")
        ? rows[0] || null
        : rows,
    );
  });
  await page.goto("http://localhost:5196/login");
  await page.getByLabel("Email").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Log in" }).click();
  for (const [label, value] of Object.entries({
    Name: "Mira",
    Course: "BSc Computing",
    Semester: "1",
    University: "College",
  }))
    await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByText("Review details").click();
  await page.getByText("Confirm and open dashboard").click();
  await expect(page.getByText("Welcome, Mira")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Welcome, Mira")).toBeVisible();
  await page.screenshot({
    path: "/tmp/dashboard-" + info.project.name + ".png",
  });
  const visit = (name: string) =>
    page.locator("aside").getByText(name, { exact: true }).click();
  await page.getByText("Log study time").click();
  await page.getByLabel("What did you study?").fill("Light");
  await page.getByLabel("Minutes studied").fill("17");
  await page.getByText("Save session").click();
  await expect(page.getByText("17 min", { exact: true })).toBeVisible();
  await visit("My Syllabus");
  await page.getByText("Enter manually").click();
  await page.getByLabel("Syllabus name").fill("Science");
  await page.getByLabel("subject", { exact: true }).fill("Physics");
  await page.getByLabel("topic", { exact: true }).fill("Optics");
  expect(tables.study_records.some((r) => r.kind === "syllabus")).toBeFalsy();
  await page.getByText("Approve syllabus").click();
  await page
    .getByRole("combobox", { name: "Progress", exact: true })
    .selectOption("Completed");
  await expect(page.getByText("100% complete")).toBeVisible();
  await page.getByText("Schedule revision").click();
  await expect(page.getByText("Revision scheduled.")).toBeVisible();
  await visit("Learning Planner");
  await page.getByPlaceholder("Review lecture notes").fill("Study waves");
  await page.getByText("Add task").click();
  await page.getByText("Day", { exact: true }).click();
  await page.getByRole("checkbox").click();
  await expect(page.getByRole("checkbox")).toBeChecked();
  await expect(page.getByRole("checkbox")).toBeEnabled();
  await visit("Dashboard");
  await expect(
    page.getByText("Task completed today", { exact: true }),
  ).toBeVisible();
  await visit("AI Tutor");
  await expect(page.locator('[name="subject"]')).toHaveCount(0);
  await page.getByPlaceholder("Ask about any topic…").fill("Explain waves");
  await page.getByRole("button", { name: "Ask tutor" }).click();
  await expect(page.getByText("Worked solution")).toBeVisible();
  await expect(page.locator(".katex")).toBeVisible();
  expect(tables.turns[0]).toMatchObject({
    subject: "General",
    mode: "Direct answer",
    question: "Explain waves",
  });
  expect(tables.turns[0]).not.toHaveProperty("doc");
  await visit("Dashboard");
  await page.getByText("Resume lesson").click();
  await expect(page.getByText("Worked solution")).toBeVisible();
  await visit("Library");
  await expect(page.getByText("No documents yet.")).toBeVisible();
  await visit("Practice & Quizzes");
  await expect(
    page.getByRole("heading", { name: "Practice quizzes" }),
  ).toBeVisible();
  await page.getByLabel("Subject (optional)").fill("Physics");
  await page.getByPlaceholder("What do you want to practice?").fill("Alphabet");
  await expect(page.locator("input[name=subject]")).toHaveValue("Physics");
  await page.getByText("Generate 5 questions").click();
  for (let i = 0; i < 5; i++)
    await page
      .getByText(i === 4 ? "Beta" : "Alpha", { exact: true })
      .nth(i)
      .click();
  await page.getByText("Submit answers").click();
  await expect(page.getByText("Alphabet · 4/5")).toBeVisible();
  await visit("Dashboard");
  await page
    .getByRole("link", { name: /Review Physics/ })
    .click({ timeout: 7000 });
  await page.getByText("Alpha", { exact: true }).click();
  await page.getByText("See results").click();
  await expect(page.getByText("1 of 1 correct")).toBeVisible();
  await visit("Learning");
  const link = (name: string) =>
    page.getByRole("link", { name, exact: true }).click();
  const press = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await expect(
    page.getByText("4 of 5 correct", { exact: false }),
  ).toBeVisible();
  await link("Roadmap");
  await press("Save roadmap");
  await expect(page.getByText("Roadmap saved.")).toBeVisible();
  await press("Mark complete");
  await expect(page.getByText(/1 session completed/)).toBeVisible();
  await link("Review");
  await page.getByRole("button", { name: /A Alpha/ }).click();
  await press("Save and continue");
  await expect(page.getByText("No reviews due")).toBeVisible();
  await page.reload();
  await expect(page.getByText("No reviews due")).toBeVisible();
  await link("Exams");
  await press("Start timed exam");
  await expect(page.getByRole("radio")).toHaveCount(160);
  await page.getByRole("radio").nth(2).check();
  await page.reload();
  await expect(page.getByRole("radio").nth(2)).toBeChecked();
  await page.getByRole("link", { name: "Coding 1", exact: true }).click();
  await expect(page.getByLabel("Solution 1")).toBeInViewport();
  page.once("dialog", (dialog) => dialog.accept());
  await press("Submit exam");
  await expect(page.getByText(/1\/40 MCQs correct/)).toBeVisible();
  await link("Coding Lab");
  await press("Run Java");
  await expect(
    page.locator("pre[aria-live]").filter({ hasText: "Hello, Java!" }),
  ).toBeVisible({
    timeout: 15000,
  });
  await page.getByLabel("Language", { exact: true }).selectOption("JavaScript");
  await page.getByLabel("Standard input").fill("Mira");
  await press("Run JavaScript");
  await expect(page.locator("pre[aria-live]")).toHaveText("Hello, Mira!");
  await page.getByLabel("Language", { exact: true }).selectOption("TypeScript");
  await page
    .getByRole("textbox", { name: "main.ts", exact: true })
    .fill("const n: number = 12;console.log(n*n,typeof fetch,typeof document)");
  await press("Run TypeScript");
  await expect(page.locator("pre[aria-live]")).toHaveText(
    "144 undefined undefined",
  );
  await link("Progress");
  await expect(page.getByText("First quiz")).toBeVisible();
  await visit("Profile");
  await expect(
    page.getByRole("heading", { name: "Profile", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("University")).toHaveValue("College");
  await expect(page.getByText("Reset password")).toHaveCount(0);
  await expect(page.locator("main")).toHaveCSS("opacity", "1");
  await page.screenshot({
    path: "/tmp/nx-profile-" + info.project.name + ".png",
  });
  await visit("Settings");
  await expect(page.getByLabel("University")).toHaveCount(0);
  await expect(page.getByText("Reset password")).toBeVisible();
  await page.getByRole("button", { name: "Day", exact: true }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Day", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("main")).toHaveCSS("opacity", "1");
  await page.screenshot({
    path: "/tmp/nx-settings-" + info.project.name + ".png",
  });
  await visit("Learning Planner");
  await expect(
    page.getByRole("button", { name: "Day", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/login$/);
  expect(errors).toEqual([]);
});

test("a second user on the same browser must complete an independent blank profile", async ({
  page,
}) => {
  const base = "http://localhost:5196";
  const first = "11111111-1111-4111-8111-111111111111",
    second = "22222222-2222-4222-8222-222222222222";
  const profiles: Record<string, Record<string, unknown>> = {
    [first]: {
      owner_id: first,
      name: "Original",
      course: "BSc",
      semester: "5",
      subjects: ["First subject"],
      target: 3,
      goals: "Initial goal",
      university: "Original University",
    },
  };
  let id = first;
  const pictures = new Map<string, string>();
  const google = "https://lh3.googleusercontent.com/fixture";
  const png = await page.screenshot({
    clip: { x: 0, y: 0, width: 64, height: 48 },
  });
  await page.route(google, (r) =>
    r.fulfill({ body: png, contentType: "image/png" }),
  );
  const file = { name: "test.png", mimeType: "image/png", buffer: png };
  const upload = page.getByLabel("Profile picture");
  const navPhoto = page.locator(".account-links img");

  const mismatches: string[] = [];
  await page.route("https://nexus.test/**", async (route) => {
    const request = route.request(),
      url = new URL(request.url()),
      p = url.pathname;
    const user = {
      id,
      email: (id === first ? "original" : "second") + "@example.test",
      user_metadata: id === first ? { picture: google } : {},
      app_metadata: { provider: id === first ? "google" : "email" },
      aud: "authenticated",
    };
    const send = (json: unknown) => route.fulfill({ json });
    if (p === "/auth/v1/settings") return send({ external: { email: true } });
    if (p === "/auth/v1/token")
      return send({
        access_token: "test-" + id,
        refresh_token: "refresh-" + id,
        expires_in: 3600,
        token_type: "bearer",
        user,
      });
    if (p === "/auth/v1/logout") return send({});
    if (p === "/auth/v1/user") return send(user);
    if (
      request.method() === "GET" &&
      p.startsWith("/rest/v1/") &&
      url.searchParams.get("owner_id") !== "eq." + id
    )
      mismatches.push(p);
    if (p === "/rest/v1/profile_photos") {
      if (request.method() === "POST") {
        const { owner_id, jpeg } = request.postDataJSON();
        expect(owner_id).toBe(id);
        expect(jpeg).toMatch(/^\/9j\//);
        pictures.set(id, jpeg);
      } else if (request.method() === "DELETE") {
        expect(url.searchParams.get("owner_id")).toBe("eq." + id);
        pictures.delete(id);
      }
      return send(
        pictures.has(id) ? [{ owner_id: id, jpeg: pictures.get(id) }] : [],
      );
    }
    if (p === "/rest/v1/profiles") {
      if (request.method() === "POST") {
        const data = request.postDataJSON();
        expect(data.owner_id).toBe(second);
        profiles[id] = data;
        return send({});
      }
      return send(profiles[id] ? [profiles[id]] : []);
    }
    return send([]);
  });
  const login = async (email: string) => {
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill("testing-only");
    await page.getByRole("button", { name: "Log In" }).click();
  };
  await page.goto(base + "/login");
  await login("original@example.test");
  await page.getByText("Welcome, Original").waitFor();
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Day", exact: true }).click();
  await page.getByRole("link", { name: "Profile" }).click();
  await expect(page.getByLabel("University")).toHaveValue(
    "Original University",
  );
  await expect(page.locator("form input")).toHaveCount(4);
  await expect(page.locator("body")).not.toContainText("Initial goal");
  await expect(navPhoto).toHaveAttribute("src", google);
  await upload.setInputFiles({ ...file, buffer: Buffer.from("bad") });
  await expect(page.getByText(/Could not read this image/)).toBeVisible();
  await upload.setInputFiles(file);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  expect(pictures.size).toBe(0);
  const save = async () => {
    await upload.setInputFiles(file);
    await page.getByText("Save photo", { exact: true }).click();
    await expect(navPhoto).toHaveAttribute("src", /^data:image/);
  };
  await save();
  await page.reload();
  await expect(navPhoto).toHaveAttribute("src", /^data:image/);
  await page.getByText("Use Google photo").click();
  await expect(navPhoto).toHaveAttribute("src", google);
  await save();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/login$/);
  id = second;
  await login("second@example.test");
  const checkBlank = async () => {
    await expect(page.getByText("Set up your profile")).toBeVisible();
    await expect(page.getByRole("link", { name: "Dashboard" })).toHaveCount(0);
    const fields = page.locator("form input");
    await expect(fields).toHaveCount(4);
    await expect(
      page.getByText(/daily task goal|learning goals|subjects, separated/i),
    ).toHaveCount(0);
    for (const field of await fields.all()) {
      await expect(field).toHaveValue("");
      await expect(field).toHaveAttribute("autocomplete", "off");
    }
    await expect(page.getByText("Review details")).toBeDisabled();
    await expect(page.locator("body")).not.toContainText(
      "original@example.test",
    );
  };
  await checkBlank();
  await page.goto(base + "/app/library");
  await checkBlank();
  for (const [label, value] of Object.entries({
    Name: "New learner",
    University: "New College",
    Semester: "2",
    Course: "Arts",
  }))
    await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByText("Review details").click();
  await expect(page.getByText("New College")).toBeVisible();
  expect(profiles[second]).toBeUndefined();
  await page.getByText("Edit details").click();
  await page.getByLabel("University").fill("My College");
  await page.getByText("Review details").click();
  await page.getByText("Confirm and open dashboard").click();
  await expect(page.getByText("Welcome, New")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Welcome, New")).toBeVisible();
  expect(profiles[first].university).toBe("Original University");
  expect(profiles[second].university).toBe("My College");
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(
    page.getByRole("button", { name: "Week", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "Profile" }).click();
  await expect(page.getByText("Upload photo")).toBeEnabled();
  await expect(navPhoto).toHaveCount(0);
  await save();
  await page.getByText("Remove photo").click();
  await expect(navPhoto).toHaveCount(0);
  expect([...pictures.keys()]).toEqual([first]);
  expect(mismatches).toEqual([]);
});
