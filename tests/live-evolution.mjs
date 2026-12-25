// Opt-in integration. Only the model is live. The database fixture contains synthetic study data.
import assert from "node:assert/strict";
import { GoogleGenAI } from "@google/genai";
import { buildAssessment, reviewAnswers } from "../apps/api/src/assessment.ts";
import { analyze } from "../apps/api/src/study.ts";
import { draft, approved } from "../packages/shared/syllabus.ts";
const source =
  "Physics I. Unit 1, Chapter 1, Optics. Topics: Reflection and Refraction. Key concepts: angle of incidence, Snell's law. Unit 2, Chapter 2, Waves. Topic: Interference. Prerequisite: Refraction.";
const db = {
  rpc(name) {
    assert.equal(name, "reserve_model_call");
    return { data: 0 };
  },
  from() {
    return {
      data: [{ body: source, page: 1 }],
      select() {
        return this;
      },
      eq() {
        return this;
      },
      order() {
        return this;
      },
    };
  },
};
const locals = {
  db,
  ai: new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }),
  model: process.env.GEMINI_MODEL,
  uid: crypto.randomUUID(),
};
export async function check(handler, body) {
  let value;
  await handler(
    { body },
    {
      locals,
      json(v) {
        value = v;
      },
    },
  );
  assert.ok(value);
  return value;
}
try {
  if (process.argv.includes("--assessment")) {
    const exam = await check(buildAssessment, {
      subject: "Physics",
      source: "Topic or prompt",
      prompt: "Refraction",
      kind: "Multiple select",
      count: 2,
      minutes: 5,
      marks: 2,
      penalty: 0.5,
      difficulty: "Beginner",
      topics: [],
      instant: false,
    });
    assert.equal(exam.questions.length, 2);
    const grades = await check(reviewAnswers, {
      items: [
        { question: "What is 3 plus 5?", expected: "8", answer: "eight" },
        { question: "What is 4 plus 5?", expected: "9", answer: "12" },
      ],
    });
    assert.deepEqual(
      grades.map((g) => g.correct),
      [true, false],
    );
    console.log("PASS Gemini custom questions and feedback");
  } else {
    const syllabus = approved.parse(
      draft(await check(analyze, { id: crypto.randomUUID() })),
    );
    assert.match(JSON.stringify(syllabus), /refraction/i);
    console.log("PASS Gemini syllabus", syllabus.topics.length);
  }
} catch (e) {
  console.error(
    "Live check failed",
    e.status || e.name,
    String(e.message)
      .replace(/AIza[\w-]+|key=[^\s&]+/g, "[redacted]")
      .slice(0, 390),
  );
  process.exitCode = 1;
}
