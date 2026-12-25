// Opt-in only. Synthetic inputs directly to the hosted adapter, never Supabase.
// This consumes the operator's free allowance and is not part of CI.
import { hostedAnswer } from "../apps/api/src/hostedTutor.ts";
import { modes } from "../packages/shared/index.ts";
import assert from "node:assert/strict";

const run = process.argv[2];
if (run !== "quality" || process.env.NEXUS_FREE_TEST !== "yes") {
  console.error(
    "Confirm the Workers Free plan, then see docs/hosted-tutor.md for the opt-in smoke checks.",
  );
  process.exit(2);
}
if (!process.env.CLOUDFLARE_ACCOUNT_ID || !process.env.CLOUDFLARE_API_TOKEN) {
  console.error("No Cloudflare credentials. No requests sent.");
  process.exit(2);
}
const timings: number[] = [];
async function ask(question: string, expected: RegExp, excerpt?: string) {
  let answer = "";
  const start = performance.now();
  const input = {
    question,
    source: excerpt
      ? { unit: "page", excerpts: [{ page: 4, body: excerpt }] }
      : undefined,
  };
  for await (const part of hostedAnswer(
    "You are a helpful tutor. " +
      modes["Direct answer"] +
      (excerpt ? " Use only the supplied evidence and cite its page." : ""),
    [],
    JSON.stringify(input),
    new AbortController().signal,
  ))
    answer += part.text;
  timings.push(Math.round(performance.now() - start));
  // Only the three fixed synthetic study prompts below can reach this test.
  console.log("Sample reply", timings.length, answer.slice(0, 550));
  assert.match(answer, expected);
}
await ask(
  "What prints in Java for System.out.println(8 / 3);? Give the result and explain why in one sentence.",
  /(?=.*\b2\b)(?=.*(?:integer|truncat))/is,
);
await ask(
  "What is the mean speed in metres per second? Include the page number.",
  /(?=.*\b15\s*(?:m|met))(?=.*\b4\b)/is,
  "A train travelled 180 m in 12 s.",
);
await ask(
  "¿Cuál es la capital de Perú? Responde solo con el nombre de la ciudad.",
  /\bLima\b/i,
);
console.log(
  "PASS three synthetic checks for Java, document arithmetic and Spanish.",
  timings,
  "ms",
);
