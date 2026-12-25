// Separate Vite process for Playwright. Requests to this reserved domain are intercepted per test.
import { createServer } from "vite";
process.env.VITE_AI_MODE = "gemini"; // Legacy cloud workflows use intercepted test requests only.
process.env.VITE_SUPABASE_URL = "https://nexus.test";
process.env.VITE_SUPABASE_ANON_KEY = "public-test-only";
process.env.VITE_API_URL = "https://nexus.test/api";
const server = await createServer({
  root: "apps/web",
  server: { port: 5196, strictPort: true },
});
await server.listen();
