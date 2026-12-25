import { it, expect } from "vitest";
import { actions, generateOnDevice } from "./deviceGenerate";
const id = crypto.randomUUID();
const ctx = {
  generate: generateOnDevice(undefined, new AbortController().signal),
  excerpts: async () => [
    {
      page: 5,
      body: "The cell membrane controls movement between compartments. A nucleus stores genetic information. Mitochondria supply energy through chemical reactions.",
    },
  ],
};
it("builds and grades source questions without a model, including saved document references", async () => {
  const paper = await actions.paper(ctx, {
    doc: id,
    subject: "Biology",
    pattern: "Cells",
    count: 2,
    coding: 0,
  });
  expect(paper.questions).toHaveLength(2);
  for (const q of paper.questions) {
    expect(q.explanation).toContain("section 5");
    expect(q.explanation.toLowerCase()).toContain(q.choices[q.correct]);
  }
  const questions = await actions.assessment(ctx, {
    subject: "Cells",
    source: "Document",
    prompt: "",
    doc: id,
    topics: [],
    kind: "MCQ",
    count: 2,
    difficulty: "Beginner",
    minutes: 0,
    marks: 1,
    penalty: 0,
    instant: false,
  });
  expect(questions.questions).toHaveLength(2);
});
it("preserves exact-answer grading", async () => {
  const result = await actions.evaluate(ctx, {
    items: [{ question: "What is 12 + 1?", answer: "13", expected: "13" }],
  });
  expect(result[0].correct).toBe(true);
});
