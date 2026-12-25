import { z } from "zod";
const name = z.string().trim().min(1).max(220);
export const shapes = [
  "MCQ",
  "Multiple select",
  "True or false",
  "Fill in the blank",
  "Short answer",
  "Long answer",
  "Coding",
] as const;
export const config = z
  .object({
    subject: name,
    source: z.enum([
      "Topic or prompt",
      "Syllabus",
      "Document",
      "Weak topics",
      "Exam performance",
    ]),
    prompt: z.string().trim().max(2500),
    doc: z.uuid().optional(),
    outline: z.uuid().optional(),
    topics: z
      .array(
        z.object({
          id: z.uuid().optional(),
          subject: name,
          topic: name,
          unit: z.string().max(220).optional(),
          chapter: z.string().max(220).optional(),
        }),
      )
      .max(100),
    kind: z.enum(shapes),
    count: z.number().int().min(1).max(20),
    difficulty: z.enum(["Beginner", "Intermediate", "Advanced"]),
    minutes: z.number().int().min(0).max(180),
    marks: z.number().int().min(1).max(100),
    penalty: z.number().min(0).max(100),
    instant: z.boolean(),
  })
  .refine(
    (v) => v.penalty <= v.marks,
    "Penalty cannot exceed marks per question.",
  )
  .refine(
    (v) =>
      v.source === "Document"
        ? !!v.doc
        : v.source === "Topic or prompt"
          ? !!v.prompt
          : !!v.topics.length,
    "Choose a source that contains topics.",
  );
export const generated = z.object({
  questions: z
    .array(
      z.object({
        subject: name,
        topic: name,
        question: z.string().trim().min(1).max(2000),
        choices: z.array(z.string().trim().min(1).max(500)).max(6),
        answers: z.array(z.string().trim().min(1).max(3500)).min(1).max(6),
        explanation: z.string().trim().min(1).max(2400),
      }),
    )
    .min(1)
    .max(20),
});
export type Question = z.infer<typeof generated>["questions"][number];
export type Config = z.infer<typeof config>;
export const written = (kind: string) =>
  ["Short answer", "Long answer", "Coding"].includes(kind);
const clean = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
export function validPaper(c: Config, questions: Question[]) {
  if (
    questions.length !== c.count ||
    new Set(questions.map((q) => clean(q.question))).size !== c.count
  )
    return false;
  return questions.every((q) => {
    const choices = q.choices.map(clean),
      a = q.answers.map(clean);
    if (
      new Set(choices).size !== choices.length ||
      new Set(a).size !== a.length
    )
      return false;
    if (c.kind === "Fill in the blank" || written(c.kind))
      return !choices.length;
    if (
      c.kind === "True or false" &&
      (choices.length !== 2 ||
        !choices.includes("true") ||
        !choices.includes("false"))
    )
      return false;
    if (c.kind === "MCQ" && choices.length !== 4) return false;
    return (
      a.every((x) => choices.includes(x)) &&
      (c.kind === "Multiple select"
        ? a.length >= 2 && a.length < choices.length
        : a.length === 1)
    );
  });
}
export function objective(q: Question, response: string[]) {
  const actual = response.map(clean),
    expected = q.answers.map(clean);
  if (!q.choices.length)
    return actual.length === 1 && expected.includes(actual[0]);
  return (
    actual.length === expected.length &&
    expected.every((a) => actual.includes(a))
  );
}
export const verdict = z.object({
  correct: z.boolean(),
  feedback: z.string().trim().min(1).max(1600),
});
export const answers = z.array(z.array(z.string().max(4000)).max(6)).max(20);
export const assessment = generated
  .extend({
    config,
    started: z.number().int().positive(),
    responses: answers,
    submitted: z.number().int().positive().optional(),
    results: z.array(verdict.nullable()).max(20),
  })
  .refine(
    (v) =>
      validPaper(v.config, v.questions) &&
      v.responses.length === v.questions.length &&
      v.results.length === v.questions.length &&
      (!v.submitted || v.results.every(Boolean)),
  );
export type Assessment = z.infer<typeof assessment>;
export function score(test: Assessment) {
  let hits = 0,
    errors = 0;
  test.results.forEach((v, i) => {
    if (v?.correct) hits++;
    else if (test.responses[i].some((s) => s.trim())) errors++;
  });
  return {
    hits,
    accuracy: Math.round((100 * hits) / test.questions.length),
    points:
      Math.round(
        (hits * test.config.marks - errors * test.config.penalty) * 100,
      ) / 100,
    total: test.questions.length * test.config.marks,
  };
}
