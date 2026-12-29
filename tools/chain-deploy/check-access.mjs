import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { ORIGIN } from "./target.mjs";

const paths = ["/", "/help", "/help/install-chain", "/help/collections/getting-started", "/sitemap.xml", "/login", "/widget", "/favicon.svg", "/api/auth/get-session"];
const redirectStatuses = new Set([302, 303, 307, 308]);

export async function checkAccess(teamHost, fetcher = fetch) {
  assert.match(teamHost, /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.cloudflareaccess\.com$/,
    "Pass the reviewed Access team hostname (not a URL)");
  for (const path of paths) {
    const response = await fetcher(`${ORIGIN}${path}`, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
    try {
      assert.ok(redirectStatuses.has(response.status), `${path}: expected Access login redirect, got ${response.status}`);
      const location = new URL(response.headers.get("location"), ORIGIN);
      assert.equal(location.origin, `https://${teamHost}`, `${path}: unexpected redirect origin`);
      assert.equal(location.pathname, `/cdn-cgi/access/login/${new URL(ORIGIN).hostname}`, `${path}: unexpected login path`);
    } finally {
      await response.body?.cancel();
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert.equal(process.argv.length, 3, "Usage: node check-access.mjs <team.cloudflareaccess.com>");
  await checkAccess(process.argv[2]);
  console.log("Anonymous requests to the preview hostname encountered the expected Cloudflare Access login challenge.");
}
