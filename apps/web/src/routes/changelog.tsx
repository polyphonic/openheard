import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@openheard/ui/components/dialog";
import { Input } from "@openheard/ui/components/input";
import { Textarea } from "@openheard/ui/components/textarea";
import { ArrowRightIcon, NewspaperIcon, RssIcon, TrashIcon } from "@phosphor-icons/react";
import { Link, createFileRoute, useLoaderData, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@openheard/ui/components/button";
import { AuthorName } from "@/components/bits";
import { RailLabel, SectionHeading, Shell } from "@/components/shell";
import { ChangelogSkeleton, ErrorState } from "@/components/states";
import { deleteChangelog, listChangelog, saveChangelog } from "@/functions/changelog";
import { subscribeChangelog } from "@/functions/notifications";
import { searchPosts } from "@/functions/posts";
import { chainBuild, descriptionMeta, pageTitleMeta } from "@/lib/chain-brand";
import { cn } from "@openheard/ui/lib/utils";

export const Route = createFileRoute("/changelog")({
  loader: () => listChangelog(),
  head: () => ({
    meta: [
      ...pageTitleMeta("Changelog"),
      ...(chainBuild ? descriptionMeta("Read Chain release notes by version and date. Check which fixes and compatibility changes have shipped.") : []),
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ChangelogPage,
  errorComponent: ({ error }) => <ErrorState message={(error as Error)?.message} retry="/changelog" />,
  pendingComponent: ChangelogSkeleton,
});

type Entry = Awaited<ReturnType<typeof listChangelog>>[number];

function shortDate(d: Date | string | number) {
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function ChangelogPage() {
  const entries = Route.useLoaderData();
  const root = useLoaderData({ from: "__root__" });
  const router = useRouter();
  const admin = root.user?.role === "admin";
  const [editing, setEditing] = useState<Entry | null | "new">(null);
  const published = entries.filter((e) => e.publishedAt).length;

  const rail = (
    <>
      {admin ? (
        <Button full arrow size="lg" onClick={() => setEditing("new")}>
          New entry
        </Button>
      ) : (
        <Button full arrow size="lg" nativeButton={false} render={<Link to="/feedback" />} className="brand-cta">
          View feedback
        </Button>
      )}
      {entries.length > 0 ? (
      <section className="flex flex-col gap-2.5 px-2.5">
        <RailLabel>Get updates</RailLabel>
        {root.emailSignIn ? <p className="-mt-1 text-[13px] leading-[1.5] text-muted-foreground">Get release notes by email.</p> : null}
        {root.emailSignIn ? <SubscribeBox /> : null}
        <a href="/changelog.rss" className="inline-flex items-center gap-1.5 text-xs text-faint hover:text-muted-foreground">
          <RssIcon className="size-3.5" /> RSS feed
        </a>
      </section>
      ) : null}
    </>
  );

  return (
    <Shell rail={rail}>
      <SectionHeading title="Changelog" icon={NewspaperIcon}>
        {published ? "Release notes and compatibility changes by version." : "Release notes will appear here."}
      </SectionHeading>

      {entries.length === 0 ? (
        <div className="px-6 py-20 text-center">
          <p className="text-base text-muted-foreground">{admin ? "Choose New entry to write the first release note." : <>Looking for planned changes? <a className="text-link underline" href="/roadmap">See the roadmap</a>.</>}</p>
        </div>
      ) : (
        <div className="flex flex-col">
          {entries.map((e) => (
            <article key={e.id} id={`release-${e.id}`} className="flex scroll-mt-24 flex-col gap-4 border-t py-7 md:flex-row md:gap-8">
              <div className="flex shrink-0 flex-wrap items-center gap-2.5 md:w-24 md:flex-col md:items-start md:pt-1">
                {chainBuild && e.author ? <span className="text-xs font-medium text-muted-foreground"><AuthorName author={e.author} /></span> : null}
                <span className="text-[12px] text-faint tabular-nums">{shortDate(e.publishedAt ?? e.createdAt)}</span>
                {e.version ? <span className="inline-flex h-5 items-center rounded-md border border-input bg-secondary px-1.5 text-[12px] text-foreground tabular-nums">{e.version}</span> : null}
                {!e.publishedAt ? <span className="inline-flex h-5 items-center rounded-md border border-dashed border-input px-1.5 text-[11px] text-faint">Draft</span> : null}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="min-w-0 text-xl font-semibold tracking-tight wrap-anywhere"><a className="hover:underline" href={`#release-${e.id}`}>{e.title}</a></h2>
                  {admin ? (
                    <span className="flex shrink-0 gap-1">
                      <button type="button" onClick={() => setEditing(e)} className="rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground">
                        Edit
                      </button>
                      <button
                        type="button"
                        title="Delete"
                        onClick={() => confirm("Delete this entry?") && deleteChangelog({ data: { id: e.id } }).then(() => router.invalidate())}
                        className="inline-flex size-6 items-center justify-center rounded-md text-faint hover:bg-accent hover:text-foreground"
                      >
                        <TrashIcon className="size-3.5" />
                      </button>
                    </span>
                  ) : null}
                </div>
                {e.body ? <ReleaseBody entry={e} /> : null}
                {e.posts.length ? (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="mr-1 text-xs text-faint">Shipped from</span>
                    {e.posts.map((p) => (
                      <Link
                        key={p.id}
                        to="/p/$id"
                        params={{ id: String(p.id) }}
                        className="inline-flex h-[24px] items-center gap-1.5 rounded-full border border-input pr-2.5 pl-2 text-xs text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
                      >
                        <span className="size-1.5 rounded-full bg-status-shipped" />
                        {p.title}
                      </Link>
                    ))}
                  </div>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}

      {admin ? <EntryDialog entry={editing} onClose={() => setEditing(null)} /> : null}
    </Shell>
  );
}

function ReleaseBody({ entry }: { entry: Entry }) {
  // Keep editorial copy plain text. Only turn the matching CLI source line into a link.
  const url = `https://github.com/polyphonic/chain/releases/tag/v${entry.version}`;
  const linked = chainBuild && entry.version && /^\d+\.\d+\.\d+(-[a-z0-9.-]+)?$/i.test(entry.version)
    && (entry.body === url || entry.body.endsWith(`\n${url}`));
  return (
    <div className="text-base leading-relaxed whitespace-pre-wrap wrap-anywhere text-foreground/90">
      {linked ? entry.body.slice(0, -url.length).trimEnd() : entry.body}
      {linked ? <a className="mt-3 block w-fit text-link underline underline-offset-4" href={url}>View {entry.version} on GitHub</a> : null}
    </div>
  );
}

function SubscribeBox() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (sent) return <p className="text-[13px] leading-[1.5] text-foreground" aria-live="polite">Check your inbox for a link to confirm.</p>;
  return (
    <>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await subscribeChangelog({ data: { email } });
            setSent(true);
          } catch (err) {
            const msg = err instanceof Error ? err.message : "";
            setError(msg.includes("valid email") ? "Enter a valid email" : msg || "Could not subscribe");
          } finally {
            setBusy(false);
          }
        }}
        className="flex h-[34px] items-center gap-1.5 rounded-lg border border-input bg-card pr-1 pl-2.5 focus-within:border-ring/60"
      >
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
          aria-label="Email address"
          aria-invalid={error ? true : undefined}
          className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-faint"
        />
        <button type="submit" disabled={busy} className="inline-flex size-[26px] items-center justify-center rounded-md bg-accent text-foreground hover:bg-input disabled:opacity-50" aria-label="Subscribe">
          <ArrowRightIcon weight="bold" className="size-3" />
        </button>
      </form>
      {error ? <p className="-mt-1 text-xs text-destructive" role="alert">{error}</p> : null}
    </>
  );
}

function EntryDialog({ entry, onClose }: { entry: Entry | null | "new"; onClose: () => void }) {
  const router = useRouter();
  const e = entry === "new" ? null : entry;
  const [title, setTitle] = useState("");
  const [version, setVersion] = useState("");
  const [body, setBody] = useState("");
  const [posts, setPosts] = useState<{ id: number; title: string }[]>([]);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<{ id: number; title: string }[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setTitle(e?.title ?? "");
    setVersion(e?.version ?? "");
    setBody(e?.body ?? "");
    setPosts(e?.posts ?? []);
    setQ("");
  }, [entry]);

  useEffect(() => {
    if (!q.trim()) return setResults([]);
    const t = setTimeout(() => searchPosts({ data: { q } }).then(setResults), 150);
    return () => clearTimeout(t);
  }, [q]);

  async function save(publish: boolean) {
    setBusy(true);
    try {
      await saveChangelog({ data: { id: e?.id, title, version, body, postIds: posts.map((p) => p.id), publish } });
      await router.invalidate();
      onClose();
      toast.success(publish ? "Published. Linked posts are marked shipped." : "Saved as draft");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={entry !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl rounded-xl border-input bg-card">
        <DialogHeader>
          <DialogTitle>{e ? "Edit entry" : "New changelog entry"}</DialogTitle>
          <DialogDescription>Publishing marks every linked post as shipped and notifies its voters.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-[minmax(0,1fr)_120px] gap-2">
          <Input placeholder="What shipped" value={title} onChange={(ev) => setTitle(ev.target.value)} aria-label="Entry title" className="h-10 text-[14px] font-semibold" />
          <Input placeholder="v0.4.0" value={version} onChange={(ev) => setVersion(ev.target.value)} aria-label="Version" className="h-10 tabular-nums" />
        </div>
        <Textarea placeholder="Why it matters, in a few sentences." value={body} onChange={(ev) => setBody(ev.target.value)} aria-label="Entry body" className="min-h-36" />
        <div className="flex flex-col gap-2">
          <span className="text-xs text-muted-foreground">Posts this closes</span>
          <div className="flex flex-wrap gap-1.5">
            {posts.map((p) => (
              <button key={p.id} type="button" onClick={() => setPosts((ps) => ps.filter((x) => x.id !== p.id))} className="inline-flex h-6 items-center gap-1 rounded-md border bg-accent px-2 text-xs" title="Remove">
                {p.title} <span className="text-muted-foreground">×</span>
              </button>
            ))}
          </div>
          <Input placeholder="Search posts to link" value={q} onChange={(ev) => setQ(ev.target.value)} aria-label="Search posts to link" />
          {results.length ? (
            <div className="flex max-h-40 flex-col overflow-auto rounded-md border">
              {results
                .filter((r) => !posts.some((p) => p.id === r.id))
                .map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setPosts((ps) => [...ps, r]);
                      setQ("");
                    }}
                    className={cn("border-b px-3 py-2 text-left text-sm transition-colors last:border-b-0 hover:bg-accent")}
                  >
                    {r.title}
                  </button>
                ))}
            </div>
          ) : null}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="secondary" disabled={busy || title.trim().length < 3} onClick={() => save(false)}>
            Save draft
          </Button>
          <Button arrow disabled={busy || title.trim().length < 3} onClick={() => save(true)}>
            Publish
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
