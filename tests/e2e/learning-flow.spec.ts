import { test, expect } from "@playwright/test";
test("approve a syllabus, take a custom assessment and continue after reload", async ({
  page,
}) => {
  test.setTimeout(45000);
  const user = {
    id: crypto.randomUUID(),
    email: "study@example.test",
    aud: "authenticated",
    app_metadata: {},
    user_metadata: {},
  };
  const now = new Date().toISOString(),
    doc = crypto.randomUUID();
  const rows: Record<string, Record<string, unknown>[]> = {
    profiles: [
      {
        owner_id: user.id,
        name: "Lee",
        course: "MBA",
        university: "School",
        semester: "2",
      },
    ],
    documents: [
      { owner_id: user.id, id: doc, created_at: now, name: "Finance.txt" },
    ],
    study_records: [],
  };
  await page.route("https://nexus.test/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname,
      name = path.split("/").at(-1)!;
    const send = (json: unknown) => route.fulfill({ json });
    if (name === "settings") return send({ external: { email: true } });
    if (name === "token")
      return send({
        user,
        token_type: "bearer",
        expires_in: 3600,
        access_token: "test",
        refresh_token: "fixture",
      });
    if (name === "user") return send(user);
    if (path === "/api/analyze")
      return send({
        title: "Finance",
        topics: [
          {
            subject: "Business",
            unit: "Unit I",
            chapter: "Interest",
            topic: "Loans",
            subtopics: [],
            concepts: [],
            prerequisites: [],
            coding: false,
          },
        ],
      });
    if (path === "/api/assessment") {
      const body = req.postDataJSON();
      expect(body.topics[0].topic).toBe("Capital");
      return send({
        questions: ["First", "Second"].map((question) => ({
          question,
          subject: "Business",
          topic: "Capital",
          choices: ["1", "2", "3", "4"],
          answers: ["2"],
          explanation: "Two.",
        })),
      });
    }
    if (req.method() === "POST" && name === "study_records") {
      const item = req.postDataJSON();
      expect(item.owner_id).toBe(user.id);
      const row = rows[name].find(
        (r) => r.kind === item.kind && r.label === item.label,
      );
      if (row) Object.assign(row, item);
      else
        rows[name].unshift({
          ...item,
          created_at: now,
          id: crypto.randomUUID(),
        });
      return send({ id: "saved" });
    }
    if (path.startsWith("/rest/v1/")) {
      expect(url.searchParams.get("owner_id")).toBe("eq." + user.id);
      return send(rows[name] ?? []);
    }
    return route.abort();
  });
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click({ timeout: 7000 });
  const visit = (name: string) =>
    page
      .locator("aside")
      .getByRole("link", { name, exact: true })
      .click({ timeout: 7000 });
  await page.goto("http://localhost:5196/login");
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill("test-only");
  await click("Log In");
  await visit("My Syllabus");
  await page
    .getByRole("combobox", { name: "Library document" })
    .selectOption(doc);
  await click("Analyze syllabus");
  await page
    .getByRole("textbox", { name: "topic", exact: true })
    .fill("Capital");
  expect(rows.study_records).toHaveLength(0);
  await click("Approve syllabus");
  await page.getByRole("link", { name: "MCQ", exact: true }).click();
  await page.locator("[name=count]").fill("2");
  await page.locator("[name=penalty]").fill("0.5");
  await click("Create assessment");
  await page.getByRole("radio", { name: "2", exact: true }).first().check();
  await click("Save draft");
  await expect(page.getByText("Draft saved.")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("radio", { name: "2", exact: true }).first(),
  ).toBeChecked();
  await page.getByRole("radio", { name: "1", exact: true }).last().check();
  await click("Submit assessment");
  await expect(page.getByText("0.5 / 2 marks · 50% accuracy")).toBeVisible();
  await click("Revise tomorrow");
  await expect(page.getByText("Revision scheduled.")).toBeVisible();
  await visit("Dashboard");
  await expect(page.getByText("50%", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Review next · Capital")).toBeVisible();
  await visit("My Syllabus");
  await expect(page.getByText(/Accuracy · 50%/)).toBeVisible();
  await visit("Learning Planner");
  await click("Month");
  await expect(page.getByText(/Revision · Capital/)).toBeVisible();
  await visit("Learning");
  await expect(page.getByText("Business case study")).toBeVisible();
  await expect(page.getByRole("link", { name: "Coding Lab" })).toHaveCount(0);
  await page.getByRole("link", { name: "Review", exact: true }).click();
  await expect(page.getByText("1 due today")).toBeVisible();
  await page.getByRole("button", { name: /B 2/ }).click();
  await click("Save and continue");
  await expect(page.getByText("No reviews due")).toBeVisible();
  await visit("Study Circles");
  await expect(
    page.getByRole("heading", { name: "Study Circles" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    rows.study_records.filter((r) => r.kind === "assessment"),
  ).toHaveLength(1);
});
