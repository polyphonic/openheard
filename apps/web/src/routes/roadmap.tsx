import { Link, createFileRoute, useLoaderData } from "@tanstack/react-router";
import { MapTrifoldIcon } from "@phosphor-icons/react";

import { SectionHeading } from "@/components/shell";
import { ErrorState, RoadmapSkeleton } from "@/components/states";
import { VoteButton } from "@/components/vote-button";
import { getRoadmap } from "@/functions/posts";
import { chainBuild, descriptionMeta, pageTitleMeta } from "@/lib/chain-brand";
import { roadmapStatuses } from "@/lib/status";
import { cn } from "@openheard/ui/lib/utils";

export const Route = createFileRoute("/roadmap")({
  validateSearch: (s: Record<string, unknown>) => ({ board: typeof s.board === "string" ? s.board : undefined }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getRoadmap({ data: deps }),
  head: () => ({
    meta: [
      ...pageTitleMeta("Roadmap"),
      ...(chainBuild ? descriptionMeta("Follow public Chain feedback from planned work to shipped updates. Filter the roadmap by board or vote on a suggestion.") : []),
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RoadmapPage,
  errorComponent: ({ error }) => <ErrorState message={(error as Error)?.message} retry="/roadmap" />,
  pendingComponent: RoadmapSkeleton,
});

function RoadmapPage() {
  const posts = Route.useLoaderData();
  const root = useLoaderData({ from: "__root__" });
  const search = Route.useSearch();
  const boardName = (id: string) => root.boards.find((b) => b.id === id)?.name ?? "";

  return (
    <main className="mx-auto flex w-full max-w-[1072px] flex-1 flex-col gap-6 px-4 pt-7 pb-6 md:px-8 md:pt-10">
      <SectionHeading title="Roadmap" icon={MapTrifoldIcon}>Follow ideas as they move from planning to release. Plans can change.</SectionHeading>
      {root.boards.length > 1 ? (
        <div className="flex flex-wrap items-center gap-x-5 border-b text-[15px]">
          <Link to="/roadmap" search={{ board: undefined }} activeOptions={{ exact: true }} className={cn("inline-flex min-h-11 items-center", !search.board ? "font-semibold text-link underline underline-offset-8" : "text-muted-foreground hover:text-foreground")}>
            All boards
          </Link>
          {root.boards.map((b) => (
            <Link
              key={b.id}
              to="/roadmap"
              search={{ board: b.id }}
              className={cn("inline-flex min-h-11 items-center", search.board === b.id ? "font-semibold text-link underline underline-offset-8" : "text-muted-foreground hover:text-foreground")}
            >
              {b.name}
            </Link>
          ))}
        </div>
      ) : null}

      {posts.length === 0 ? (
        <p className="text-base text-muted-foreground">
          {search.board ? "No roadmap items for this board." : "No public plans yet."}{" "}
          <Link to="/feedback" className="text-link underline underline-offset-4">
            Suggest a change or vote on feedback
          </Link>
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-x-7 gap-y-8 md:grid-cols-2 xl:grid-cols-(--cols)" style={{ "--cols": `repeat(${roadmapStatuses(root.statuses).length}, minmax(0, 1fr))` } as React.CSSProperties}>
        {roadmapStatuses(root.statuses).map((meta) => {
          const status = meta.key;
          const items = posts.filter((p) => p.status === status);
          return (
            <section key={status} className="flex min-w-0 flex-col divide-y">
              <h2 className="flex items-center gap-2 px-1 pb-3 text-lg font-semibold">
                <span className="size-2 rounded-full" style={{ background: meta.color }} />
                {meta.label}
                <span className="ml-auto text-xs font-normal text-faint tabular-nums">{items.length}</span>
              </h2>
              {!items.length && posts.length ? <p className="px-1 py-4 text-sm text-faint">No items</p> : null}
              {items.map((p) => (
                <div key={p.id} className="flex items-start gap-3 py-3">
                  <Link to="/p/$id" params={{ id: String(p.id) }} className="group/card flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="text-base font-medium wrap-anywhere text-foreground/90 group-hover/card:text-foreground">{p.title}</span>
                    <span className="text-[12px] text-faint">
                      {boardName(p.boardId)}
                      {p.eta ? <span className="tabular-nums"> · {p.eta}</span> : null}
                    </span>
                    {!chainBuild && meta.kind === "progress" ? <Ticks value={progressFor(p.statusChangedAt)} color={meta.color} /> : null}
                  </Link>
                  <VoteButton postId={p.id} count={p.voteCount} voted={p.voted} signedIn={!!root.user} size="sm" />
                </div>
              ))}
            </section>
          );
        })}
      </div>
    </main>
  );
}

// Segmented progress: ten ticks, filled by time since work started, capped so
// it never claims to be done.
function Ticks({ value, color }: { value: number; color: string }) {
  const filled = Math.round(value / 10);
  return (
    <span className="mt-1 flex gap-[3px]" aria-label={`${value}% along`}>
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} className={cn("h-2.5 w-[3px] rounded-[1px]", i >= filled && "bg-input")} style={i < filled ? { background: color } : undefined} />
      ))}
    </span>
  );
}

function progressFor(since: Date | string | number) {
  const days = (Date.now() - new Date(since).getTime()) / 86_400_000;
  return Math.min(85, Math.max(10, Math.round(days * 6)));
}
