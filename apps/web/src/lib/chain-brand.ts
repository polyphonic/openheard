// Only the two dedicated Worker builds carry Chain's identity. A workspace
// named "default" on another OpenHeard installation isn't a Chain deployment.
export const chainBuild = import.meta.env.MODE === "chain-production" || import.meta.env.MODE === "chain-preview";
export const chainMark = "/chain/link-gold.svg";
export const dashboardBrand = chainBuild ? "Chain Support" : "openheard";
