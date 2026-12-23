import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { HOST, ORIGIN } from "./target.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const repo = resolve(here, "../..");
const web = join(repo, "apps/web");
const revision = execFileSync("git", ["rev-parse", "--verify", "HEAD"], { cwd: repo, encoding: "utf8" }).trim();
assert.match(revision, /^[0-9a-f]{40}$/);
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
const kit = resolve(process.argv[2]);
const requireKit = createRequire(join(kit, "package.json"));
const sdkDir = join(kit, "node_modules/@cloudflare/build-output-utils");
const sdkPackage = JSON.parse(await readFile(join(sdkDir, "package.json"), "utf8"));
const { readBuildOutput, writeAssets, writeRootConfig, writeWorkerConfig } =
  await import(pathToFileURL(join(sdkDir, sdkPackage.exports["."].import)).href);
const { Miniflare } = requireKit("miniflare");
const root = await mkdtemp(join(tmpdir(), "chain-support-preview-"));
const home = join(root, "home");
await mkdir(home);
const cleanEnv = {
  CHAIN_SOURCE_REVISION: revision,
  HOME: home,
  PATH: "/usr/bin:/bin",
  TMPDIR: root,
  CI: "1",
  NO_UPDATE_NOTIFIER: "1",
  CLOUDFLARE_API_BASE_URL: "http://127.0.0.1:1/client/v4/",
};
const run = (entry, args, cwd) => execFileSync(process.execPath, [entry, ...args], {
  cwd, env: cleanEnv, stdio: "inherit", timeout: 120_000,
});

const dist = join(root, "dist");
run(join(web, "node_modules/vite/bin/vite.js"), ["build", "--mode", "chain-preview", "--outDir", dist, "--emptyOutDir", "--logLevel", "warn"], web);
const server = join(dist, "server");
assert.deepEqual(await readdir(server), ["server.js"], "Expected one self-contained Vite SSR module");
const bundle = join(root, ".cloudflare/output/v1/workers/default/bundle");
await mkdir(bundle, { recursive: true });
await copyFile(join(server, "server.js"), join(bundle, "server.js"));
for (const file of ["worker.mjs", "target.mjs"]) await copyFile(join(here, file), join(bundle, file));
await writeAssets({ root, sourceDirectory: join(dist, "client"), filter: (path) =>
  !path.split("/").some((component) => component.startsWith(".")) && !path.endsWith(".map"),
});
await writeRootConfig({ root, buildContext: { mode: "chain-preview", isPreview: false } });
await writeWorkerConfig({ root, config, manifest: {
  type: "complete", mainModule: "worker.mjs", modules: {
    "worker.mjs": { type: "esm" }, "target.mjs": { type: "esm" }, "server.js": { type: "esm" },
  },
} });

const output = await readBuildOutput(root);
assert.deepEqual(Object.keys(output.workers), ["default"]);
const built = output.workers.default;
const { manifest, ...readConfig } = built.config;
assert.deepEqual(readConfig, config);
assert.equal(manifest.mainModule, "worker.mjs");
// Never run the CLI without --dry-run here. No auth/home is inherited; even an
// unexpected Cloudflare API request is pointed at a closed loopback endpoint.
run(join(kit, "node_modules/.bin/cf"), ["deploy", "--dry-run", "--prebuilt", "--worker", config.name, "--mode", "chain-preview", "--provision=false"], root);

const { smoke } = await import("./smoke.mjs");
await smoke({ Miniflare, built, origin: ORIGIN, repo, revision });
console.log(`Verified preview build: ${root}/.cloudflare/output/v1`);
