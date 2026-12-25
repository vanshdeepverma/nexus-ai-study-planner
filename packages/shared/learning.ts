import { assessment, score } from "./assessment.ts";
import { quiz, day, offset, type Attempt, type Quiz } from "./index.ts";
import { z } from "zod";
export const reviewSchema = z.object({
  topic: z.string().trim().min(1),
  paper: quiz,
  answers: z.array(z.number().int().min(-1).max(3)).length(5),
});
export type Item = Quiz["questions"][number] & {
  selfReview?: boolean;
  key: string;
  subject: string;
  topic: string;
  correctlyAnswered: boolean;
  date: string;
  attempt: string;
};
export const normalized = (s: string) =>
  s.trim().replace(/\s+/g, " ").toLowerCase();
export function evidence(
  attempts: Attempt[],
  records: { label: string; kind: string; payload: unknown }[] = [],
) {
  const items: Item[] = [];
  for (const attempt of attempts) {
    const r = reviewSchema.safeParse(attempt.review);
    if (!r.success) continue;
    r.data.paper.questions.forEach((q, i) =>
      items.push({
        ...q,
        key: attempt.id + ":" + i,
        attempt: attempt.id,
        subject: attempt.subject,
        topic: r.data.topic,
        correctlyAnswered: q.correct === r.data.answers[i],
        date: day(new Date(attempt.created_at)),
      }),
    );
  }
  for (const record of records) {
    if (record.kind === "assessment") {
      const a = assessment.safeParse(record.payload).data;
      if (!a?.submitted) continue;
      const date = day(new Date(a.submitted));
      a.questions.forEach((q, i) => {
        const selfReview = !q.choices.length || q.answers.length !== 1;
        items.push({
          question: q.question,
          explanation: a.results[i]!.feedback,
          choices: selfReview ? [q.answers.join(", ")] : q.choices,
          correct: selfReview
            ? 0
            : q.choices.findIndex(
                (c) => normalized(c) === normalized(q.answers[0]),
              ),
          key: record.label + ":" + i,
          attempt: record.label,
          subject: q.subject,
          topic: q.topic,
          correctlyAnswered: a.results[i]!.correct,
          date,
          selfReview,
        });
      });
      continue;
    }
    if (record.kind !== "exam") continue;
    const e = examSchema.safeParse(record.payload).data;
    if (!e?.submitted) continue;
    const units = [
      "Classes and inheritance",
      "Types and expressions",
      "Strings and references",
      "Exceptions",
      "Collections",
      "Generics",
      "Lambdas and streams",
      "Algorithms and threads",
    ];
    e.questions.forEach((q, i) => {
      const part =
        i < 10
          ? 0
          : i < 15
            ? 1
            : i < 20
              ? 2
              : i < 25
                ? 3
                : i < 30
                  ? 4
                  : i < 33
                    ? 5
                    : i < 36
                      ? 6
                      : 7;
      const topic =
        e.title === "Programming Abstractions · Java" ? units[part] : e.title;
      items.push({
        ...q,
        key: record.label + ":" + i,
        attempt: record.label,
        subject: e.subject,
        topic,
        correctlyAnswered: q.correct === e.answers[i],
        date: day(new Date(e.submitted!)),
      });
    });
  }
  return items;
}
export function insights(items: Item[]) {
  const grouped = new Map<string, Item[]>();
  for (const item of items) {
    const k = JSON.stringify([item.subject, normalized(item.topic)]);
    if (!grouped.has(k)) grouped.set(k, []);
    grouped.get(k)!.push(item);
  }
  return [...grouped]
    .map(([id, list]) => {
      const errors = list.filter((x) => !x.correctlyAnswered);
      const hits = list.length - errors.length;
      const count = new Set(list.map((x) => x.attempt)).size;
      return {
        id,
        topic: list[0].topic,
        subject: list[0].subject,
        hits,
        total: list.length,
        count,
        errors,
        percent: Math.round((100 * hits) / list.length),
      };
    })
    .sort((a, b) => a.percent - b.percent || b.total - a.total);
}
import { read, revision, syllabi, type Stored } from "./workspace.ts";
export const planSchema = z.object({
  subject: z.string(),
  exam: z.iso.date(),
  weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
  slot: z.enum(["Flexible", "Morning", "Afternoon", "Evening"]).optional(),
  outline: z.uuid().optional(),
  minutes: z.number().int().min(10).max(480),
  topics: z.array(z.string().trim().min(1).max(220)).min(1).max(100),
  done: z.array(
    z.object({ date: z.iso.date(), topic: z.string(), minutes: z.number() }),
  ),
});
export type Plan = z.infer<typeof planSchema>;
export function schedule(
  p: Plan,
  items: Item[],
  today = day(),
  records: Stored[] = [],
) {
  const source =
    syllabi(records)
      .find((s) => s.label === p.outline)
      ?.value.topics.filter((t) => t.subject === p.subject) ?? [];
  const revisions = read(records, "revision", revision)
    .map((s) => s.value)
    .filter((r) => !r.done && r.subject === p.subject);

  const topics = insights(items.filter((x) => x.subject === p.subject));
  const queue = p.topics.map((topic) => {
    const t = topics.find((x) => normalized(x.topic) === normalized(topic));
    const state = source.find((x) => x.topic === topic)?.status;
    return {
      topic,
      weight:
        t && t.percent < 70
          ? 4 + (70 - t.percent) / 40
          : state === "Needs revision"
            ? 3
            : state === "Completed"
              ? 0.6
              : state
                ? 2
                : 1.5,
      due: revisions.find((r) => r.topic === topic)?.date,
      count: p.done.filter((d) => d.topic === topic).length,
    };
  });
  const slots: {
    date: string;
    topic: string;
    minutes: number;
    focus: string;
  }[] = [];
  for (
    let date = today;
    date < p.exam && date <= offset(today, 365);
    date = offset(date, 1)
  ) {
    if (
      p.weekdays &&
      !p.weekdays.includes(new Date(date + "T12:00:00").getDay())
    )
      continue;
    const remaining =
      p.minutes -
      p.done.filter((d) => d.date === date).reduce((n, d) => n + d.minutes, 0);
    if (remaining <= 0) continue;
    const blocks = Math.min(queue.length, Math.ceil(remaining / 40));
    const used = new Set<string>();
    for (let i = 0; i < blocks; i++) {
      const unit = queue
        .filter((t) => !used.has(t.topic))
        .sort(
          (a, b) =>
            Number(!!b.due && b.due <= date) -
              Number(!!a.due && a.due <= date) ||
            (a.count + 1) / a.weight - (b.count + 1) / b.weight,
        )[0];
      if (!unit) break;
      used.add(unit.topic);
      const review = unit.due && unit.due <= date;
      if (review) unit.due = undefined;
      slots.push({
        date,
        topic: unit.topic,
        minutes:
          Math.floor(remaining / blocks) + (i < remaining % blocks ? 1 : 0),
        focus: review
          ? "Recall"
          : ["Learn", "Practice", "Recall"][unit.count % 3],
      });
      unit.count++;
    }
  }
  return slots;
}
export const recallSchema = z.object({
  stage: z.number().int().min(0).max(5),
  due: z.iso.date(),
  log: z.array(z.object({ date: z.iso.date(), right: z.boolean() })),
});
export type Recall = z.infer<typeof recallSchema>;
export function advance(card: Recall, right: boolean, date = day()): Recall {
  const stage = right ? Math.min(5, card.stage + 1) : 0;
  return {
    stage,
    due: offset(date, [1, 2, 4, 7, 14, 30][stage]),
    log: [...card.log, { date, right }],
  };
}
export function recallQueue(
  items: Item[],
  records: { kind: string; label: string; payload: unknown }[],
) {
  const saved = new Map(
    records
      .filter((r) => r.kind === "recall")
      .map((r) => [r.label, recallSchema.safeParse(r.payload).data]),
  );
  return items
    .map((item) => {
      const state: Recall = saved.get(item.key) ?? {
        stage: item.correctlyAnswered ? 1 : 0,
        due: offset(item.date, item.correctlyAnswered ? 3 : 0),
        log: [],
      };
      return { item, state };
    })
    .sort(
      (a, b) =>
        a.state.due.localeCompare(b.state.due) || a.state.stage - b.state.stage,
    );
}
export const examSchema = z
  .object({
    subject: z.string(),
    title: z.string(),
    started: z.number(),
    end: z.number(),
    submitted: z.number().optional(),
    questions: z.array(quiz.shape.questions.element).min(1).max(60),
    answers: z.array(z.number().int().min(-1).max(3)),
    coding: z.array(z.object({ prompt: z.string(), rubric: z.string() })),
    solutions: z.array(z.string()),
    marks: z.number().positive(),
    codeMarks: z.number().positive(),
    feedback: z
      .array(z.object({ score: z.number(), comment: z.string() }))
      .optional(),
  })
  .refine(
    (e) =>
      e.answers.length === e.questions.length &&
      e.solutions.length === e.coding.length,
  );
export type Exam = z.infer<typeof examSchema>;
export function examResult(e: Exam) {
  const hits = e.questions.filter((q, i) => e.answers[i] === q.correct).length;
  return {
    hits,
    blank: e.answers.filter((a) => a === -1).length,
    total: e.questions.length * e.marks + e.coding.length * e.codeMarks,
    earned:
      hits * e.marks + (e.feedback ?? []).reduce((n, f) => n + f.score, 0),
  };
}
import { period, type Task, type Turn } from "./index.ts";
export function rewards(
  input: {
    tasks: Task[];
    turns: Turn[];
    attempts: Attempt[];
    records: { kind: string; payload: unknown; created_at: string }[];
  },
  today = day(),
) {
  const dates: string[] = [];
  let xp = 0,
    reviews = 0,
    solved = 0;
  function add(time: string, points: number) {
    dates.push(time.length === 10 ? time : day(new Date(time)));
    xp += points;
  }
  input.tasks.forEach((t) => {
    if (t.completed_at) add(t.completed_at, 10);
  });
  input.turns.forEach((t) => add(t.created_at, 2));
  input.attempts.forEach((t) => add(t.created_at, 5 + 3 * t.score));
  let customCount = 0;
  for (const r of input.records) {
    if (r.kind === "assessment") {
      const a = assessment.safeParse(r.payload).data;
      if (a?.submitted) {
        customCount++;
        add(new Date(a.submitted).toISOString(), 5 + score(a).hits * 3);
      }
    }
    if (r.kind === "session") {
      const value = z.object({ date: z.iso.date() }).safeParse(r.payload).data;
      if (value) add(value.date, 10);
    }
    if (r.kind === "recall")
      recallSchema.safeParse(r.payload).data?.log.forEach((x) => {
        reviews++;
        add(x.date, x.right ? 5 : 2);
      });
    if (r.kind === "plan")
      planSchema
        .safeParse(r.payload)
        .data?.done.forEach((x) => add(x.date, 10));
    if (r.kind === "code" && (r.payload as { solved?: boolean })?.solved) {
      solved++;
      add(r.created_at, 20);
    }
    if (r.kind === "exam") {
      const exam = examSchema.safeParse(r.payload).data;
      if (exam?.submitted) add(new Date(exam.submitted).toISOString(), 25);
    }
  }
  const days = new Set(dates);
  let streak = 0;
  for (
    let d = days.has(today) ? today : offset(today, -1);
    days.has(d);
    d = offset(d, -1)
  )
    streak++;
  const active = period(today, true).filter((d) => days.has(d)).length;
  const badges = [
    ["First quiz", input.attempts.length + customCount > 0],
    ["Perfect five", input.attempts.some((t) => t.score === 5)],
    ["Three in a row", streak >= 3],
    ["Recall builder", reviews >= 5],
    ["Java solver", solved > 0],
    ["Consistent learner", active >= 4],
  ] as const;
  return { xp, level: 1 + Math.floor(xp / 100), streak, active, badges };
}
export const materialSchema = z.object({
  title: z.string(),
  chapters: z
    .array(
      z.object({
        heading: z.string(),
        notes: z.string(),
        pages: z.array(z.number().int()),
      }),
    )
    .min(1)
    .max(12),
  cards: z
    .array(
      z.object({ front: z.string(), back: z.string(), page: z.number().int() }),
    )
    .min(1)
    .max(15),
  branches: z
    .array(z.object({ name: z.string(), ideas: z.array(z.string()).min(1) }))
    .min(1)
    .max(10),
  questions: z
    .array(
      z.object({
        question: z.string(),
        answer: z.string(),
        page: z.number().int(),
      }),
    )
    .min(1)
    .max(10),
  revision: z.array(z.string()).min(1).max(12),
});
