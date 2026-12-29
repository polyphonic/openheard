const tag = /^v(\d+\.\d+\.\d+(?:-[0-9A-Za-z]+(?:[.-][0-9A-Za-z]+)*)?)$/;

export function cliReleases(releases) {
  const entries = [];
  for (const release of releases) {
    if (typeof release?.tag_name !== "string") continue;
    const version = tag.exec(release.tag_name)?.[1];
    if (release.draft !== false || !version || version.length > 40) continue;
    const source = `https://github.com/polyphonic/chain/releases/tag/v${version}`;
    if (release.html_url !== source || release.name !== `Chain CLI ${version}`) continue;
    if (typeof release.published_at !== "string") continue;
    const date = Date.parse(release.published_at);
    if (!Number.isFinite(date) || date > Date.now()) continue;
    // The reader summary precedes the build and verification appendix.
    // For unfamiliar formats, leave the editor a link to the release.
    const text = String(release.body ?? "").replaceAll("\r\n", "\n").trim();
    const summary = /^## ([^\n]{3,120})\n\n([\s\S]{1,3000}?)\n\nApple build \d+\b/.exec(text);
    const plain = summary && summary[1].trim().length >= 3 && summary[2].trim()
      && !/[<>`]|https?:|^#|[\u0000-\u0009\u000b-\u001f\u202a-\u202e\u2066-\u2069]/m.test(summary[1] + "\n" + summary[2]);
    entries.push({
      version, date, immutable: release.immutable === true, source,
      title: plain ? summary[1].trim() : release.name,
      body: plain ? `${summary[2].trim()}\n\n${source}` : source,
    });
  }
  return entries.sort((a, b) => b.date - a.date);
}

// One atomic statement for redeliveries. Keep edits even if the editor
// changed the version but retained the original source link.
export const insertDraft = `INSERT INTO changelog_entry (workspace_id, version, title, body, created_at)
  SELECT 'default', ?, ?, ?, ?
  WHERE NOT EXISTS (SELECT 1 FROM changelog_entry
    WHERE workspace_id = 'default' AND (lower(trim(version)) IN (lower(?), lower('v' || ?))
      OR body = ? OR substr(body, -length(?) - 1) = char(10) || ?))`;

export function draftValues({ version, title, body, date, source }) {
  return [version, title, body, date, version, version, source, source, source];
}
