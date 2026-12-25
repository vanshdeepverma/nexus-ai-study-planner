import type { Question } from "./assessment";
import type { Passage } from "./passages";
const skip = new Set(
  "about above after again also always among another around because before being below between both called cannot could different each either example every first from given have into like many might more most much must often only other over same should some such than that their them then there these they this those through under used using very what when where which while with would your".split(
    " ",
  ),
);
function shuffle(items: string[]) {
  for (let j = items.length - 1; j > 0; j--) {
    const k = Math.floor(Math.random() * (j + 1));
    [items[j], items[k]] = [items[k], items[j]];
  }
  return items;
}
function terms(line: string) {
  return Array.from(
    new Set(
      (line.toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu) || []).filter(
        (w) =>
          w.length <= 55 &&
          (w.length >= 4 ||
            /^\d+$/u.test(w) ||
            /[\p{Script=Han}\p{Script=Hiragana}]/u.test(w)) &&
          !skip.has(w),
      ),
    ),
  );
}
function blank(line: string, word: string) {
  return line.replace(/[\p{L}\p{N}\p{M}]+/gu, (w) =>
    w.toLowerCase() === word ? "____" : w,
  );
}
// Grade against exact text rather than asking a small model to invent plausible
// distractors and judge their truth. Every explanation contains the original line.
export function passageQuiz(
  pages: Passage[],
  options: {
    kind: string;
    subject: string;
    topic: string;
    count: number;
    source: boolean;
  },
  previous: Question[] = [],
) {
  const lines = pages
    .flatMap((p) =>
      p.body
        .split(/(?<=[.!?。！？])\s+|[\r\n]+/u)
        .map((s) => ({ line: s.trim(), page: p.page })),
    )
    .filter((r) => r.line.length >= 20 && r.line.length <= 450)
    .map((r) => ({ ...r, words: terms(r.line) }))
    .filter((r) => r.words.length >= 2);
  const frequency = new Map<string, number>();
  for (const row of lines)
    for (const term of row.words)
      frequency.set(term, 1 + (frequency.get(term) || 0));
  const selected = new Set<string>();
  const seen = new Set(previous.map((q) => q.question.toLowerCase()));
  const out: Question[] = [];
  const multiple = options.kind === "Multiple select",
    fill = options.kind === "Fill in the blank",
    boolean = options.kind === "True or false";
  const vocabulary = [...frequency.keys()];
  // Prefer different sentences before taking another term from the same sentence.
  for (let round = 0; round < 2; round++)
    for (const { line, page, words } of lines) {
      if (out.length >= options.count) return out;
      const sorted = words
        .slice()
        .sort(
          (a, b) =>
            Number(selected.has(a)) - Number(selected.has(b)) ||
            frequency.get(a)! - frequency.get(b)! ||
            b.length - a.length,
        );
      const keys = sorted
        .filter((w) => !selected.has(w))
        .slice(0, multiple ? 2 : 1);
      if (keys.length !== (multiple ? 2 : 1)) continue;
      const other = shuffle(vocabulary.filter((w) => !words.includes(w))).slice(
        0,
        4 - keys.length,
      );
      if (!fill && other.length < (boolean ? 1 : 4 - keys.length)) continue;
      const masked = keys.reduce(blank, line);
      let question = multiple
        ? "Which two terms fill the gaps?\n" + masked
        : "Complete the sentence.\n" + masked;
      let choices = fill ? [] : shuffle([...keys, ...other]),
        answers = keys;
      if (boolean) {
        const correct = Math.random() < 0.5;
        question =
          "Does “" +
          (correct ? keys[0] : other[0]) +
          "” fill the gap?\n" +
          masked;
        choices = ["True", "False"];
        answers = [correct ? "True" : "False"];
      }
      if (seen.has(question.toLowerCase())) continue;
      seen.add(question.toLowerCase());
      keys.forEach((w) => selected.add(w));
      out.push({
        question,
        answers,
        choices,
        subject: options.subject,
        topic: options.topic,
        explanation:
          (options.source
            ? "Source · page or section " + page
            : "Generated study note") +
          "\n" +
          line,
      });
    }
  return out;
}
