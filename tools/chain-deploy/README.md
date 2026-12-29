# Chain Support Worker

## Link previews

`/og/support.png` is the default card. `/og/p/<id>.png` reads only a public Chain post and its status. It ignores viewer identity, renders locally with Geist and resvg, and returns `404` for posts under review. Do not cache post images at the edge. A third-party service can keep its own copy of a previously public card. The smoke test uses disposable local D1 records and never publishes a post.

## Production

Build from a clean signed revision. Keep the public fork and its AGPL source link accessible at that exact revision. Use the Node, Bun and isolated helper installation below. Provide `SUPPORT_DB_ID` and `SUPPORT_KV_ID` for the dedicated production resources and run `node tools/chain-deploy/production.mjs "$kit"`. This runs the isolated build, a dry run and local checks only. Use the checked-in database migrations and apply `tools/chain-portal/production.sql` once to an empty migrated database. Never copy preview rows or share buckets.

For the first release, in the printed project root above `.cloudflare`, use `cf deploy --prebuilt --worker chain-support --mode chain-production --provision=false --secrets-file "$protected_input"` with the intended account. Supply only `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and a new random `BETTER_AUTH_SECRET` through a secure input. Preserve these secrets on redeploy. No Access assertion binding, mail sender, preview URLs or default hostname. Verify the version, IDs and private R2 before attaching only `support.chainpasswords.com`. Check Google login, member-only posting, review visibility and widget framing. Roll back to a verified version, or detach the new domain on first release. Never redirect customers to preview.

## Release webhook

After approval, configure a **Releases** webhook on `polyphonic/chain` for `https://support.chainpasswords.com/api/hooks/chain-release`. Use `application/json`, enable TLS verification and select only **Releases**. The existing Worker handles deliveries directly. There is no polling, scheduled job or additional Actions runner.

1. Create a dedicated random secret (at least 32 random bytes encoded as hex). Store the same text in the GitHub webhook's Secret field and the production Worker's `CHAIN_RELEASE_WEBHOOK_SECRET` secret. Keep it out of build output, logs and preview. Leave the webhook inactive during setup.
2. Set the `production` GitHub environment variable `SUPPORT_RELEASE_DRAFTS=true` for the approved deployment. CI declares the secret binding by name. Verify the deployed hostname and binding before activating the webhook. Preview and disabled builds return `404`.
3. Send a GitHub ping and check for `204` under **Recent Deliveries**. The Worker verifies `X-Hub-Signature-256` over the raw payload (limit 512 KiB) and checks the public repository ID and name. Only `release.published` with a `v<version>` tag and matching `Chain CLI <version>` name and URL can insert a draft. No outbound request is needed.
4. Expect `201` for a new draft and `204` for a duplicate or ignored action. Check the [editor's review steps](../chain-portal/guide.md#when-a-cli-release-ships). For failed deliveries, check the secret, release format and D1 binding, then redeliver from GitHub. To stop deliveries immediately, deactivate the webhook. Disable the environment variable on the next approved deployment.

## Chain identity

Use the flat gold Chain mark throughout both support builds, including the help heading. Keep the same browser favicon and touch icon as chainpasswords.com. The software license does not grant trademark rights. Other deployments should use their own identity.

Publish all official Chain posts, help articles and releases under the verified **Polyphonic** account. Dashboard → Settings → Profile → Name edits the D1 profile, not the workspace name or Google identity. Keep the exact production address in the private site runbook and the server setting, never in public source or browser assets.

Set `SUPPORT_PUBLISHER_EMAIL` for production builds. Use the Polyphonic profile’s verified Google address, configured outside the repository as a server-side Worker setting. Use a fictional address for offline builds. Help articles, releases and new posts by workspace admins use this byline. If the address no longer identifies one verified Google workspace admin, those writes stop. Votes, uploads, activity, comments, imported records and member submissions keep their own identities. Widget sessions always act as visitors.

A fresh production workspace uses `/chain/link-gold.svg`. The shell also uses that file when a previous workspace has no logo. Before setting an existing workspace logo, verify the deployed asset on its own host. Restore the previous logo setting before rolling back to a version without that asset.

## Development

`development` targets the native `development` Preview (slug `dev`) of `chain-support` at `https://dev.support.chainpasswords.com`. Keep `production` as the default branch. Feature branches merge into `development`. Promote only tested revisions after owner approval. Do not enable a second deployment pipeline.

The CI workflow calls `deploy.yml` only on pushes in the designated fork, after tests. It rejects unsigned or stale heads. Restrict each GitHub environment to its matching branch and require owner review for production. Set `CLOUDFLARE_ACCOUNT_ID` and a Worker-scoped `CHAIN_SUPPORT_DEPLOY_TOKEN` environment secret (account ID is a variable). Production also needs `SUPPORT_DB_ID`, `SUPPORT_KV_ID` variables and the `SUPPORT_PUBLISHER_EMAIL` secret. Bootstrap the separate runtime secrets directly on Cloudflare. Set the environment variable `CHAIN_DEPLOY_ENABLED=true` only after verifying the existing target, bindings and protections. Otherwise the job does not upload.

## Local build (no Cloudflare credentials)

Use Node 26.12.1 and Bun 1.3.11. From the repo root, with app dependencies installed (`bun install --frozen-lockfile`):

```sh
kit="$(mktemp -d "${TMPDIR:-/tmp}/chain-deploy-tools.XXXXXX")"
cp tools/chain-deploy/package.json tools/chain-deploy/package-lock.json "$kit/"
npm ci --prefix "$kit" --ignore-scripts --no-audit --no-fund
node --test tools/chain-deploy/check-access.test.mjs
node tools/chain-deploy/preview.mjs "$kit"
```

The build disables Vite dotenv and runs Vite and the target-specific `cf` dry run with a fresh home and no inherited credentials. Miniflare uses the same assets and an isolated D1 with the checked-in migrations and `tools/chain-portal/preview.sql`. The test substitutes local keys and an in-memory certificate response. It checks that the wrong audience creates no account, the first authorized visitor gets member rights only, drafts stay hidden and only the widget can appear inside the Chain preview. It makes no external requests from the app. The logged Build Output directory is for local review. `isPreview: true` identifies the native development Preview. Do not enable version URLs.

## Operator checklist — hold until approved

For the first deployment, confirm the clean, signed `development` revision and the exact public AGPL corresponding-source link, including build and deployment files. Use the following operator steps to bootstrap the Preview before enabling CI uploads.

1. Confirm the dedicated account, Worker, hostname and D1/KV/R2 IDs/names against `preview.mjs`. Review D1 schema state and, if needed, obtain authorization for migrations against that preview database only. Verify the R2 bucket has no public `r2.dev` or custom domain. Do not run Alchemy or provision a missing resource implicitly.
2. In Cloudflare, require an Access self-hosted application for the **entire preview hostname**, including `/`, API, widget and assets, with only approved identities (no Bypass, public allow, path exceptions or more-specific permissive applications). Review existing Workers routes/custom domains, `workers.dev`, and Version Preview URLs. The approved hostname must be the only ingress; both URL toggles must be off. If bootstrapping, place Access on the hostname first and use only a harmless protected placeholder to demonstrate the challenge before uploading any app code. Do not unprotect it even briefly. Review DNS/origins for a direct public route. Abort on missing evidence or drift.
3. Before uploading, run `node tools/chain-deploy/check-access.mjs <reviewed-team-hostname>` without any Access credentials. It fails closed unless representative endpoints redirect to that team's exact Access login URL; it does not replace review of the live policy, a deny check for a disallowed identity, or a permitted-identity smoke test.
4. Use a clean operator shell and a deployment credential scoped to the preview. `cf` preserves remote secrets. Stop if any unexpected or unverified bindings exist. Provide only the dedicated preview `BETTER_AUTH_SECRET` and `CF_ACCESS_AUD` through a private JSON file managed outside the repo. Take the audience from the Access application for `support-preview.chainpasswords.com`, not the website, a service token or the local test. Check the team domain against the approved Access application. Never use production values, test keys or mail credentials. Rebuild and dry-run the reviewed revision first. After the checks above, run this from the scratch Build Output **project root** (parent of `.cloudflare`):

   ```sh
   "$kit/node_modules/.bin/cf" previews deploy --prebuilt --mode chain-preview \
     --worker chain-support --preview-name development --secrets-file "$preview_secret_file"
   ```

   Never add `--force`; do not run a queued provider deployment. This is an operator command, not part of CI.
5. Immediately verify the active version, approved Worker bindings and hostname (including Access policy, no alternate routes, `workers.dev` off and version URLs off). Repeat the unauthenticated Access probe, disallowed-identity test and allowed-identity smoke test for SSR, static JS/assets, and auth; confirm mail is disabled. If any check fails, stop the release and isolate the Worker/routing under operator control without removing Access. Rollback only to a previously verified preview version that satisfies the same policy, then re-run the checks. Do not promote to production.
