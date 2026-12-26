import assert from "node:assert/strict";
import { build } from "./build.mjs";
import { HOST, ORIGIN } from "./target.mjs";

const config = {
  name: "chain-support-preview",
  compatibilityDate: "2026-08-01",
  compatibilityFlags: ["nodejs_compat"],
  workersDev: false,
  previewUrls: false,
  domains: [HOST],
  assets: { runWorkerFirst: true, htmlHandling: "none", notFoundHandling: "none" },
  env: {
    DB: { type: "d1", name: "chain-support-preview", id: "baa8eb2b-caf3-490d-9779-6a2d45042cad" },
    CACHE: { type: "kv", id: "85db7b7fb94649438a37ca1fe90a4945" },
    UPLOADS: { type: "r2", name: "polyphonic-chain-support-preview" },
    UPLOAD_USER_LIMIT: { type: "rate-limit", namespace: "1101", simple: { limit: 10, period: 60 } },
    UPLOAD_IP_LIMIT: { type: "rate-limit", namespace: "1102", simple: { limit: 30, period: 60 } },
    ASSETS: { type: "assets" },
    SUPPORT_STAGE: { type: "text", value: "preview" },
    SUPPORT_MAIL_ENABLED: { type: "text", value: "false" },
    CF_ACCESS_TEAM_DOMAIN: { type: "text", value: "polyphonic.cloudflareaccess.com" },
    CF_ACCESS_AUD: { type: "secret" }, // exact support preview application only
    BETTER_AUTH_URL: { type: "text", value: ORIGIN },
    BETTER_AUTH_SECRET: { type: "secret" }, // requirement only; never a value in build output
  },
};

assert.equal(process.argv.length, 3, "Usage: node preview.mjs <scratch helper directory>");
const { Miniflare, built, root, repo, revision } = await build(config, "chain-preview", "target.mjs");
const { smoke } = await import("./smoke.mjs");
await smoke({ Miniflare, built, origin: ORIGIN, repo, revision });
console.log(`Verified preview build: ${root}/.cloudflare/output/v1`);
