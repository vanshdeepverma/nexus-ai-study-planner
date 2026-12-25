// Read-only smoke checks, no cookies, no login and no student data.
import assert from "node:assert/strict";
const origin =
  process.env.NEXUS_CHECK_ORIGIN || "https://nexus-ai-study-planner.vercel.app";
assert.match(
  origin,
  /^https:\/\/nexus-ai-study-planner(?:-[a-z0-9]+-vanshdeepverma)?\.vercel\.app$/,
);
const mode = process.env.NEXUS_CHECK_AI_MODE || "device";
assert(["device", "cloudflare"].includes(mode));
const updated = new Set([
  "Approve syllabus",
  "Create assessment",
  "Previous submissions",
  "Search conversations",
  "Delete document",
  "Log study time",
  mode === "cloudflare" ? "Online tutor" : "On-device AI",
  "Search my notes",
]);
const routes = [
  "/",
  "/login",
  "/signup",
  "/forgot",
  "/reset",
  "/privacy.html",
  "/terms.html",
  "/app",
  "/app/profile",
  "/app/settings",
  "/app/learn",
  "/app/library",
  "/app/quiz",
  "/app/planner",
  "/app/tutor",
  "/app/lab",
  "/app/circles",
  "/app/syllabus",
];
const assets = new Set();
let wasm;
function scan(body) {
  wasm ||= body.match(/\/assets\/wllama-[\w-]+\.wasm/)?.[0];
  if (/[\w.+-]+@gmail\.com/i.test(body))
    throw Error("Gmail address in public output");
  if (/AIza[\w-]{35}|sb_secret_[\w-]{15,}/.test(body))
    throw Error("Server credential in public output");
  for (const [, file] of body.matchAll(
    /["'](?:\/assets\/|\.\/)?([A-Za-z0-9_-]+-[\w-]{8,}\.js)["']/g,
  ))
    assets.add(file);
}
for (const route of routes) {
  const r = await fetch(origin + route, { redirect: "error" });
  assert.equal(r.status, 200, route);
  assert.equal(r.headers.get("x-frame-options"), "DENY");
  scan(await r.text());
}
console.log("PASS public routes and frame policy", routes.length);
let setup = false,
  ask = false,
  upload = false,
  guard = false,
  codes = false;
for (const file of assets) {
  const response = await fetch(origin + "/assets/" + file);
  assert.equal(response.status, 200, file);
  const body = await response.text();
  scan(body);
  for (const feature of updated)
    if (body.includes(feature)) updated.delete(feature);
  guard ||=
    body.includes("nexus:session:") && body.includes("Verifying your account");
  codes ||= body.includes("Verify reset code");
  setup ||= body.includes("Set up your profile");
  ask ||= body.includes("Ask about any topic");
  upload ||= body.includes("Upload and attach");
  assert(
    ![
      "Learning goals",
      "Daily task goal",
      "Subjects, separated by commas",
    ].some((label) => body.includes(label)),
    "Legacy setup field present",
  );
}
assert.deepEqual(
  [...updated],
  [],
  "Missing workspace screens in deployed bundle",
);
assert(setup && ask && upload, "Check deployed onboarding, tutor and uploads");
assert(guard && codes, "Check deployed authentication bundle");
console.log("PASS scoped login, codes and public bundle scan", assets.size);
assert(wasm, "Browser model runtime missing from bundle");
for (const path of [
  wasm,
  "/ocr/worker.min.js",
  "/ocr/tesseract-core-lstm.wasm.js",
  "/ocr/eng.traineddata.gz",
]) {
  const r = await fetch(origin + path, { method: "HEAD", redirect: "error" });
  assert.equal(r.status, 200, path);
  assert(!r.headers.get("content-type")?.includes("text/html"), path);
}
console.log("PASS runtime and image recognition assets");
const health = await fetch(origin + "/api/health");
assert.equal(health.status, 200);
assert((await health.json()).ok);
assert.equal(
  health.headers.get("X-Nexus-AI"),
  mode,
  "Production API mode differs from the release being tested",
);
const actions = [
  "tutor",
  "quiz",
  "documents",
  "paper",
  "mark",
  "syllabus",
  "materials",
  "analyze",
  "assessment",
  "evaluate",
  "coach",
];
for (const action of actions) {
  const r = await fetch(origin + "/api/" + action, {
    method: "POST",
    redirect: "error",
  });
  assert.equal(r.status, 401, action);
}
console.log("PASS health and signed-out API checks", actions.length);
