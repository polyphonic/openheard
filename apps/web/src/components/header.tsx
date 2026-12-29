import { ListIcon, MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";
import { Link, useLoaderData, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import { Kbd } from "./bits";
import { isChainPortal } from "./help/portal-links";
import { WorkspaceLogo } from "./logo";
import { ThemeSwitch } from "./theme-switch";
import UserMenu from "./user-menu";
import { cn } from "@openheard/ui/lib/utils";

const links = [
  { to: "/help", label: "Help" },
  { to: "/feedback", label: "Feedback" },
  { to: "/roadmap", label: "Roadmap" },
  { to: "/changelog", label: "Changelog" },
] as const;

export default function Header() {
  const data = useLoaderData({ from: "__root__" });
  const { pathname } = useLocation();
  const helpHome = pathname === "/" || pathname === "/help" || pathname === "/help/";
  const current = helpHome || pathname.startsWith("/help/") ? "/help"
    : pathname.startsWith("/roadmap") ? "/roadmap"
    : pathname.startsWith("/changelog") ? "/changelog"
    : pathname.startsWith("/feedback") || pathname.startsWith("/p/") ? "/feedback" : null;
  const chain = !!data && isChainPortal(data.workspace);
  const searchHelp = current === "/help" || (chain && current !== "/feedback");
  const menu = useRef<HTMLDetailsElement>(null);
  const [mobileSearch, setMobileSearch] = useState(false);

  useEffect(() => {
    if (menu.current) menu.current.open = false;
    setMobileSearch(false);
  }, [pathname]);

  const visibleLinks = links.filter(({ to }) =>
    to === "/roadmap" ? data?.workspace.showRoadmap !== false : to === "/changelog" ? data?.workspace.showChangelog !== false : true,
  );

  return (
    <header className="portal-header sticky top-0 z-30 border-b bg-background">
      <div className="mx-auto flex h-16 w-full max-w-[1072px] items-center justify-between px-4 md:px-8">
        {mobileSearch && !helpHome ? (
          <MobileSearchBar help={searchHelp} onClose={() => setMobileSearch(false)} />
        ) : (
          <>
            <div className="flex h-full items-center gap-3 md:gap-4">
              <Link to="/" aria-label={chain ? "Chain Support home" : "Home"} className="flex min-h-11 min-w-11 items-center gap-2 whitespace-nowrap text-[15px] font-medium tracking-[-0.01em] text-foreground">
                <WorkspaceLogo size={chain ? 32 : 24} />
                <span className={chain ? (helpHome ? "inline" : "hidden min-[360px]:inline") : "hidden sm:inline"}>{chain ? <>Chain <span className="hidden text-muted-foreground min-[390px]:inline">Support</span></> : data?.workspace.name ?? "openheard"}</span>
              </Link>
              <span className="hidden h-4 w-px bg-input lg:block" aria-hidden />
              <nav aria-label="Main navigation" className="hidden h-full items-center gap-0.5 lg:flex">
                {visibleLinks.map(({ to, label }) => {
                  const active = current === to;
                  return (
                    <Link
                      key={to}
                      to={to}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group/nav inline-flex h-11 cursor-pointer items-center gap-[7px] rounded-md px-2.5 text-[15px] font-medium select-none transition-colors duration-150 hover:bg-accent/60",
                        active ? "text-foreground" : "text-faint hover:text-muted-foreground",
                      )}
                    >
                      <span className={cn("size-[5px] rounded-full transition-colors duration-200", active ? "bg-link" : "bg-transparent group-hover/nav:bg-input")} />
                      {label}
                    </Link>
                  );
                })}
              </nav>
            </div>
            <div className="flex items-center gap-1 sm:gap-2">
              {!helpHome ? (
                <>
                  <button
                    type="button"
                    onClick={() => setMobileSearch(true)}
                    className="mobile-search-button inline-flex size-11 items-center justify-center rounded-md text-faint hover:bg-accent hover:text-foreground md:hidden"
                    aria-label={searchHelp ? "Search help" : "Search feedback"}
                  >
                    <MagnifyingGlassIcon className="size-[18px]" />
                  </button>
                  <Search key={current} help={searchHelp} />
                </>
              ) : null}
              {data ? <ThemeSwitch workspaceId={data.workspace.id} fallback={data.workspace.theme === "light" ? "light" : "dark"} /> : null}
              <UserMenu />
              <details ref={menu} className="group lg:hidden" onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.currentTarget.open = false;
                  e.currentTarget.querySelector("summary")?.focus();
                }
              }}>
                <summary className="flex size-11 cursor-pointer list-none items-center justify-center rounded-md text-faint hover:bg-accent hover:text-foreground [&::-webkit-details-marker]:hidden">
                  <span className="sr-only">Navigation menu</span>
                  <ListIcon aria-hidden className="size-5 group-open:hidden" />
                  <XIcon aria-hidden className="hidden size-5 group-open:block" />
                </summary>
                <nav aria-label="Main navigation" className="absolute inset-x-0 top-full border-y bg-background px-4 py-2 shadow-sm">
                  {visibleLinks.map(({ to, label }) => (
                    <Link key={to} to={to} aria-current={current === to ? "page" : undefined}
                      onClick={() => { if (menu.current) menu.current.open = false; }}
                      className="flex h-11 items-center rounded-md px-3 text-base font-medium hover:bg-accent">
                      {label}
                    </Link>
                  ))}
                </nav>
              </details>
            </div>
          </>
        )}
      </div>
      {!helpHome ? (
        <noscript>
          <form method="get" action={searchHelp ? "/help" : "/feedback"} className="flex gap-2 px-4 pb-3 md:hidden">
            <input name="q" aria-label={searchHelp ? "Search help" : "Search posts"} className="h-11 min-w-0 flex-1 rounded-lg border bg-card px-3" />
            <button className="px-2 text-link">Search</button>
          </form>
        </noscript>
      ) : null}
    </header>
  );
}

function MobileSearchBar({ onClose, help }: { onClose: () => void; help: boolean }) {
  const navigate = useNavigate();
  const ref = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <form
      className="flex w-full items-center gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        navigate({ to: help ? "/help" : "/feedback", search: q ? { q } : {} });
        onClose();
      }}
    >
      <MagnifyingGlassIcon className="size-4 shrink-0 text-faint" />
      <input
        ref={ref}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        placeholder={help ? "Search help" : "Search posts"}
        aria-label={help ? "Search help" : "Search feedback posts"}
        className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-faint"
      />
      <button type="button" onClick={onClose} aria-label="Close search" className="inline-flex size-10 shrink-0 items-center justify-center rounded-md text-faint hover:bg-accent hover:text-foreground">
        <XIcon className="size-4" />
      </button>
    </form>
  );
}

function Search({ help }: { help: boolean }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const ref = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "/") {
        e.preventDefault();
        ref.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (pathname.startsWith("/login")) return null;

  return (
    <form
      method="get"
      action={help ? "/help" : "/feedback"}
      className="relative hidden md:block"
      onSubmit={(e) => {
        e.preventDefault();
        navigate({ to: help ? "/help" : "/feedback", search: q ? { q } : {} });
      }}
    >
      <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-2.5 size-[14px] -translate-y-1/2 text-faint" />
      <input
        ref={ref}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && (e.target as HTMLInputElement).blur()}
        name="q"
        placeholder={help ? "Search help" : "Search posts"}
        aria-label={help ? "Search help" : "Search feedback posts"}
        className="h-10 w-[170px] rounded-xl border bg-card pr-9 pl-8 text-sm text-foreground outline-none transition-colors placeholder:text-faint focus:border-ring/60 focus:ring-1 focus:ring-ring/40 xl:w-[220px]"
      />
      <Kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2">/</Kbd>
    </form>
  );
}
