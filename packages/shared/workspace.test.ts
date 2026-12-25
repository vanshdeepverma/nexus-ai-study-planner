import { schedule as planned } from "./learning";
import { it, expect } from "vitest";
import { read, session, domainFor, academics } from "./workspace";
it("isolates typed records and ignores invalid older data", () => {
  expect(
    read(
      [
        {
          kind: "session",
          label: "s",
          id: "s",
          payload: { minutes: -1 },
          created_at: "",
        },
      ],
      "session",
      session,
    ),
  ).toEqual([]);
  expect(academics([]).goals).toBe("");
  expect(domainFor("MBA", [], [])).toBe("Management");
  expect(domainFor("CSE AI", [], [])).toBe("Computing");
});
import { analytics } from "./analytics";
it("measures study sessions without counting a planned duration as time spent", () => {
  const input = { attempts: [], tasks: [], docs: [], turns: [], records: [] };
  expect(analytics(input).accuracy).toBeNull();
  const a = analytics(
    {
      ...input,
      records: ["2026-05-02", "2026-05-03", "2026-05-05"].map((date) => ({
        kind: "session" as const,
        label: date,
        id: date,
        created_at: date,
        payload: { date, topic: "Trees", minutes: 20 },
      })),
    },
    "2026-05-05",
  );
  expect(a.totals["Study minutes"]).toBe(60);
  expect([a.current, a.longest]).toEqual([1, 2]);
});
it("reschedules on available weekdays without overwriting past sessions", () => {
  const done = [{ date: "2026-12-21", minutes: 15, topic: "A" }];
  const rows = planned(
    {
      subject: "Physics",
      exam: "2026-12-28",
      minutes: 40,
      weekdays: [1, 3],
      done,
      topics: ["A", "B"],
    },
    [],
    "2026-12-21",
  );
  expect(rows.map((r) => [r.date, r.minutes])).toEqual([
    ["2026-12-21", 25],
    ["2026-12-23", 40],
  ]);
  expect(done).toHaveLength(1);
});
