import assert from "node:assert/strict";
import { test } from "node:test";
import { checkAccess } from "./check-access.mjs";
import { HOST, ORIGIN } from "./target.mjs";

const team = "fixture-team.cloudflareaccess.com";
const challenge = `https://${team}/cdn-cgi/access/login/${HOST}?fixture=1`;

test("Access probe checks the fixed host, including assets and API, without following redirects", async () => {
  const seen = [];
  await checkAccess(team, async (url, opts) => {
    assert.equal(new URL(url).origin, ORIGIN);
    assert.equal(opts.redirect, "manual");
    seen.push(new URL(url).pathname);
    return Response.redirect(challenge, 302);
  });
  assert.deepEqual(seen, ["/", "/help", "/help/install-chain", "/help/collections/getting-started", "/sitemap.xml", "/login", "/widget", "/favicon.svg", "/api/auth/get-session"]);
});

test("Access probe rejects a public asset, a normal site redirect and a wrong Access team", async () => {
  await assert.rejects(checkAccess(team, async (url) => url.endsWith(".svg") ? new Response("public") : Response.redirect(challenge, 302)), /favicon\.svg.*200/);
  await assert.rejects(checkAccess(team, async () => Response.redirect(`${ORIGIN}/login`, 302)), /redirect origin/);
  await assert.rejects(checkAccess(team, async () => Response.redirect(challenge.replace(team, "other.cloudflareaccess.com"), 302)), /redirect origin/);
  await assert.rejects(checkAccess(team, async () => Response.redirect(`https://${team}/wrong`, 302)), /login path/);
});
