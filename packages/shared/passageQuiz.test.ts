import { expect, it } from "vitest";
import { passageQuiz } from "./passageQuiz";
import { validPaper, type Config } from "./assessment";
const source = [
  {
    page: 3,
    body: "The cell membrane controls the movement of substances. Mitochondria supply energy for chemical reactions. Genetic material is stored in the nucleus.",
  },
];
it.each(["MCQ", "Multiple select", "True or false", "Fill in the blank"])(
  "grounds %s in actual reference text",
  (kind) => {
    const items = passageQuiz(source, {
      kind,
      subject: "Biology",
      topic: "Cells",
      count: 3,
      source: true,
    });
    expect(validPaper({ count: 3, kind } as Config, items)).toBe(true);
    for (const q of items) {
      const sentence = q.explanation.split("\n")[1];
      expect(source[0].body).toContain(sentence);
      if (kind !== "True or false") {
        for (const word of q.answers)
          expect(sentence.toLowerCase()).toContain(word);
        for (const word of q.choices.filter((c) => !q.answers.includes(c)))
          expect(sentence.toLowerCase().split(/\W/)).not.toContain(word);
      }
    }
  },
);
it("doesn't invent content for a short document", () => {
  expect(
    passageQuiz([{ page: 1, body: "Hello" }], {
      kind: "MCQ",
      subject: "Physics",
      topic: "Light",
      count: 2,
      source: true,
    }),
  ).toEqual([]);
});
