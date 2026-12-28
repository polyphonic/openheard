import { describe, expect, it } from "vitest";
import { chainOrigin, publicCanonical } from "./chain-brand";

describe("Chain Support canonicals", () => {
  it.each(["/", "/help", "/help/collections/getting-started", "/help/install-chain", "/privacy", "/terms", "/p/12"])("keeps %s on its public path", (path) => {
    expect(publicCanonical(path)).toBe(chainOrigin + path);
  });
  it("normalizes the help index", () => {
    expect(publicCanonical("/help/")).toBe(`${chainOrigin}/help`);
  });
  it.each(["/dashboard", "/login", "/widget", "/api/unsubscribe", "//elsewhere.example"])("omits %s instead of pointing to home", (path) => {
    expect(publicCanonical(path)).toBeUndefined();
  });
});
