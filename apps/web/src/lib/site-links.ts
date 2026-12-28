export async function siteLinks() {
  const { env } = await import("@openheard/env/server");
  const vars = env as unknown as { LEGAL_TERMS_URL?: string; LEGAL_PRIVACY_URL?: string; SOURCE_URL?: string };
  return {
    terms: vars.LEGAL_TERMS_URL || "/terms",
    privacy: vars.LEGAL_PRIVACY_URL || "/privacy",
    source: vars.SOURCE_URL || "https://github.com/polyphonic/openheard",
  };
}

export function legalRedirect(url: string) {
  return url.startsWith("/") ? null : url;
}

export function staticSitemapPaths(links: { privacy: string; terms: string }) {
  const paths = ["/", "/roadmap", "/changelog"];
  if (!legalRedirect(links.privacy)) paths.push("/privacy");
  if (!legalRedirect(links.terms)) paths.push("/terms");
  return paths;
}
