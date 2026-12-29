import { cliReleases, draftValues, insertDraft } from "./releases.mjs";

const maxBytes = 512 * 1024;
const reply = status => new Response(null, { status, headers: { "cache-control": "no-store" } });

// GitHub signs the original bytes, including whitespace. Bound the stream even
// when the sender omits Content-Length. No GitHub API call or service token.
export async function releaseHook(request, db, secret) {
  if (typeof secret !== "string" || secret.length < 32) return reply(404);
  if (request.method !== "POST") return reply(405);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return reply(415);
  const signature = /^sha256=([0-9a-f]{64})$/.exec(request.headers.get("x-hub-signature-256") ?? "");
  if (!signature || !request.body) return reply(401);
  if (Number(request.headers.get("content-length")) > maxBytes) return reply(413);
  let size = 0;
  const chunks = [];
  for await (const chunk of request.body) {
    size += chunk.byteLength;
    if (size > maxBytes) return reply(413);
    chunks.push(chunk);
  }
  const bytes = await new Blob(chunks).arrayBuffer();
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const mac = Uint8Array.from(signature[1].match(/../g), pair => parseInt(pair, 16));
  if (!await crypto.subtle.verify("HMAC", key, mac, bytes)) return reply(401);

  let payload;
  try {
    payload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return reply(400);
  }
  const repo = payload?.repository;
  if (repo?.id !== 1479995665 || repo.full_name !== "polyphonic/chain" || repo.private !== false ||
      (repo.visibility !== undefined && repo.visibility !== "public")) return reply(403);
  // A ping, edit, deletion or transition from prerelease to stable needs no write.
  if (request.headers.get("x-github-event") !== "release" || payload.action !== "published") return reply(204);
  const [entry] = cliReleases([payload.release]);
  if (!entry) return reply(422);
  const result = await db.prepare(insertDraft).bind(...draftValues(entry)).run();
  return reply(result.meta.changes ? 201 : 204);
}
