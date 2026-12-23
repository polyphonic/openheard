import { createClient } from "@libsql/client";
import { createAuth } from "@openheard/auth";
import type { Db } from "@openheard/db";
import * as schema from "@openheard/db/schema/index";
import { drizzle } from "drizzle-orm/libsql";
import { readFileSync, readdirSync } from "node:fs";
import { beforeEach, expect, test, vi } from "vitest";

const h = vi.hoisted(() => ({
  db: null as unknown as Db,
  messages: [] as string[],
  vars: {
    BETTER_AUTH_SECRET: crypto.randomUUID() + crypto.randomUUID(),
    BETTER_AUTH_URL: "https://support.chainpasswords.com",
    SUPPORT_STAGE: "production", SUPPORT_MAIL_ENABLED: "true",
    SUPPORT_SES: { async fetch(request: Request) {
      if (request.url !== "https://ses.internal/v1/support" || request.method !== "POST") throw Error("unexpected relay");
      const body = await request.json() as { text: string };
      h.messages.push(body.text);
      return new Response(null, { status: 204 });
    } },
  },
}));
vi.mock("@openheard/env/server", () => ({ env: h.vars }));
vi.mock("@openheard/db", async () => ({ ...(await import("@openheard/db/schema/index")), createDb: () => h.db }));

beforeEach(async () => {
  h.messages = [];
  h.vars.SUPPORT_STAGE = "production";
  const client = createClient({ url: ":memory:" });
  const dir = new URL("../../../../packages/db/migrations/", import.meta.url).pathname;
  for (const file of readdirSync(dir).filter((file) => file.endsWith(".sql")).sort()) {
    await client.executeMultiple(readFileSync(dir + file, "utf8").replaceAll("--> statement-breakpoint", ""));
  }
  h.db = drizzle(client, { schema }) as unknown as Db;
});

function post(path: string, email: string) {
  return new Request(h.vars.BETTER_AUTH_URL + "/api/auth/" + path, {
    method: "POST", headers: { "content-type": "application/json", origin: h.vars.BETTER_AUTH_URL },
    body: JSON.stringify({ email, callbackURL: "/feedback" }),
  });
}

test("real magic links use the relay once per request and never bootstrap a public admin", async () => {
  const auth = createAuth();
  for (const email of ["first@example.com", "second@example.com"]) {
    const start = await auth.handler(post("sign-in/magic-link", email));
    expect(start.status).toBe(200);
    expect(h.messages).toHaveLength(1);
    const url = h.messages.pop()!.match(/https:\/\/[^\s]+/)![0];
    expect(new URL(url).origin).toBe(h.vars.BETTER_AUTH_URL);
    const first = await auth.handler(new Request(url));
    expect(first.status).toBe(302);
    expect(first.headers.has("set-cookie")).toBe(true);
    expect(first.headers.get("set-cookie")?.toLowerCase().includes("domain=")).toBe(false);
    const replay = await auth.handler(new Request(url));
    expect(replay.headers.has("set-cookie")).toBe(false);
  }
  const users = await h.db.select().from(schema.user);
  expect(users.map((u) => [u.emailVerified, u.role])).toEqual([[true, "member"], [true, "member"]]);
  const members = await h.db.select().from(schema.membership);
  expect(members.map((m) => m.role)).toEqual(["member", "member"]);
});

test("preview cannot send or claim success, and email/password signup is disabled", async () => {
  h.vars.SUPPORT_STAGE = "preview";
  const auth = createAuth();
  expect((await auth.handler(post("sign-in/magic-link", "test@example.com"))).status).toBe(503);
  const password = post("sign-up/email", "test@example.com");
  const result = await auth.handler(new Request(password, { body: JSON.stringify({ email: "test@example.com", name: "Example", password: crypto.randomUUID() }) }));
  expect(result.ok).toBe(false);
  expect(h.messages).toHaveLength(0);
  expect(await h.db.select().from(schema.user)).toHaveLength(0);
});
