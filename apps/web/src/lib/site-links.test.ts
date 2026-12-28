import { describe, expect, it } from "vitest";
import { staticSitemapPaths } from "./site-links";

describe("legal routes in the public sitemap", () => {
  const base = ["/", "/roadmap", "/changelog"];
  const external = "https://example.org/privacy";
  it.each([
    ["/privacy", "/terms", [...base, "/privacy", "/terms"]],
    [external, "/terms", [...base, "/terms"]],
    ["/privacy", external, [...base, "/privacy"]],
    [external, `${external}#community`, base],
  ] as const)("excludes redirects for %s and %s", (privacy, terms, expected) => {
    expect(staticSitemapPaths({ privacy, terms })).toEqual(expected);
  });
});
