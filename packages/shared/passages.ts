export type Passage = { page: number; body: string };

// Shared by the server and the browser. Source text and page numbers stay intact.
// Also index adjacent characters for scripts that don't use word separators.
function words(text: string) {
  const tokens: string[] = [];
  for (const [word] of text
    .normalize("NFKC")
    .toLowerCase()
    .matchAll(/[\p{L}\p{N}\p{M}]+/gu)) {
    tokens.push(word);
    if (
      /[\p{Script=Han}\p{Script=Thai}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(
        word,
      )
    ) {
      const chars = Array.from(word);
      for (let i = 1; i < chars.length; i++)
        tokens.push(chars[i - 1] + chars[i]);
    }
  }
  return tokens;
}

// BM25, k1=1.2 and b=0.75. A literal search must never present unrelated
// excerpts as hits. Tutor can still use the first pages for "summarize this".
export function passages(
  pages: Passage[],
  question: string,
  includeContext = false,
) {
  if (!pages.length) return [];
  const terms = new Set(words(question));
  const frequency = new Map<string, number>();
  let total = 0;
  const rows = pages.map((page) => {
    const tokens = words(page.body);
    total += tokens.length;
    const hits = new Map<string, number>();
    for (const word of tokens)
      if (terms.has(word)) hits.set(word, (hits.get(word) || 0) + 1);
    for (const word of hits.keys())
      frequency.set(word, (frequency.get(word) || 0) + 1);
    return { page, hits, length: tokens.length };
  });
  const avg = Math.max(1, total / pages.length);
  return rows
    .map(({ page, hits, length }) => {
      let score = 0;
      for (const [word, count] of hits) {
        const inverse = Math.log(
          (pages.length + 1) / (frequency.get(word)! + 0.5),
        );
        score +=
          (inverse * count * 2.2) /
          (count + 1.2 * (0.25 + (0.75 * length) / avg));
      }
      return { page, score };
    })
    .filter((row) => includeContext || row.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((row) => row.page);
}
