import { it, expect } from "vitest";
import { evidence, insights } from "./learning";
const a = {
  id: "a",
  subject: "DSA",
  score: 4,
  difficulty: "Intermediate",
  created_at: new Date().toISOString(),
  review: {
    topic: "Binary search",
    paper: {
      questions: Array(5).fill({
        question: "Find",
        choices: ["a", "b", "c", "d"],
        correct: 0,
        explanation: "a",
      }),
    },
    answers: [0, 0, 0, 0, 1],
  },
};
it("uses answer evidence, groups by subject and normalized topic, skips malformed history", () => {
  const topics = insights(
    evidence([
      a,
      {
        ...a,
        id: "b",
        review: {
          ...a.review,
          topic: "  binary  SEARCH ",
          answers: [0, 0, 0, 0, 0],
        },
      },
      { ...a, subject: "Java" },
      { ...a, review: null },
    ]),
  );
  expect(topics.map((t) => [t.subject, t.percent, t.count])).toEqual([
    ["Java", 80, 1],
    ["DSA", 90, 2],
  ]);
  expect(insights([])).toEqual([]);
});
import { schedule, type Plan } from "./learning";
it("prioritizes gaps, respects daily budget and stops before the exam", () => {
  const plan: Plan = {
    subject: "DSA",
    topics: ["Graphs", "Binary search"],
    minutes: 55,
    exam: "2027-01-03",
    done: [],
  };
  const items = evidence([
    { ...a, review: { ...a.review, answers: [1, 1, 1, 1, 1] } },
  ]);
  const slots = schedule(plan, items, "2027-01-01");
  expect(slots[0].topic).toBe("Binary search");
  expect(slots.reduce((s, x) => s + x.minutes, 0)).toBe(110);
  expect(slots.at(-1)?.date).toBe("2027-01-02");
  expect(
    schedule({ ...plan, done: [slots[0]] }, items, "2027-01-01")
      .filter((s) => s.date === "2027-01-01")
      .reduce((s, x) => s + x.minutes, 0),
  ).toBe(27);
});
import { advance, recallQueue } from "./learning";
it("starts with misses, expands intervals and shortens them on a lapse", () => {
  const queue = recallQueue(evidence([a]), []);
  expect(queue[0].item.key).toBe("a:4");
  const first = advance(queue[0].state, true, "2027-03-01");
  const second = advance(first, true, first.due);
  expect(first.due).toBe("2027-03-03");
  expect(second.due).toBe("2027-03-07");
  const lapse = advance(second, false, second.due);
  expect(lapse.due).toBe("2027-03-08");
  expect(lapse.log).toHaveLength(3);
  expect(
    recallQueue(evidence([a]), [
      { kind: "recall", label: "a:4", payload: lapse },
    ]).find((r) => r.item.key === "a:4")?.state,
  ).toEqual(lapse);
});
import { javaPaper } from "./java";
import { examSchema, examResult } from "./learning";
it("provides 40 unique MCQs and scores blank answers separately from coding", () => {
  const e = examSchema.parse({
    ...javaPaper,
    started: 0,
    end: 60000,
    subject: "Java",
    title: "Mock",
    marks: 1,
    codeMarks: 10,
    answers: javaPaper.questions.map((q) => q.correct),
    solutions: ["", ""],
  });
  expect(new Set(e.questions.map((q) => q.question)).size).toBe(40);
  expect(e.questions.every((q) => new Set(q.choices).size === 4)).toBe(true);
  e.answers[0] = -1;
  const record = { kind: "exam", label: "practice", payload: e };
  expect(evidence([], [record])).toHaveLength(0);
  const items = evidence(
    [],
    [{ ...record, payload: { ...e, submitted: 59000 } }],
  );
  expect(items).toHaveLength(40);
  expect(items.filter((i) => !i.correctlyAnswered).map((i) => i.key)).toEqual([
    "practice:0",
  ]);
  expect(examResult(e)).toEqual({ hits: 39, blank: 1, total: 60, earned: 39 });
});
import { rewards } from "./learning";
it("counts unique study days and allows today to remain open", () => {
  const data = {
    tasks: [],
    records: [],
    turns: [],
    attempts: ["2027-01-04", "2027-01-05", "2027-01-05"].map((d) => ({
      ...a,
      created_at: d + "T12:00:00",
    })),
  };
  expect(rewards(data, "2027-01-06")).toMatchObject({
    xp: 51,
    streak: 2,
    active: 2,
  });
  expect(rewards(data, "2027-01-07").streak).toBe(0);
});
