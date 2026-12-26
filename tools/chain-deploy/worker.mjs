import web from "./server.js";
import { ORIGIN } from "./target.mjs";
import { shareImage } from "./share.mjs";

// Check the host before serving assets. Preview also requires Access at the edge.
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const live = ORIGIN === "https://support.chainpasswords.com";
    const internal = /^\/(?:demo|start|new|welcome|api\/(?:v1|mcp|stripe|email-test))(?:\/|$)/i;
    if (url.origin !== ORIGIN || (live && (internal.test(url.pathname) ||
        env.SUPPORT_STAGE !== "production" || env.BETTER_AUTH_URL !== ORIGIN ||
        !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.BETTER_AUTH_SECRET ||
        env.CF_ACCESS_AUD || env.CF_ACCESS_TEAM_DOMAIN))) {
      return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
    }
    if (request.method === "GET" || request.method === "HEAD") {
      if (url.pathname.startsWith("/og/")) return shareImage(request, env.DB, url.pathname);
      if (/^\/landing\/?$/i.test(url.pathname)) return Response.redirect(`${ORIGIN}/`, 302);
      if (url.pathname === "/favicon.ico") return Response.redirect(`${ORIGIN}/favicon.png`, 302);
      const asset = await env.ASSETS.fetch(request);
      if (asset.status !== 404) return asset;
    }
    return web.fetch(request, env, ctx);
  },
};
