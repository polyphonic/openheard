import web from "./server.js";
import { ORIGIN } from "./target.mjs";

// Defense in depth: this is not an Access policy. Access must cover the entire
// custom hostname at the edge. Run before assets so they cannot bypass the check.
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.origin !== ORIGIN) {
      return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
    }
    if (request.method === "GET" || request.method === "HEAD") {
      const asset = await env.ASSETS.fetch(request);
      if (asset.status !== 404) return asset;
    }
    return web.fetch(request, env, ctx);
  },
};
