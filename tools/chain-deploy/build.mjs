import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFile, copyFile, mkdir, mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const repo = resolve(here, "../..");
const web = join(repo, "apps/web");
const revision = execFileSync("git", ["rev-parse", "--verify", "HEAD"], { cwd: repo, encoding: "utf8" }).trim();
assert.match(revision, /^[0-9a-f]{40}$/);

export async function build(config, mode, target) {
  const kit = resolve(process.argv[2]);
  const requireKit = createRequire(join(kit, "package.json"));
  const sdkDir = join(kit, "node_modules/@cloudflare/build-output-utils");
  const sdkPackage = JSON.parse(await readFile(join(sdkDir, "package.json"), "utf8"));
  const { readBuildOutput, writeAssets, writeRootConfig, writeWorkerConfig } =
    await import(pathToFileURL(join(sdkDir, sdkPackage.exports["."].import)).href);
  const { Miniflare } = requireKit("miniflare");
  const root = await mkdtemp(join(tmpdir(), `${config.name}-`));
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
  run(join(web, "node_modules/vite/bin/vite.js"), ["build", "--mode", mode, "--outDir", dist, "--emptyOutDir", "--logLevel", "warn"], web);
  const server = join(dist, "server");
  assert.deepEqual(await readdir(server), ["server.js"], "Expected one self-contained Vite SSR module");
  const bundle = join(root, ".cloudflare/output/v1/workers/default/bundle");
  await mkdir(bundle, { recursive: true });
  await copyFile(join(server, "server.js"), join(bundle, "server.js"));
  await copyFile(join(here, "worker.mjs"), join(bundle, "worker.mjs"));
  await copyFile(join(here, "../chain-portal/releases.mjs"), join(bundle, "releases.mjs"));
  await copyFile(join(here, "../chain-portal/release-hook.mjs"), join(bundle, "release-hook.mjs"));
  await copyFile(join(here, target), join(bundle, "target.mjs"));
  // Package the renderer as a compiled Worker module. No runtime font or SVG downloads.
  const requireWeb = createRequire(join(web, "package.json"));
  const font = requireWeb.resolve("@fontsource-variable/geist/files/geist-latin-wght-normal.woff2");
  await writeFile(join(bundle, "geist.ttf"), await requireKit("wawoff2").decompress(await readFile(font)));
  await copyFile(join(here, "share.mjs"), join(bundle, "share.mjs"));
  await copyFile(join(kit, "node_modules/@resvg/resvg-wasm/index.mjs"), join(bundle, "resvg.mjs"));
  await copyFile(requireKit.resolve("@resvg/resvg-wasm/index_bg.wasm"), join(bundle, "resvg.wasm"));
  await copyFile(join(web, "public/chain/link-gold.svg"), join(bundle, "mark.svg"));
  // Also serve Chain icons to clients that probe the conventional root paths.
  const client = join(dist, "client");
  if (mode === "chain-production") {
    const { ORIGIN } = await import("./production-target.mjs");
    const robots = join(client, "robots.txt");
    const rules = await readFile(robots, "utf8");
    assert.match(rules, /^Sitemap: \/sitemap\.xml$/m);
    await writeFile(robots, rules.replace(/^Sitemap: \/sitemap\.xml$/m, `Sitemap: ${ORIGIN}/sitemap.xml`));
  } else {
    await writeFile(join(client, "robots.txt"), "User-agent: *\nDisallow: /\n");
  }
  await copyFile(join(client, "chain/favicon.png"), join(client, "favicon.png"));
  await copyFile(join(client, "chain/link-gold.svg"), join(client, "mark.svg"));
  await copyFile(join(client, "chain/icon.svg"), join(client, "favicon.svg"));
  await copyFile(join(client, "chain/touch.png"), join(client, "apple-touch-icon.png"));
  const marketingAssets = /^(?:landing\/|chain\/polished\.png$|og\.jpg$|icon-(?:192|512)\.png$)/;
  await writeAssets({ root, sourceDirectory: client, filter: (path) =>
    !marketingAssets.test(path.replace(/^\//, "")) &&
    !path.split("/").some((component) => component.startsWith(".")) && !path.endsWith(".map"),
  });
  const isPreview = mode === "chain-preview";
  assert.ok(isPreview || mode === "chain-production");
  await writeRootConfig({ root, buildContext: { mode, isPreview } });
  await writeWorkerConfig({ root, config, manifest: {
    type: "complete", mainModule: "worker.mjs", modules: {
      "worker.mjs": { type: "esm" }, "target.mjs": { type: "esm" }, "server.js": { type: "esm" }, "releases.mjs": { type: "esm" },
      "release-hook.mjs": { type: "esm" },
      "share.mjs": { type: "esm" }, "resvg.mjs": { type: "esm" }, "resvg.wasm": { type: "wasm" },
      "geist.ttf": { type: "data" }, "mark.svg": { type: "text" },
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
  const command = isPreview
    ? ["previews", "deploy", "--preview-name", "development"]
    : ["deploy", "--provision=false"];
  run(join(kit, "node_modules/.bin/cf"), [...command, "--dry-run", "--prebuilt", "--worker", config.name, "--mode", mode], root);

  if (process.env.GITHUB_ACTIONS === "true" && process.env.GITHUB_OUTPUT) {
    assert.doesNotMatch(root, /[\r\n]/);
    await appendFile(process.env.GITHUB_OUTPUT, `root=${root}\n`);
  }
  return { Miniflare, built, root, repo, revision };
}
