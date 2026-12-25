import { assessment } from "./assessment.ts";
import { approved } from "./syllabus.ts";
import { z } from "zod";
export const text = z.string().trim().min(1).max(220);
export const academic = z.object({
  degree: z.string().trim().max(120),
  interests: z.string().trim().max(500),
  preferences: z.string().trim().max(500),
  goals: z.string().trim().max(800),
  current: z.string().max(64),
  domain: z.enum([
    "Auto",
    "Engineering",
    "Computing",
    "Management",
    "Life sciences",
    "General",
  ]),
});
export const session = z.object({
  topic: text,
  minutes: z.number().int().min(1).max(720),
  date: z.iso.date(),
});
export const cardLog = z.object({
  source: text,
  front: text,
  date: z.iso.date(),
});
export const resourceTypes = [
  "MCQs",
  "Practice test",
  "Study notes",
  "Flashcards",
  "Mind map",
  "Chapter summary",
  "Coding exercise",
  "Interview questions",
  "Revision sheet",
  "Descriptive questions",
] as const;
export const resource = z.object({
  title: text,
  type: z.enum(resourceTypes),
  body: z.string().min(1).max(50000),
  thread: z.uuid().optional(),
  topicId: z.uuid().optional(),
});
export const chat = z.object({
  title: text.optional(),
  doc: z.uuid().optional(),
  topicId: z.uuid().optional(),
});
export const revision = z.object({
  topic: text,
  subject: text,
  date: z.iso.date(),
  done: z.boolean(),
  topicId: z.uuid().optional(),
});
export const submission = z.object({
  language: text,
  source: z.string().max(12000),
  input: z.string().max(4096),
  output: z.string().max(5200),
  exercise: text,
  passed: z.boolean(),
});
export const coach = z.object({
  summary: z.string().min(1).max(1500),
  next: text,
});
export const types = {
  assessment,
  syllabus: approved,
  academic,
  session,
  card: cardLog,
  chat,
  resource,
  revision,
  submission,
  coach,
};
export type RecordKind =
  | keyof typeof types
  | "assessment"
  | "syllabus"
  | "plan"
  | "code"
  | "recall"
  | "exam"
  | "material";
export type Stored = {
  id: string;
  kind: RecordKind;
  label: string;
  created_at: string;
  updated_at?: string | null;
  payload: unknown;
};
export function read<T extends z.ZodType>(
  records: Stored[],
  kind: RecordKind,
  schema: T,
) {
  return records.flatMap((r) => {
    if (r.kind !== kind) return [];
    const parsed = schema.safeParse(r.payload);
    return parsed.success ? [{ ...r, value: parsed.data as z.output<T> }] : [];
  });
}
export function academics(records: Stored[]) {
  return (
    read(records, "academic", academic).find((r) => r.label === "preferences")
      ?.value ??
    academic.parse({
      degree: "",
      interests: "",
      preferences: "",
      goals: "",
      domain: "Auto",
      current: "",
    })
  );
}
export function syllabi(records: Stored[]) {
  const current = academics(records).current;
  return read(records, "syllabus", approved).sort(
    (a, b) => Number(b.label === current) - Number(a.label === current),
  );
}
export function domainFor(
  course: string,
  records: Stored[],
  subjects: string[],
) {
  const pref = academics(records);
  if (pref.domain !== "Auto") return pref.domain;
  const data = [
    course,
    pref.degree,
    ...subjects,
    ...(syllabi(records)[0]?.value.topics.map((t) => t.subject) || []),
  ].join(" ");
  if (
    /computer science|computing|programming|\b(cse|bca|mca|it|cs|java|python|coding|software|dsa)\b/i.test(
      data,
    )
  )
    return "Computing";
  if (/engineering|b\.?\s?tech|robotics|electronics/i.test(data))
    return "Engineering";
  if (
    /business|management|finance|marketing|\b(mba|bba|commerce)\b/i.test(data)
  )
    return "Management";
  if (/medical|biology|anatomy|life science|nursing|medicine|mbbs/i.test(data))
    return "Life sciences";
  return "General";
}
