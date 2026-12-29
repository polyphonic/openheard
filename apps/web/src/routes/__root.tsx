import { Toaster } from "@openheard/ui/components/sonner";
import { HeadContent, Outlet, Scripts, createRootRouteWithContext, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";

import Footer from "../components/footer";
import Header from "../components/header";
import Logo from "../components/logo";
import { SignInDialog } from "../components/sign-in-dialog";

import { getWorkspace } from "../functions/workspace";
import { chainBuild, chainOrigin, chainPreview, publicCanonical } from "../lib/chain-brand";
import { officialWidgetSrc } from "../lib/official-widget";
import type { MissingWorkspace } from "../lib/session";
import { brandForeground, themeScript, useVisitorTheme } from "../lib/visitor-theme";
import appCss from "../index.css?url";
import geistLatinFont from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";

export interface RouterAppContext {}

const VITE_ENV = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};
const OPENPANEL_CLIENT_ID = VITE_ENV.VITE_OPENPANEL_CLIENT_ID;
// Self-hosted or cloud OpenPanel. Script and ingest both live under this origin.
const OPENPANEL_URL = (VITE_ENV.VITE_OPENPANEL_URL ?? "https://openpanel.dev").replace(/\/$/, "");

export const Route = createRootRouteWithContext<RouterAppContext>()({
  loader: () => getWorkspace(),
  head: ({ loaderData, matches }) => {
    // The widget runs inside other people's apps; it never loads our analytics.
    const embedded = matches.some((m) => (m.routeId as string) === "/widget");
    const title = chainBuild ? "Chain Support" : loaderData ? `${loaderData.workspace.name} · feedback` : "openheard";
    const description = loaderData?.workspace.tagline ?? "Open source feedback board.";
    // A self-hoster's own share image; its size is theirs to know, so no hints.
    const ogImage = chainBuild ? `${chainOrigin}/og/support.png` : loaderData?.ogImage;
    const leaf = matches.at(-1);
    const canonical = chainBuild ? publicCanonical(leaf?.pathname ?? "/") : undefined;
    const privatePage = chainPreview || (chainBuild && (!canonical || leaf?.pathname === "/contact" || leaf?.status === "notFound"));
    const logo = loaderData?.workspace.logoUrl;
    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        ...(privatePage ? [{ name: "robots", content: "noindex, nofollow" }] : []),
        { title },
        { name: "description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: chainBuild ? "Chain Support" : loaderData?.workspace.name ?? "openheard" },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        ...(chainBuild ? [
          { property: "og:url", content: canonical ?? `${chainOrigin}/` },
          { property: "og:image:width", content: "1200" },
          { property: "og:image:height", content: "630" },
          { property: "og:image:type", content: "image/png" },
          { property: "og:image:alt", content: "Chain Support" },
          { name: "twitter:image:alt", content: "Chain Support" },
        ] : []),
        ...(ogImage
          ? [{ property: "og:image", content: ogImage }]
          : [
              { property: "og:image", content: "https://openheard.com/og.jpg" },
              { property: "og:image:width", content: "1200" },
              { property: "og:image:height", content: "630" },
            ]),
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: ogImage || "https://openheard.com/og.jpg" },
      ],
      links: [
      ...(canonical ? [{ rel: "canonical", href: canonical }] : []),
      { rel: "preload", href: geistLatinFont, as: "font", type: "font/woff2", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: appCss },
      chainBuild ? { rel: "icon", type: "image/png", sizes: "64x64", href: "/favicon.png" }
        : logo ? { rel: "icon", href: logo } : { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
    // Analytics only when a client id is set at build time, so self-hosters send nothing by default.
    scripts: OPENPANEL_CLIENT_ID && !embedded
      ? [
          { src: `${OPENPANEL_URL}/op1.js`, defer: true, async: true },
          {
            children: `window.op=window.op||function(){(window.op.q=window.op.q||[]).push(arguments)};window.op('init',${JSON.stringify({ clientId: OPENPANEL_CLIENT_ID, apiUrl: `${OPENPANEL_URL}/api`, trackScreenViews: true, trackOutgoingLinks: true, trackAttributes: true })});`,
          },
        ]
      : [],
    };
  },
  component: RootDocument,
  notFoundComponent: ({ data }) => {
    const missing = data as MissingWorkspace | undefined;
    if (!chainBuild && missing?.missingWorkspace) return <NoBoard {...missing} />;
    return (
      <main className="mx-auto max-w-3xl px-8 py-24 text-center">
        <h1 className="text-xl font-semibold">Nothing here</h1>
        <p className="mt-2 text-muted-foreground">That page or workspace does not exist.</p>
        <a href="/feedback" className="mt-6 inline-block text-sm text-link hover:underline">
          Back to the board
        </a>
      </main>
    );
  },
});

// A subdomain with no workspace behind it.
function NoBoard({ missingWorkspace, rootDomain, signedIn }: MissingWorkspace) {
  const home = `https://${rootDomain ?? "openheard.com"}`;
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-24 text-center">
      <a href={home} aria-label="openheard home" className="mb-3">
        <Logo size={32} />
      </a>
      <h1 className="text-xl font-semibold">There is no board here yet</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        Nobody has made a workspace at {missingWorkspace}.{rootDomain ?? "openheard.com"} yet.
      </p>
      <div className="mt-3 flex items-center gap-5 text-sm font-medium">
        {signedIn ? (
          <a href={`${home}/new?slug=${encodeURIComponent(missingWorkspace)}`} className="text-link hover:underline">
            Create this workspace
          </a>
        ) : null}
        <a href={home} className="text-muted-foreground hover:text-foreground">
          Go to {rootDomain ?? "openheard.com"}
        </a>
      </div>
    </main>
  );
}

const BARE_PAGES = ["/login", "/reset-password", "/join/", "/new", "/welcome", "/start", "/widget"];

function RootDocument() {
  const data = Route.useLoaderData();
  const pathname = useRouterState({ select: (s) => (s.resolvedLocation ?? s.location).pathname });
  const admin = pathname.startsWith("/dashboard");
  // /landing previews the marketing page anywhere; on the cloud root domain
  // the marketing page is the home page.
  const marketing = !chainBuild && (pathname === "/landing" || (!!data?.marketing && pathname === "/"));
  // Our own feedback widget, added after hydration so it never blocks the page.
  const feedbackWidget = data && !chainBuild ? officialWidgetSrc({ marketing: !!data.marketing, rootDomain: data.rootDomain, pathname }) : null;
  useEffect(() => {
    if (!feedbackWidget || document.getElementById("openheard-official-widget")) return;
    const script = document.createElement("script");
    script.id = "openheard-official-widget";
    script.src = feedbackWidget;
    script.async = true;
    document.body.appendChild(script);
  }, [feedbackWidget]);
  const bare = BARE_PAGES.some((p) => pathname === p || pathname.startsWith(p));
  // The embedded widget takes its theme from the loader, which settles "auto"
  // against the visitor's system; dark when it does not say.
  const widget = pathname.startsWith("/widget");
  const widgetTheme = useRouterState({ select: (s) => ((s.resolvedLocation ?? s.location).search as { theme?: string }).theme });
  // Public pages follow the visitor's saved light / dark / auto choice, or
  // the workspace theme when they have not picked one.
  const visitorPage = !widget && !admin && !marketing;
  const workspaceTheme = data?.workspace.theme === "light" ? "light" : "dark";
  const visitor = useVisitorTheme(data?.workspace.id ?? "", workspaceTheme, visitorPage && !!data);
  const theme = widget ? (pathname === "/widget" && widgetTheme === "light" ? "" : "dark") : visitorPage ? (visitor.dark ? "dark" : "") : "dark";
  // Chain has separate light and dark gold tokens. Don't pin both to light gold.
  const usePalette = chainBuild && (!data?.workspace.accent || data.workspace.accent.toLowerCase() === "#735819");
  const accentColor = !admin && !usePalette ? data?.workspace.accent : null;
  const accent = accentColor
    ? ({ "--link": accentColor, "--ring": accentColor, "--link-foreground": brandForeground(accentColor) } as React.CSSProperties)
    : undefined;
  // No loader data means the root loader found no workspace for this host;
  // the outlet holds the not-found page and nothing else has a workspace to read.
  if (!data) {
    return (
      <html lang="en" className="dark">
        <head>
          <HeadContent />
        </head>
        <body>
          <div className="flex min-h-svh flex-col">
            <Outlet />
          </div>
          <Scripts />
        </body>
      </html>
    );
  }
  return (
    // The head script may change the class before hydration, so React is
    // told not to flag the difference on <html>.
    <html lang="en" className={theme} style={accent} data-chain={chainBuild ? "" : undefined} data-brand={accentColor && visitorPage ? "" : undefined} suppressHydrationWarning>
      <head>
        {visitorPage ? <script dangerouslySetInnerHTML={{ __html: themeScript(data.workspace.id, workspaceTheme) }} /> : null}
        <HeadContent />
      </head>
      <body>
        {admin ? (
          <div className="h-dvh overflow-hidden">
            <Outlet />
          </div>
        ) : marketing ? (
          <Outlet />
        ) : bare ? (
          <div className="flex min-h-svh flex-col">
            <Outlet />
          </div>
        ) : (
          <div className="flex min-h-svh flex-col">
            <Header />
            <div className="flex flex-1 flex-col">
              <Outlet />
            </div>
            <Footer />
          </div>
        )}
        <SignInDialog />
        <Toaster position="bottom-right" />
        <Scripts />
      </body>
    </html>
  );
}
