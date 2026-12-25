import { z } from "zod";
const field = z.string().trim().min(1).max(250);
export const profile = z.object({
  name: field,
  course: field,
  university: field,
  semester: field,
});
export type Profile = z.output<typeof profile>;
export interface Task {
  id: string;
  subject: string;
  title: string;
  due: string;
  completed_at: string | null;
  created_at: string;
}
export interface Turn {
  id: string;
  thread: string;
  subject: string;
  mode: string;
  question: string;
  answer: string;
  created_at: string;
}
export const general = "General";
export const documentSubject = z.string().trim().max(250).default("");
// The private study_records table already holds material for each document.
// Keep source metadata separate from the generated kit, whose label is just id.
export const sourceLabel = (id: string) => "source:" + id;
export const textFiles = [
  "txt",
  "md",
  "markdown",
  "csv",
  "tsv",
  "json",
  "log",
  "tex",
];
export const officeFiles = ["docx", "pptx", "xlsx", "odt", "ods", "odp"];
export const fileTypes = [
  "pdf",
  "png",
  "jpg",
  "jpeg",
  ...textFiles,
  ...officeFiles,
];
export function extension(name: string) {
  return name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
}
export interface Doc {
  bytes?: number;
  status?: "ready" | "processing" | "failed";
  original_ext?: string;
  content_hash?: string;
  subject?: string;
  id: string;
  name: string;
  created_at: string;
}
export interface Attempt {
  review?: unknown;
  id: string;
  subject: string;
  difficulty: string;
  score: number;
  created_at: string;
}
export function day(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function progress(tasks: Task[]) {
  const done = tasks.filter((t) => t.completed_at);
  return {
    today: done.filter((t) => day(new Date(t.completed_at!)) === day()).length,
    percent: tasks.length
      ? Math.round((done.length * 100) / tasks.length)
      : null,
  };
}
export const modes = {
  "Direct answer":
    "Answer the question directly. Match the requested level of detail and format.",
  "Explain Concept": "Explain with a concrete analogy, then a worked example.",
  "Teach Me": "Teach a short progressive lesson with checkpoints.",
  "Socratic Tutor":
    "Respond only with one short guiding question. Never reveal the final answer, even when asked for an explanation. Wait for the student to reason through the next step.",
  "Exam Preparation": "Use exam-style problems and marking guidance.",
  Revision: "Give a concise review with active recall prompts.",
  "Coding Mentor": "Guide debugging with small code examples and test cases.",
};
export const prompt = z.object({
  hosted: z.literal(true).optional(),
  includeHistory: z.boolean().optional(),
  subject: field.default(general),
  thread: z.uuid(),
  replace: z.uuid().optional(),
  turnId: z.uuid().optional(),
  context: z.string().max(5000).optional(),
  mode: z
    .enum(Object.keys(modes) as (keyof typeof modes)[])
    .default("Direct answer"),
  question: z.string().trim().min(1).max(4000),
  doc: z.uuid().optional(),
});
export const options = z.object({
  subject: field,
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced"]),
  topic: field,
});
export const quiz = z.object({
  questions: z
    .array(
      z.object({
        question: z.string().min(1),
        choices: z.array(z.string().min(1)).length(4),
        correct: z.number().int().min(0).max(3),
        explanation: z.string().min(1),
      }),
    )
    .length(5),
});
export type Quiz = z.output<typeof quiz>;
export function grade({ questions }: Quiz, answers: number[]) {
  const selections = z
    .array(z.number().int().min(0).max(3))
    .length(5)
    .parse(answers);
  return questions.filter((q, i) => q.correct === selections[i]).length;
}
export function offset(date: string, n: number) {
  const d = new Date(date + "T12:00:00");
  d.setDate(d.getDate() + n);
  return day(d);
}
export function period(date: string, weekly: boolean) {
  const start = weekly
    ? offset(date, -((new Date(date + "T12:00:00").getDay() + 6) % 7))
    : date;
  return Array.from({ length: weekly ? 7 : 1 }, (_, i) => offset(start, i));
}
