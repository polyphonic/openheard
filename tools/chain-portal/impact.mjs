import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { guides } from "../../apps/web/src/scripts/chain-guide.ts";

// These are review hints, never proof of a shipped feature. A change can affect
// several tasks. Only emit known public article addresses, never source paths.
const rules = [
  [/import|export|csv|1pux|bitwarden|passwordsource/i, ["import-passwords", "keepass-compatibility"]],
  [/autofill|browser|extension|credentialprovider|passkey/i, ["autofill", "app-availability"]],
  [/migration|first.?run|onboarding|vaultmanager|vaultselection/i, ["choose-vault", "set-up-vault"]],
  [/unlock|biometric|touchid|faceid|hello|lock|masterpassword|keyfile/i, ["unlock-vault", "forgot-password"]],
  [/icloud|sync|conflict|merge|drive/i, ["sync-vault", "sync-conflict"]],
  [/backup|recovery|restore/i, ["restore-backup", "forgot-password"]],
  [/group|folder|\btags?|search|subtree|library/i, ["groups-and-tags", "save-login"]],
  [/favorite|starred/i, ["favorites"]],
  [/(?<!password)archive|trash|recycle|delet/i, ["archive-or-delete", "recycle-bin"]],
  [/keepass|kdbx|attachment|limits|chain-vault/i, ["keepass-compatibility", "set-up-vault"]],
  [/login|password|record|fields?/i, ["save-login"]],
  [/totp|otp|codes|mfa/i, ["verification-codes"]],
  [/releases?|install|package\.json|\.pbxproj|manifest|\.appxmanifest|\/mcp\/|\/cli\//i, ["install-chain", "app-availability"]],
  [/feedback|contact|report|roadmap|changelog/i, ["report-a-problem", "suggest-an-improvement"]],
  [/\/pages\/(index|beta)|availability|pricing|waitlist/i, ["app-availability"]],
];

export function impact(paths) {
  const affected = new Set();
  let unmapped = 0, ignored = 0;
  for (const path of paths) {
    if (/(^|\/)(?:\.github|tests?|fixtures|node_modules)\/|(?:\.lock|lock\.json|\.test\.\w+|Tests\.swift)$/i.test(path)) {
      ignored++;
      continue;
    }
    const matches = rules.filter(([regex]) => regex.test(path));
    if (!matches.length) unmapped++;
    for (const [, slugs] of matches) for (const slug of slugs) affected.add(slug);
  }
  return { changed: paths.length, ignored, unmapped, articles: [...affected].sort() };
}

export function git(directory, ...args) {
  return execFileSync("git", ["-C", directory, ...args], {
    encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 8_000_000,
  });
}

export function changes(directory, base = "HEAD", target) {
  const revision = ref => git(directory, "rev-parse", "--verify", "--end-of-options", `${ref}^{tree}`).trim();
  const range = target ? [revision(base), revision(target)] : [revision(base)];
  // Ignore byte-for-byte moves during repository reorganizations.
  const files = git(directory, "diff", "--name-only", "--no-ext-diff", "--find-renames=100%", "--diff-filter=ACDMT", "-z", ...range, "--");
  const untracked = target ? "" : git(directory, "ls-files", "--others", "--exclude-standard", "-z");
  return impact([...new Set((files + untracked).split("\0").filter(Boolean))]);
}

export function describe(report) {
  const lines = [`Changed paths: ${report.changed}. Ignored: ${report.ignored}. Unclassified: ${report.unmapped}.`];
  for (const slug of report.articles) {
    const article = guides.find(g => g.slug === slug);
    if (!article) throw new Error(`Update the guide rules for ${slug}`);
    lines.push(`- [${article.title}](https://support.chainpasswords.com/help/${slug})`);
  }
  return lines.join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (!args.length || args.length % 2) throw new Error("Pass one or more pairs: <checkout> <reviewed-ref>");
  for (let i = 0; i < args.length; i += 2) {
    console.log(`\n## Checkout ${i / 2 + 1}\n`);
    try {
      console.log(describe(changes(args[i], args[i + 1])));
    } catch {
      console.error("Could not compare this checkout. Check the directory, reference and review rules.");
      process.exitCode = 1;
    }
  }
}
