import { ArrowRightIcon, BookOpenIcon, CaretDownIcon, ChatCircleIcon, FileTextIcon, MagnifyingGlassIcon, MapTrifoldIcon, XIcon } from "@phosphor-icons/react";
import { Link, useLoaderData, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import { cn } from "@openheard/ui/lib/utils";
import { Kbd } from "@/components/bits";
import { searchHelp, type getHelpCenter } from "@/functions/help";
import { chainBuild, chainMark } from "@/lib/chain-brand";
import { readHelpQuery } from "@/lib/portal-search";
import { AskOnBoard, HelpIconBox, HelpLabel } from "./bits";
import { isChainPortal, SourceLink, SupportLink } from "./portal-links";

type HelpData = Awaited<ReturnType<typeof getHelpCenter>>;
type Hit = Awaited<ReturnType<typeof searchHelp>>[number];
type ArticleResults = { query: string; hits: Hit[]; failed?: boolean };

const PREVIEW = 5;
const faq = [
  {
    question: "How do I get help with a problem?",
    answer: "Use the private form under Contact support. Tell us your device and app version, what you tried and what happened. Leave out passwords, recovery codes and vault contents.",
    terms: "contact email bug error issue troubleshoot broken",
  },
  {
    question: "Where can I suggest an improvement?",
    answer: "Search the feedback board before starting a new post. If someone has already shared your idea, you can vote for it there. Feedback posts are public; keep personal details out of them.",
    terms: "feedback request feature ideas vote post suggest",
    to: "/feedback",
    label: "Browse feedback",
  },
] as const;

const updatesFaq = {
  question: "Where can I see what’s changed?",
  answer: "The changelog lists published releases. The roadmap shows the status of ideas. A roadmap item isn’t a release announcement.",
  terms: "update latest release version shipped roadmap changelog plan",
  to: "/changelog",
  label: "Read the changelog",
} as const;

type FAQ = (typeof faq)[number] | typeof updatesFaq;

export function HelpHome({ data, initialResults, query = "", updateQuery, landing = false }: { data: HelpData | null; initialResults?: ArticleResults | null; query?: string; updateQuery: (q: string | undefined) => void; landing?: boolean }) {
  const { workspace, user } = useLoaderData({ from: "__root__" });
  const router = useRouter();
  const chain = isChainPortal(workspace);
  const [draft, setDraft] = useState({ base: query, value: query });
  // A URL opened from history or another page takes precedence over a local draft.
  if (draft.base !== query) setDraft({ base: query, value: query });
  const value = draft.base === query ? draft.value : query;
  const searchingFor = readHelpQuery(value);
  const [results, setResults] = useState<ArticleResults | null>(initialResults ?? null);
  const [retry, setRetry] = useState(0);
  const canSearchArticles = !!data?.total;
  const current = results?.query === searchingFor ? results : null;
  const hits = current?.hits ?? [];
  const pending = !!searchingFor && canSearchArticles && !current;
  const showRoadmap = workspace.showRoadmap !== false;
  const showChangelog = workspace.showChangelog !== false;
  const questions = showRoadmap && showChangelog ? [...faq, updatesFaq] : faq;
  const matchedFaq = chain && searchingFor ? questions.filter(({ question, answer, terms }) => {
    const text = `${question} ${answer} ${terms}`.toLowerCase();
    return searchingFor.toLowerCase().split(/\s+/).every((word) => text.includes(word));
  }) : [];

  useEffect(() => {
    if (searchingFor === (query || undefined)) return;
    // The results stay mounted while the selected article is loading. Don't
    // let a delayed URL update navigate back to the results during that time.
    const href = router.latestLocation.href;
    const timer = setTimeout(() => {
      if (router.latestLocation.href === href && router.latestLocation.pathname === router.state.location.pathname) updateQuery(searchingFor);
    }, 300);
    const unsubscribe = router.subscribe("onBeforeNavigate", () => clearTimeout(timer));
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, [query, searchingFor, updateQuery, router]);

  useEffect(() => {
    if (!searchingFor || !canSearchArticles || current) return;
    let active = true;
    const timer = setTimeout(() => {
      searchHelp({ data: { q: searchingFor } })
        .then((hits) => { if (active) setResults({ query: searchingFor, hits }); })
        .catch(() => { if (active) setResults({ query: searchingFor, hits: [], failed: true }); });
    }, 180);
    return () => { active = false; clearTimeout(timer); };
  }, [searchingFor, canSearchArticles, retry, current]);

  function change(value: string) {
    setDraft({ base: query, value });
    if (readHelpQuery(value) !== searchingFor) setResults(null);
  }

  return (
    <main className="mx-auto flex w-full max-w-[1072px] flex-1 flex-col gap-9 px-5 pt-6 pb-10 md:gap-12 md:px-8 md:pt-9">
      <section aria-labelledby="help-title" className="text-center">
        <div className="mx-auto flex w-full max-w-[680px] flex-col items-center pt-4 md:pt-6">
          {chainBuild && landing ? (
            <img src={chainMark} alt="" width={112} height={112} className="mb-5 size-16 object-contain md:size-20" />
          ) : !chainBuild ? <div className="mb-3 text-sm font-medium">{workspace.name}</div> : null}
          <h1 id="help-title" className="text-4xl leading-[1.1] font-semibold tracking-[-0.045em] text-balance md:text-5xl">
            {landing ? "How can we help?" : chainBuild ? "Chain user guide" : "Help center"}
          </h1>
          <SearchBox value={value} onChange={change} firstHit={hits[0]} includeFaq={chain} />
          {chain && !searchingFor ? (
            <p className="mt-4 text-[15px] text-muted-foreground">
              Can’t find an answer? <Link to="/contact" className="font-medium text-link underline underline-offset-4">Contact support</Link>
            </p>
          ) : null}
        </div>
      </section>

      {searchingFor ? (
        <section aria-label="Search results" className="mx-auto w-full max-w-[680px]">
          <div role="status" className="text-sm text-muted-foreground">
            {pending ? "Searching articles…" : !current?.failed && data && (hits.length || matchedFaq.length)
              ? `${hits.length + matchedFaq.length} ${hits.length + matchedFaq.length === 1 ? "result" : "results"}` : null}
          </div>
          {current?.failed ? (
            <p role="alert" className="text-sm text-muted-foreground">
              Article search is unavailable. <button type="button" onClick={() => { setResults(null); setRetry((n) => n + 1); }} className="min-h-11 font-medium underline underline-offset-4">Try again</button>
            </p>
          ) : null}
          {!pending && !current?.failed && !hits.length && !matchedFaq.length ? (
            <p className="text-sm text-muted-foreground" role="status">
              {data ? `No matches for “${searchingFor}”. Try fewer words.` : "Articles are unavailable right now."}
            </p>
          ) : null}
          {hits.map((hit, index) => (
            <Link key={hit.id} to="/help/$slug" params={{ slug: hit.slug }} data-help-hit onKeyDown={(event) => {
              const rows = [...document.querySelectorAll<HTMLElement>("[data-help-hit]")];
              if (event.key === "ArrowDown") { event.preventDefault(); rows[index + 1]?.focus(); }
              if (event.key === "ArrowUp") { event.preventDefault(); (rows[index - 1] ?? document.getElementById("help-search-input"))?.focus(); }
            }} className="flex min-h-12 items-start gap-3 rounded-lg border-b px-2 py-3 outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring">
              <FileTextIcon aria-hidden className="mt-[3px] size-4 shrink-0 text-muted-foreground" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-base font-medium">{hit.title}</span>
                {hit.excerpt ? <span className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{hit.excerpt}</span> : null}
              </span>
              {hit.collection ? <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{hit.collection.title}</span> : null}
            </Link>
          ))}
          {matchedFaq.length ? <Questions items={matchedFaq} /> : null}
        </section>
      ) : null}

      <section aria-labelledby="browse-title">
        <h2 id="browse-title" className="mb-3 text-2xl font-semibold tracking-tight">{chainBuild ? "Browse by topic" : "Browse articles"}</h2>
        {data?.total ? <ArticleIndex data={data} /> : (
          <p className="border-y py-5 text-sm text-muted-foreground">
            {!data ? "Articles are unavailable right now." : "No articles have been published yet."}
            {data && user?.role === "admin" ? <> <Link to="/dashboard/help" className="font-medium text-link underline underline-offset-4">Manage articles</Link></> : null}
          </p>
        )}
      </section>

      <nav aria-label="Support shortcuts" className="grid grid-cols-2 gap-1 border-y py-1 sm:flex sm:items-center sm:justify-between">
        {landing ? <Shortcut to="/help" icon={BookOpenIcon}>Help center</Shortcut> : null}
        <Shortcut to="/feedback" icon={ChatCircleIcon}>Feedback</Shortcut>
        {showRoadmap ? <Shortcut to="/roadmap" icon={MapTrifoldIcon}>Roadmap</Shortcut> : null}
        {showChangelog ? <Shortcut to="/changelog" icon={FileTextIcon}>Changelog</Shortcut> : null}
      </nav>

      {chain && !searchingFor ? (
        <section aria-labelledby="faq-title">
          <h2 id="faq-title" className="mb-3 text-xl font-semibold tracking-[-0.02em]">Frequently asked questions</h2>
          <Questions items={questions} />
        </section>
      ) : null}

      <section aria-labelledby="contact-title" className="flex flex-col items-start justify-between gap-4 rounded-xl border bg-card p-5 sm:flex-row sm:items-center sm:p-6">
        <div>
          <h2 id="contact-title" className="text-lg font-semibold tracking-[-0.02em]">{chain ? "Contact support" : "Still need help?"}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{chain ? <Link to="/contact" className="underline underline-offset-4">Get help without posting in public.</Link> : "Ask the team on the feedback board."}</p>
          {!chain ? <div className="mt-3"><AskOnBoard /></div> : null}
        </div>
        {landing ? null : <SourceLink className="min-h-11 text-sm" />}
      </section>
    </main>
  );
}

function Shortcut({ to, icon: Icon, children }: { to: "/help" | "/feedback" | "/roadmap" | "/changelog"; icon: typeof BookOpenIcon; children: string }) {
  return (
    <Link to={to} className="flex min-h-12 items-center gap-2.5 rounded-md px-2 text-sm font-medium hover:bg-accent/50 focus-visible:outline-2 focus-visible:-outline-offset-2 sm:flex-1 sm:justify-center">
      <Icon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
      {children}
      <ArrowRightIcon aria-hidden className="hidden size-3 shrink-0 text-muted-foreground min-[360px]:inline" />
    </Link>
  );
}

function Questions({ items }: { items: readonly FAQ[] }) {
  return (
    <div className="divide-y border-y">
      {items.map((item) => (
        <details key={item.question} className="group">
          <summary data-help-hit className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            {item.question}
            <CaretDownIcon aria-hidden className="size-4 shrink-0 text-muted-foreground group-open:rotate-180" />
          </summary>
          <p className="mt-1 max-w-[70ch] pb-3 text-sm/6 text-muted-foreground">{item.answer}</p>
          {"to" in item ? <Link to={item.to} className="mb-2 inline-flex min-h-11 items-center text-sm font-medium text-link underline underline-offset-4">{item.label}</Link> : <SupportLink className="mb-2" />}
        </details>
      ))}
    </div>
  );
}

function ArticleIndex({ data }: { data: HelpData }) {
  return (
    <div className="flex flex-col border-t">
      <div className={cn("grid grid-cols-1 gap-x-14", data.collections.length + (data.uncategorised.length ? 1 : 0) > 1 && "md:grid-cols-2")}>
        {data.collections.map((c) => (
          <div key={c.id} className="grid grid-cols-[auto_1fr] content-start items-start gap-x-4 border-b py-6 md:py-8">
            <HelpIconBox name={c.icon} />
            <div className="flex min-w-0 flex-1 flex-col">
              <h3 className="flex items-baseline justify-between gap-3">
                <Link to="/help/collections/$slug" params={{ slug: c.slug }} className="text-[19px] font-semibold tracking-tight hover:underline hover:underline-offset-4">
                  {c.title}
                </Link>
              </h3>
              {c.description ? <p className="mt-0.5 text-[14px] text-muted-foreground">{c.description}</p> : null}
            </div>
            <div className="col-span-2 min-w-0 lg:col-span-1 lg:col-start-2">
              <ul className="mt-3 flex flex-col">
                {c.articles.slice(0, PREVIEW).map((a) => (
                  <li key={a.id}>
                    <Link to="/help/$slug" params={{ slug: a.slug }} className="group/a -mx-2 flex min-h-11 items-center justify-between gap-3 rounded-md px-2 text-[15px] text-foreground/90 hover:bg-accent/60 hover:text-foreground">
                      <span className="py-2 text-base leading-snug">{a.title}</span>
                      <ArrowRightIcon aria-hidden className="size-3.5 shrink-0 text-faint transition-transform duration-150 group-hover/a:translate-x-0.5 group-hover/a:text-muted-foreground motion-reduce:transition-none" />
                    </Link>
                  </li>
                ))}
              </ul>
              {c.articles.length > PREVIEW ? (
                <Link to="/help/collections/$slug" params={{ slug: c.slug }} className="mt-1.5 self-start text-[14px] text-link hover:underline hover:underline-offset-4">
                  View all {c.articles.length}
                </Link>
              ) : null}
            </div>
          </div>
        ))}
        {data.uncategorised.length ? (
          <div className="flex gap-4 border-b py-7 md:py-8">
            <HelpIconBox name="book" />
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[16px] font-semibold tracking-[-0.01em]">More articles</span>
                <span className="shrink-0 text-[12px] text-faint tabular-nums">{data.uncategorised.length}</span>
              </div>
              <ul className="mt-2 flex flex-col">
                {data.uncategorised.map((a) => (
                  <li key={a.id}>
                    <Link to="/help/$slug" params={{ slug: a.slug }} className="group/a -mx-2 flex min-h-11 items-center justify-between gap-3 rounded-md px-2 text-[15px] text-foreground/90 hover:bg-accent/60 hover:text-foreground">
                      <span className="py-2">{a.title}</span>
                      <ArrowRightIcon className="size-3.5 shrink-0 text-faint" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}
      </div>
      {data.popular.length ? (
        <div className="pt-7">
          <HelpLabel className="mb-2 text-lg font-semibold text-foreground">Quick links</HelpLabel>
          {data.popular.map((article) => (
            <Link key={article.slug} to="/help/$slug" params={{ slug: article.slug }} className="flex min-h-11 items-center gap-3 rounded-md px-2 text-sm hover:bg-accent/50 focus-visible:outline-2 focus-visible:-outline-offset-2">
              <FileTextIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">{article.title}</span>
              {article.collection ? <span className="hidden text-xs text-muted-foreground sm:inline">{article.collection}</span> : null}
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function SearchBox({ value, onChange, firstHit, includeFaq }: { value: string; onChange: (v: string) => void; firstHit?: Hit; includeFaq: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const [mac, setMac] = useState(false);

  useEffect(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.platform));
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing = target?.matches("input, textarea, select") || target?.isContentEditable;
      if ((event.key === "k" && (event.metaKey || event.ctrlKey)) || (event.key === "/" && !typing)) {
        event.preventDefault();
        event.stopPropagation();
        ref.current?.focus();
        ref.current?.select();
      }
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  return (
    <form role="search" method="get" action="/help" aria-label="Help search" className="relative mt-6 w-full" onSubmit={(event) => {
      event.preventDefault();
      if (firstHit) void navigate({ to: "/help/$slug", params: { slug: firstHit.slug } });
      else if (value.trim()) document.querySelector<HTMLElement>("[data-help-hit]")?.focus();
    }}>
      <MagnifyingGlassIcon aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
      <input
        id="help-search-input"
        name="q"
        ref={ref}
        value={value}
        maxLength={120}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            if (value) onChange("");
            else event.currentTarget.blur();
          }
          if (event.key === "ArrowDown" && value.trim()) {
            event.preventDefault();
            document.querySelector<HTMLElement>("[data-help-hit]")?.focus();
          }
        }}
        placeholder={includeFaq ? "Search guides and answers" : "Search articles"}
        aria-label={includeFaq ? "Search help articles and FAQs" : "Search help articles"}
        autoComplete="off"
        spellCheck={false}
        className="guide-search h-14 w-full rounded-2xl border border-input bg-card pr-12 pl-12 text-base text-foreground outline-none placeholder-shown:pr-3 placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring sm:h-16 sm:placeholder-shown:pr-15 md:text-lg"
      />
      {value ? (
        <button type="button" onClick={() => { onChange(""); ref.current?.focus(); }} aria-label="Clear search" className="absolute top-1/2 right-1 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2">
          <XIcon aria-hidden className="size-4" />
        </button>
      ) : (
        <Kbd className="pointer-events-none absolute top-1/2 right-3 hidden sm:inline-flex h-6 min-w-7 -translate-y-1/2 rounded-md px-1.5 text-xs">{mac ? "⌘K" : "/"}</Kbd>
      )}
    </form>
  );
}
