import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { gaps, checkLinks } from "./check-guide.mjs";
import { changes, describe, impact } from "./impact.mjs";
import { publicReleases, releaseFeed } from "./release-feed.mjs";
import { cliReleases } from "./releases.mjs";
import { releaseHook } from "./release-hook.mjs";

const examples = JSON.parse(readFileSync(new URL("./review-releases.json", import.meta.url), "utf8"));
const beta = examples.find(item => item.tag_name === "v0.5.0-beta.2");
const fixture = async (url, options) => {
  assert.equal(url, releaseFeed);
  assert.equal(options.redirect, "manual");
  assert.equal(options.headers.authorization, undefined);
  return Response.json([beta]);
};

test("the local guide shows the Windows CLI release first", () => {
  const [latest, previous] = cliReleases(examples);
  assert.equal(latest.version, "0.5.0-beta.3");
  assert.equal(previous.version, "0.5.0-beta.2");
  assert.match(latest.body, /Windows x64.*chain\.exe and opentui\.dll/);
  assert.doesNotMatch(latest.body, /Apple build/);
});

test("the CLI prerelease includes the reader summary and only its verified source link", async () => {
  const [entry] = cliReleases(await publicReleases(fixture));
  assert.equal(entry.version, "0.5.0-beta.2");
  assert.equal(entry.date, Date.parse(beta.published_at));
  assert.equal(entry.title, "Larger KeePass attachments and private key backups");
  assert.match(entry.body, /16 MiB/);
  assert.ok(entry.body.endsWith(beta.html_url));
  assert.doesNotMatch(entry.body, /Apple build|```/);
  for (const body of ["", "## Heading\n\n<script>oops</script>\n\nApple build 18", "## Heading\n\n```sh\nsample\n```\n\nApple build 18"]) {
    assert.equal(cliReleases([{ ...beta, body }])[0].body, beta.html_url);
  }
});

test("unpublished, unrelated, malformed and redirected releases stay out", async () => {
  for (const fields of [{ draft: true }, { draft: undefined }, { published_at: null }, { name: "Other app" },
    { tag_name: "not-a-release" }, { html_url: "https://example.com" }, { published_at: "2100-01-01T00:00:00Z" }]) {
    assert.deepEqual(cliReleases([{ ...beta, ...fields }]), []);
  }
  for (const response of [Response.redirect("https://example.invalid"), new Response(null, { status: 429 }),
    Response.json([]), Response.json({}), new Response(" ".repeat(2_000_001))]) {
    await assert.rejects(publicReleases(async () => response));
  }
});

const secret = "test-only-release-signing-key-for-fixtures";
const repository = { id: 1479995665, full_name: "polyphonic/chain", private: false, visibility: "public" };
const published = { repository, action: "published", release: beta };
function delivery(payload = published, headers = {}, suffix = "") {
  const body = typeof payload === "string" ? payload : JSON.stringify(payload, null, 2);
  return new Request("https://support.example.invalid/api/hooks/chain-release", {
    method: "POST", body: body + suffix,
    headers: {
      "content-type": "application/json; charset=utf-8", "x-github-event": "release",
      "x-hub-signature-256": `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`, ...headers,
    },
  });
}

test("only signed release.published deliveries from the public CLI repository reach D1", async () => {
  const status = async (request, key = secret) => (await releaseHook(request, null, key)).status;
  assert.equal(await status(delivery(), ""), 404);
  assert.equal(await status(new Request("https://support.example.invalid")), 405);
  assert.equal(await status(delivery(published, { "content-type": "text/plain" })), 415);
  assert.equal(await status(delivery(published, { "x-hub-signature-256": "" })), 401);
  assert.equal(await status(delivery(published, {}, " ")), 401);
  assert.equal(await status(delivery(), secret + "-wrong"), 401);
  assert.equal(await status(delivery("{")), 400);
  assert.equal(await status(delivery("x".repeat(512 * 1024 + 1))), 413);
  assert.equal(await status(delivery({ repository }, { "x-github-event": "ping" })), 204);
  assert.equal(await status(delivery(published, { "x-github-event": "push" })), 204);
  for (const action of ["created", "edited", "deleted", "prereleased", "released", "unpublished"]) {
    assert.equal(await status(delivery({ ...published, action })), 204);
  }
  for (const change of [{ id: 42 }, { private: true }, { full_name: "example/chain" }, { visibility: "internal" }]) {
    assert.equal(await status(delivery({ ...published, repository: { ...repository, ...change } })), 403);
  }
  for (const change of [{ draft: true }, { name: "Other product" }, { html_url: "https://example.invalid" }]) {
    assert.equal(await status(delivery({ ...published, release: { ...beta, ...change } })), 422);
  }
});

test("redeliveries preserve drafts, published announcements, links and bylines in SQLite", async t => {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  const migrations = new URL("../../packages/db/migrations/", import.meta.url);
  for (const name of readdirSync(migrations).filter(f => f.endsWith(".sql")).sort()) {
    sqlite.exec(readFileSync(new URL(name, migrations), "utf8"));
  }
  sqlite.exec(readFileSync(new URL("./production.sql", import.meta.url), "utf8"));
  const db = {
    prepare: sql => ({ bind: (...values) => ({ run: () => ({ meta: sqlite.prepare(sql).run(...values) }) }) }),
  };
  const rows = () => sqlite.prepare("SELECT * FROM changelog_entry ORDER BY id").all();
  const [original] = rows();
  const deliver = async () => (await releaseHook(delivery(), db, secret)).status;
  assert.equal(await deliver(), 201);
  const [first, draft] = rows();
  assert.deepEqual(first, original);
  assert.equal(draft.published_at, null);
  assert.equal(draft.emailed_at, null);
  assert.equal(draft.author_id, null);
  assert.equal(draft.version, "0.5.0-beta.2");
  assert.equal(draft.workspace_id, "default");
  assert.match(draft.body, /16 MiB/);
  sqlite.prepare("UPDATE changelog_entry SET version=NULL WHERE id=?").run(draft.id);
  assert.equal(await deliver(), 204);
  sqlite.prepare("UPDATE changelog_entry SET title='Human edit', body='Revised', version=? WHERE id=?").run(beta.tag_name, draft.id);
  assert.equal(await deliver(), 204);
  sqlite.prepare("UPDATE changelog_entry SET published_at=123 WHERE id=?").run(draft.id);
  assert.equal(await deliver(), 204);
  assert.equal(rows().length, 2);
  assert.equal(rows()[1].title, "Human edit");
  assert.equal(rows()[1].published_at, 123);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM changelog_post").get().n, 0);
});

test("the on-demand check distinguishes missing Changelog entries, stale help and broken anchors", () => {
  const releases = cliReleases([beta]);
  const rss = "<rss version=\"2.0\"><channel><item><title>0.5.0-beta.2 · Release</title></item></channel></rss>";
  const version = releases[0].version;
  assert.deepEqual(gaps(releases, rss, `## ${version}: Notes`, version), []);
  assert.equal(gaps(releases, rss, `## ${version}: Notes`, `${version}0`).length, 1);
  assert.equal(gaps(releases, rss.replace("beta.2", "beta.20"), "", "").length, 3);
  assert.throws(() => gaps(releases, "<html>", "", ""));
  assert.deepEqual(checkLinks(() => "## Preview an import or merge"), []);
  assert.ok(checkLinks(() => "# Changed").some(s => s.includes("#preview-an-import-or-merge")));
});

test("the change report uses public guide addresses and keeps private path names local", t => {
  const directory = mkdtempSync(join(tmpdir(), "guide-impact-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-C", directory, ...args]);
  git("init", "-q");
  const file = name => join(directory, name);
  writeFileSync(file("Search.swift"), "initial");
  git("add", ".");
  // A tree is enough to model a checkout; no test commit or signing identity.
  const tree = git("write-tree").toString().trim();
  writeFileSync(file("Search.swift"), "modified");
  writeFileSync(file("PrivateAutoFill.swift"), "staged");
  git("add", "PrivateAutoFill.swift");
  writeFileSync(file("SecretCSVImport.swift"), "untracked");
  const report = changes(directory, tree);
  assert.equal(report.changed, 3);
  for (const slug of ["autofill", "import-passwords", "groups-and-tags"]) assert.ok(report.articles.includes(slug));
  assert.doesNotMatch(describe(report), /Secret|PrivateAutoFill|swift|staged|untracked/);
  assert.equal(impact(["Tests/AutoFillTests.swift", "Cargo.lock"]).ignored, 2);
  assert.equal(impact(["NewFeature.cs"]).unmapped, 1);
  assert.throws(() => changes(directory, "nonexistent"));
});
