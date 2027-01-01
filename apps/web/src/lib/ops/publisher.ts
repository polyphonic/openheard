import { account, membership, user, type Db } from "@openheard/db";
import { env } from "@openheard/env/server";
import { and, eq } from "drizzle-orm";

import { OpError } from "./context";

// Resolve a publication byline, never a session, voting identity or permission.
// Only the dedicated production build configures a shared publisher.
export async function publisherId(db: Db, workspaceId: string) {
  const { SUPPORT_STAGE, SUPPORT_PUBLISHER_EMAIL } = env as unknown as {
    SUPPORT_STAGE?: string;
    SUPPORT_PUBLISHER_EMAIL?: string;
  };
  if (SUPPORT_STAGE !== "production" || !SUPPORT_PUBLISHER_EMAIL) return null;

  const rows = await db.select({ id: user.id }).from(user)
    .innerJoin(membership, eq(membership.userId, user.id))
    .innerJoin(account, eq(account.userId, user.id))
    .where(and(eq(membership.workspaceId, workspaceId), eq(membership.role, "admin"),
      eq(user.email, SUPPORT_PUBLISHER_EMAIL), eq(user.emailVerified, true), eq(account.providerId, "google")))
    .limit(2);
  if (rows.length !== 1) throw new OpError("Check the workspace publisher before posting.", 409);
  return rows[0]!.id;
}

// Resolve once per page. A missing or ambiguous publisher suppresses the
// badge on reads, while publication still requires a verified identity.
export async function officialByline(db: Db, workspaceId: string) {
  const id = await publisherId(db, workspaceId).catch((error) => {
    if (error instanceof OpError) return null;
    throw error;
  });
  return <T extends { id: string }>(author: T | null) =>
    author && { ...author, official: id !== null && author.id === id };
}

export async function postAuthorId(db: Db, workspaceId: string, actor: { id: string; role: string }) {
  if (actor.role !== "admin") return actor.id;
  return (await publisherId(db, workspaceId)) ?? actor.id;
}
