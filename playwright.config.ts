import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  webServer: [
    {
      command: "npm run dev",
      url: "http://localhost:5173",
      reuseExistingServer: true,
    },
    {
      command: "node --import tsx tests/e2e/fixture-server.ts",
      url: "http://localhost:5196",
    },
  ],
  use: { baseURL: "http://localhost:5173" },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 940 } } },
    { name: "mobile", use: { viewport: { width: 390, height: 844 } } },
  ],
});
