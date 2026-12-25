// Opt-in browser acceptance run for two disposable Supabase users only.
import { chromium, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const site = "https://nexus-ai-study-planner.vercel.app";
const stages = process.argv.slice(2);
assert(
  stages.length > 0 && (!stages.includes("cleanup") || stages.length === 1),
  "Specify checks or run cleanup alone",
);
assert.equal(
  process.env.SUPABASE_URL.replace(/\/$/, ""),
  "https://jxgjrfwcxcdmododlepx.supabase.co",
);
assert.match(process.env.QA_RUN || "", /^[0-9a-f]{8}$/);
assert(
  process.env.QA_A &&
    process.env.QA_B &&
    process.env.QA_ID_A &&
    process.env.QA_ID_B,
);
const mailbox = process.env.QA_MAILBOX;
if (mailbox) assert.match(mailbox, /^[a-z0-9.]+@gmail\.com$/);
const users = ["a", "b"].map((x, i) => ({
  email: mailbox
    ? mailbox.replace("@", "+test-nxqa-" + process.env.QA_RUN + "-" + x + "@")
    : "nxqa-" + process.env.QA_RUN + "-" + x + "@example.com",
  password: process.env[i ? "QA_B" : "QA_A"],
}));
const clients = users.map(() =>
  createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  }),
);
const [first, second] = clients;
assert.notEqual(process.env.QA_ID_A, process.env.QA_ID_B);
const unwrap = async (q) => {
  const { data, error } = await q;
  if (error) throw Error(error.message);
  return data;
};
const ids = await Promise.all(
  clients.map(
    async (c, i) => (await unwrap(c.auth.signInWithPassword(users[i]))).user.id,
  ),
);
assert.deepEqual(ids, [process.env.QA_ID_A, process.env.QA_ID_B]);
async function check(name, fn) {
  if (!stages.includes(name)) return;
  const t = Date.now();
  try {
    await fn();
    console.log("PASS", name, Date.now() - t);
  } catch (e) {
    console.log(
      "FAIL",
      name,
      e.message.split("\n").slice(0, 4).join(" ").slice(0, 220),
      await a?.locator("[role=status],[role=alert]").allTextContents(),
      e.stack
        ?.split("\n")
        .filter((l) => l.includes("production.mjs:"))
        .slice(0, 1),
    );
    process.exitCode = 1;
  }
}
let a, b;
const browser = await chromium.launch();
const btn = (p, name) => p.getByRole("button", { name, exact: true });
const click = (p, name) => btn(p, name).click();
const open = async (p, path) => {
  await p.goto(site + "/app" + path, { waitUntil: "domcontentloaded" });
  await p.getByRole("link", { name: /^(Overview|Dashboard)$/ }).waitFor();
};
const text = (p, s) => p.getByText(s, { exact: true }).first();
const wait = async (loc) => loc.waitFor({ state: "visible", timeout: 65000 });
async function start(i) {
  const p = await browser.newPage({
    viewport: i ? { width: 390, height: 844 } : { width: 1440, height: 940 },
  });
  p.setDefaultTimeout(28000);
  p.on("requestfailed", (r) => {
    if (r.url().startsWith(site + "/api/"))
      console.log(
        "Interrupted",
        new URL(r.url()).pathname,
        r.failure()?.errorText,
      );
  });
  p.on("pageerror", (e) =>
    console.log("PAGE ERROR", e.name, e.message.slice(0, 80)),
  );
  p.on("response", async (r) => {
    if (r.url().startsWith(site + "/api/"))
      console.log(
        new URL(r.url()).pathname,
        r.status(),
        r.ok() ? "" : (await r.json().catch(() => null))?.error,
      );
  });
  p.on("dialog", (d) => d.accept());
  await p.goto(site + "/login", { waitUntil: "domcontentloaded" });
  await p.getByLabel("Email address").fill(users[i].email);
  await p.getByLabel("Password", { exact: true }).fill(users[i].password);
  await click(p, "Log In");
  await p
    .getByText(/Set up your profile|Welcome, /)
    .first()
    .waitFor();
  if (await text(p, "Set up your profile").isVisible()) {
    for (const [l, v] of Object.entries({
      Name: i ? "Orion" : "Juniper",
      Course: "Science",
      University: "QA campus " + i,
      Semester: "2",
    })) {
      const input = p.getByLabel(l, { exact: true });
      await expect(input).toHaveValue("");
      await input.fill(v);
    }
    await click(p, "Review details");
    await click(p, "Confirm and open dashboard");
  }
  await text(p, i ? "Welcome, Orion" : "Welcome, Juniper").waitFor();
  return p;
}
try {
  if (!stages.includes("cleanup")) {
    const t = Date.now();
    [a, b] = await Promise.all([start(0), start(1)]);
    console.log("PASS simultaneous login + dashboards", Date.now() - t);
  }
  await check("profiles", async () => {
    await Promise.all(
      [a, b].map(async (p, i) => {
        await open(p, "/profile");
        await expect(p.getByLabel("University")).toHaveValue("QA campus " + i);
        await p.getByLabel("Course").fill("Science " + i);
        await click(p, "Save changes");
        await text(p, "Profile saved.").waitFor();
        await open(p, "/settings");
        await click(p, i ? "Week" : "Day");
        await open(p, "/planner");
        await expect(btn(p, i ? "Week" : "Day")).toHaveAttribute(
          "aria-pressed",
          "true",
        );
        for (const [j, title] of (i
          ? ["Factor quadratics", "Triangle area"]
          : ["Measure frequency", "Practice Java interfaces"]
        ).entries()) {
          await p.getByPlaceholder("Review lecture notes").fill(title);
          await p
            .locator("input[name=subject]")
            .fill((i ? ["Algebra", "Geometry"] : ["Physics", "Java"])[j]);
          await click(p, "Add task");
          await text(p, title).waitFor();
        }
        await p.getByRole("checkbox").first().check();
        await expect(p.getByRole("checkbox").first()).toBeEnabled();
        await open(p, "");
        await text(p, "Task completed today").waitFor();
      }),
    );
    await open(a, "/profile");
    await a.getByLabel("Profile picture").setInputFiles({
      name: "sample.png",
      mimeType: "image/png",
      buffer: await a.screenshot({
        clip: { x: 0, y: 0, width: 50, height: 50 },
      }),
    });
    await click(a, "Save photo");
    await text(a, "Photo saved.").waitFor();
    await open(a, "/profile");
    await click(a, "Remove photo");
    await text(a, "Custom photo removed.").waitFor();
  });
  await check("upload", async () => {
    await open(a, "/library");
    await a
      .locator("input[type=file]")
      .setInputFiles("tests/data/Pendulum-lab.pdf");
    await a
      .locator("form")
      .filter({ has: a.locator("input[type=file]") })
      .getByLabel("Subject (optional)")
      .fill("Physics");
    await click(a, "Upload and index");
    await wait(text(a, "Pendulum-lab.pdf"));
    const docs = await unwrap(
      first.from("documents").select("id").eq("name", "Pendulum-lab.pdf"),
    );
    const path = ids[0] + "/" + docs[0].id + ".pdf";
    const { signedUrl } = await unwrap(
      first.storage.from("notes").createSignedUrl(path, 120),
    );
    const res = await fetch(signedUrl);
    assert.deepEqual(
      Buffer.from(await res.arrayBuffer()),
      readFileSync("tests/data/Pendulum-lab.pdf"),
    );
    assert((await second.storage.from("notes").download(path)).error);
  });
  await check("tutor", async () => {
    await open(a, "/tutor");
    await a
      .locator("[name=doc]")
      .selectOption({ label: "Physics · Pendulum-lab.pdf" });
    for (const [i, q] of [
      "What is the period and frequency in trial Juniper? Use seconds and Hz.",
      "How many cycles at this frequency in 8 seconds?",
    ].entries()) {
      await a.getByLabel("Question", { exact: true }).fill(q);
      await click(a, "Ask tutor");
      await wait(
        a
          .getByRole("log")
          .getByText(q, { exact: true })
          .last()
          .or(a.locator("main > p[role=status]"))
          .first(),
      );
      assert.equal(await a.locator("main > p[role=status]").count(), 0);
      const s = await a.locator(".markdown").last().innerText();
      assert(s.includes("Retrieved pages") && s.includes("2"));
      if (!i) assert(/0\.5/.test(s));
      else assert(/4|four/i.test(s));
    }
    await open(a, "/tutor");
    await a
      .getByRole("button", { name: /What is the period|How many cycles/ })
      .first()
      .click();
    await expect(a.locator(".markdown")).toHaveCount(2);
  });
  await check("kit", async () => {
    await open(a, "/library");
    await text(a, "Study kit").first().click();
    await a.locator(".study-kit").waitFor();
    if (await btn(a, "Generate study kit").isVisible())
      await click(a, "Generate study kit");
    await wait(btn(a, "Flashcards"));
    await click(a, "Flashcards");
    await click(a, "Show answer");
    await click(a, "Show question");
    await click(a, "Mind map");
    await a.locator(".mindmap").waitFor();
    await click(a, "Questions");
    await a.locator("summary").first().click();
    await click(a, "Revision sheet");
    await text(a, "Print or save PDF").waitFor();
  });
  await check("quiz", async () => {
    await Promise.all(
      [a, b].map(async (p, i) => {
        await open(p, "/quiz");
        await p.locator("input[name=subject]").fill(i ? "Algebra" : "Physics");
        const topic = i ? "Quadratic roots" : "Simple pendulum";
        await p.getByPlaceholder("What do you want to practice?").fill(topic);
        const response = p.waitForResponse(
          (r) => r.url() === site + "/api/quiz",
          { timeout: 60000 },
        );
        await click(p, "Generate 5 questions");
        const { questions } = await (await response).json();
        assert.equal(questions.length, 5);
        for (const [j, q] of questions.entries())
          await p
            .locator('input[name="' + j + '"]')
            .nth((q.correct + Number(j < 2)) % 4)
            .check();
        await click(p, "Submit answers");
        await text(p, topic + " · 3/5").waitFor();
        await open(p, "/learn");
        await p.getByText(/3 of 5 correct/).waitFor();
        await open(p, "/learn?tab=review");
        await p.locator(".exercise button").first().click();
        await click(p, "Save and continue");
        await text(p, "1 due today").waitFor();
        await p.reload();
        await text(p, "1 due today").waitFor();
      }),
    );
  });
  await check("roadmap", async () => {
    await open(a, "/learn?tab=plan");
    await a
      .locator("[name=topics]")
      .fill("Simple pendulum, period and frequency, small angle oscillations");
    await click(a, "Suggest topics with AI");
    await wait(text(a, "Review the proposed topics, then save your roadmap."));
    await click(a, "Save roadmap");
    await text(a, "Roadmap saved.").waitFor();
    await click(a, "Mark complete");
    await a.getByText(/1 session completed/).waitFor();
  });
  await check("exam", async () => {
    await open(a, "/learn?tab=exam");
    await a.locator("select:has(option[value=java])").selectOption("java");
    await click(a, "Start timed exam");
    await expect(a.getByRole("radio")).toHaveCount(160, { timeout: 18000 });
    await a.getByRole("radio").nth(2).check();
    await a
      .getByLabel("Solution 1")
      .fill(
        "static int firstUnique(String s){int[] c=new int[26];for(char x:s.toCharArray())c[x-97]++;for(int i=0;i<s.length();i++)if(c[s.charAt(i)-97]==1)return i;return -1;}",
      );
    await a.reload();
    await expect(a.getByRole("radio").nth(2)).toBeChecked({ timeout: 14000 });
    await click(a, "Submit exam");
    await a.getByText(/1\/40 MCQs correct/).waitFor();
    await click(a, "Get coding feedback & estimated marks");
    await wait(a.getByText(/Total ·/));
    console.log("exam score", await a.getByText(/Total ·/).innerText());
  });
  await check("custom", async () => {
    await open(a, "/library");
    await text(a, "Study kit").click();
    await text(a, "Create practice exam").click();
    await a
      .locator("[name=pattern]")
      .fill("Pendulum period and frequency, three simple questions");
    await a.locator("[name=count]").fill("3");
    await click(a, "Start timed exam");
    await expect(a.getByRole("radio")).toHaveCount(12, { timeout: 55000 });
    await a.getByRole("radio").first().check();
    await click(a, "Submit exam");
    await a.getByText(/\/3 MCQs correct/).waitFor();
  });
  await check("lab", async () => {
    await open(a, "/lab");
    await a
      .getByLabel("Exercise")
      .selectOption({ label: "Sum of even numbers" });
    const input = a.getByLabel("Main.java");
    await input.fill(
      (await input.inputValue()).replace(
        "return 0;",
        "int total=0;for(int n:numbers)if(n%2==0)total+=n;return total;",
      ),
    );
    await click(a, "Run Java");
    await wait(a.getByText(/Output matches/));
    await click(a, "Save work");
    await text(a, "Java work saved.").waitFor();
    await text(a, "Debug with tutor").click();
    await expect(a.getByLabel("Question", { exact: true })).toHaveValue(
      /int total=0/,
    );
  });
  await check("circle", async () => {
    for (const [i, p] of [a, b].entries()) {
      await open(p, "/circles");
      await p.getByLabel("Public nickname").fill(i ? "QA Orion" : "QA Juniper");
      if (i)
        await p
          .locator("[name=room]")
          .fill(await a.locator("details code").textContent());
      await click(p, "Join or create and share XP");
      await text(p, "Show invite code").waitFor();
    }
    await click(a, "Share current XP");
    await a.getByText(/QA Orion/).waitFor();
    const members = await unwrap(second.rpc("my_study_circle"));
    assert.equal(members.length, 2);
    assert(
      members.every(
        (m) => Object.keys(m).sort().join(",") === "nickname,points",
      ),
    );
    for (const p of [b, a]) {
      await click(p, "Leave group");
      await p.getByLabel("Public nickname").waitFor();
    }
  });
  const samples = [
    "Biology.docx",
    "slides.pptx",
    "worksheet.xlsx",
    "intro.odt",
    "Optics.txt",
    "Measurement.png",
  ];
  await check("formats", async () => {
    await open(a, "/library");
    const image = await a.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 720;
      c.height = 180;
      const g = c.getContext("2d");
      g.fillStyle = "#fff";
      g.fillRect(0, 0, 720, 180);
      g.fillStyle = "#222";
      g.font = "30px Arial";
      g.fillText("Lab sample ORCHID", 30, 60);
      g.fillText("Distance 180 m   Time 12 seconds", 30, 120);
      return c.toDataURL().split(",")[1];
    });
    for (const name of [...samples, samples[0]]) {
      const buffer = name.endsWith(".txt")
        ? Buffer.from(
            "Optics I. Unit 1, Chapter 1: Reflection. Topic: plane mirrors. Subtopics: law of reflection and mirror images. Chapter 2: Refraction. Topic: Snell's law. Concepts: refractive index, incident angle, transmitted angle.",
          )
        : name.endsWith(".png")
          ? Buffer.from(image, "base64")
          : readFileSync("tests/data/" + name);
      const upload = a
        .locator("form")
        .filter({ has: a.locator("input[type=file]") });
      await upload.locator("input[type=file]").setInputFiles({
        name,
        buffer,
        mimeType: name.endsWith(".png")
          ? "image/png"
          : "application/octet-stream",
      });
      await upload
        .locator("[name=subject]")
        .fill(name === "Biology.docx" ? "Biology" : "Physics");
      const response = a.waitForResponse(
        (r) => r.url() === site + "/api/documents",
        { timeout: 65000 },
      );
      await click(a, "Upload and index");
      const r = await response;
      assert(r.ok(), name + " failed " + r.status());
      const doc = await r.json();
      assert(doc.id);
      await wait(a.getByRole("heading", { name, exact: true }));
      await wait(btn(a, "Upload and index"));
      const chunks = await unwrap(
        first.from("chunks").select("body").eq("document_id", doc.id),
      );
      const body = chunks.map((x) => x.body).join(" ");
      assert(body.trim().length > 0);
      if (name.endsWith(".png"))
        assert(
          /orchid/i.test(body) && body.includes("180") && body.includes("12"),
          "image transcription mismatch",
        );
      const path = ids[0] + "/" + doc.id + "." + name.split(".").pop();
      const blob = await unwrap(
        first.storage.from("learning-originals").download(path),
      );
      assert(buffer.equals(Buffer.from(await blob.arrayBuffer())));
      assert(
        (await second.storage.from("learning-originals").download(path)).error,
      );
      console.log(
        "PASS",
        name,
        doc.duplicate ? "reused" : "new",
        body.length,
        "characters, exact file and access controls",
      );
    }
    assert.equal(
      (
        await unwrap(
          first.from("documents").select("id").eq("name", samples[0]),
        )
      ).length,
      1,
    );
  });
  await check("resume", async () => {
    const tests = await unwrap(
      first
        .from("study_records")
        .select("label,payload")
        .eq("kind", "assessment")
        .order("created_at", { ascending: false }),
    );
    const t = tests.find((t) => !t.payload.submitted);
    assert(t);
    console.log(
      "Saved response lengths",
      t.payload.responses.map((r) => r.length),
    );
    await open(a, "/quiz?custom=1&id=" + t.label);
    const radios = a.getByRole("radio");
    await radios.first().waitFor();
    console.log(
      "loaded choices",
      await radios.count(),
      "checked",
      await a.locator("input[type=radio]:checked").count(),
    );
    const q = t.payload.questions;
    const i = q[0].choices.indexOf(q[0].answers[0]);
    assert(i >= 0);
    await radios.nth(i).check();
    await expect(radios.nth(i)).toBeChecked();
    await click(a, "Save draft");
    await text(a, "Draft saved.").waitFor();
    await a.reload();
    await radios.first().waitFor();
    await expect(radios.nth(i)).toBeChecked({ timeout: 15000 });
    await radios
      .nth(4 + q[1].choices.findIndex((c) => c !== q[1].answers[0]))
      .check();
    await click(a, "Submit assessment");
    await text(a, "0.5 / 2 marks · 50% accuracy").waitFor();
    await click(a, "Revise tomorrow");
    await text(a, "Revision scheduled.").waitFor();
    await open(a, "/syllabus");
    await a
      .getByText(/Accuracy · 50%/)
      .first()
      .waitFor();
    await open(a, "/planner");
    await click(a, "Month");
    await a
      .getByText(/Revision · Plane mirrors/)
      .first()
      .waitFor();
  });
  await check("workspace", async () => {
    const { id } = await unwrap(
      first.from("documents").select("id").eq("name", "Optics.txt").single(),
    );
    await open(a, "/syllabus");
    await a
      .getByRole("combobox", { name: "Library document" })
      .selectOption(id);
    await click(a, "Analyze syllabus");
    await wait(btn(a, "Approve syllabus"));
    const topic = a
      .getByRole("textbox", { name: "topic", exact: true })
      .first();
    assert((await topic.inputValue()).length > 0);
    await topic.fill("Plane mirrors");
    await click(a, "Approve syllabus");
    await a.getByRole("link", { name: "MCQ", exact: true }).first().click();
    await a.locator("[name=count]").fill("2");
    await a.locator("[name=penalty]").fill("0.5");
    const pending = a.waitForResponse(
      (r) => r.url() === site + "/api/assessment",
      { timeout: 65000 },
    );
    await click(a, "Create assessment");
    const { questions } = await (await pending).json();
    assert.equal(questions.length, 2);
    const i = questions[0].choices.indexOf(questions[0].answers[0]);
    assert(i >= 0);
    const radios = a.getByRole("radio");
    await radios.nth(i).check();
    await click(a, "Save draft");
    await text(a, "Draft saved.").waitFor();
    await a.reload();
    await radios.first().waitFor();
    await expect(radios.nth(i)).toBeChecked({ timeout: 15000 });
    await radios
      .nth(
        questions[0].choices.length +
          questions[1].choices.findIndex((c) => c !== questions[1].answers[0]),
      )
      .check();
    await click(a, "Submit assessment");
    await text(a, "0.5 / 2 marks · 50% accuracy").waitFor();
    await click(a, "Revise tomorrow");
    await text(a, "Revision scheduled.").waitFor();
    await open(a, "/syllabus");
    await a
      .getByText(/Accuracy · 50%/)
      .first()
      .waitFor();
    await open(a, "/planner");
    await click(a, "Month");
    await a
      .getByText(/Revision · Plane mirrors/)
      .first()
      .waitFor();
  });
  await check("scripts", async () => {
    await open(b, "/lab");
    for (const lang of ["JavaScript", "TypeScript"]) {
      await b
        .getByLabel("Language", { exact: true })
        .selectOption({ label: lang });
      const editor = b.getByLabel(
        lang === "TypeScript" ? "main.ts" : "main.js",
      );
      await editor.fill(
        (lang === "TypeScript" ? "const n: number=12;" : "const n=12;") +
          "console.log(n*n);",
      );
      await click(b, "Run " + lang);
      await wait(b.locator("pre").filter({ hasText: "144" }).first());
      await click(b, "Save work");
      await text(b, lang + " work saved.").waitFor();
      await b.reload();
      await b
        .getByLabel("Language", { exact: true })
        .selectOption({ label: lang });
      await expect(editor).toHaveValue(/console.log/);
      await b
        .locator("details")
        .filter({ hasText: "144" })
        .first()
        .locator("summary")
        .click();
    }
  });
  await check("analytics", async () => {
    await open(a, "");
    await click(a, "Log study time");
    await a.getByLabel("What did you study?").fill("Plane mirrors");
    await a.getByLabel("Minutes studied").fill("14");
    await click(a, "Save session");
    await text(a, "Study session logged.").waitFor();
    await click(a, "Get AI advice");
    await wait(a.getByText(/Saved advice/).first());
    await open(a, "");
    await a
      .getByText(/Saved advice/)
      .first()
      .waitFor();
    const saved = await unwrap(
      first
        .from("study_records")
        .select("kind,payload")
        .in("kind", ["session", "coach"]),
    );
    assert(saved.some((x) => x.kind === "session" && x.payload.minutes === 14));
    assert(saved.some((x) => x.kind === "coach" && x.payload.next?.length > 0));
  });
  await check("grading", async () => {
    const { session } = await unwrap(first.auth.getSession());
    const r = await fetch(site + "/api/evaluate", {
      method: "POST",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + session.access_token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        items: [
          {
            question: "How many seconds are in 3 minutes?",
            expected: "180 seconds",
            answer: "180 s",
          },
          { question: "What is 6 times 7?", expected: "42", answer: "39" },
        ],
      }),
    });
    assert.equal(r.status, 200);
    const reviews = await r.json();
    assert.deepEqual(
      reviews.map((x) => x.correct),
      [true, false],
    );
  });
  await check("shelf", async () => {
    await open(b, "/tutor");
    const q = "Which planet has the Great Red Spot? Use one sentence.";
    await b.getByLabel("Question", { exact: true }).fill(q);
    await click(b, "Ask tutor");
    await wait(
      b
        .getByRole("log")
        .getByText(/Jupiter/i)
        .first(),
    );
    await b
      .locator('.markdown select:has(option[value=""])')
      .last()
      .selectOption({ index: 1 });
    await b
      .getByText(/Saved in /)
      .first()
      .waitFor();
    const copy = await unwrap(
      second
        .from("study_records")
        .select("payload")
        .eq("kind", "resource")
        .order("created_at", { ascending: false })
        .limit(1)
        .single(),
    );
    assert(copy.payload.thread && copy.payload.title === q);
    await click(b, "Delete chat");
    await expect(b.getByRole("log").getByText(q)).toHaveCount(0, {
      timeout: 10000,
    });
    await open(b, "/library");
    await text(b, "Saved from Tutor").waitFor();
    await b.locator("summary").filter({ hasText: q }).first().click();
    await b
      .getByText(/Jupiter/i)
      .first()
      .waitFor();
    assert.equal(
      (
        await unwrap(
          second.from("turns").select("id").eq("thread", copy.payload.thread),
        )
      ).length,
      0,
    );
  });
  await check("readBurst", async () => {
    // Exactly one read per slot across the two disposable users. No model calls or student results.
    const times = await Promise.all(
      Array.from({ length: 50 }, async (_, i) => {
        const t = performance.now(),
          c = clients[i % 2];
        const rows = await unwrap(
          c.from("tasks").select("owner_id").in("owner_id", ids),
        );
        assert(
          rows.length >= 2 && rows.every((r) => r.owner_id === ids[i % 2]),
        );
        return Math.round(performance.now() - t);
      }),
    );
    times.sort((a, b) => a - b);
    console.log(
      "50 simultaneous task reads across two accounts, median/p95/max ms",
      times[24],
      times[47],
      times[49],
    );
  });
  await check("isolation", async () => {
    for (const [i, c] of clients.entries()) {
      for (const table of [
        "profiles",
        "tasks",
        "documents",
        "turns",
        "attempts",
        "study_records",
        "chunks",
        "profile_photos",
      ]) {
        const rows = await unwrap(
          c.from(table).select("owner_id").in("owner_id", ids),
        );
        assert(rows.every((r) => r.owner_id === ids[i]));
        console.log("owned rows", i, table, rows.length);
      }
    }
  });
  await check("cleanup", async () => {
    // Restrict cleanup to test artifacts, and fail closed on unexpected files.
    for (const [i, c] of clients.entries()) {
      const docs = await unwrap(c.from("documents").select("id,name"));
      assert(
        docs.every((d) =>
          [
            "Large-lab.pdf",
            "Pendulum-lab.pdf",
            "invalid.pdf",
            ...samples,
          ].includes(d.name),
        ),
      );
      for (const folder of [ids[i] + "/pending", ids[i]]) {
        const files = await unwrap(c.storage.from("notes").list(folder));
        assert(
          files.every(
            (f) =>
              !f.id ||
              (folder === ids[i] && docs.some((d) => d.id + ".pdf" === f.name)),
          ),
        );
      }
    }

    for (const [i, c] of clients.entries()) {
      const originals = c.storage.from("learning-originals");
      const docs = await unwrap(
        c.from("documents").select("id,name,original_ext"),
      );
      const files = (await unwrap(originals.list(ids[i]))).filter((f) => f.id);
      assert(
        files.every((f) =>
          docs.some(
            (d) =>
              samples.includes(d.name) &&
              f.name === d.id + "." + d.original_ext,
          ),
        ),
      );
      if (files.length)
        await unwrap(originals.remove(files.map((f) => ids[i] + "/" + f.name)));
      assert(!(await unwrap(originals.list(ids[i]))).some((f) => f.id));
      const bucket = c.storage.from("notes");
      for (const folder of [ids[i] + "/pending", ids[i]]) {
        const objects = await unwrap(bucket.list(folder));
        const files = objects
          .filter((x) => x.id)
          .map((x) => folder + "/" + x.name);
        if (files.length) await unwrap(bucket.remove(files));
        assert(!(await unwrap(bucket.list(folder))).some((x) => x.id));
      }
    }
  });
  await check("modes", async () => {
    for (const [i, mode] of [
      "Direct answer",
      "Explain Concept",
      "Teach Me",
      "Socratic Tutor",
      "Exam Preparation",
      "Revision",
      "Coding Mentor",
    ].entries()) {
      const p = i % 2 ? a : b;
      await open(p, "/tutor");
      await p.locator("[name=mode]").selectOption({ label: mode });
      const q =
        i % 2
          ? "What does 7 / 2 mean for Java integers? Keep under 60 words."
          : "How can I solve x² = 16? Under 60 words.";
      await p.getByLabel("Question", { exact: true }).fill(q);
      await click(p, "Ask tutor");
      await wait(p.getByRole("log").getByText(q, { exact: true }).last());
      const answer = await p
        .locator(".markdown")
        .last()
        .locator("p,li,pre")
        .allTextContents()
        .then((x) => x.join(" "));
      console.log(mode, answer.length, "characters");
      assert(answer.trim().length > 5);
    }
  });
  await check("history", async () => {
    await open(b, "/quiz");
    await b
      .getByRole("button", { name: /Algebra.*Beginner/ })
      .first()
      .click();
    await text(b, "Quadratic roots · 3/5").waitFor();
    await click(b, "Retake full quiz");
    await expect(b.getByRole("radio")).toHaveCount(20);
    await open(b, "");
    await text(b, "Review Algebra").click();
    for (const step of ["Next question", "See results"]) {
      await b.locator(".exercise button").first().click();
      await click(b, step);
    }
    await b.getByText(/of 2 correct/).waitFor();
  });
  await check("routes", async () => {
    for (const path of [
      "/",
      "/login",
      "/signup",
      "/forgot",
      "/reset",
      "/privacy.html",
      "/terms.html",
      "/api/health",
      "/app/learn",
      "/app/profile",
      "/app/settings",
    ]) {
      const r = await fetch(site + path);
      assert.equal(r.status, 200);
      assert.equal(r.headers.get("x-frame-options"), "DENY");
      if (path === "/api/health") assert((await r.json()).ok);
    }
    for (const path of [
      "documents",
      "quiz",
      "paper",
      "mark",
      "tutor",
      "syllabus",
      "materials",
    ]) {
      const r = await fetch(site + "/api/" + path, { method: "POST" });
      assert.equal(r.status, 401);
    }
  });
  await check("staged", async () => {
    await open(b, "/library");
    const file = b.locator("input[type=file]");
    await file.setInputFiles({
      name: "invalid.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("not a pdf"),
    });
    await click(b, "Upload and index");
    await text(b, "Choose a valid PDF.").waitFor();
    const pdf = readFileSync("tests/data/Pendulum-lab.pdf");
    const offset = pdf.indexOf("xref");
    const large = Buffer.concat([
      pdf.subarray(0, offset),
      Buffer.alloc(5 * 1024 * 1024, 32),
      Buffer.from(
        "\n" +
          pdf
            .subarray(offset)
            .toString("latin1")
            .replace(
              /startxref\s+\d+/,
              "startxref\n" + (offset + 5 * 1024 * 1024 + 1),
            ),
        "latin1",
      ),
    ]);
    await file.setInputFiles({
      name: "Large-lab.pdf",
      mimeType: "application/pdf",
      buffer: large,
    });
    await click(b, "Upload and index");
    await wait(text(b, "Large-lab.pdf"));
    const objects = await unwrap(
      second.storage.from("notes").list(ids[1] + "/pending"),
    );
    assert.equal(objects.length, 0);
  });
  await check("timeout", async () => {
    await open(b, "/learn?tab=exam");
    await b.locator("select:has(option[value=java])").selectOption("java");
    await b.locator("[name=duration]").fill("1");
    await click(b, "Start timed exam");
    await b.getByRole("radio").nth(2).check();
    await b.getByText(/1\/40 MCQs correct/).waitFor({ timeout: 85000 });
    await b.reload();
    await b.getByText(/1\/40 MCQs correct/).waitFor();
  });
  await check("public", async () => {
    const p = await browser.newPage();
    for (const [path, label] of [
      ["/forgot", "Send reset code"],
      ["/signup", "Create an account"],
    ]) {
      await p.goto(site + path);
      await expect(p.getByRole("button", { name: label })).toBeEnabled({
        timeout: 9000,
      });
      await expect(p.locator("body")).not.toContainText(
        /limited to project team members|@(?:gmail|googlemail)\.com/i,
      );
    }
    await click(p, "Continue with Google");
    await p.waitForURL("https://accounts.google.com/**", { timeout: 15000 });
    console.log("Google account chooser", await p.title());
    await p.close();
  });
  await check("logout", async () => {
    await Promise.all(
      [a, b].map(async (p) => {
        await click(p, "Log out");
        await p.waitForURL("**/login");
        await p.goto(site + "/app");
        await p.waitForURL("**/login");
      }),
    );
  });
} finally {
  await browser.close();
  await Promise.all(clients.map((c) => c.auth.signOut({ scope: "local" })));
}
