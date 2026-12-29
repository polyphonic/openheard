// Only dedicated Chain builds carry Chain's identity. A workspace
// named "default" on another OpenHeard installation isn't a Chain deployment.
export const chainBuild = ["chain-preview", "chain-production", "chain-local"].includes(import.meta.env.MODE);
export const chainPreview = chainBuild && import.meta.env.MODE !== "chain-production";
export const chainMark = "/chain/link-gold.svg";
export const chainOrigin = import.meta.env.MODE === "chain-preview"
  ? "https://dev.support.chainpasswords.com" : "https://support.chainpasswords.com";

export function publicCanonical(path: string) {
  const clean = path.replace(/\/$/, "") || "/";
  return /^\/(?:feedback|roadmap|changelog|contact|privacy|terms|help(?:\/[\w-]+)*|p\/\d+)?$/.test(clean)
    ? chainOrigin + clean : undefined;
}

export function pageTitle(label: string, fallback = label) {
  return chainBuild ? `Chain Support · ${label}` : fallback;
}

// The router uses the same head on direct requests and in-app navigation.
export function pageTitleMeta(label: string, fallback = label) {
  const title = pageTitle(label, fallback);
  return [
    { title },
    { property: "og:title", content: chainBuild ? title : label },
    ...(chainBuild ? [{ name: "twitter:title", content: title }] : []),
  ];
}

export function descriptionMeta(content: string) {
  return [
    { name: "description", content },
    { property: "og:description", content },
    { name: "twitter:description", content },
  ];
}
