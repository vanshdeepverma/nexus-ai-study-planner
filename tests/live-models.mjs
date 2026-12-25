// Opt-in. Uses the configured Gemini quota, with no real student accounts or data.
import { GoogleGenAI } from "@google/genai";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { generate } from "../apps/api/src/quiz.ts";
import { syllabus, materials, paper, mark } from "../apps/api/src/study.ts";
import { extract } from "../apps/api/src/notes.ts";
import { extractText } from "../apps/api/src/textDocuments.ts";
import { tutor } from "../apps/api/src/tutor.ts";
import { modes } from "../packages/shared/index.ts";
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const pages = await extract(readFileSync("tests/data/Pendulum-lab.pdf"));
const rows = {
  chunks: pages,
  documents: { name: "Biology.docx" },
  study_records: [{ payload: { subject: "Field biology" } }],
  turns: [],
};
const db = {
  rpc(name, { query_vec }) {
    if (name === "reserve_model_call") return { data: 0 };
    assert.equal(name, "match_notes");
    assert.equal(query_vec.length, 768);
    return { data: rows.source };
  },
  from(table) {
    const query = {
      data: table === "turns" ? [] : rows[table],
      select() {
        return query;
      },
      eq() {
        return query;
      },
      order() {
        return query;
      },
      limit() {
        return query;
      },
      single() {
        return query;
      },
      insert(value) {
        rows.turns.push(value);
        return query;
      },
    };
    return query;
  },
};
const locals = {
  ai,
  model: process.env.GEMINI_MODEL,
  db,
  uid: crypto.randomUUID(),
};
async function call(handler, body) {
  let output;
  await handler(
    { body },
    {
      locals,
      json(value) {
        output = value;
      },
      type() {
        return this;
      },
      once() {},
      set() {
        return this;
      },
      write() {},
      end() {
        output = rows.turns.at(-1).answer;
      },
    },
  );
  return output;
}
async function check(name, fn) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(name)) return;
  const t = Date.now();
  try {
    const result = await fn();
    console.log("PASS", name, Date.now() - t, result ?? "");
  } catch (e) {
    console.log(
      "FAIL",
      name,
      e.status || e.name,
      e.name === "ApiError" ? "provider error" : e.message.slice(0, 140),
    );
    process.exitCode = 1;
  }
}
const subject = "Java";
await check("any-topic", async () => {
  const answer = await call(tutor, {
    thread: crypto.randomUUID(),
    question: "Which planet is known as the red planet? Just its name.",
  });
  assert.match(answer, /Mars/i);
  assert.equal(rows.turns.at(-1).subject, "General");
});
await check("word-question", async () => {
  rows.source = await extractText(
    readFileSync("tests/data/Biology.docx"),
    "docx",
  );
  const answer = await call(tutor, {
    thread: crypto.randomUUID(),
    doc: crypto.randomUUID(),
    question: "How many flamingos did we count at Lake Orchid? Use digits.",
  });
  assert.match(answer, /43/);
  assert.match(answer, /Retrieved sections.*Biology.docx · 1/);
  assert.equal(rows.turns.at(-1).subject, "Field biology");
});
await check("embed", async () => {
  const { embeddings } = await ai.models.embedContent({
    model: process.env.EMBEDDING_MODEL,
    contents: pages.map((p) => ({ parts: [{ text: p.body }] })),
    config: { outputDimensionality: 768 },
  });
  assert.deepEqual(
    embeddings.map((e) => e.values.length),
    [768, 768],
  );
});
await check("quiz", async () => {
  const q = await call(generate, {
    subject,
    topic: "Java integer division",
    difficulty: "Beginner",
  });
  assert.equal(q.questions.length, 5);
  return q.questions[0].question;
});
await check("roadmap", async () => {
  const r = await call(syllabus, {
    subject,
    syllabus: "interfaces, inheritance, polymorphism",
    weak: ["inheritance"],
  });
  assert(r.topics.length);
  return r.topics.join(", ");
});
await check("kit", async () => {
  const k = await call(materials, { doc: crypto.randomUUID() });
  assert(k.cards.length);
  return k.title;
});
await check("exam", async () => {
  let r = await call(paper, {
    subject: "Physics",
    university: "QA",
    pattern: "period and frequency",
    count: 3,
    coding: 0,
    doc: crypto.randomUUID(),
  });
  assert.equal(r.questions.length, 3);
});
await check("coding", async () => {
  const r = await call(mark, {
    coding: [
      {
        prompt: "Return the sum of two Java ints",
        rubric: "Full marks for correct sum",
      },
    ],
    solutions: ["static int add(int a,int b){return a+b;}"],
    max: 10,
  });
  assert.equal(r[0].score, 10);
});
const thread = crypto.randomUUID();
for (const mode of Object.keys(modes))
  await check(mode, async () => {
    const a = await call(tutor, {
      mode,
      subject,
      thread,
      question: "Explain Java integer division of 7 by 2. Keep under 50 words.",
    });
    assert(a.length > 5);
    return a.slice(0, 65);
  });
