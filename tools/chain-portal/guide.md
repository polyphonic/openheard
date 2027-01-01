# Review the Chain guide

OpenHeard serves the guide from `help_collection` and `help_article`. The dashboard, search, related articles and reader votes use those same rows. Release announcements belong in Changelog. Private reports go through the separate form linked from Contact.

## Local review

Use Node 26 and Bun from the repository root:

```sh
bun install --frozen-lockfile
bun run guide:seed
bun run guide:local
```

Open `http://localhost:3001/help`. The seed creates `~/.cache/openheard/guide.db` with the migrations and the checked-in bootstrap example, then calls the Help editor operations. It refuses to replace an existing file. To start again, stop the server and move the file and its SQLite sidecars to a private backup location first. Leave `apps/web/local.db` alone.

Check `/changelog` and `/changelog.rss` for [beta.3](https://github.com/polyphonic/chain/releases/tag/v0.5.0-beta.3) above beta.2 and beta.1. The default seed reads `review-releases.json`. Use `bun run guide:seed --github` to preview recent immutable CLI releases from GitHub instead. Only the local seed marks imported notes as published.

For a private review, pass a JSON file to `guide:seed` on the first run. It must contain an array of `Guide` objects as defined in `apps/web/src/scripts/chain-guide.ts`. Keep that file outside the checkout. Additional entries always become drafts. A draft needs a unique slug and a topic from `topics`. Check your local environment before starting the server. Keep it on localhost.

## When a CLI release ships

The [release webhook](../chain-deploy/README.md#release-webhook) creates one Changelog draft for a published GitHub release, including a prerelease. It uses the text between the release heading and the Apple build details. If the format changes, the draft contains the release name and a link to GitHub. A redelivery leaves an existing draft or published entry alone. Keep its version number or the final source link when editing.

Sign in as an admin and open **Changelog → Edit**. Check the installer, version, platform requirements and compatibility notes. GitHub publication can precede npm approval and the Homebrew update. Check both before announcing availability. Publish only after approval. Publishing can notify subscribers and close linked posts.

GitHub doesn't replay releases that predate a webhook. For beta.2, look for `0.5.0-beta.2` in Changelog first. If missing, use **New entry** to save the reviewed title, version and body as a draft. Paste the GitHub release URL on the last line.

## Check for documentation changes on demand

Run these from the OpenHeard root. Replace each checkout and reference with the local path and last reviewed commit, tag or branch for that project.

```sh
bun run guide:impact ../core v0.5.0-beta.2 ../apps HEAD ../site HEAD . HEAD
bun run guide:check ../core
```

`guide:impact` works offline. It compares each reference with the working tree, including staged changes and untracked files. `HEAD` limits a checkout to local changes. The report lists likely articles in checkout order and counts paths it couldn't classify. Review those changes locally. A filename match alone can't establish what shipped.

`guide:check` reads the latest 20 public GitHub releases, the latest 50 support RSS entries and the live Mac installation article. It checks developer links and release headings against the CLI checkout's `HEAD`. Use a current checkout with release tags. The command exits with a failure if a version, article reference or release review is missing. It lists changes after the release separately. Update `reviewedCliVersion` in `chain-guide.ts` only after verifying the affected articles.

Both checks run on demand. Neither sends local paths, source files or private drafts to a service.

## Editorial review

The checked-in copy is the starting point for local review. Once the editor has accepted an article, maintain it in OpenHeard. Deploying the Worker doesn't import articles. Never run a bootstrap SQL file against an existing workspace.

1. On the protected preview, open **Dashboard → Help**. Match existing collections and articles by slug. Compare any existing draft with the proposed text before editing it. Add missing topics in the order in `topics`. Put the summary in the excerpt field and the output of `articleBody` in the Markdown field.
2. Check the steps on the named platform and build with a fictional vault. Include the version, check date, any change from the previous version and links to related tasks. Keep app instructions in draft until verified and approved. Link to `chainpass.dev` for commands and MCP setup.
3. Preserve each existing address when revising the title. If an address must change, add and test a permanent redirect for the old URL before changing its slug. The Worker already redirects trailing slashes and keeps query parameters.
4. Verify the signed preview build and Access challenge. Test anonymous and authorized access separately. Check draft URLs, search, sitemap, article links and widget embedding. Repeat the reader checks without JavaScript.
5. Get publication approval before changing production. Use the dashboard with the approved publisher. Recheck every live link and search result after publication.
