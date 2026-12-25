import { it, expect } from "vitest";
import { app } from "./app.ts";
it("starts the API", async () => {
  const s = app.listen(0, "127.0.0.1");
  try {
    await new Promise((r) => s.once("listening", r));
    const url =
      "http://127.0.0.1:" + (s.address() as { port: number }).port + "/api/";
    for (const endpoint of [
      "tutor",
      "assessment",
      "evaluate",
      "analyze",
      "coach",
      "documents",
      "materials",
      "paper",
      "mark",
      "quiz",
      "syllabus",
    ])
      expect((await fetch(url + endpoint, { method: "POST" })).status).toBe(
        401,
      );
    expect(await (await fetch(url + "health")).json()).toEqual({ ok: true });
  } finally {
    s.close();
  }
});
