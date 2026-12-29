import { pathToFileURL } from "node:url";
import { guides, reviewedCliVersion as baseline } from "../../apps/web/src/scripts/chain-guide.ts";
import { changes, describe, git } from "./impact.mjs";
import { publicReleases } from "./release-feed.mjs";
import { cliReleases } from "./releases.mjs";

export function gaps(releases, rss, notes, install) {
  if (!rss.includes("<rss ") || !rss.includes("<channel>")) throw new Error("Expected the support RSS feed");
  const published = new Set([...rss.matchAll(/<item>\s*<title>v?([0-9a-z.-]+) · /gi)].map(m => m[1]));
  const issues = [];
  for (const { version, immutable } of releases) {
    if (!published.has(version)) issues.push(`${version} missing from the latest 50 Changelog entries. ${immutable ? "Check the OpenHeard draft or webhook delivery." : "Review manually: release is mutable."}`);
  }
  const latest = releases[0].version;
  if (!notes.split("\n").some(line => line.startsWith(`## ${latest}:`))) issues.push(`Developer release notes need ${latest}.`);
  const versions = install.match(/\b\d+\.\d+\.\d+(?:-[0-9A-Za-z]+(?:[.-][0-9A-Za-z]+)*)?\b/g) ?? [];
  if (!versions.includes(latest)) issues.push(`Check the live Mac installation guide against ${latest}.`);
  return issues;
}

export function checkLinks(read) {
  const missing = [];
  const docs = new Map();
  for (const guide of guides) {
    for (const [, path, anchor] of guide.body.matchAll(/\]\(https:\/\/chainpass\.dev\/docs\/([\w/-]+)(?:#([\w-]+))?\)/g)) {
      const file = `site/content/docs/${path.includes("/") ? path : `${path}/index`}.mdx`;
      if (!docs.has(file)) docs.set(file, read(file));
      const doc = docs.get(file);
      const headings = doc?.split("\n").filter(line => /^#{1,6} /.test(line)).map(line =>
        line.replace(/^#+ /, "").toLowerCase().replace(/[^\w -]/g, "").replaceAll(" ", "-"));
      if (!doc || (anchor && !headings.includes(anchor))) missing.push(`Check /help/${guide.slug}: /docs/${path}${anchor ? `#${anchor}` : ""}`);
    }
  }
  return missing;
}

async function portal(path) {
  const response = await fetch(`https://support.chainpasswords.com${path}`, { redirect: "error", signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`Support ${path} returned ${response.status}`);
  return response.text();
}

async function check(repo) {
  const [feed, rss, install] = await Promise.all([publicReleases(), portal("/changelog.rss"), portal("/help/install-chain")]);
  const releases = cliReleases(feed);
  if (!releases.length || !releases.some(r => r.source === feed.find(s => s.draft === false)?.html_url)) {
    throw new Error("Unrecognized newest release. Check the public release format.");
  }
  const read = file => {
    try { return git(repo, "show", `HEAD:${file}`); } catch { return null; }
  };
  const issues = [...gaps(releases, rss, read("site/content/docs/guide/releases.mdx") ?? "", install), ...checkLinks(read)];
  const latest = releases[0];
  const report = [`## Chain CLI [${latest.version}](${latest.source})`, "",
    ...issues.map(issue => `- ${issue}`), "", `### Changes since the guide’s ${baseline} review`, ""];
  if (baseline !== latest.version) {
    issues.push("Review new release");
    report.push(describe(changes(repo, `v${baseline}`, `v${latest.version}`)));
  } else {
    report.push("The local guide covers the latest CLI version.");
  }
  const pending = changes(repo, `v${latest.version}`, "HEAD");
  if (pending.changed) report.push("", "### Changes after the release (drafts only)", "", describe(pending));
  const text = report.join("\n") + "\n";
  console.log(text);
  if (issues.length) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 3) throw new Error("Pass the public CLI checkout with release tags");
  await check(process.argv[2]);
}
