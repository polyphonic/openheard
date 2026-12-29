// The release list is only for on-demand local review. /latest omits prereleases.
// Never attach credentials: the input must be public.
export const releaseFeed = "https://api.github.com/repos/polyphonic/chain/releases?per_page=20";

export async function publicReleases(request = fetch) {
  const response = await request(releaseFeed, {
    headers: { accept: "application/vnd.github+json", "user-agent": "Chain-Support" },
    redirect: "manual", signal: AbortSignal.timeout(12_000),
  });
  if (response.status !== 200 || !response.body) throw new Error(`Release feed unavailable (${response.status})`);
  let size = 0;
  const bounded = response.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > 2_000_000) throw new Error("Release feed too large");
      controller.enqueue(chunk);
    },
  }));
  const releases = await new Response(bounded).json();
  if (!Array.isArray(releases) || !releases.length || releases.length > 20) throw new Error("Unexpected release feed");
  return releases;
}
