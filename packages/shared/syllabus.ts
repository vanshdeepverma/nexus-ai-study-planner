import { z } from "zod";
const name = z.string().trim().min(1).max(220),
  list = z.array(name).max(25);
const row = z.object({
  subject: name,
  unit: z.string().max(220),
  chapter: z.string().max(220),
  topic: name,
  subtopics: list,
  concepts: list,
  prerequisites: list,
  coding: z.boolean(),
});
export const outline = z.object({
  title: name,
  topics: z.array(row).min(1).max(100),
});
export const stages = [
  "Not started",
  "In progress",
  "Completed",
  "Needs revision",
] as const;
export const syllabus = row.extend({
  id: z.uuid(),
  status: z.enum(stages),
  changed: z.iso.datetime().optional(),
});
export const approved = outline
  .extend({
    doc: z.uuid().optional(),
    topics: z.array(syllabus).min(1).max(100),
  })
  .refine(
    (v) =>
      new Set(
        v.topics.map((t) =>
          [t.subject, t.unit, t.chapter, t.topic].join("|").toLowerCase(),
        ),
      ).size === v.topics.length,
    "Remove duplicate topics within a chapter.",
  );
export type Outline = z.output<typeof approved>;
export type Topic = Outline["topics"][number];
export function draft(source: z.output<typeof outline>, doc?: string): Outline {
  return {
    title: source.title,
    doc,
    topics: source.topics.map((t) => ({
      ...t,
      id: crypto.randomUUID(),
      status: "Not started",
    })),
  };
}
export const blank = () =>
  draft({
    title: "",
    topics: [
      {
        subject: "",
        unit: "",
        chapter: "",
        topic: "",
        coding: false,
        subtopics: [],
        prerequisites: [],
        concepts: [],
      },
    ],
  });
