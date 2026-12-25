import { expect, it } from "vitest";
import { termVector, chunks, extract } from "./notes";
it("indexes text deterministically without cloud embeddings", () => {
  const vector = termVector("Angular velocity Angular");
  expect(vector).toHaveLength(768);
  expect(Math.hypot(...vector)).toBeCloseTo(1);
  expect(termVector("angular ANGULAR velocity")).toEqual(vector);
  expect(termVector("加速度")).not.toEqual(vector);
  expect(Math.hypot(...termVector("!"))).toBe(1);
});
it("keeps page numbers and overlap", () => {
  const parts = chunks("x".repeat(1500), 7);
  expect(parts.map((p) => [p.page, p.body.length])).toEqual([
    [7, 1400],
    [7, 250],
  ]);
});
it("rejects disguised files", async () => {
  await expect(extract(Buffer.from("bad"))).rejects.toThrow("valid PDF");
});
it("reads text from PDF bytes", async () => {
  const pdf = [
    "%PDF-1.4",
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj",
    "4 0 obj << /Length 40 >> stream",
    "BT /F1 12 Tf 10 30 Td (Calculus) Tj ET",
    "endstream endobj",
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
    "trailer << /Root 1 0 R /Size 6 >>",
    "%%EOF",
  ].join("\n");
  expect(await extract(Buffer.from(pdf))).toEqual([
    { page: 1, body: "Calculus" },
  ]);
});

import { readFileSync } from "node:fs";
it("preserves lab measurements and page references across a two-page PDF", async () => {
  const parts = await extract(
    readFileSync(
      new URL("../../../tests/data/Pendulum-lab.pdf", import.meta.url),
    ),
  );
  expect(parts.map((x) => x.page)).toEqual([1, 2]);
  expect(parts[1].body).toContain("17 full cycles in 34 seconds");
});

import { extractText } from "./textDocuments";
it.each([
  [
    "Biology.docx",
    "Ecology field notes\nAt Lake Orchid we counted 43 flamingos and 12 pelicans.",
  ],
  ["slides.pptx", "Topic 1\n\nTopic 2\n\nTopic 10"],
  ["worksheet.xlsx", "Count\t23"],
  ["intro.odt", "Chapter 1 & 2"],
])("reads text from %s", async (name, expected) => {
  const bytes = readFileSync(
    new URL("../../../tests/data/" + name, import.meta.url),
  );
  expect(await extractText(bytes, name.split(".")[1])).toEqual([
    { page: 1, body: expected },
  ]);
});
it("keeps unicode and newlines in indexed text", async () => {
  const text = "Pendulum,seconds\n測定,2";
  for (const format of ["csv", "txt", "md"])
    expect(await extractText(Buffer.from(text), format)).toEqual([
      { page: 1, body: text },
    ]);
  const multi = "a".repeat(1399) + "🎨" + "b".repeat(300);
  const rows = await extractText(Buffer.from(multi), "txt");
  expect(rows.map((r) => r.page)).toEqual([1, 2]);
  expect(rows.map((r) => r.body).join("")).toBe(multi);
});
it("rejects binary content, invalid archives, empty input and oversized text before indexing", async () => {
  await expect(extractText(Buffer.from([0, 1, 2]), "txt")).rejects.toThrow(
    "UTF-8",
  );
  await expect(extractText(Buffer.from("invalid"), "docx")).rejects.toThrow(
    "Unable to read",
  );
  await expect(extractText(Buffer.from("  "), "md")).rejects.toThrow(
    "No readable",
  );
  await expect(
    extractText(Buffer.from("a".repeat(280001)), "txt"),
  ).rejects.toThrow("Too much text");
  await expect(extractText(Buffer.from("hi"), "exe")).rejects.toThrow(
    "Unsupported",
  );
});

import { indexDocument } from "./notes";
import { vi } from "vitest";
it("reuses an indexed file only for the owner before requesting embeddings", async () => {
  vi.stubEnv("EMBEDDING_MODEL", "fixture");
  const filters = new Map<string, string>(),
    claim = { content_hash: "" };
  const query = {
    data: { status: "ready", id: "already-indexed" },
    insert(value: typeof claim) {
      Object.assign(claim, value);
      return { ...this, error: { code: "23505" } };
    },
    select() {
      return this;
    },
    eq(k: string, v: string) {
      filters.set(k, v);
      return this;
    },
    single() {
      return this;
    },
  };
  const db = { from: () => query, storage: { from: () => ({}) } };
  const json = vi.fn();
  try {
    await indexDocument(
      {
        file: { buffer: Buffer.from("same"), originalname: "example.txt" },
      } as never,
      { locals: { db, uid: "learner" }, json } as never,
      vi.fn(),
    );
    expect(json).toHaveBeenCalledWith({
      id: "already-indexed",
      duplicate: true,
    });
    expect(filters.get("owner_id")).toBe("learner");
    expect(filters.get("content_hash")).toMatch(/^[a-f0-9]{64}$/);
    expect(filters.get("content_hash")).toBe(claim.content_hash);
  } finally {
    vi.unstubAllEnvs();
  }
});
