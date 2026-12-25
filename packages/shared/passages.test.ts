import { expect, it } from "vitest";
import { passages } from "./passages";

it("ranks relevant passages, preserves citations and distinguishes search from general questions", () => {
  const rows = Array.from({ length: 200 }, (_, i) => ({
    page: i + 1,
    body: "Pendulum timing ".repeat(76),
  }));
  rows[198].body = "Pendulum period for 17 full cycles in 34 seconds.";
  expect(passages(rows, "Pendulum cycles")[0]).toBe(rows[198]);
  expect(passages(rows, "polarization")).toEqual([]);
  expect(passages(rows, "summarize", true)).toEqual(rows.slice(0, 6));
  expect(passages([], "a")).toEqual([]);
});
it("supports non-Latin searches and normalized accents", () => {
  const rows = ["测量周期时间", "café", "प्रकाश की गति"].map((body, page) => ({
    page,
    body,
  }));
  for (const [i, word] of ["周期", "CAFE\u0301", "प्रकाश"].entries())
    expect(passages(rows, word)).toEqual([rows[i]]);
});
