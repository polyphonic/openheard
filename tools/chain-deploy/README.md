# Chain Support Worker: preview only

`preview` builds `chain-support-preview` for `https://support-preview.chainpasswords.com`. GitHub Actions have no release credentials or upload step; `deploy.yml` only dry-runs on `preview`. CI also checks `production`, but no production Worker, resources or deployment commands are configured. The maintainer must separately approve and set `production` as the GitHub default, protect both refs, and remove any old `main` release path. Disable upstream Alchemy/Workers Builds integrations and cancel queued provider deployments separately; changing this checkout does not change an already queued run.

## Local build (no Cloudflare credentials)

Use Node 26.12.1 and Bun 1.3.11. From the repo root, with app dependencies installed (`bun install --frozen-lockfile`):

```sh
kit="$(mktemp -d "${TMPDIR:-/tmp}/chain-deploy-tools.XXXXXX")"
cp tools/chain-deploy/package.json tools/chain-deploy/package-lock.json "$kit/"
npm ci --prefix "$kit" --ignore-scripts --no-audit --no-fund
node --test tools/chain-deploy/check-access.test.mjs
node tools/chain-deploy/preview.mjs "$kit"
```

The build disables Vite dotenv and runs Vite and `cf deploy --dry-run --prebuilt` with a fresh home and no inherited credentials. Miniflare uses the same assets and an isolated D1 with the checked-in migrations and `tools/chain-portal/preview.sql`. The test substitutes local keys and an in-memory certificate response. It checks that the wrong audience creates no account, the first authorized visitor gets member rights only, drafts stay hidden and only the widget can appear inside the Chain preview. It makes no external requests from the app. The logged Build Output directory is for local review. `isPreview: false` identifies the dedicated **preview Worker** artifact. Do not enable version URLs.

## Operator checklist — hold until approved

There is no live deployment job. A separately authorized operator must review a clean `refs/heads/preview` revision and get **separate approval for the AGPL corresponding-source offer** for the exact release revision (including build/deploy files and modifications). Do not publish the source or expose the Worker as part of the dry run.

1. Confirm the dedicated account, Worker, hostname and D1/KV/R2 IDs/names against `preview.mjs`. Review D1 schema state and, if needed, obtain authorization for migrations against that preview database only. Verify the R2 bucket has no public `r2.dev` or custom domain. Do not run Alchemy or provision a missing resource implicitly.
2. In Cloudflare, require an Access self-hosted application for the **entire preview hostname**, including `/`, API, widget and assets, with only approved identities (no Bypass, public allow, path exceptions or more-specific permissive applications). Review existing Workers routes/custom domains, `workers.dev`, and Version Preview URLs. The approved hostname must be the only ingress; both URL toggles must be off. If bootstrapping, place Access on the hostname first and use only a harmless protected placeholder to demonstrate the challenge before uploading any app code. Do not unprotect it even briefly. Review DNS/origins for a direct public route. Abort on missing evidence or drift.
3. Before uploading, run `node tools/chain-deploy/check-access.mjs <reviewed-team-hostname>` without any Access credentials. It fails closed unless representative endpoints redirect to that team's exact Access login URL; it does not replace review of the live policy, a deny check for a disallowed identity, or a permitted-identity smoke test.
4. Use a clean operator shell and a deployment credential scoped to the preview. `cf` preserves remote secrets. Stop if any unexpected or unverified bindings exist. Provide only the dedicated preview `BETTER_AUTH_SECRET` and `CF_ACCESS_AUD` through a private JSON file managed outside the repo. Take the audience from the Access application for `support-preview.chainpasswords.com`, not the website, a service token or the local test. Check the team domain against the approved Access application. Never use production values, test keys or mail credentials. Rebuild and dry-run the reviewed revision first. After the checks above, run this from the scratch Build Output **project root** (parent of `.cloudflare`):

   ```sh
   "$kit/node_modules/.bin/cf" deploy --prebuilt --mode chain-preview \
     --worker chain-support-preview --provision=false --secrets-file "$preview_secret_file"
   ```

   Never add `--force`; do not run a queued provider deployment. This is an operator command, not part of CI.
5. Immediately verify the active version, approved Worker bindings and hostname (including Access policy, no alternate routes, `workers.dev` off and version URLs off). Repeat the unauthenticated Access probe, disallowed-identity test and allowed-identity smoke test for SSR, static JS/assets, and auth; confirm mail is disabled. If any check fails, stop the release and isolate the Worker/routing under operator control without removing Access. Rollback only to a previously verified preview version that satisfies the same policy, then re-run the checks. Do not promote to production.
