import { Problem } from "./auth.ts";

const model = "@cf/openai/gpt-oss-20b";
const endpoint = "https://api.cloudflare.com/client/v4/accounts/";
type Message = { role: "user" | "assistant" | "system"; content: string };

function credentials() {
  const id = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!id || !/^[a-f0-9]{32}$/i.test(id) || !token || /\s/.test(token))
    throw new Problem(
      "Online tutoring is not configured. You can still search your notes.",
      503,
    );
  return { id, token };
}

export async function reserveTutor(
  db: Express.Locals["db"],
  requestId: string,
) {
  credentials();
  const { data, error } = await db.rpc("reserve_hosted_tutor", {
    request_id: requestId,
  });
  if (error || !Number.isInteger(data) || data < -1)
    throw new Problem(
      "Tutor capacity could not be checked. Please try later.",
      503,
    );
  if (data === -1)
    throw new Problem(
      "This question was already sent. Refresh the conversation.",
      409,
    );
  if (data > 0)
    throw new Problem(
      data <= 60
        ? "Please wait " + data + " seconds before asking again."
        : "You’ve reached today’s tutor limit. It resets at midnight UTC.",
      429,
      data,
    );
}

// Accept only visible text from completed Chat Completions streams. Never expose
// reasoning deltas, diagnostic messages, tokens or tool invocations to the learner.
async function* visibleText(body: NonNullable<Response["body"]>) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let stopped = false;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      if (buffer.length > 256000) throw new Error();
      const lines = buffer.split("\n");
      buffer = lines.pop()!;
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (payload === "[DONE]") {
          if (!stopped) throw new Error();
          return;
        }
        const chunk = JSON.parse(payload);
        if (chunk.error || !Array.isArray(chunk.choices)) throw new Error();
        const choice = chunk.choices[0];
        if (!choice) continue;
        if (choice.finish_reason === "length")
          throw new Problem(
            "The answer was cut short. Try asking for one part at a time.",
            502,
          );
        if (choice.finish_reason && choice.finish_reason !== "stop")
          throw new Error();
        const text = choice.delta?.content;
        if (text) {
          if (typeof text !== "string" || stopped) throw new Error();
          yield { text };
        }
        if (choice.finish_reason === "stop") stopped = true;
      }
    }
    if (!stopped || buffer.trim()) throw new Error();
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function* hostedAnswer(
  instruction: string,
  history: { question: string; answer: string }[],
  question: string,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const { id, token } = credentials();
  const messages: Message[] = [
    {
      role: "system",
      content:
        instruction +
        " Respond in the learner’s language. Be accurate and concise. Check units and arithmetic. Use one small example where helpful. State uncertainty and ask for missing information. Never fabricate sources. " +
        "This is educational support for a mixed-age audience. Keep explanations age-appropriate. Do not solicit personal information, facilitate abuse, provide dangerous instructions or make decisions about a learner. For safety concerns recommend help from a trusted adult or qualified professional.",
    },
  ];
  for (const item of history.slice(0, 2).reverse()) {
    messages.push(
      { role: "user", content: item.question.slice(0, 420) },
      {
        role: "assistant",
        content: item.answer.split("\n\n**Retrieved ")[0].slice(0, 750),
      },
    );
  }
  messages.push({ role: "user", content: question });
  const deadline = AbortSignal.timeout(75000);
  try {
    const response = await fetch(endpoint + id + "/ai/v1/chat/completions", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.any([signal, deadline]),
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify({
        model,
        messages,
        stream: true,
        reasoning_effort: "low",
        max_tokens: 1024,
      }),
    });
    if (response.status === 429) {
      const info = await response.json().catch(() => null);
      if (Number(info?.errors?.[0]?.code ?? info?.error?.code) === 3036) {
        const untilReset = Math.ceil(
          (86400000 - (Date.now() % 86400000)) / 1000,
        );
        throw new Problem(
          "Today's shared tutor allowance is used up. It resets at midnight UTC.",
          429,
          untilReset,
        );
      }
      const wait = Number(response.headers.get("retry-after"));
      throw new Problem(
        "The tutor is busy. Please try again shortly.",
        429,
        Number.isInteger(wait) && wait > 0 ? wait : 30,
      );
    }
    if (!response.ok || !response.body) throw new Error();
    yield* visibleText(response.body);
  } catch (error) {
    if (error instanceof Problem) throw error;
    throw new Problem(
      deadline.aborted
        ? "The tutor took too long. Try a shorter question."
        : "The tutor couldn’t finish this answer. Please try again later.",
      502,
    );
  }
}
