import { post, postTag, type Db } from "@openheard/db";
import { eq, notInArray } from "drizzle-orm";

import { chainBuild } from "./chain-brand";

// Official goals can collect votes and comments on the roadmap without
// seeding the community feed. Editors can remove the tag in the dashboard.
export const roadmapTag = "chain-roadmap";

export function inFeedback(db: Db) {
  if (!chainBuild) return undefined;
  return notInArray(post.id, db.select({ id: postTag.postId }).from(postTag).where(eq(postTag.tagId, roadmapTag)));
}
