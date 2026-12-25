import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

for (const template of ["confirmation", "recovery"]) {
  it(template + " has one private code, no links or addresses", () => {
    const html = readFileSync(
      "supabase/templates/" + template + ".html",
      "utf8",
    );
    expect(html).toContain("NEXUS AI");
    expect(html.match(/{{.*?}}/g)).toEqual(["{{ .Token }}"]);
    expect(html).not.toMatch(/@|https?:|<(a|img|script)\b/i);
  });
}
