import { test, expect } from "@playwright/test";
test("on-device Qwen answers a real question without an inference network call", async ({
  page,
}, info) => {
  test.skip(
    !process.env.NEXUS_TEST_GGUF || info.project.name !== "desktop",
    "Set NEXUS_TEST_GGUF to the pinned file to run real local inference.",
  );
  test.setTimeout(480000);
  const outbound: string[] = [];
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "localhost") return route.continue();
    outbound.push(url.hostname);
    return route.abort();
  });
  const failures: string[] = [];
  page.on("console", (m) => {
    if (m.text().startsWith("device ")) console.log(m.text());
    if (m.text().startsWith("device failure")) failures.push(m.text());
  });
  page.on("pageerror", (err) => console.log(err.message));
  await page.route("http://localhost:5196/model-test", (route) =>
    route.fulfill({ contentType: "text/html", body: "<body></body>" }),
  );
  await page.goto("http://localhost:5196/model-test#all");
  await page.evaluate(() => {
    const el = document.createElement("input");
    el.type = "file";
    document.body.append(el);
  });
  await page
    .locator("input[type=file]")
    .setInputFiles(process.env.NEXUS_TEST_GGUF!);
  const answer = await page.evaluate(async () => {
    const src = "/src/deviceModel.ts";
    const { startDevice } = await import(src);
    const signal = new AbortController().signal;
    const device = await startDevice(
      signal,
      () => {},
      document.querySelector<HTMLInputElement>("input[type=file]")!.files![0],
    );
    try {
      const helper = "/src/deviceGenerate.ts";
      const { generateOnDevice } = await import(helper);
      const { actions } = await import(helper);
      const ctx = {
        generate: generateOnDevice(device, signal),
        excerpts: async () => [
          {
            page: 1,
            body: "Biology 101. Chapter 1: Cells. The cell membrane controls movement of materials into and out of cells. Chapter 2: Tissues. Groups of similar cells form tissues.",
          },
        ],
      };
      const plan = await actions.syllabus(ctx, {
        subject: "Biology",
        syllabus: "Cells, tissues and organs",
        weak: [],
      });
      if (!plan.topics?.length) throw Error("No topics generated.");
      if (location.hash.includes("all")) {
        const id = crypto.randomUUID();
        for (const [key, input] of Object.entries({
          coach: {
            accuracy: 74,
            change: null,
            subjects: [],
            topics: [{ topic: "Cells", accuracy: 30, count: 3 }],
          },
          evaluate: {
            items: [{ question: "What is 4+4?", answer: "8", expected: "8" }],
          },
          mark: {
            coding: [{ prompt: "return 2", rubric: "Award 1 if returns 2" }],
            solutions: ["return 2;"],
            max: 1,
          },
          analyze: { id },
          materials: { doc: id },
          paper: { subject: "Biology", pattern: "Cells", count: 2, coding: 0 },
          assessment: {
            subject: "Biology",
            source: "Topic or prompt",
            prompt: "Cells",
            topics: [],
            kind: "True or false",
            count: 2,
            difficulty: "Beginner",
            minutes: 0,
            marks: 1,
            penalty: 0,
            instant: false,
          },
          quiz: { subject: "Biology", topic: "Cells", difficulty: "Beginner" },
        })) {
          try {
            const value = await actions[key](ctx, input);
            if (
              key === "coach" &&
              (!value.summary.includes("74%") || !value.summary.includes("30%"))
            )
              throw Error("Coach mixed up the numbers.");
            if (
              key === "evaluate" &&
              (!value[0].correct || value[0].feedback.includes("incorrect"))
            )
              throw Error("Contradictory feedback.");
            if (key === "quiz" && value.questions.length !== 5)
              throw Error("Incomplete quiz.");
            console.log(
              "device result",
              key,
              JSON.stringify(value).slice(0, 170),
            );
          } catch (e) {
            console.log("device failure", key, String(e).slice(0, 230));
          }
        }
      }
      return await device.generate(
        [
          {
            role: "system",
            content: "You are a helpful tutor. Answer briefly.",
          },
          {
            role: "user",
            content:
              "What is the capital of France? Reply with just the city name.",
          },
        ],
        signal,
        () => {},
      );
    } finally {
      await device.close();
    }
  });
  expect(answer.toLowerCase()).toContain("paris");
  expect(outbound).toEqual([]);
  expect(failures).toEqual([]);
});
test("reads a study image entirely from same-origin resources", async ({
  page,
}) => {
  const external: string[] = [];
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "localhost") return route.continue();
    external.push(url.hostname);
    return route.abort();
  });
  await page.route("http://localhost:5196/image-test", (r) =>
    r.fulfill({ contentType: "text/html", body: "<body></body>" }),
  );
  await page.goto("http://localhost:5196/image-test");
  const text = await page.evaluate(async () => {
    const path = "/src/localOcr.ts";
    const { readImage } = await import(path);
    const canvas = document.createElement("canvas");
    canvas.width = 780;
    canvas.height = 170;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 780, 170);
    ctx.fillStyle = "black";
    ctx.font = "54px Arial";
    ctx.fillText("Physics lab 42", 80, 98);
    const image = await new Promise<Blob>((res) =>
      canvas.toBlob((b) => res(b!)),
    );
    return readImage(new File([image], "study.png", { type: "image/png" }));
  });
  expect(text).toMatch(/Physics lab 42/i);
  expect(external).toEqual([]);
});
