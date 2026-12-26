import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";

import { HelpHome } from "@/components/help/home";
import { HelpHomeSkeleton } from "@/components/states";
import { getHelpCenter } from "@/functions/help";
import { pageTitleMeta } from "@/lib/chain-brand";
import { readHelpQuery } from "@/lib/portal-search";

export const Route = createFileRoute("/help/")({
  validateSearch: (s: Record<string, unknown>): { q?: string } => ({ q: readHelpQuery(s.q) }),
  // Typing a search updates ?q= without refetching the whole help center.
  loaderDeps: () => ({}),
  loader: () => getHelpCenter().catch(() => null),
  head: ({ match }) => {
    const title = "Help center";
    const description = "Guides and answers from the team.";
    return {
      meta: [
        ...pageTitleMeta(title),
        { name: "description", content: description },
        { property: "og:description", content: description },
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
  return <HelpHome data={data} query={q} updateQuery={updateQuery} />;
}
