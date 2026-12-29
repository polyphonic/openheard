import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";

import { HelpHome } from "@/components/help/home";
import { HelpHomeSkeleton } from "@/components/states";
import { loadHelpPage } from "@/lib/help-page";
import { chainBuild, descriptionMeta, pageTitleMeta } from "@/lib/chain-brand";
import { readHelpQuery } from "@/lib/portal-search";

export const Route = createFileRoute("/help/")({
  validateSearch: (s: Record<string, unknown>): { q?: string } => ({ q: readHelpQuery(s.q) }),
  // Typing a search updates ?q= without refetching the whole help center.
  loaderDeps: () => ({}),
  loader: ({ location }) => loadHelpPage(readHelpQuery((location.search as { q?: unknown }).q)),
  head: ({ match }) => {
    const title = "Help center";
    const description = chainBuild ? "Find Chain setup and recovery guides, check which devices are supported and troubleshoot KeePass vaults, imports, sync and AutoFill." : "Guides and answers from the team.";
    return {
      meta: [
        ...pageTitleMeta(title),
        ...descriptionMeta(description),
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
        ...(match.search.q ? [{ name: "robots", content: "noindex" }] : []),
      ],
    };
  },
  component: HelpPage,
  pendingComponent: HelpHomeSkeleton,
});

function HelpPage() {
  const data = Route.useLoaderData();
  const { q } = Route.useSearch();
  const navigate = useNavigate({ from: "/help/" });
  const updateQuery = useCallback((q: string | undefined) => {
    void navigate({ to: "/help", search: { q }, replace: true, resetScroll: false });
  }, [navigate]);
  return <HelpHome data={data.help} initialResults={data.initialResults} query={q} updateQuery={updateQuery} />;
}
