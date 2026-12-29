// Create a new SQLite file, never an existing workspace or remote D1.
import { closeSync, mkdirSync, openSync, readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { createServer } from "vite";
import { articleBody, guides, topics } from "./chain-guide.ts";

if (process.env.DATABASE_URL || process.env.SUPPORT_STAGE || process.argv.length > 3) {
  throw new Error("Run locally without a database URL or deployment stage. Optional argument: private draft JSON file.");
}
const drafts = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], "utf8")) : [];
const entries = [...guides, ...drafts];
if (new Set(entries.map((entry) => entry.slug)).size !== entries.length) throw new Error("Duplicate article address");
const root = fileURLToPath(new URL("../../", import.meta.url));
// Keep the database (including any private drafts) outside Vite's file root.
const directory = join(homedir(), ".cache", "openheard");
mkdirSync(directory, { recursive: true, mode: 0o700 });
const file = join(directory, "guide.db");
closeSync(openSync(file, "wx", 0o600));
const sqlite = new DatabaseSync(file);
const migrations = `${root}../../packages/db/migrations/`;
for (const name of readdirSync(migrations).filter((name) => name.endsWith(".sql")).sort()) {
  sqlite.exec(readFileSync(migrations + name, "utf8"));
}
// Checked-in bootstrap rows give the local comparison the same four original
// addresses, board labels and release example. No data comes from a live site.
sqlite.exec(readFileSync(`${root}../../tools/chain-portal/production.sql`, "utf8"));
sqlite.close();

process.env.OPENHEARD_LOCAL = "1";
process.env.DATABASE_URL = pathToFileURL(file).href;
const vite = await createServer({
  root, configFile: false, envDir: false, appType: "custom",
  server: { middlewareMode: true, hmr: false, watch: null },
  resolve: { alias: { "@": `${root}src`, "cloudflare:workers": `${root}../../packages/env/src/local.ts` } },
});
try {
  const { createDb, workspace, helpArticle, helpCollection } = await vite.ssrLoadModule("@openheard/db");
  const { eq } = await import("drizzle-orm");
  const { listHelp, saveHelpCollection, saveHelpArticle } = await vite.ssrLoadModule("/src/lib/ops/content.ts");
  const db = createDb();
  const [ws] = await db.select().from(workspace);
  const ctx = { db, workspace: ws, actor: null, origin: "http://localhost:3001" };
  const { collections, articles } = await listHelp(ctx);
  for (const [position, [slug, title, description, icon]] of topics.entries()) {
    const id = collections.find((c) => c.slug === slug)?.id;
    const collection = await saveHelpCollection(ctx, { id, slug, title, description, icon });
    await db.update(helpCollection).set({ position }).where(eq(helpCollection.id, collection.id));
    for (const [rank, guide] of entries.filter((g) => g.topic === slug).entries()) {
      const article = await saveHelpArticle(ctx, {
        id: articles.find((a) => a.slug === guide.slug)?.id,
        collectionId: collection.id, title: guide.title, slug: guide.slug,
        excerpt: guide.excerpt, body: articleBody(guide), publish: guides.includes(guide),
      });
      await db.update(helpArticle).set({ position: rank }).where(eq(helpArticle.id, article.id));
    }
  }
  const review = await listHelp(ctx);
  if (review.articles.length !== entries.length) throw new Error("Check guide topic assignments");
  console.log(`Local SQLite: ${guides.length} reader articles and ${drafts.length} team drafts. Run bun run guide:local.`);
} finally {
  await vite.close();
}
