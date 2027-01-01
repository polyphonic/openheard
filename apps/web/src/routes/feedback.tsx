import { ChatCircleIcon, PushPinIcon } from "@phosphor-icons/react";
import { Link, createFileRoute, redirect, useLoaderData, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@openheard/ui/components/button";
import { Avatar, StatusLabel } from "@/components/bits";
import { PublicPostNotice } from "@/components/public-post-notice";
import { NewPostDialog, type OptimisticPost } from "@/components/new-post-dialog";
import { RailItem, RailLabel, SectionHeading, Shell } from "@/components/shell";
import { FeedSkeleton } from "@/components/states";
import { VoteButton } from "@/components/vote-button";
import { listPosts } from "@/functions/posts";
import { chainBuild, descriptionMeta, pageTitleMeta } from "@/lib/chain-brand";
import { readFeedbackSearch } from "@/lib/portal-search";
import { openSignIn, takeComposerRequest } from "@/lib/pending-action";
import { roadmapStatuses } from "@/lib/status";
import { ago } from "@/lib/time";
import { useKeyNav } from "@/lib/use-key-nav";
import { cn } from "@openheard/ui/lib/utils";

export const Route = createFileRoute("/feedback")({
  validateSearch: readFeedbackSearch,
  loaderDeps: ({ search }) => search,
  loader: async ({ deps, parentMatchPromise }) => {
    const parent = await parentMatchPromise;
    if (parent.loaderData?.marketing) throw redirect({ to: "/" });
    const data = await listPosts({ data: { ...deps, sort: deps.sort ?? "trending", limit: 30 } });
    if (data.total === 0 && !deps.q && !deps.board && !deps.status) {
      if (parent.loaderData?.user?.role === "admin" && parent.loaderData?.workspace.name === "openheard") throw redirect({ to: "/welcome" });
    }
    return data;
  },
  head: ({ match }) => chainBuild ? { meta: [
    ...pageTitleMeta("Feedback"),
    ...descriptionMeta("Find public questions about Chain, vote for an idea or suggest a change. Send account problems to private support."),
    ...(match.search.q ? [{ name: "robots", content: "noindex" }] : []),
  ] } : {},
  component: BoardPage,
  pendingComponent: FeedSkeleton,
});

function BoardPage() {
  const { posts: firstPage, total } = Route.useLoaderData();
  const root = useLoaderData({ from: "__root__" });
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/feedback" });
  const router = useRouter();
  const [composing, setComposing] = useState(false);
  const [requestedBoard, setRequestedBoard] = useState<string>();
  const [optimisticPost, setOptimisticPost] = useState<OptimisticPost | null>(null);
  const [more, setMore] = useState<typeof firstPage>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  // A page asked for under one filter must not land under the next one.
  const page = useRef(firstPage);
  page.current = firstPage;
  useEffect(() => {
    setMore([]);
    setLoadingMore(false);
  }, [firstPage]);
  const posts = more.length ? [...firstPage, ...more.filter((p) => !firstPage.some((f) => f.id === p.id))] : firstPage;

  function loadMore() {
    const asked = firstPage;
    setLoadingMore(true);
    listPosts({ data: { ...search, sort: search.sort ?? "trending", limit: 30, offset: posts.length } })
      .then((d) => {
        // Offsets can shift between pages, so a post may come back twice.
        if (page.current === asked) setMore((prev) => [...prev, ...d.posts.filter((p) => !prev.some((q) => q.id === p.id))]);
      })
      .catch(() => toast.error("Could not load more posts"))
      .finally(() => {
        if (page.current === asked) setLoadingMore(false);
      });
  }

  useEffect(() => {
    const handler = () => {
      takeComposerRequest();
      setComposing(true);
    };
    window.addEventListener("openheard:open-composer", handler);
    // Asked for before this page was listening.
    if (takeComposerRequest()) setComposing(true);
    return () => window.removeEventListener("openheard:open-composer", handler);
  }, []);

  useEffect(() => {
    if (!chainBuild || !["#chain-idea", "#chain-bug"].includes(location.hash)) return;
    const id = location.hash === "#chain-bug" ? "bugs" : "features";
    const board = root.boards.find((b) => b.id === id);
    if (!board) return;
    // Preserve only the board choice across the sign-in redirect. The draft
    // stays with the user, including when the email link opens a new tab.
    if (!root.user) {
      openSignIn({ type: "compose" });
      return;
    }
    setRequestedBoard(board.id);
    history.replaceState(history.state, "", location.pathname + location.search);
    if (root.workspace.whoCanPost !== "members" || root.user.role !== "guest") setComposing(true);
  }, [root.boards, root.user, root.workspace.whoCanPost]);

  useEffect(() => {
    router.preloadRoute({ to: "/roadmap" } as unknown as Parameters<typeof router.preloadRoute>[0]);
    router.preloadRoute({ to: "/changelog" } as unknown as Parameters<typeof router.preloadRoute>[0]);
    for (const p of posts.slice(0, 10)) {
      router.preloadRoute({ to: "/p/$id", params: { id: String(p.id) } } as unknown as Parameters<typeof router.preloadRoute>[0]);
    }
  }, [router, posts]);

  const [focused, setFocused] = useKeyNav(posts.length, {
    open: (i) => navigate({ to: "/p/$id", params: { id: String(posts[i]!.id) } }),
    vote: (i) => document.querySelector<HTMLButtonElement>(`[data-row-index="${i}"] [data-vote]`)?.click(),
    search: () => document.querySelector<HTMLInputElement>("header input")?.focus(),
    create: tryCompose,
  });

  const sort = search.sort ?? "trending";
  const signedIn = !!root.user;
  const canPost = signedIn && (root.workspace.whoCanPost !== "members" || root.user?.role !== "guest");
  const filtered = !!(search.q || search.status || search.board);

  function tryCompose() {
    if (!signedIn) {
      openSignIn({ type: "compose" });
      return;
    }
    if (!canPost) return;
    setComposing(true);
  }

  const rail = (
    <>
      <Button full arrow size="lg" onClick={tryCompose} className="brand-cta hidden lg:inline-flex">
        New post
      </Button>
      <div className="flex flex-col gap-0.5">
        <RailLabel>Boards</RailLabel>
        <RailItem active={!search.board} to="/feedback" search={{ ...search, board: undefined }} label="All posts" count={root.total} />
        {root.boards.map((b) => (
          <RailItem key={b.id} active={search.board === b.id} to="/feedback" search={{ ...search, board: search.board === b.id ? undefined : b.id }} label={b.name} count={b.count} />
        ))}
      </div>
      <div className="flex flex-col gap-0.5">
        <RailLabel>Roadmap</RailLabel>
        {roadmapStatuses(root.statuses)
          .filter((s) => s.kind !== "review")
          .map((s) => (
            <RailItem key={s.key} active={search.status === s.key} to="/feedback" search={{ ...search, status: search.status === s.key ? undefined : s.key }} label={s.label} color={s.color} count={root.statusCounts[s.key] ?? 0} />
          ))}
      </div>
    </>
  );

  return (
    <Shell rail={rail}>
      {chainBuild ? <SectionHeading title="Feedback" icon={ChatCircleIcon}>Ask a question, suggest a change or vote for an idea.</SectionHeading> : <h1 className="sr-only">Feedback board</h1>}
      <PublicPostNotice />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 sm:gap-[18px]">
          {(["trending", "top", "new"] as const).map((s) => (
            <Link
              key={s}
              to="/feedback"
              search={{ ...search, sort: s === "trending" ? undefined : s }}
              activeOptions={{ exact: true }}
              className={cn("rounded-sm py-3 text-[15px] capitalize outline-none focus-visible:ring-2 focus-visible:ring-ring/60", sort === s ? "font-semibold text-link underline underline-offset-8" : "text-muted-foreground hover:text-foreground")}
            >
              {s}
            </Link>
          ))}
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-3 text-xs text-faint tabular-nums">
          {search.q ? (
            <Link to="/feedback" search={{ ...search, q: undefined }} aria-label="Clear search" className="rounded-md border border-dashed border-input px-2 py-2 wrap-anywhere text-muted-foreground hover:text-foreground">
              “{search.q}” ×
            </Link>
          ) : null}
          <span className="hidden sm:inline">
            {total} {total === 1 ? "post" : "posts"}
          </span>
          {/* Below lg the rail drops under the feed, so posting needs its own button up here. */}
          <Button size="sm" arrow onClick={tryCompose} className="brand-cta font-sans lg:hidden">
            New post
          </Button>
        </div>
      </div>

      {posts.length === 0 && !optimisticPost ? (
        <EmptyBoard filtered={filtered} />
      ) : (
        <ol role="list" className="divide-y">
          {[...(optimisticPost ? [optimisticPost] : []), ...posts].map((p, i) => {
            const isOptimistic = "_optimistic" in p;
            const st = root.statuses.find((x) => x.key === p.status);
            const showStatus = st && st.kind !== "open";
            return (
              <li key={p.id} data-row-index={i} data-focused={focused === i || undefined} onMouseEnter={() => setFocused(i)}
                className={cn("group/row flex items-start gap-6 py-6 first:pt-2", isOptimistic && "opacity-60")}>
                <Link
                  to="/p/$id"
                  params={{ id: String(p.id) }}
                  className="flex min-w-0 flex-1 items-start gap-6"
                >
                  <span className="hidden w-8 shrink-0 pt-1 text-xs text-faint tabular-nums md:block">{sort === "trending" ? String(i + 1).padStart(2, "0") : ""}</span>
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex items-center gap-2 text-[14px] font-semibold tracking-[-0.01em] text-foreground/90 group-hover/row:text-foreground group-data-focused/row:text-foreground">
                      {p.pinned ? <PushPinIcon weight="fill" className="size-3.5 shrink-0 text-muted-foreground" /> : null}
                      <h2 className="min-w-0 text-base wrap-anywhere">{p.title}</h2>
                    </div>
                    {p.excerpt ? <p className="line-clamp-2 max-w-[68ch] text-sm/6 text-pretty text-muted-foreground">{p.excerpt}</p> : null}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-xs text-muted-foreground">
                      {showStatus ? <StatusLabel status={p.status} /> : null}
                      <span className="inline-flex items-center gap-1.5">
                        <ChatCircleIcon className="size-[13px] shrink-0 text-faint" />
                        <span className="tabular-nums">{p.commentCount}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-faint">
                        <Avatar name={p.author?.name ?? "?"} image={p.author?.image} size={16} />
                        {p.author?.name ?? "someone"}
                        <span>· {ago(p.createdAt)}</span>
                      </span>
                    </div>
                  </div>
                </Link>
                <VoteButton postId={p.id} count={p.voteCount} voted={p.voted} signedIn={signedIn} anonymousVoting={root.workspace.anonymousVoting} className="group-data-focused/row:border-input" />
              </li>
            );
          })}
        </ol>
      )}
      {posts.length > 0 && posts.length < total ? (
        <div className="flex justify-center pt-2">
          <Button variant="secondary" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? "Loading" : `Show more (${total - posts.length})`}
          </Button>
        </div>
      ) : null}

      <NewPostDialog
        open={composing}
        onOpenChange={(open) => { setComposing(open); if (!open) setRequestedBoard(undefined); }}
        boards={root.boards}
        defaultBoard={requestedBoard ?? search.board}
        signedIn={signedIn}
        onOptimisticPost={(p) => {
          if (p && root.user) setOptimisticPost({ ...p, author: { name: root.user.name, image: root.user.image } });
          else setOptimisticPost(p);
        }}
      />
    </Shell>
  );
}

function EmptyBoard({ filtered }: { filtered: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-10 text-center lg:py-20">
      <p className="text-lg font-medium">{filtered ? "No matching posts" : "No public posts yet"}</p>
      <p className="max-w-sm text-[15px] text-muted-foreground">{filtered ? "Try a different filter or start a new post." : "Choose New post to start the conversation."}</p>
      {filtered ? <Link to="/feedback" className="py-3 text-link underline underline-offset-4">Clear filters</Link> : null}
    </div>
  );
}
