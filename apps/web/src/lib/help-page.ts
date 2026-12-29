import { getHelpCenter, searchHelp } from "@/functions/help";

// Direct GETs work without hydration. Once live, HelpHome handles typeahead
// and updates history without repeating the search in the route loader.
export async function loadHelpPage(query?: string) {
  const [help, initialResults] = await Promise.all([
    getHelpCenter().catch(() => null),
    import.meta.env.SSR && query
      ? searchHelp({ data: { q: query } })
          .then((hits) => ({ query, hits }))
          .catch(() => ({ query, hits: [], failed: true }))
      : null,
  ]);
  return { help, initialResults };
}
