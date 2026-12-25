import { test, expect } from "@playwright/test";
test("local script worker restricts execution and supports typed input", async ({
  page,
}) => {
  await page.goto("http://localhost:5196/login");
  async function run(source: string) {
    return page.evaluate(
      (source) =>
        new Promise<{ ok: boolean; output: string }>((resolve, reject) => {
          const worker = new Worker("/src/script.worker.ts", {
            type: "module",
          });
          const timer = setTimeout(() => {
            worker.terminate();
            reject(Error("Worker stalled"));
          }, 10000);
          worker.onerror = (e) => {
            clearTimeout(timer);
            worker.terminate();
            reject(Error(e.message));
          };
          worker.onmessage = (e) => {
            clearTimeout(timer);
            worker.terminate();
            resolve(e.data);
          };
          worker.postMessage({ language: "TypeScript", stdin: "12", source });
        }),
      source,
    );
  }
  expect(
    await run(
      "const n: number = +readline();console.log(n*n,typeof fetch,typeof document);",
    ),
  ).toEqual({ ok: true, output: "144 undefined undefined\n" });
  expect((await run("while(true){}")).ok).toBe(false);
  expect((await run("let broken = ;")).ok).toBe(false);
});
