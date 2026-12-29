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

For a private review, pass a JSON file to `guide:seed` on the first run. It must contain an array of `Guide` objects as defined in `apps/web/src/scripts/chain-guide.ts`. Keep that file outside the checkout. Additional entries always become drafts. A draft needs a unique slug and a topic from `topics`. Check your local environment before starting the server. Keep it on localhost.

## Editorial review

The checked-in copy is the starting point for local review. Once the editor has accepted an article, maintain it in OpenHeard. Deploying the Worker doesn't import articles. Never run a bootstrap SQL file against an existing workspace.

1. On the protected preview, open **Dashboard → Help**. Match existing collections and articles by slug. Compare any existing draft with the proposed text before editing it. Add missing topics in the order in `topics`. Put the summary in the excerpt field and the output of `articleBody` in the Markdown field.
2. Check the steps on the named platform and build with a fictional vault. Include the version, check date, any change from the previous version and links to related tasks. Keep app instructions in draft until verified and approved. Link to `chainpass.dev` for commands and MCP setup.
3. Preserve each existing address when revising the title. If an address must change, add and test a permanent redirect for the old URL before changing its slug. The Worker already redirects trailing slashes and keeps query parameters.
4. Verify the signed preview build and Access challenge. Test anonymous and authorized access separately. Check draft URLs, search, sitemap, article links and widget embedding. Repeat the reader checks without JavaScript.
5. Get publication approval before changing production. Use the dashboard with the approved publisher. Recheck every live link and search result after publication.
