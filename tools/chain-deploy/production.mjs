import assert from "node:assert/strict";
import { build } from "./build.mjs";
import { ORIGIN } from "./production-target.mjs";
import { smoke } from "./smoke.mjs";

assert.equal(process.argv.length, 3, "Usage: node production.mjs <scratch helper directory>");
const { SUPPORT_DB_ID, SUPPORT_KV_ID, SUPPORT_PUBLISHER_EMAIL } = process.env;
assert.match(SUPPORT_PUBLISHER_EMAIL ?? "", /^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Set the verified workspace publisher email");
assert.match(SUPPORT_DB_ID ?? "", /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/);
assert.match(SUPPORT_KV_ID ?? "", /^[a-f0-9]{32}$/);
assert.notEqual(SUPPORT_DB_ID, "baa8eb2b-caf3-490d-9779-6a2d45042cad");
assert.notEqual(SUPPORT_DB_ID, "c8a3c88e-f158-429b-bd63-2c5b92d44cab");
assert.notEqual(SUPPORT_KV_ID, "85db7b7fb94649438a37ca1fe90a4945");
const text = (value) => ({ type: "text", value });
const releaseDrafts = process.env.SUPPORT_RELEASE_DRAFTS === "true";
// Publish the domain separately, after checking the bound resources and URL flags.
const config = {
  name: "chain-support",
  compatibilityDate: "2026-08-01",
  compatibilityFlags: ["nodejs_compat"],
  workersDev: false,
  previewUrls: false,
  assets: { runWorkerFirst: true, htmlHandling: "none", notFoundHandling: "none" },
  env: {
    DB: { type: "d1", name: "chain-support", id: SUPPORT_DB_ID },
    CACHE: { type: "kv", id: SUPPORT_KV_ID },
    UPLOADS: { type: "r2", name: "polyphonic-chain-support" },
    UPLOAD_USER_LIMIT: { type: "rate-limit", namespace: "1201", simple: { limit: 10, period: 60 } },
    UPLOAD_IP_LIMIT: { type: "rate-limit", namespace: "1202", simple: { limit: 30, period: 60 } },
    ASSETS: { type: "assets" },
    SUPPORT_STAGE: text("production"),
    SUPPORT_RELEASE_DRAFTS: text(String(releaseDrafts)),
    ...(releaseDrafts ? { CHAIN_RELEASE_WEBHOOK_SECRET: { type: "secret" } } : {}),
    SUPPORT_PUBLISHER_EMAIL: text(SUPPORT_PUBLISHER_EMAIL.toLowerCase()),
    SUPPORT_MAIL_ENABLED: text("false"),
    SUPPORT_INBOX_ENABLED: text("true"),
    BETTER_AUTH_URL: text(ORIGIN),
    BETTER_AUTH_SECRET: { type: "secret" },
    GOOGLE_CLIENT_ID: { type: "secret" },
    GOOGLE_CLIENT_SECRET: { type: "secret" },
    LEGAL_PRIVACY_URL: text("https://chainpasswords.com/privacy"),
    LEGAL_TERMS_URL: text("https://chainpasswords.com/privacy#community"),
    OG_IMAGE_URL: text(`${ORIGIN}/og/support.png`),
  },
};
const output = await build(config, "chain-production", "production-target.mjs");
await smoke({ ...output, origin: ORIGIN, production: true });
console.log(`Verified production build: ${output.root}/.cloudflare/output/v1`);
