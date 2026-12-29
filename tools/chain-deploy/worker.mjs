import web from "./server.js";
import { ORIGIN } from "./target.mjs";
import { shareImage } from "./share.mjs";
import { releaseHook } from "./release-hook.mjs";

// Check the host before serving assets. Preview also requires Access at the edge.
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const response = await serve(request, url, env, ctx);
    const preview = ORIGIN !== "https://support.chainpasswords.com";
    const privatePath = /^\/(?:api|dashboard|widget|login|join|reset-password|contact|settings|new|welcome|_serverFn)(?:\/|$)/i.test(url.pathname);
    const search = url.searchParams.has("q") || url.searchParams.has("query");
    const noindex = preview || privatePath || search || response.status >= 400;
    const privateHtml = preview && response.headers.get("content-type")?.includes("text/html");
    if (!noindex) return response;
    const result = new Response(response.body, response);
    result.headers.set("X-Robots-Tag", "noindex, nofollow");
    if (privatePath || search || privateHtml) result.headers.set("Cache-Control", "private, no-store");
    return result;
  },
};

async function serve(request, url, env, ctx) {
  const live = ORIGIN === "https://support.chainpasswords.com";
  const internal = /^\/(?:demo|start|new|welcome|api\/(?:v1|mcp|stripe|email-test))(?:\/|$)/i;
  if (url.origin !== ORIGIN || (live && (internal.test(url.pathname) ||
      env.SUPPORT_STAGE !== "production" || env.BETTER_AUTH_URL !== ORIGIN ||
      !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.BETTER_AUTH_SECRET ||
      env.CF_ACCESS_AUD || env.CF_ACCESS_TEAM_DOMAIN))) {
    return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  }
  if (url.pathname === "/api/hooks/chain-release") {
    if (!live || env.SUPPORT_RELEASE_DRAFTS !== "true" || url.search) return new Response(null, { status: 404 });
    return releaseHook(request, env.DB, env.CHAIN_RELEASE_WEBHOOK_SECRET);
  }
  if (request.method === "GET" || request.method === "HEAD") {
    if (/^\/help(?:\/[a-z0-9-]+|\/collections\/[a-z0-9-]+)?\/$/.test(url.pathname)) {
      url.pathname = url.pathname.slice(0, -1);
      return Response.redirect(url, 308);
    }
    if (url.pathname.startsWith("/og/")) return shareImage(request, env.DB, url.pathname);
    if (/^\/landing\/?$/i.test(url.pathname)) return Response.redirect(`${ORIGIN}/`, 302);
    if (url.pathname === "/favicon.ico") return Response.redirect(`${ORIGIN}/favicon.png`, 302);
    const asset = await env.ASSETS.fetch(request);
    if (asset.status !== 404) return asset;
  }
  return web.fetch(request, env, ctx);
}
