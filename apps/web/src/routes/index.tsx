import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { Suspense, lazy, useCallback } from "react";

import { HelpHome } from "@/components/help/home";
import { HelpHomeSkeleton } from "@/components/states";
import { loadHelpPage } from "@/lib/help-page";
import { chainBuild } from "@/lib/chain-brand";
import { readHomeSearch } from "@/lib/portal-search";

const Landing = lazy(() => import("@/components/landing/page").then((m) => ({ default: m.Landing })));

export const Route = createFileRoute("/")({
  validateSearch: readHomeSearch,
  loaderDeps: ({ search }) => ({ feedback: search.feedback }),
  loader: async ({ deps, parentMatchPromise, location }) => {
    const parent = await parentMatchPromise;
    if (!chainBuild && parent.loaderData?.marketing) return { marketing: true as const };
    if (deps.feedback) throw redirect({ to: "/feedback", search: deps.feedback, hash: location.hash, statusCode: 301, replace: true });
    return { marketing: false as const, ...await loadHelpPage(readHomeSearch(location.search).query) };
  },
  head: ({ loaderData, match }) => {
    const marketing = loaderData?.marketing;
    const title = marketing ? "openheard · the open source Canny alternative" : chainBuild ? "Chain Support" : "Support center";
    const description = marketing
      ? "Collect feedback, let users vote, ship a public roadmap and changelog. Self-host in one command or use the cloud. Works with Claude, Cursor and any MCP agent."
      : "Find help articles, browse common questions, or contact support.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        ...(match.search.query ? [{ name: "robots", content: "noindex" }] : []),
      ],
    };
  },
  component: IndexPage,
  pendingComponent: HelpHomeSkeleton,
});

function IndexPage() {
  const data = Route.useLoaderData();
  const { query } = Route.useSearch();
  const navigate = useNavigate({ from: "/" });
  const updateQuery = useCallback((query: string | undefined) => {
    void navigate({ to: "/", search: { query }, replace: true, resetScroll: false });
  }, [navigate]);
  if (data.marketing) return <Suspense><Landing /></Suspense>;
  return <HelpHome data={data.help} initialResults={data.initialResults} query={query} updateQuery={updateQuery} landing />;
}
