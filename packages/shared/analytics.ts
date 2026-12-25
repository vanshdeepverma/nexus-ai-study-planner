import { assessment, score } from "./assessment.ts";
import {
  day,
  offset,
  type Attempt,
  type Doc,
  type Task,
  type Turn,
} from "./index.ts";
import {
  evidence,
  examSchema,
  insights,
  planSchema,
  recallSchema,
} from "./learning.ts";
import {
  read,
  session,
  syllabi,
  cardLog,
  submission,
  type Stored,
} from "./workspace.ts";
import { z } from "zod";
export function analytics(
  {
    attempts,
    tasks,
    docs,
    turns,
    records,
  }: {
    attempts: Attempt[];
    tasks: Task[];
    docs: Doc[];
    turns: Turn[];
    records: Stored[];
  },
  today = day(),
) {
  const items = evidence(attempts, records),
    topics = insights(items);
  const plans = read(records, "plan", planSchema),
    sessions = read(records, "session", session),
    exams = read(records, "exam", examSchema),
    cards = read(records, "card", cardLog);
  const subjects = new Map<string, { hits: number; total: number }>();
  for (const t of topics) {
    const row = subjects.get(t.subject) ?? { hits: 0, total: 0 };
    row.hits += t.hits;
    row.total += t.total;
    subjects.set(t.subject, row);
  }
  const bySubject = [...subjects]
    .map(([label, x]) => ({
      label,
      value: Math.round((x.hits * 100) / x.total),
    }))
    .sort((a, b) => b.value - a.value);
  const activity: { date: string; title: string; time: number }[] = [];
  function add(time: string | number, title: string) {
    const date = new Date(
      typeof time === "string" && time.length === 10
        ? time + "T12:00:00"
        : time,
    );
    if (!isNaN(+date) && day(date) <= today)
      activity.push({ date: day(date), title, time: +date });
  }
  const outline = syllabi(records).flatMap((s) => s.value.topics);
  for (const t of outline)
    if (t.changed) add(t.changed, t.status + " · " + t.topic);
  const custom = read(records, "assessment", assessment).filter(
    (s) => s.value.submitted,
  );
  for (const r of custom)
    add(
      r.value.submitted!,
      "Assessment · " +
        r.value.config.subject +
        " · " +
        score(r.value).accuracy +
        "%",
    );
  for (const d of docs) add(d.created_at, "Uploaded · " + d.name);
  for (const t of turns) add(t.created_at, "Tutor · " + t.question);
  for (const a of attempts)
    add(a.created_at, "Quiz · " + a.subject + " · " + a.score + "/5");
  for (const t of tasks)
    if (t.completed_at) add(t.completed_at, "Completed · " + t.title);
  for (const e of exams)
    if (e.value.submitted) add(e.value.submitted, "Exam · " + e.value.title);
  for (const s of sessions)
    add(
      s.value.date,
      "Studied · " + s.value.topic + " · " + s.value.minutes + " min",
    );
  for (const p of plans)
    for (const d of p.value.done) add(d.date, "Roadmap · " + d.topic);
  for (const c of cards) add(c.created_at, "Flashcard · " + c.value.front);
  for (const s of read(records, "submission", submission))
    add(s.created_at, s.value.language + " · " + s.value.exercise);
  for (const r of read(records, "recall", recallSchema))
    for (const l of r.value.log) add(l.date, "Question reviewed");
  activity.sort((a, b) => b.time - a.time);
  const days = new Set(activity.map((a) => a.date));
  let current = 0,
    longest = 0,
    count = 0,
    last = "";
  for (const d of [...days].sort()) {
    count = last && offset(last, 1) === d ? count + 1 : 1;
    last = d;
    longest = Math.max(count, longest);
  }
  for (
    let d = days.has(today) ? today : offset(today, -1);
    days.has(d);
    d = offset(d, -1)
  )
    current++;
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = offset(today, i - 6);
    return {
      label: new Date(date + "T12:00:00").toLocaleDateString(undefined, {
        weekday: "short",
      }),
      value: activity.filter((a) => a.date === date).length,
    };
  });
  const history = [
    ...attempts.map((a) => ({
      label: a.subject,
      value: a.score * 20,
      hits: a.score,
      time: Date.parse(a.created_at),
    })),
    ...custom.map(({ value: v }) => ({
      label: v.config.subject,
      value: score(v).accuracy,
      hits: score(v).hits,
      time: v.submitted!,
    })),
  ].sort((a, b) => a.time - b.time);
  const mean = history.length
    ? Math.round(history.reduce((s, a) => s + a.value, 0) / history.length)
    : null;
  const delta =
    history.length > 1 ? history.at(-1)!.value - history.at(-2)!.value : null;
  const accuracy = items.length
    ? Math.round(
        (100 * items.filter((x) => x.correctlyAnswered).length) / items.length,
      )
    : null;
  const done = outline.length
    ? outline.map((t) => t.status === "Completed")
    : plans.flatMap((p) =>
        p.value.topics.map((topic) =>
          p.value.done.some((d) => d.topic === topic),
        ),
      );
  const solved = new Set(
    read(records, "code", z.object({ solved: z.boolean() }))
      .filter((x) => x.value.solved)
      .map((r) => r.label),
  );
  for (const s of read(records, "submission", submission))
    if (s.value.passed) solved.add(s.value.exercise);
  return {
    active: week.filter((d) => d.value > 0).length,
    topics,
    bySubject,
    activity,
    week,
    history,
    mean,
    delta,
    accuracy,
    current,
    longest,
    totals: {
      Uploads: docs.length,
      Processed: docs.filter((d) => !d.status || d.status === "ready").length,
      Quizzes: history.length,
      "Exams started": exams.length,
      "Logged sessions": sessions.length,
      "Study minutes": sessions.reduce((v, s) => v + s.value.minutes, 0),
      "Topics done": done.filter(Boolean).length,
      "Topics pending": done.filter((t) => !t).length,
      "Current streak": current,
      "Best streak": longest,
      "Cards reviewed": cards.length,
      "Exercises solved": solved.size,
      "Tasks done": tasks.filter((t) => t.completed_at).length,
    },
  };
}
