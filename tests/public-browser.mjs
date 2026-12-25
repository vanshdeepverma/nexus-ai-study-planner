// Clean, signed-out production smoke test. Does not submit any form or select an account.
import { chromium, expect } from "@playwright/test";
const origin = "https://nexus-ai-study-planner.vercel.app";
const browser = await chromium.launch();
try {
  for (const width of [1440, 390]) {
    const p = await browser.newPage({ viewport: { width, height: 844 } });
    for (const target of ["syllabus", "quiz?custom=1", "lab", "circles"]) {
      await p.goto(origin + "/app/" + target);
      await expect(p).toHaveURL(origin + "/login", { timeout: 15000 });
      await expect(
        p.getByRole("button", { name: "Log In", exact: true }),
      ).toBeVisible();
    }
    for (const [path, label] of [
      ["/forgot", "Send reset code"],
      ["/signup", "Create an account"],
    ]) {
      await p.goto(origin + path);
      await expect(
        p.getByRole("button", { name: label, exact: true }),
      ).toBeEnabled({ timeout: 12000 });
      await expect(p.locator("body")).not.toContainText(
        /limited to project team members|@(?:gmail|googlemail)\.com/i,
      );
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBeTruthy();
    }
    await expect(
      p.getByRole("button", { name: "Continue with Google" }),
    ).toBeVisible({ timeout: 12000 });
    console.log(
      "PASS protected pages, login, recovery and registration",
      width,
    );
    if (width === 1440) {
      await p.getByRole("button", { name: "Continue with Google" }).click();
      await p.waitForURL("https://accounts.google.com/**", { timeout: 15000 });
      console.log("PASS Google handoff");
    }
    await p.close();
  }
} finally {
  await browser.close();
}
