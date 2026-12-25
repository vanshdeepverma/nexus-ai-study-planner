// Use tests/restore-and-capacity.sh tutor or tutor-live. No connection to hosted
// Supabase. Only the session issuer and PostgREST transport are simulated.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { app } from "../apps/api/src/app.ts";

const live = process.argv[2] === "live";
assert(live || process.argv[2] === "rehearsal");
const { PGHOST, PGPORT, PGUSER, PGDATABASE } = process.env;
assert(
  PGHOST?.startsWith("/") &&
    /\/nexus-ci\.\w+$/.test(PGHOST) &&
    PGHOST === process.env.NEXUS_COHORT &&
    PGPORT === "55490" &&
    PGDATABASE === "postgres" &&
    PGUSER === "postgres",
  "Disposable cluster required",
);
if (live) {
  assert(
    process.env.NEXUS_FREE_TEST === "yes" &&
      process.env.CLOUDFLARE_ACCOUNT_ID &&
      process.env.CLOUDFLARE_API_TOKEN,
    "Verify Workers Free, configure credentials and opt in before running live.",
  );
} else {
  process.env.CLOUDFLARE_ACCOUNT_ID = "0".repeat(32);
  process.env.CLOUDFLARE_API_TOKEN = "simulation";
}
const dbOrigin = "https://cohort.test";
Object.assign(process.env, {
  SUPABASE_URL: dbOrigin,
  SUPABASE_ANON_KEY: "local",
  NEXUS_AI_MODE: "cloudflare",
});

// All commands are fixed test SQL. psql quotes all parameters, including model
// text. Pass only the disposable connection details to the PostgreSQL process.
async function sql(command: string, values: Record<string, string> = {}) {
  return new Promise<string>((resolve, reject) => {
    const args = [
      "-XqAt",
      "-v",
      "ON_ERROR_STOP=1",
      ...Object.entries(values).flatMap(([k, v]) => ["-v", k + "=" + v]),
    ];
    const child = execFile(
      "psql",
      args,
      {
        env: { PATH: process.env.PATH, PGHOST, PGUSER, PGPORT, PGDATABASE },
        timeout: 15000,
      },
      (e, out) => {
        if (e) reject(Error("Disposable database failed"));
        else resolve(out.trim());
      },
    );
    child.stdin!.end(command + "\n");
  });
}
const size = 60;
const thread = randomUUID();
const cases = Array.from({ length: size }, (_, i) => {
  const expected = 123 + i;
  const question =
    [
      "What is " + (expected - 23) + " + 23?",
      "What integer does this Java code print? System.out.println(" +
        (expected * 2 + 1) +
        " / 2);",
      "A train covers " +
        expected * 5 +
        " metres in 5 seconds. Find its mean speed in m/s.",
      "What is 25% of " + expected * 4 + "?",
      "¿Cuánto es " + (expected + 7) + " menos siete?",
      "Solve for x if 3x + 4 = " + (3 * expected + 4) + ".",
    ][i % 6] + " Return only the number, without units or explanation.";
  return {
    uid: randomUUID(),
    token: randomUUID(),
    turnId: randomUUID(),
    question,
    expected,
  };
});
await sql(
  "insert into auth.users select unnest(string_to_array(:'ids',','))::uuid;",
  { ids: cases.map((c) => c.uid).join(",") },
);
const ownerSql =
  "begin; set local role authenticated; set local test.uid=:'uid'; ";
const request = globalThis.fetch;
const started = performance.now();
const release = Promise.withResolvers<void>();
const pending = new Set<string>();
const firstBytes: number[] = [],
  times: number[] = [];
let inFlight = 0,
  peak = 0;
const timer = setTimeout(() => release.resolve(), 20000);
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const url =
  "http://127.0.0.1:" + (server.address() as AddressInfo).port + "/api/tutor";
globalThis.fetch = async (resource, init) => {
  const target = new URL(String(resource));
  const path = target.pathname;
  const body = JSON.parse(String(init?.body || "{}"));
  if (target.origin === dbOrigin) {
    const token = new Headers(init?.headers).get("authorization")?.slice(7);
    const test = cases.find((c) => c.token === token);
    assert(test);
    const { uid, turnId } = test;
    if (path === "/auth/v1/user")
      return Response.json({
        id: uid,
        aud: "authenticated",
        user_metadata: {},
        app_metadata: {},
      });
    if (path === "/rest/v1/turns" && init?.method === "GET") {
      assert.equal(target.searchParams.get("owner_id"), "eq." + uid);
      assert.equal(target.searchParams.get("thread"), "eq." + thread);
      const old = await sql(
        ownerSql +
          "select count(*) from public.turns where thread=:'thread';commit;",
        { uid, thread },
      );
      assert.equal(old, "0");
      return Response.json([]);
    }
    if (path === "/rest/v1/rpc/reserve_hosted_tutor") {
      assert.equal(body.request_id, turnId);
      return Response.json(
        Number(
          await sql(
            ownerSql + "select public.reserve_hosted_tutor(:'turnId');commit;",
            { uid, turnId },
          ),
        ),
      );
    }
    if (path === "/rest/v1/turns" && init?.method === "POST") {
      assert.equal(body.id, turnId);
      assert.equal(body.thread, thread);
      assert.equal(body.question, test.question);
      const saved = await sql(
        ownerSql +
          "insert into public.turns(id,thread,subject,mode,question,answer) values (:'turnId',:'thread',:'subject',:'mode',:'question',:'answer') returning owner_id;commit;",
        {
          uid,
          turnId,
          thread,
          subject: body.subject,
          mode: body.mode,
          question: body.question,
          answer: body.answer,
        },
      );
      assert.equal(saved, uid);
      return Response.json({ id: turnId });
    }
    throw Error("Unexpected database route");
  }
  assert.equal(
    target.href,
    "https://api.cloudflare.com/client/v4/accounts/" +
      process.env.CLOUDFLARE_ACCOUNT_ID?.trim() +
      "/ai/v1/chat/completions",
  );
  const input = JSON.parse(body.messages.at(-1).content);
  const test = cases.find((c) => c.question === input.question);
  assert(test && !pending.has(test.uid) && body.messages.length === 2);
  pending.add(test.uid);
  if (pending.size === size) release.resolve();
  await release.promise;
  assert.equal(
    pending.size,
    size,
    "All sessions must be ready before live calls",
  );
  peak = Math.max(peak, ++inFlight);
  try {
    if (live) return await request(resource, init);
    await new Promise((resolve) => setTimeout(resolve, 10));
    return new Response(
      "data: " +
        JSON.stringify({
          choices: [
            {
              delta: { content: String(test.expected) },
              finish_reason: "stop",
            },
          ],
        }) +
        "\n\ndata: [DONE]\n\n",
    );
  } finally {
    inFlight--;
  }
};
try {
  const results = await Promise.allSettled(
    cases.map(async ({ uid, token, turnId, question, expected }) => {
      const res = await request(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer " + token,
        },
        body: JSON.stringify({ thread, turnId, question, hosted: true }),
        signal: AbortSignal.timeout(110000),
      });
      if (!res.ok) throw Error("HTTP " + res.status);
      firstBytes.push(performance.now() - started);
      const stream = (await res.text())
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line));
      if (!stream.at(-1)?.done) throw Error("Incomplete stream");
      const answer = stream.map((p) => p.text || "").join("");
      times.push(performance.now() - started);
      // Every learner uses the same thread ID to exercise row-level isolation.
      const visible = await sql(
        ownerSql +
          "select count(*)=1 and bool_and(id=:'turnId' and answer=:'answer') from public.turns where thread=:'thread';commit;",
        { uid, thread, turnId, answer },
      );
      if (visible !== "t") throw Error("Saved answer mismatch");
      // Ignore presentation markup and a final period, never an internal decimal.
      if (
        answer.trim().replace(/[$*]/g, "").trim().replace(/\.$/, "") !==
        String(expected)
      )
        throw Error("Incorrect or unexpected answer");
    }),
  );
  const failures = results.flatMap((r, i) =>
    r.status === "rejected"
      ? [{ index: i, issue: String(r.reason.message).slice(0, 68) }]
      : [],
  );
  const p95 = (a: number[]) =>
    Math.round(a.sort((x, y) => x - y)[Math.ceil(0.95 * a.length) - 1]);
  const reservations = Number(
    await sql("select count(distinct learner) from nexus_limits.tutor_calls;"),
  );
  console.log({
    model: live ? "Cloudflare" : "simulated",
    sessions: size,
    peak,
    reservations,
    complete: times.length,
    correctAndIsolated: size - failures.length,
    p95HeadersMs: p95(firstBytes),
    p95CompleteMs: p95(times),
    failures: failures.slice(0, 5),
  });
  if (failures.length || peak !== size || reservations !== size)
    process.exitCode = 1;
} finally {
  clearTimeout(timer);
  globalThis.fetch = request;
  server.close();
}
