import { it, expect, vi } from "vitest";
import { app } from "./app";
import type { AddressInfo } from "node:net";

it("accepts 60 concurrent authenticated text uploads with no cloud AI or leaked document rows", async () => {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base =
    "http://127.0.0.1:" + (server.address() as AddressInfo).port + "/api/";
  const request = globalThis.fetch;
  vi.stubEnv("SUPABASE_URL", "https://isolated.test");
  vi.stubEnv("SUPABASE_ANON_KEY", "public-test");
  vi.stubEnv("GEMINI_API_KEY", "test-unused");
  vi.stubEnv("GEMINI_MODEL", "test-unused");
  vi.stubEnv("NEXUS_AI_MODE", undefined);
  const docs = new Map<string, string>(),
    texts = new Set<string>(),
    unexpected: string[] = [];
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    const { origin, pathname } = new URL(url);
    const uid = new Headers(options.headers).get("authorization")!.slice(7);
    if (origin === "https://isolated.test") {
      if (pathname === "/auth/v1/user")
        return Response.json({
          id: uid,
          aud: "authenticated",
          role: "authenticated",
          app_metadata: {},
          user_metadata: {},
        });
      if (
        pathname.startsWith(
          "/storage/v1/object/learning-originals/" + uid + "/",
        )
      )
        return Response.json({ Key: uid });
      const body = JSON.parse(String(options.body));
      if (pathname === "/rest/v1/documents") {
        if (options.method === "POST") {
          expect(body.owner_id).toBe(uid);
          docs.set(uid, body.id);
        }
        return Response.json({ id: docs.get(uid) });
      }
      if (pathname === "/rest/v1/chunks") {
        expect(body[0].document_id).toBe(docs.get(uid));
        expect(body[0].body).toBe("Lab " + uid);
        expect(body[0].embedding).toHaveLength(768);
        texts.add(uid);
        return Response.json([{ id: 1 }]);
      }
      if (pathname === "/rest/v1/study_records") {
        expect(body.owner_id).toBe(uid);
        expect(body.payload.index).toBe("terms-v1");
        return Response.json({ id: uid });
      }
    }
    unexpected.push(origin + pathname);
    throw Error("Unexpected provider call");
  });
  try {
    const headers = { Authorization: "Bearer " + crypto.randomUUID() };
    for (const path of [
      "tutor",
      "analyze",
      "syllabus",
      "coach",
      "materials",
      "mark",
      "paper",
      "quiz",
      "assessment",
      "evaluate",
    ]) {
      expect(
        (await request(base + path, { method: "POST", headers })).status,
      ).toBe(403);
    }
    const statuses = await Promise.all(
      Array.from({ length: 60 }, async () => {
        const uid = crypto.randomUUID();
        const form = new FormData();
        form.set("file", new Blob(["Lab " + uid]), "lab.txt");
        return (
          await request(base + "documents", {
            method: "POST",
            headers: { Authorization: "Bearer " + uid },
            body: form,
          })
        ).status;
      }),
    );
    expect(unexpected).toEqual([]);
    expect(statuses.filter((s) => s === 201)).toHaveLength(60);
    expect(texts.size).toBe(60);
    expect(new Set(docs.values()).size).toBe(60);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    server.close();
  }
}, 20000);
