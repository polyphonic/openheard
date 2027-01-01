// Writes that must fit D1: at most 100 bound values per statement, and a
// changelog publish that lands whole or not at all. Runs the real migrations
// on a client that refuses any statement D1 would refuse.
import { createClient, type Client } from "@libsql/client";
import type { Db } from "@openheard/db";
import * as schema from "@openheard/db/schema/index";
import { drizzle } from "drizzle-orm/libsql";
import { eq } from "drizzle-orm";
import { readFileSync, readdirSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const publication = vi.hoisted(() => ({ SUPPORT_STAGE: "", SUPPORT_PUBLISHER_EMAIL: "" }));
vi.mock("@openheard/env/server", () => ({ env: Object.assign(publication, { BETTER_AUTH_SECRET: "test-secret-not-a-real-one-32chars", ROOT_DOMAIN: "localhost" }) }));
vi.mock("@openheard/db", async () => ({ ...(await import("@openheard/db/schema/index")), createDb: () => db }));
vi.mock("@/lib/email", () => ({ sendInviteEmail: vi.fn(async () => ({ ok: true })), sendEmail: vi.fn(async () => ({ ok: true })) }));
const background = vi.hoisted(() => vi.fn(async (_name: string, _fn: () => Promise<void>) => undefined));
vi.mock("@/lib/notify", async (orig) => ({ ...(await orig<object>()), inBackground: background }));

import { saveChangelog, saveHelpArticle, saveHelpCollection } from "./content";
import { helpArticleBySlug, helpCenterIndex, searchHelpArticles } from "@/lib/help-db";
import { articleBody, guides, topics } from "@/scripts/chain-guide";
import { officialByline, postAuthorId } from "./publisher";
import type { OpCtx } from "./context";
import { mergePosts } from "./posts";
import { Route } from "@/routes/api/v1/$";

const MIGRATIONS = new URL("../../../../../packages/db/migrations/", import.meta.url).pathname;

let db: Db;
let client: Client;

function guard(args: unknown) {
  const n = Array.isArray(args) ? args.length : args && typeof args === "object" ? Object.keys(args).length : 0;
  if (n > 100) throw new Error(`D1 would refuse a statement with ${n} bound values`);
}

async function freshDb() {
  client = createClient({ url: ":memory:" });
  for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort()) {
    await client.executeMultiple(readFileSync(MIGRATIONS + file, "utf8").replaceAll("--> statement-breakpoint", ""));
  }
  const execute = client.execute.bind(client);
  const batch = client.batch.bind(client);
  client.execute = ((stmt: { args?: unknown }) => (guard(stmt.args), execute(stmt as never))) as typeof client.execute;
  client.batch = ((stmts: { args?: unknown }[], mode?: never) => (stmts.forEach((s) => guard(s.args)), batch(stmts as never, mode))) as typeof client.batch;
  db = drizzle(client, { schema }) as unknown as Db;
}

const ann = { id: "ann", name: "Ann", email: "ann@example.com" };
const ctx = (ws = "acme"): OpCtx => ({ db, workspace: { id: ws, name: ws } as OpCtx["workspace"], actor: ann, origin: "http://localhost:3000" });
const ids = (n: number, from = 100) => Array.from({ length: n }, (_, i) => from + i);

beforeEach(async () => {
  publication.SUPPORT_STAGE = "";
  publication.SUPPORT_PUBLISHER_EMAIL = "";
  background.mockClear();
  await freshDb();
  await db.insert(schema.user).values({ ...ann, emailVerified: true });
  await db.insert(schema.workspace).values([{ id: "acme", name: "Acme" }, { id: "beta", name: "Beta" }]);
  await db.insert(schema.membership).values([{ workspaceId: "acme", userId: "ann", role: "admin" }, { workspaceId: "beta", userId: "ann", role: "admin" }]);
  for (const ws of ["acme", "beta"]) {
    await db.insert(schema.status).values(schema.DEFAULT_STATUSES.map((s, i) => ({ workspaceId: ws, ...s, position: i })));
    await db.insert(schema.board).values({ id: `${ws}-features`, workspaceId: ws, name: "Feature requests" });
  }
  for (const id of ids(50)) await db.insert(schema.post).values({ id, workspaceId: "acme", boardId: "acme-features", title: `Post ${id}` });
});

describe("guide publishing", () => {
  it("keeps article and collection addresses when an editor changes the title", async () => {
    const topic = await saveHelpCollection(ctx(), { title: "Topic", slug: "original-topic" });
    const guide = await saveHelpArticle(ctx(), { title: "Guide", slug: "original-guide", collectionId: topic.id, publish: true });
    expect(await saveHelpCollection(ctx(), { id: topic.id, title: "Different topic", slug: "" })).toEqual(topic);
    expect(await saveHelpArticle(ctx(), { id: guide.id, title: "Different guide", collectionId: topic.id, publish: true })).toEqual(guide);
    expect((await helpArticleBySlug(db, "acme", guide.slug))?.collection?.slug).toBe(topic.slug);
  });

  it("indexes the guide with working internal links and no editorial drafts", async () => {
    const slugs = guides.map((g) => g.slug);
    for (const key of ["slug", "title", "excerpt"] as const) {
      expect(new Set(guides.map((g) => g[key])).size).toBe(guides.length);
    }
    expect(slugs).toEqual(expect.arrayContaining(["install-chain", "app-availability", "report-a-problem", "suggest-an-improvement"]));
    for (const [slug, title, description, icon] of topics) {
      const topic = await saveHelpCollection(ctx(), { slug, title, description, icon });
      for (const guide of guides.filter((g) => g.topic === slug)) {
        const body = articleBody(guide);
        expect(body).toContain(guide.applies);
        expect(body).toMatch(/Sources checked \d+ \w+ \d{4}/);
        expect(body).not.toMatch(/(?:manage|new|move to|KeePass) folders?\b/i);
        for (const [, dest] of body.matchAll(/\]\(\/help\/([^)]+)\)/g)) expect(slugs).toContain(dest);
        await saveHelpArticle(ctx(), { ...guide, collectionId: topic.id, body, publish: true });
      }
    }
    await saveHelpArticle(ctx(), { title: "Unpublished example", slug: "internal-only", body: "draftonly", publish: false });
    expect((await helpCenterIndex(db, "acme")).total).toBe(guides.length);
    expect(await searchHelpArticles(db, "acme", "draftonly")).toEqual([]);
    expect(await helpArticleBySlug(db, "acme", "internal-only")).toBeNull();
    expect(await searchHelpArticles(db, "beta", "groups")).toEqual([]);
    for (const [query, slug] of [["groups", "groups-and-tags"], ["recycle bin", "recycle-bin"], ["autofill", "autofill"], ["CSV", "import-passwords"]] as const) {
      expect((await searchHelpArticles(db, "acme", query))[0]?.slug).toBe(slug);
    }
  });
});

describe("official publication", () => {
  const publisher = { id: "studio", email: "publisher@example.com", name: "Studio" };
  const admin = { ...ann, role: "admin" };

  beforeEach(async () => {
    publication.SUPPORT_STAGE = "production";
    publication.SUPPORT_PUBLISHER_EMAIL = publisher.email;
    await db.insert(schema.user).values({ ...publisher, emailVerified: true });
    await db.insert(schema.membership).values({ workspaceId: "acme", userId: publisher.id, role: "admin" });
    await db.insert(schema.account).values({ id: "social", userId: publisher.id, providerId: "google", issuer: "google", accountId: "example" });
  });

  it("badges only the verified publisher in its own workspace, even with identical display names", async () => {
    const byline = await officialByline(db, "acme");
    const author = { id: publisher.id, name: publisher.name };
    expect(byline(author)?.official).toBe(true);
    expect(byline({ ...author, id: ann.id, role: "admin" })?.official).toBe(false);
    expect(byline(null)).toBeNull();
    expect((await officialByline(db, "beta"))(author)?.official).toBe(false);
    await db.update(schema.membership).set({ role: "member" }).where(eq(schema.membership.userId, publisher.id));
    expect((await officialByline(db, "acme"))(author)?.official).toBe(false);
  });

  it("shares the team byline without changing the actor, member or preview identity", async () => {
    const article = await saveHelpArticle(ctx(), { title: "Help guide", publish: false });
    await saveHelpArticle(ctx(), { id: article.id, title: "Help guide", publish: true });
    const byline = await officialByline(db, "acme");
    const guide = await helpArticleBySlug(db, "acme", article.slug, { byline });
    expect(guide?.author).toEqual({ name: publisher.name, image: null, official: true });
    const entry = await saveChangelog(ctx(), { title: "Team release", publish: false });
    await saveChangelog(ctx(), { id: entry.id, title: "Team release", postIds: [100], publish: true });
    expect((await db.select().from(schema.helpArticle))[0]?.authorId).toBe(publisher.id);
    expect((await db.select().from(schema.changelogEntry))[0]?.authorId).toBe(publisher.id);
    expect((await db.select().from(schema.activity))[0]?.actorId).toBe(ann.id);
    expect(await postAuthorId(db, "acme", admin)).toBe(publisher.id);
    expect(await postAuthorId(db, "acme", { ...admin, role: "member" })).toBe(ann.id);
    publication.SUPPORT_STAGE = "preview";
    expect(await postAuthorId(db, "acme", admin)).toBe(ann.id);
  });

  it("refuses a missing, cross-workspace or unverified publisher without blocking members", async () => {
    await expect(postAuthorId(db, "beta", admin)).rejects.toThrow(/publisher/);
    await db.update(schema.user).set({ emailVerified: false }).where(eq(schema.user.id, publisher.id));
    await expect(saveChangelog(ctx(), { title: "Team release", publish: true })).rejects.toThrow(/publisher/);
    publication.SUPPORT_PUBLISHER_EMAIL = "absent@example.com";
    await expect(saveHelpArticle(ctx(), { title: "Help guide", publish: true })).rejects.toThrow(/publisher/);
    expect(await postAuthorId(db, "acme", { ...admin, role: "member" })).toBe(ann.id);
    expect(await db.select().from(schema.changelogEntry)).toHaveLength(0);
    expect(await db.select().from(schema.helpArticle)).toHaveLength(0);
  });
});

describe("publishing a changelog", () => {
  it("ships 50 linked posts with a timeline row each and one announcement", async () => {
    const r = await saveChangelog(ctx(), { title: "Big release", postIds: ids(50), publish: true });
    expect(r.shipped.sort()).toEqual(ids(50));
    expect(r.announced).toBe(true);
    const posts = await db.select().from(schema.post);
    expect(posts.every((p) => p.status === "done")).toBe(true);
    const rows = await db.select().from(schema.activity);
    expect(rows).toHaveLength(50);
    expect(rows.every((a) => a.fromStatus === "open" && a.toStatus === "done" && a.actorId === "ann")).toBe(true);
    expect((await db.select().from(schema.changelogPost)).length).toBe(50);
    expect(background).toHaveBeenCalledTimes(1);
  });

  it("leaves nothing behind when a write fails", async () => {
    const draft = await saveChangelog(ctx(), { title: "Draft first", postIds: ids(50), publish: false });
    await client.execute("CREATE TRIGGER boom BEFORE INSERT ON activity BEGIN SELECT RAISE(ABORT, 'boom'); END");
    await expect(saveChangelog(ctx(), { id: draft.id, title: "Draft first", postIds: ids(50), publish: true })).rejects.toThrow();
    await expect(saveChangelog(ctx(), { title: "Brand new", postIds: ids(50), publish: true })).rejects.toThrow();
    const entries = await db.select().from(schema.changelogEntry);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ publishedAt: null, emailedAt: null });
    expect((await db.select().from(schema.post)).every((p) => p.status === "open")).toBe(true);
    expect(background).not.toHaveBeenCalled();
  });
});

describe("merging posts", () => {
  it("moves more votes than one insert could carry", async () => {
    const voters = Array.from({ length: 70 }, (_, i) => ({ id: `u${i}`, name: `U${i}`, email: `u${i}@example.com`, emailVerified: true }));
    for (const v of voters) await db.insert(schema.user).values(v);
    for (const v of voters) await db.insert(schema.vote).values({ postId: 100, userId: v.id });
    await db.insert(schema.vote).values({ postId: 101, userId: "u0" });
    const r = await mergePosts(ctx(), 100, 101);
    expect(r.votesAdded).toBe(69);
    expect((await db.select().from(schema.vote).where(eq(schema.vote.postId, 101))).length).toBe(70);
    const [into] = await db.select().from(schema.post).where(eq(schema.post.id, 101));
    expect(into!.voteCount).toBe(69);
  });
});

describe("GET /api/v1/posts/:id", () => {
  it("gives image links on the host of the workspace asked for", async () => {
    const key = `oh_annacct_${"x".repeat(20)}`;
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key))), (b) => b.toString(16).padStart(2, "0")).join("");
    await db.insert(schema.apiKey).values({ id: "annacct", workspaceId: "acme", name: "annacct", prefix: key.slice(0, 11), hash, scope: "account", createdBy: "ann" });
    await db.insert(schema.post).values({ id: 7, workspaceId: "beta", boardId: "beta-features", title: "Beta post" });
    await db.insert(schema.attachment).values({ id: "img1", workspaceId: "beta", postId: 7, key: "k", contentType: "image/png", size: 1 });
    const request = new Request("http://acme.localhost:3000/api/v1/posts/7?workspace=beta", { headers: { authorization: `Bearer ${key}` } });
    const get = (Route.options as unknown as { server: { handlers: { GET: (a: { request: Request; params: Record<string, string> }) => Promise<Response> } } }).server.handlers.GET;
    const res = await get({ request, params: { _splat: "posts/7" } });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { attachments: { url: string }[] };
    expect(body.attachments[0]!.url).toMatch(/^http:\/\/beta\.localhost:3000\//);
  });
});
