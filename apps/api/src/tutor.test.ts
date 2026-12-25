import { it, expect, vi } from "vitest";
import { ApiError } from "@google/genai";
import { tutor } from "./tutor";
import { EventEmitter } from "node:events";
function scenario() {
  const uid = crypto.randomUUID(),
    thread = crypto.randomUUID(),
    id = crypto.randomUUID();
  const input = { body: { thread, replace: id, question: "Why?" } };
  const query = {
    select() {
      return this;
    },
    order() {
      return this;
    },
    eq: vi.fn().mockReturnThis(),
    limit: () => ({
      data: [
        { id, question: "Why?", answer: "Old" },
        { id: crypto.randomUUID(), question: "What?", answer: "First" },
      ],
    }),
    update: vi.fn().mockReturnThis(),
    insert: vi.fn().mockReturnThis(),
    single: () => ({ data: { id } }),
  };
  const generate = vi.fn(async function* () {
    yield { text: "New" };
  });
  const res = Object.assign(new EventEmitter(), {
    locals: {
      db: {
        from: () => query,
        rpc: vi.fn().mockResolvedValue({ data: 0, error: null }),
      },
      uid,
      model: "test",
      ai: { models: { generateContentStream: generate } },
    },
    type() {
      return this;
    },
    set() {
      return this;
    },
    write: vi.fn(),
    end: vi.fn(),
  });
  return {
    send: () => tutor(input as never, res as never, vi.fn()),
    input,
    query,
    generate,
    res,
    uid,
    id,
    thread,
  };
}
it("regenerates only the latest matching answer, retaining earlier context", async () => {
  const s = scenario();
  await s.send();
  expect(s.generate).toHaveBeenCalledWith(
    expect.objectContaining({
      contents: [
        expect.objectContaining({ role: "user" }),
        expect.objectContaining({ role: "model", parts: [{ text: "First" }] }),
        expect.objectContaining({ role: "user" }),
      ],
    }),
  );
  expect(s.query.insert).not.toHaveBeenCalled();
  expect(s.query.update).toHaveBeenCalledWith(
    expect.objectContaining({ answer: "New" }),
  );
  expect(s.query.eq.mock.calls.slice(-3)).toEqual([
    ["owner_id", s.uid],
    ["thread", s.thread],
    ["id", s.id],
  ]);
});
it("declines over-capacity requests before contacting Gemini", async () => {
  const s = scenario();
  s.res.locals.db.rpc.mockResolvedValue({ data: 23, error: null });
  await expect(s.send()).rejects.toMatchObject({ status: 429, retryAfter: 23 });
  expect(s.generate).not.toHaveBeenCalled();
  expect(s.query.update).not.toHaveBeenCalled();
});
it("fails closed if reservations are unavailable", async () => {
  const s = scenario();
  s.res.locals.db.rpc.mockResolvedValue({
    data: null,
    error: { code: "unavailable" },
  });
  await expect(s.send()).rejects.toMatchObject({ status: 503 });
  expect(s.generate).not.toHaveBeenCalled();
});
it("charges both attempts for an early busy response and persists only once", async () => {
  const s = scenario();
  s.generate.mockImplementationOnce(() => {
    throw new ApiError({ status: 503, message: "busy" });
  });
  await s.send();
  expect(s.generate).toHaveBeenCalledTimes(2);
  expect(s.res.locals.db.rpc).toHaveBeenCalledTimes(2);
  expect(s.query.update).toHaveBeenCalledTimes(1);
});
it("never retries or persists an interrupted partial stream", async () => {
  const s = scenario();
  s.generate.mockImplementationOnce(async function* () {
    yield { text: "partial" };
    throw new ApiError({ status: 503, message: "busy" });
  });
  await expect(s.send()).rejects.toMatchObject({ status: 503 });
  expect(s.generate).toHaveBeenCalledTimes(1);
  expect(s.query.update).not.toHaveBeenCalled();
});
it("rejects stale turn ids before contacting the model", async () => {
  const s = scenario();
  s.input.body.replace = crypto.randomUUID();
  await expect(s.send()).rejects.toMatchObject({ status: 409 });
  expect(s.generate).not.toHaveBeenCalled();
});
it("does not replace a saved answer if streaming is stopped", async () => {
  const s = scenario();
  s.res.write.mockImplementation(() => s.res.emit("close"));
  await s.send();
  expect(s.query.update).not.toHaveBeenCalled();
  expect(s.res.end).not.toHaveBeenCalled();
});
