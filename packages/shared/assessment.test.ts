import { expect, it } from "vitest";
import { config, objective, validPaper, score, assessment } from "./assessment";
const q = {
  question: "Even?",
  subject: "Math",
  topic: "Numbers",
  choices: ["1", "2", "3", "4"],
  answers: ["2", "4"],
  explanation: "Multiples of two",
};
const settings = config.parse({
  kind: "Multiple select",
  subject: "Math",
  source: "Topic or prompt",
  prompt: "Numbers",
  topics: [],
  difficulty: "Beginner",
  count: 3,
  minutes: 10,
  marks: 2,
  penalty: 0.5,
  instant: false,
});
it("requires the exact answer set and rejects invalid keys", () => {
  expect(objective(q, ["4", "2"])).toBe(true);
  expect(objective(q, ["2"])).toBe(false);
  expect(
    objective({ ...q, choices: [], answers: ["TWO", "2"] }, [" two "]),
  ).toBe(true);
  expect(
    validPaper({ ...settings, count: 1 }, [{ ...q, answers: ["5", "4"] }]),
  ).toBe(false);
  expect(
    validPaper({ ...settings, count: 1 }, [
      { ...q, choices: ["1", "1", "2", "4"] },
    ]),
  ).toBe(false);
});
it("does not penalize blanks or treat unfinished drafts as submitted", () => {
  const data = {
    started: 1,
    submitted: 2,
    config: settings,
    questions: [q, { ...q, question: "B" }, { ...q, question: "C" }],
    responses: [q.answers, [], ["1"]],
    results: [true, false, false].map((correct) => ({
      correct,
      feedback: "why",
    })),
  };
  expect(score(assessment.parse(data))).toEqual({
    points: 1.5,
    total: 6,
    hits: 1,
    accuracy: 33,
  });
  expect(
    assessment.safeParse({ ...data, results: [null, null, null] }).success,
  ).toBe(false);
});
