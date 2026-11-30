import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const folder = new URL("../supabase/templates/", import.meta.url);
const files = readdirSync(folder);

describe.each(files)("%s", (file) => {
  const html = readFileSync(new URL(file, folder), "utf8");

  it("links only to the site, through the confirm route", () => {
    const links = [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);

    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(link).toMatch(/^\{\{ \.SiteURL \}\}/);

    if (file === "reauthentication.html") {
      expect(html).toContain("{{ .Token }}");
    } else {
      expect(html).toMatch(
        /auth\/confirm\?token_hash=\{\{ \.TokenHash \}\}&amp;type=(email|recovery|invite|email_change)/,
      );
    }
  });

  it("loads nothing from other servers and has balanced tables", () => {
    expect(html).not.toMatch(/<img|<script|<link|url\(/);
    expect(html.match(/<table/g)?.length).toBe(html.match(/<\/table>/g)?.length);
  });
});
