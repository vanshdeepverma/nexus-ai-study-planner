import { expect, it } from "vitest";
import { profile, progress } from "./index";
it("distinguishes empty subjects from measured progress", () => {
  expect(progress([]).percent).toBeNull();
  const t = {
    id: "1",
    title: "Read",
    subject: "Math",
    due: "",
    created_at: "",
    completed_at: null,
  };
  expect(progress([t]).percent).toBe(0);
  expect(
    progress([t, { ...t, completed_at: new Date().toISOString() }]),
  ).toEqual({ today: 1, percent: 50 });
});
it("rejects empty onboarding", () =>
  expect(profile.safeParse({}).success).toBe(false));
import { grade, quiz } from "./index";
it("scores five answers and rejects invalid submissions", () => {
  const sample = quiz.parse({
    questions: Array(5).fill({
      question: "Which?",
      choices: ["a", "b", "c", "d"],
      correct: 2,
      explanation: "Because",
    }),
  });
  expect(grade(sample, [2, 2, 2, 2, 1])).toBe(4);
  expect(() => grade(sample, [2])).toThrow();
  expect(() => grade(sample, [0, 1, 2, 3, 4])).toThrow();
});
import { period } from "./index";
it("starts weeks on Monday across year boundaries", () => {
  expect(period("2027-01-03", true)[0]).toBe("2026-12-28");
  expect(period("2027-01-03", false)).toEqual(["2027-01-03"]);
});

import { prompt, documentSubject } from "./index";
it("requires only four profile fields and discards legacy settings on edit", () => {
  const four = {
    name: "Lee",
    university: "Local",
    semester: "1",
    course: "Art",
  };
  expect(profile.parse(four)).toEqual(four);
  expect(
    profile.parse({
      ...four,
      subjects: ["Math"],
      target: 2,
      goals: "Old preferences",
    }),
  ).toEqual(four);
  expect(profile.safeParse({ ...four, name: " " }).success).toBe(false);
});
it("answers without a subject, document or style selection", () => {
  const thread = crypto.randomUUID();
  expect(prompt.parse({ thread, question: " What is an eclipse? " })).toEqual({
    thread,
    question: "What is an eclipse?",
    mode: "Direct answer",
    subject: "General",
  });
  expect(documentSubject.parse(undefined)).toBe("");
  expect(documentSubject.parse("  普通话  ")).toBe("普通话");
  expect(documentSubject.safeParse("x".repeat(251)).success).toBe(false);
});
