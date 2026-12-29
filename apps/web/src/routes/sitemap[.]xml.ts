import { createDb, helpArticle, helpCollection, post, status } from "@openheard/db";
import { workspaceFromRequest } from "@/lib/session";
import { chainBuild } from "@/lib/chain-brand";
import { siteLinks, staticSitemapPaths } from "@/lib/site-links";
import { createFileRoute } from "@tanstack/react-router";
import { and, eq, inArray, isNull, ne } from "drizzle-orm";

const esc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const db = createDb();
        const origin = new URL(request.url).origin;
        const ws = await workspaceFromRequest(request);

        const staticPages = staticSitemapPaths(await siteLinks()).filter((path) =>
          (path !== "/roadmap" || ws?.showRoadmap !== false) && (path !== "/changelog" || ws?.showChangelog !== false));
        const urls: string[] = staticPages.map(
          (path) =>
            `  <url><loc>${esc(origin + path)}</loc><changefreq>weekly</changefreq></url>`,
        );

        if (ws) {
          for (const path of ["/help", "/feedback"]) {
            urls.push(`  <url><loc>${esc(origin + path)}</loc><changefreq>weekly</changefreq></url>`);
          }
          const posts = await db
            .select({ id: post.id, updatedAt: post.updatedAt })
            .from(post)
            .innerJoin(status, and(eq(status.workspaceId, post.workspaceId), eq(status.key, post.status)))
            .where(and(eq(post.workspaceId, ws.id), isNull(post.mergedIntoId), ne(status.kind, "review"),
              chainBuild ? inArray(post.boardId, ["bugs", "features", "questions"]) : undefined))
            .limit(5000);

          for (const p of posts) {
            const lastmod = new Date(p.updatedAt).toISOString().split("T")[0];
            urls.push(
              `  <url><loc>${esc(`${origin}/p/${p.id}`)}</loc><lastmod>${lastmod}</lastmod></url>`,
            );
          }

          // An index can list 50,000 URLs. Give articles priority over
          // collection pages, and avoid walking all articles per collection.
          const articles = await db
            .select({ slug: helpArticle.slug, collectionId: helpArticle.collectionId, updatedAt: helpArticle.updatedAt })
            .from(helpArticle)
            .where(and(eq(helpArticle.workspaceId, ws.id), eq(helpArticle.status, "published")))
            .limit(50000 - urls.length);
          if (articles.length) {
            const published = new Set(articles.map((a) => a.collectionId));
            for (const a of articles) {
              const lastmod = new Date(a.updatedAt).toISOString().split("T")[0];
              urls.push(`  <url><loc>${esc(`${origin}/help/${a.slug}`)}</loc><lastmod>${lastmod}</lastmod></url>`);
            }
            const collections = await db.select({ id: helpCollection.id, slug: helpCollection.slug }).from(helpCollection).where(eq(helpCollection.workspaceId, ws.id));
            for (const c of collections) {
              if (urls.length === 50000) break;
              if (published.has(c.id)) urls.push(`  <url><loc>${esc(`${origin}/help/collections/${c.slug}`)}</loc><changefreq>weekly</changefreq></url>`);
            }
          }
        }

        const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>`;

        return new Response(xml, {
          headers: {
            "content-type": "application/xml; charset=utf-8",
            "cache-control": "no-store",
          },
        });
      },
    },
  },
});
