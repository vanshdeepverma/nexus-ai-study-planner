import { afterEach, beforeEach, it, expect, vi } from "vitest";
import type { AddressInfo } from "node:net";
import { app } from "./app";
import { hostedAnswer, reserveTutor } from "./hostedTutor";

const id = "f".repeat(32);
beforeEach(() => {
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", id);
  vi.stubEnv("CLOUDFLARE_API_TOKEN", "private-test");
  vi.stubEnv("NEXUS_AI_MODE", "cloudflare");
  vi.stubEnv("SUPABASE_URL", "https://local.test");
  vi.stubEnv("SUPABASE_ANON_KEY", "public-test");
  vi.stubEnv("GEMINI_API_KEY", "forbidden");
  vi.stubEnv("EMBEDDING_MODEL", "forbidden");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function sse(text: string, finish: string | null = "stop") {
  return (
    'data: {"choices":[{"delta":{"reasoning_content":"hidden"}}]}\r\n\r\n' +
    "data: " +
    JSON.stringify({ choices: [{ delta: { content: text } }] }) +
    "\n\n" +
    (finish
      ? "data: " +
        JSON.stringify({ choices: [{ delta: {}, finish_reason: finish }] }) +
        "\n\ndata: [DONE]\n\n"
      : "")
  );
}
async function collect(signal = new AbortController().signal) {
  let text = "";
  for await (const piece of hostedAnswer("", [], "Question", signal))
    text += piece.text;
  return text;
}
it("doesn't start a model call after cancellation", async () => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  await expect(collect(AbortSignal.abort())).rejects.toMatchObject({
    name: "AbortError",
  });
  expect(send).not.toHaveBeenCalled();
});
it("preserves multilingual text across byte boundaries, excludes reasoning, and never follows redirects", async () => {
  const chunks = new TextEncoder().encode(sse("शिक्षा 🌏"));
  const fake = vi.fn(
    async () =>
      new Response(
        new ReadableStream({
          start(c) {
            for (let i = 0; i < chunks.length; i += 4)
              c.enqueue(chunks.slice(i, i + 4));
            c.close();
          },
        }),
      ),
  );
  vi.stubGlobal("fetch", fake);
  expect(await collect()).toBe("शिक्षा 🌏");
  expect(fake).toHaveBeenCalledWith(
    "https://api.cloudflare.com/client/v4/accounts/" +
      id +
      "/ai/v1/chat/completions",
    expect.objectContaining({ redirect: "error" }),
  );
});
it.each([
  sse("unfinished", null),
  sse("cut", "length"),
  "data: {invalid}\n\n",
  'data: {"error":"private-test"}\n\n',
  "data: [DONE]\n\n",
])("rejects incomplete or invalid streams", async (payload) => {
  vi.stubGlobal("fetch", async () => new Response(payload));
  await expect(collect()).rejects.toMatchObject({
    status: 502,
    message: expect.not.stringContaining("private-test"),
  });
});
it("distinguishes busy and daily limits and sanitizes other provider errors", async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ errors: [{ code: 3036 }] }, { status: 429 }),
    )
    .mockResolvedValueOnce(
      Response.json(
        { error: { code: 3040 } },
        { status: 429, headers: { "Retry-After": "14" } },
      ),
    )
    .mockResolvedValueOnce(new Response("private-test", { status: 401 }));
  vi.stubGlobal("fetch", send);
  await expect(collect()).rejects.toMatchObject({
    status: 429,
    message: expect.stringContaining("midnight UTC"),
  });
  await expect(collect()).rejects.toMatchObject({
    status: 429,
    retryAfter: 14,
  });
  await expect(collect()).rejects.toMatchObject({
    status: 502,
    message: expect.not.stringContaining("private-test"),
  });
  expect(send).toHaveBeenCalledTimes(3);
});
it("does not spend a reservation on missing credentials and fails closed on a missing migration or duplicate", async () => {
  const rpc = vi
    .fn()
    .mockResolvedValueOnce({ error: true })
    .mockResolvedValueOnce({ data: -1 })
    .mockResolvedValueOnce({ data: 11 });
  const reserve = () => reserveTutor({ rpc } as never, crypto.randomUUID());
  vi.stubEnv("CLOUDFLARE_API_TOKEN", "");
  await expect(reserve()).rejects.toMatchObject({ status: 503 });
  expect(rpc).not.toHaveBeenCalled();
  vi.stubEnv("CLOUDFLARE_API_TOKEN", "private-test");
  await expect(reserve()).rejects.toMatchObject({ status: 503 });
  await expect(reserve()).rejects.toMatchObject({ status: 409 });
  await expect(reserve()).rejects.toMatchObject({
    status: 429,
    retryAfter: 11,
  });
});

it("keeps 60 concurrent tutor sessions isolated with simulated Supabase and model endpoints", async () => {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base =
    "http://127.0.0.1:" + (server.address() as AddressInfo).port + "/api/";
  const request = globalThis.fetch;
  const owners = new Map<string, number>();
  const completed = new Set<string>();
  const reserved = new Set<string>();
  let calls = 0;
  const extra: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const { origin, pathname, searchParams } = new URL(url);
    const uid = new Headers(init.headers).get("authorization")!.slice(7);
    if (origin === "https://local.test") {
      if (pathname === "/auth/v1/user")
        return Response.json({
          id: uid,
          aud: "authenticated",
          user_metadata: {},
          app_metadata: {},
        });
      const n = owners.get(uid);
      if (init.method === "GET") {
        expect(searchParams.get("owner_id")).toBe("eq." + uid);
        if (pathname.endsWith("/turns")) {
          expect(searchParams.get("thread")).toBe("eq." + uid);
          return Response.json([
            {
              id: crypto.randomUUID(),
              question: "Private question",
              answer:
                "prior " + n + "\n\n**Retrieved pages** · sensitive.pdf · 2",
            },
          ]);
        }
        if (pathname.endsWith("/documents"))
          return Response.json({ name: "sensitive.pdf" });
        if (pathname.endsWith("/study_records"))
          return Response.json([{ payload: { subject: "Science" } }]);
        if (pathname.endsWith("/chunks"))
          return Response.json([{ page: 2, body: "Experiment " + n }]);
      }
      const body = JSON.parse(String(init.body));
      if (pathname.endsWith("/rpc/reserve_hosted_tutor")) {
        expect(body.request_id).toBe(uid);
        reserved.add(uid);
        return Response.json(0);
      }
      if (pathname.endsWith("/turns") && init.method === "POST") {
        expect(body.id).toBe(uid);
        expect(body.thread).toBe(uid);
        expect(body.answer).toContain("Result " + n + ".");
        expect(body.answer).not.toContain("hidden");
        expect(body.answer).toContain("Retrieved pages");
        completed.add(uid);
        return Response.json({ id: uid });
      }
    }
    if (origin === "https://api.cloudflare.com") {
      calls++;
      expect(uid).toBe("private-test");
      const { messages, model } = JSON.parse(String(init.body));
      expect(model).toBe("@cf/openai/gpt-oss-20b");
      const question = JSON.parse(messages.at(-1).content);
      const n = Number(question.question.split(" ")[1]);
      expect(question.source.excerpts).toEqual([
        { page: 2, body: "Experiment " + n },
      ]);
      expect(messages.length).toBe(n % 2 ? 4 : 2);
      if (n % 2) expect(messages[2].content).toBe("prior " + n);
      expect(String(init.body)).not.toMatch(
        /sensitive.pdf|private-test|[a-f0-9]{8}-[a-f0-9]{4}-/,
      );
      await new Promise((resolve) => setTimeout(resolve, (n % 6) * 3));
      return new Response(sse("Result " + n + "."));
    }
    extra.push(origin + pathname);
    throw Error("Unexpected network request");
  });
  const post = async (path: string, uid: string, body: unknown) =>
    request(base + path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + uid,
      },
      body: JSON.stringify(body),
    });
  try {
    const test = crypto.randomUUID();
    expect(
      (await post("tutor", test, { thread: test, question: "What?" })).status,
    ).toBe(409);
    expect((await post("quiz", test, {})).status).toBe(403);
    expect((await request(base + "tutor", { method: "POST" })).status).toBe(
      401,
    );
    expect((await request(base + "health")).headers.get("x-nexus-ai")).toBe(
      "cloudflare",
    );
    await Promise.all(
      Array.from({ length: 60 }, async (_, n) => {
        const uid = crypto.randomUUID();
        owners.set(uid, n);
        const res = await post("tutor", uid, {
          thread: uid,
          turnId: uid,
          hosted: true,
          doc: uid,
          includeHistory: !!(n % 2),
          question: "Experiment " + n,
        });
        const text = await res.text();
        expect(res.status, text).toBe(200);
        expect(text).toContain("Result " + n + ".");
        expect(text).toContain('"done":true');
        expect(text).not.toContain("hidden");
      }),
    );
    expect(reserved.size).toBe(60);
    expect(completed.size).toBe(60);
    expect(calls).toBe(60);
    expect(extra).toEqual([]);
  } finally {
    server.close();
  }
}, 20000);
