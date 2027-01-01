import { describe, expect, it, vi } from "vitest";
import server from "./server";

const render = vi.hoisted(() => vi.fn(async () => new Response("rendered")));
vi.mock("@tanstack/react-start/server", () => ({ createStartHandler: () => render, defaultStreamHandler: vi.fn() }));

function request(path: string, method = "GET") {
  return server.fetch(new Request(`https://support.chainpasswords.com${path}`, { method }), {}, {} as ExecutionContext);
}

describe("help route templates in crawler requests", () => {
  it.each(["/help/$slug", "/help/%24slug", "/help/collections/$slug", "/help/collections/%24slug/?q=help"])(
    "returns a direct 404 without rendering %s",
    async (path) => {
      render.mockClear();
      const response = await request(path);
      expect(response.status).toBe(404);
      expect(response.headers.has("location")).toBe(false);
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
      expect(render).not.toHaveBeenCalled();
    },
  );

  it("returns no body for HEAD", async () => {
    const response = await request("/help/$slug", "HEAD");
    expect(response.status).toBe(404);
    expect(response.body).toBeNull();
  });

  it.each(["/help/install-chain", "/help/collections/getting-started", "/help/slug", "/help?example=$slug"])(
    "preserves rendering for %s",
    async (path) => {
      expect(await (await request(path)).text()).toBe("rendered");
    },
  );
});
