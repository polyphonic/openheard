import assert from "node:assert/strict";
import { createHmac, generateKeyPairSync, sign } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

export async function smoke({ Miniflare, built, origin, repo, revision, production = false }) {
  const { config: { manifest, ...config }, bundleDir, assetsDir } = built;
  const env = config.env;
  const site = production ? "https://chainpasswords.com" : "https://dev.chainpasswords.com";
  assert.equal(config.name, "chain-support");
  assert.equal(config.domains, undefined);
  assert.equal(config.workersDev, false);
  assert.equal(config.previewUrls, false);
  if (production) {
    assert.equal(env.CF_ACCESS_AUD, undefined);
    assert.equal(env.CF_ACCESS_TEAM_DOMAIN, undefined);
    assert.deepEqual(env.GOOGLE_CLIENT_ID, { type: "secret" });
    assert.deepEqual(env.GOOGLE_CLIENT_SECRET, { type: "secret" });
  } else {
    assert.equal(origin, "https://dev.support.chainpasswords.com");
    assert.equal(env.DB.name, "chain-support-dev");
    assert.equal(env.DB.id, "c8a3c88e-f158-429b-bd63-2c5b92d44cab");
    assert.equal(env.UPLOADS.name, "polyphonic-chain-support-preview");
    assert.equal(env.GOOGLE_CLIENT_SECRET, undefined);
    assert.deepEqual(env.CF_ACCESS_AUD, { type: "secret" });
    assert.equal(env.CF_ACCESS_TEAM_DOMAIN.value, "polyphonic.cloudflareaccess.com");
  }
  const team = "access.invalid";
  const audience = "local-support-preview";
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const encode = data => Buffer.from(JSON.stringify(data)).toString("base64url");
  const identity = aud => {
    const header = encode({ alg: "RS256", kid: "fixture" });
    const claims = encode({ iss: `https://${team}`, aud: [aud], sub: "fixture", email: "reader@example.com", exp: Math.floor(Date.now() / 1000) + 120 });
    const input = `${header}.${claims}`;
    return `${input}.${sign("RSA-SHA256", Buffer.from(input), privateKey).toString("base64url")}`;
  };
  const modules = Object.fromEntries(await Promise.all(Object.entries(manifest.modules).map(async ([path, module]) =>
    [path, { ...module, contents: await readFile(join(bundleDir, path), ["wasm", "data"].includes(module.type) ? null : "utf8") }],
  )));
  const enabled = production && env.SUPPORT_RELEASE_DRAFTS.value === "true";
  assert.equal(config.triggers, undefined);
  assert.deepEqual(env.CHAIN_RELEASE_WEBHOOK_SECRET, enabled ? { type: "secret" } : undefined);
  const hookSecret = "disposable-release-signature-fixture-only";
  const app = new Miniflare({
    host: "127.0.0.1",
    cf: false,
    enableDevRegistry: false,
    workers: [{
      config: {
        ...config,
        manifest: { mainModule: manifest.mainModule, modules, modulesRoot: bundleDir },
        assets: { ...config.assets, directory: assetsDir, hasUserWorker: true },
        env: {
          ...env,
          BETTER_AUTH_SECRET: { type: "text", value: "local-smoke-only-not-a-deployment-secret" },
          ...(enabled ? { CHAIN_RELEASE_WEBHOOK_SECRET: { type: "text", value: hookSecret } } : {}),
          ...(production ? {
            GOOGLE_CLIENT_ID: { type: "text", value: "fixture" },
            GOOGLE_CLIENT_SECRET: { type: "text", value: "fixture" },
          } : {
            CF_ACCESS_TEAM_DOMAIN: { type: "text", value: team },
            CF_ACCESS_AUD: { type: "text", value: audience },
          }),
        },
      },
      dev: { outboundService: { type: "fetcher", handler: request => {
        assert.equal(request.url, `https://${team}/cdn-cgi/access/certs`);
        assert.equal(request.method, "GET");
        return Response.json({ keys: [{ ...publicKey.export({ format: "jwk" }), alg: "RS256", kid: "fixture" }] });
      } } },
    }],
  });
  try {
    const db = await app.getD1Database("DB");
    const migrations = join(repo, "packages/db/migrations");
    for (const file of (await readdir(migrations)).filter((file) => file.endsWith(".sql")).sort()) {
      const sql = await readFile(join(migrations, file), "utf8");
      await db.batch(sql.split("--> statement-breakpoint").map((statement) => statement.trim()).filter(Boolean).map((statement) => db.prepare(statement)));
    }
    assert.equal(await db.prepare("SELECT 1 AS n").first("n"), 1);
    const seed = await readFile(join(repo, production ? "tools/chain-portal/production.sql" : "tools/chain-portal/preview.sql"), "utf8");
    await db.exec(seed.split("\n").filter(line => !line.trimStart().startsWith("--")).join(" "));
    assert.equal(await db.prepare("SELECT count(*) AS n FROM help_article WHERE status='draft'").first("n"), production ? 0 : 2);
    const kv = await app.getKVNamespace("CACHE");
    await kv.put("offline-smoke", "ok");
    assert.equal(await kv.get("offline-smoke"), "ok");
    const r2 = await app.getR2Bucket("UPLOADS");
    await r2.put("offline-smoke", "ok");
    assert.equal(await (await r2.get("offline-smoke")).text(), "ok");
    const bindings = await app.getBindings();
    for (const name of ["UPLOAD_USER_LIMIT", "UPLOAD_IP_LIMIT"]) {
      assert.equal((await bindings[name].limit({ key: "offline-smoke" })).success, true);
    }
    for (const name of Object.keys(bindings)) assert.ok(name in env, `Unexpected application binding: ${name}`);
    assert.equal(bindings.SUPPORT_STAGE, production ? "production" : "preview");
    assert.equal(bindings.SUPPORT_MAIL_ENABLED, "false");
    assert.equal(bindings.BETTER_AUTH_URL, origin);

    const request = (host, path) => app.dispatchFetch(`${host}${path}`, { redirect: "manual" });
    const [release] = JSON.parse(await readFile(join(repo, "tools/chain-portal/review-releases.json"), "utf8"));
    const payload = JSON.stringify({
      action: "published", repository: { id: 1479995665, full_name: "polyphonic/chain", private: false }, release,
    });
    const signature = `sha256=${createHmac("sha256", hookSecret).update(payload).digest("hex")}`;
    const deliver = (host, body) => app.dispatchFetch(`${host}/api/hooks/chain-release`, {
      method: "POST", redirect: "manual", body,
      headers: { "content-type": "application/json", "x-github-event": "release", "x-hub-signature-256": signature },
    });
    assert.equal((await deliver("https://alternate.example", payload)).status, 404);
    assert.equal((await deliver(origin, payload + " ")).status, enabled ? 401 : 404);
    const received = await deliver(origin, payload);
    assert.equal(received.status, enabled ? 201 : 404);
    assert.equal(received.headers.get("cache-control"), "private, no-store");
    assert.match(received.headers.get("x-robots-tag"), /noindex/);
    assert.equal((await deliver(origin, payload)).status, enabled ? 204 : 404);
    const { results: notes } = await db.prepare("SELECT published_at, emailed_at FROM changelog_entry WHERE version = ?")
      .bind(release.tag_name.slice(1)).all();
    assert.deepEqual(notes, enabled ? [{ published_at: null, emailed_at: null }] : []);
    for (const path of ["/changelog", "/changelog.rss", "/widget?tab=changelog"]) {
      const response = await request(origin, path);
      assert.equal(response.status, 200, path);
      assert.ok(!(await response.text()).includes(release.tag_name.slice(1)), path);
    }
    const rules = await (await request(origin, "/robots.txt")).text();
    if (production) assert.ok(rules.includes(`Sitemap: ${origin}/sitemap.xml`));
    else assert.equal(rules.trim(), "User-agent: *\nDisallow: /");
    for (const path of ["/help", "/help/collections/getting-started", "/help/install-chain"]) {
      const redirect = await request(origin, `${path}/?ref=example`);
      assert.equal(redirect.status, 308);
      assert.equal(redirect.headers.get("location"), `${origin}${path}?ref=example`);
    }
    for (const path of ["/", "/favicon.png", "/favicon.ico", "/landing", "/favicon.svg", "/chain/link-gold.svg"]) {
      const denied = await request("https://alternate.example", path);
      assert.equal(denied.status, 404);
      assert.equal(await denied.text(), "Not found");
    }
    const asset = await request(origin, "/favicon.svg");
    assert.equal(asset.status, 200);
    assert.match(await asset.text(), /<title>Chain<\/title>/);
    for (const [path, target] of [["/landing", "/"], ["/favicon.ico", "/favicon.png"]]) {
      const redirect = await request(origin, path);
      assert.equal(redirect.status, 302);
      assert.equal(redirect.headers.get("location"), `${origin}${target}`);
    }
    for (const path of ["/og.jpg", "/icon-192.png", "/icon-512.png"]) {
      assert.equal((await request(origin, path)).status, 404, path);
    }
    for (const [path, name] of [["/favicon.png", "favicon.png"], ["/apple-touch-icon.png", "touch.png"], ["/mark.svg", "link-gold.svg"]]) {
      const response = await request(origin, path);
      assert.equal(response.status, 200, path);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), await readFile(join(repo, "apps/web/public/chain", name)));
    }
    assert.equal((await request(origin, "/chain/polished.png")).status, 404);
    for (const name of ["favicon.png", "icon.svg", "link-gold.svg", "touch.png"]) {
      const response = await request(origin, `/chain/${name}`);
      assert.equal(response.status, 200, name);
      assert.match(response.headers.get("content-type"), /^image\//);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), await readFile(join(repo, "apps/web/public/chain", name)));
    }
    const png = async (path) => {
      const response = await request(origin, path);
      assert.equal(response.status, 200, path);
      assert.equal(response.headers.get("content-type"), "image/png");
      if (path.includes("/p/")) assert.equal(response.headers.get("cache-control"), "no-store");
      const image = Buffer.from(await response.arrayBuffer());
      assert.equal(image.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
      assert.deepEqual([image.readUInt32BE(16), image.readUInt32BE(20)], [1200, 630]);
      return image;
    };
    const cover = await png("/og/support.png");
    assert.equal((await request("https://alternate.example", "/og/support.png")).status, 404);
    for (const path of ["/og/p/1.png", "/og/p/0.png", "/og/p/1a.png", "/og/p/-1.png"]) {
      assert.equal((await request(origin, path)).status, 404);
    }
    await db.prepare("INSERT INTO post(id,board_id,title,body,status) VALUES(42,'features',?,'Not for a card','review')")
      .bind("Pin a group to the sidebar").run();
    assert.ok(!(await (await request(origin, "/sitemap.xml")).text()).includes("/p/42"));
    const card = "/og/p/42.png";
    assert.equal((await request(origin, card)).status, 404);
    await db.prepare("UPDATE post SET status='planned',vote_count=12 WHERE id=42").run();
    const preview = await png(card);
    assert.notDeepEqual(preview, cover);
    const postPage = await request(origin, "/p/42");
    assert.equal(postPage.status, 200);
    const head = (await postPage.text()).split("</head>")[0];
    for (const field of ["og:image", "twitter:image"]) {
      assert.equal(head.split(`="${field}"`).length, 2, field);
      assert.ok(head.includes(`="${field}" content="${origin}${card}"`), field);
    }
    assert.ok(head.includes(`property="og:url" content="${origin}/p/42"`));
    assert.ok(head.includes("Chain Support · Pin a group to the sidebar"));
    assert.ok((await (await request(origin, "/sitemap.xml")).text()).includes("/p/42"));
    assert.ok(!head.includes("Not for a card"));
    await db.prepare("UPDATE post SET title=? WHERE id=42").bind("A&B <sample> " + "W".repeat(140)).run();
    assert.notDeepEqual(await png(card), preview);
    if (production) {
      await db.prepare("UPDATE post SET board_id='bugs', title='AutoFill closes when I switch apps' WHERE id=42").run();
      assert.notDeepEqual(await png(card), preview);
    }
    await db.prepare("UPDATE post SET status='review' WHERE id=42").run();
    assert.equal((await request(origin, card)).status, 404);
    await db.prepare("DELETE FROM post WHERE id=42").run();
    assert.equal((await request(origin, card)).status, 404);
    await db.exec("INSERT INTO tag(id,name) VALUES ('chain-roadmap','Roadmap goal')");
    await db.exec("INSERT INTO post(id,board_id,title,status) VALUES (43,'features','Example platform goal','progress'), (44,'features','Example community idea','planned')");
    await db.exec("INSERT INTO post_tag(post_id,tag_id) VALUES (43,'chain-roadmap')");
    const titles = {
      "/": "Chain Support",
      "/help": "Chain Support · Help center",
      "/contact": "Chain Support · Contact",
      "/feedback": "Chain Support · Feedback",
      "/roadmap": "Chain Support · Roadmap",
      "/changelog": "Chain Support · Changelog",
      "/widget?tab=feedback": "Chain Support · Feedback",
      "/widget?tab=roadmap": "Chain Support · Roadmap",
      ...(production ? {
        "/help/install-chain": "Chain Support · Install the Chain CLI on Mac",
        "/help/report-a-problem": "Chain Support · Report a problem privately",
        "/help/collections/getting-started": "Chain Support · Getting started",
      } : {}),
    };
    for (const [path, title] of Object.entries(titles)) {
      const response = await request(origin, path);
      assert.equal(response.status, 200, path);
      if (!production || path === "/contact" || path.startsWith("/widget")) {
        assert.match(response.headers.get("x-robots-tag") ?? "", /noindex/, path);
      } else {
        assert.equal(response.headers.has("x-robots-tag"), false, path);
      }
      const html = await response.text();
      assert.deepEqual(html.match(/<title>[^<]*<\/title>/g), [`<title>${title}</title>`], path);
      assert.match(html, /<html[^>]*data-chain/, path);
      if (!path.startsWith("/widget")) assert.ok(html.includes(`property="og:url" content="${origin}${path}"`), path);
      assert.ok(html.includes(`property="og:image" content="${origin}/og/support.png"`), path);
      assert.ok(html.includes('src="/chain/link-gold.svg"'), path);
      assert.ok(html.includes('href="/favicon.png"'), path);
      assert.doesNotMatch(html, /Powered by |https:\/\/openheard\.com|<title>[^<]*openheard/i, path);
      assert.ok(html.includes(`https://github.com/polyphonic/openheard/tree/${revision}`), path);
      if (!path.startsWith("/widget?")) assert.ok(html.includes("Open-source password manager for humans and agents"), path);
      assert.ok(!html.includes("/chain/polished.png"), path);
      if (path === "/") assert.match(html, /<img[^>]+src="\/chain\/link-gold\.svg"[^>]+width="112"/);
      if (path === "/feedback") {
        assert.doesNotMatch(html, /Example platform goal/);
        assert.match(html, /Example community idea/);
        assert.ok(html.includes("Public feedback."));
        assert.ok(html.includes(`href="${site}/feedback"`));
        assert.ok(html.includes("New post"));
      }
      if (path === "/roadmap") {
        assert.match(html, /Example platform goal/);
        assert.match(html, /Example community idea/);
        assert.doesNotMatch(html, /% along/);
      }
      if (!production) assert.doesNotMatch(html, /report-a-problem|suggest-an-improvement/);
      if (path === "/contact") assert.ok(html.includes(`${site}/feedback`));
      if (path.startsWith("/widget?")) {
        assert.equal(response.headers.get("content-security-policy"), `frame-ancestors 'self' ${site}`);
        assert.equal(response.headers.has("x-frame-options"), false);
      } else {
        assert.equal(response.headers.get("x-frame-options"), "DENY");
      }
    }
    // Exercise both stages against disposable Miniflare data only. An editor
    // can paste HTML-like text into any title without ending the JSON-LD script.
    await db.exec("INSERT INTO help_collection (workspace_id,slug,title) VALUES ('default','reading','Reading'),('default','unlisted','Unlisted')");
    const add = (topic, slug, title, status) => db.prepare(`INSERT INTO help_article (workspace_id,collection_id,slug,title,excerpt,body,status)
      SELECT 'default',id,?,?,'Read a sample.','Find sampleword in the text.',? FROM help_collection WHERE slug=?`)
      .bind(slug, title, status, topic).run();
    await add("reading", "sample-guide", "Sample </script> guide", "published");
    await add("unlisted", "private-draft", "Hidden sampleword", "draft");
    const sitemap = await (await request(origin, "/sitemap.xml")).text();
    assert.doesNotMatch(sitemap, /private-draft|unlisted|\/contact|\/widget|\/dashboard|\/login|<loc>[^<]*\?/);
    for (const path of ["/help", "/feedback", "/help/collections/reading", "/help/sample-guide"]) {
      assert.ok(sitemap.includes(`<loc>${origin}${path}</loc>`), path);
    }
    for (const path of ["/help/private-draft", "/help/collections/unlisted"]) {
      const missing = await request(origin, path);
      assert.equal(missing.status, 404, path);
      assert.match(missing.headers.get("x-robots-tag") ?? "", /noindex/);
      assert.doesNotMatch(await missing.text(), /Hidden sampleword|application\/ld\+json/);
    }
    for (const [path, type] of [["/help/collections/reading", "CollectionPage"], ["/help/sample-guide", "TechArticle"]]) {
      const response = await request(origin, path);
      const html = await response.text();
      assert.equal(response.status, 200);
      assert.ok(html.includes(`rel="canonical" href="${origin}${path}"`));
      assert.equal(html.includes('name="robots" content="noindex'), !production);
      assert.doesNotMatch(html, /Hidden sampleword|private-draft/);
      const [trail, entity] = JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1])["@graph"];
      assert.equal(trail["@type"], "BreadcrumbList");
      assert.equal(trail.itemListElement.at(-1).item, origin + path);
      assert.equal(entity["@type"], type);
      assert.equal(entity.url, origin + path);
      if (type === "CollectionPage") {
        const links = html.match(/<a\b[^>]*href="\/help\/collections\/reading"[^>]*>/g) ?? [];
        assert.equal(links.length, 2);
        for (const link of links) assert.match(link, /\brounded-lg\b/);
      }
      if (type === "TechArticle") assert.equal(entity.headline, "Sample </script> guide");
    }
    for (const path of ["/help?q=sampleword", "/?query=sampleword"]) {
      const response = await request(origin, path);
      assert.equal(response.status, 200);
      assert.match(response.headers.get("x-robots-tag") ?? "", /noindex/);
      assert.equal(response.headers.get("cache-control"), "private, no-store");
      assert.equal(response.headers.has("x-cache"), false);
      const html = await response.text();
      assert.match(html, /<a[^>]+data-help-hit[^>]+href="\/help\/sample-guide"/);
      assert.doesNotMatch(html, /private-draft|Hidden sampleword/);
    }
    assert.equal(await db.prepare("SELECT count(*) AS n FROM user").first("n"), 0);
    const page = await request(origin, "/login");
    const body = await page.text();
    assert.equal(page.status, 200, body.slice(0, 300));
    assert.ok(body.includes("<title>Chain Support · Sign in</title>"));
    assert.ok(body.includes('src="/chain/link-gold.svg"'));
    assert.ok(body.includes('href="/apple-touch-icon.png"'));
    assert.ok(body.includes('href="/favicon.png"'));
    assert.match(page.headers.get("content-type") ?? "", /text\/html/);
    assert.ok(page.headers.has("x-content-type-options"), "Expected SSR wrapper security headers");
    const scriptPath = body.match(/"(\/assets\/[^"\s]+\.js)"/)?.[1];
    assert.ok(scriptPath, "Expected Vite JS rendered in the SSR document");
    const script = await request(origin, scriptPath);
    assert.equal(script.status, 200);
    assert.match(script.headers.get("content-type") ?? "", /javascript/);
    await script.body.cancel();
    const deniedScript = await request("https://alternate.example", scriptPath);
    assert.equal(deniedScript.status, 404);
    assert.equal(await deniedScript.text(), "Not found");
    if (production) {
      assert.match(body, /Continue with Google/);
      const signIn = await app.dispatchFetch(`${origin}/api/auth/sign-in/social`, {
        method: "POST", headers: { Origin: origin, "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "google", callbackURL: "/feedback", disableRedirect: true }),
      });
      assert.equal(signIn.status, 200);
      const url = new URL((await signIn.json()).url);
      assert.equal(url.origin, "https://accounts.google.com");
      assert.equal(url.searchParams.get("redirect_uri"), `${origin}/api/auth/callback/google`);
      assert.equal(url.searchParams.get("code_challenge_method"), "S256");
      assert.ok(url.searchParams.get("state"));
      assert.deepEqual(url.searchParams.get("scope").split(" ").sort(), ["email", "openid", "profile"]);
      assert.equal(await db.prepare("SELECT require_approval FROM workspace WHERE id='default'").first("require_approval"), 1);
      assert.equal(await db.prepare("SELECT count(*) AS n FROM status WHERE kind='review'").first("n"), 1);
      assert.equal(await db.prepare("SELECT count(*) AS n FROM user").first("n"), 0);
      console.log("Production smoke: Google redirect, moderation, help, storage, assets and frame policy passed.");
    } else {
      for (const aud of ["other-application", audience]) {
        const widget = await app.dispatchFetch(`${origin}/widget?tab=feedback`, {
          headers: { "cf-access-jwt-assertion": identity(aud) }, redirect: "manual",
        });
        assert.equal(widget.status, 200);
        await widget.text();
        const { results } = await db.prepare("SELECT user.role AS account, membership.role AS workspace FROM user LEFT JOIN membership ON user.id=membership.user_id").all();
        assert.deepEqual(results, aud === audience ? [{ account: "member", workspace: "member" }] : []);
      }
      console.log("Local Worker: portal, hidden drafts, frame restrictions, signed fixture roles, asset and host checks, D1/KV/R2 and rate limits passed.");
    }
  } finally {
    await app.dispose();
  }
}
