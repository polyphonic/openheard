import { describe, expect, it } from "vitest";

import { readHomeSearch, readHelpQuery } from "./portal-search";

describe("public portal URL search", () => {
  it("keeps old feedback filters on shared home links", () => {
    expect(readHomeSearch({ board: "ideas", status: "planned", q: "passkeys", sort: "top" }).feedback).toEqual({
      board: "ideas", status: "planned", q: "passkeys", sort: "top",
    });
    expect(readHomeSearch({ q: "login" }).feedback).toMatchObject({ q: "login" });
  });

  it("keeps help search separate from old board search", () => {
    expect(readHomeSearch({ query: "  contact  " })).toEqual({ query: "contact", feedback: undefined });
    expect(readHomeSearch({ sort: "bogus", q: false }).feedback).toBeUndefined();
  });

  it("trims article queries and honors the native search limit", () => {
    expect(readHelpQuery("   ")).toBeUndefined();
    expect(readHelpQuery(4.1)).toBe("4.1");
    expect(readHelpQuery(` ${"x".repeat(130)} `)).toBe("x".repeat(120));
  });
});
