import { createDb } from "@openheard/db";
import * as schema from "@openheard/db/schema/auth";
import { DEFAULT_STATUSES, membership, status, workspace } from "@openheard/db/schema/feedback";
import { deliverProductMail } from "@openheard/env/product-mail";
import { env } from "@openheard/env/server";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { magicLink } from "better-auth/plugins";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { eq } from "drizzle-orm";

import { accessConfigFrom, cloudflareAccess } from "./cloudflare-access";
import { createKvSecondaryStorage, type KV } from "./kv-secondary-storage";

// The demo workspace signs everyone into one shared account. Its cookies get
// their own name and stay host-only, so entering the demo cannot overwrite a
// real login that spans the root domain.
export const DEMO_COOKIE_PREFIX = "openheard-demo";

export function createAuth(opts?: { demo?: boolean }) {
  const db = createDb();
  const googleId = (env as unknown as { GOOGLE_CLIENT_ID?: string }).GOOGLE_CLIENT_ID;
  const googleSecret = (env as unknown as { GOOGLE_CLIENT_SECRET?: string }).GOOGLE_CLIENT_SECRET;

  const kvStore = (env as unknown as { CACHE?: KV }).CACHE;

  // The demo is one shared account; an Access identity never signs into it.
  const access = opts?.demo ? null : accessConfigFrom(env as unknown as { CF_ACCESS_TEAM_DOMAIN?: string; CF_ACCESS_AUD?: string });

  return betterAuth({
    database: drizzleAdapter(db, {
      provider: "sqlite",
      schema: schema,
    }),
    ...(kvStore ? { secondaryStorage: createKvSecondaryStorage(kvStore) } : {}),
    rateLimit: {
      enabled: true,
      window: 60,
      max: 100,
      storage: kvStore ? "secondary-storage" : "memory",
      customRules: {
        "/sign-in/*": { window: 60, max: 5 },
        "/magic-link/*": { window: 60, max: 5 },
        "/sign-up/*": { window: 600, max: 3 },
      },
    },
    advanced: {
      ...(opts?.demo ? { cookiePrefix: DEMO_COOKIE_PREFIX } : {}),
      ipAddress: {
        ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"],
      },
    },
    session: {
      cookieCache: {
        enabled: true,
        maxAge: 300,
      },
    },
    trustedOrigins: [env.BETTER_AUTH_URL],
    ...(googleId && googleSecret
      ? { socialProviders: { google: { clientId: googleId, clientSecret: googleSecret } } }
      : {}),
    emailAndPassword: { enabled: false },
    user: {
      additionalFields: {
        role: { type: "string", input: false, defaultValue: "member" },
      },
    },
    databaseHooks: {
      user: {
        create: {
          // Bootstrap a verified owner separately. Account order grants no privileges.
          before: async (u) => ({ data: { ...u, role: "member" } }),
          after: async (u) => {
            const [ws] = await db.select({ id: workspace.id }).from(workspace).where(eq(workspace.id, "default")).limit(1);
            if (!ws) {
              await db.insert(workspace).values({ id: "default" }).onConflictDoNothing();
              await db.insert(status).values(DEFAULT_STATUSES.map((d, i) => ({ workspaceId: "default", ...d, position: i }))).onConflictDoNothing();
            }
            await db
              .insert(membership)
              .values({ workspaceId: "default", userId: u.id, role: "member" })
              .onConflictDoNothing();
          },
        },
      },
    },
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL || undefined,
    plugins: [
      cloudflareAccess(access),
      magicLink({
        expiresIn: 300,
        storeToken: "hashed",
        sendMagicLink: async ({ email, url }) => {
          const link = new URL(url);
          if (link.origin !== env.BETTER_AUTH_URL || link.username || link.password) {
            throw new APIError("BAD_REQUEST");
          }
          const result = await deliverProductMail(env, {
            to: email, subject: "Sign in to Chain Support",
            html: `<p><a href="${link.href.replaceAll("&", "&amp;")}">Sign in to Chain Support</a></p><p>This link expires in 5 minutes. If you didn't request it, ignore this email.</p>`,
            text: `Sign in to Chain Support: ${link.href}\n\nThis link expires in 5 minutes. If you didn't request it, ignore this email.`,
          });
          if (!result.ok) throw new APIError("SERVICE_UNAVAILABLE", { message: "Email sign-in is unavailable. Try again later." });
        },
      }),
      // Must stay last: it forwards cookies the plugins above set.
      tanstackStartCookies(),
    ],
  });
}

export { sessionForRequest } from "./cloudflare-access";
