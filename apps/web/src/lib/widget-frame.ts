// Server only: server.ts and tests. Kept out of widget-origins.ts because the
// settings page imports that one, and this pulls in the session resolver.
import { frameAncestors } from "./widget-origins";

// The directive for a request to /widget, from its workspace's list.
export async function frameAncestorsFor(request: Request): Promise<string> {
  try {
    const { workspaceFromRequest } = await import("./session");
    const workspace = await workspaceFromRequest(request);
    // Chain has one trusted parent per deployment, even on a new workspace.
    // Keep the settings preview on the board itself. Never allow a sibling environment.
    const { hostname } = new URL(request.url);
    if (hostname === "support-preview.chainpasswords.com") return frameAncestors("https://dev.chainpasswords.com");
    if (hostname === "support.chainpasswords.com") return frameAncestors("https://chainpasswords.com");
    return frameAncestors(workspace?.widgetOrigins);
  } catch {
    // Without the workspace's list we cannot tell who may frame it.
    return "frame-ancestors 'self'";
  }
}
