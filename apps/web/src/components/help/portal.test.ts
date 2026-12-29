// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from "@tanstack/react-router";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import Footer from "@/components/footer";
import { getHelpCenter, searchHelp } from "@/functions/help";
import { readFeedbackSearch } from "@/lib/portal-search";
import { Route as Home } from "@/routes/index";
import { Route as Help } from "@/routes/help.index";

vi.mock("@/functions/help", () => ({ getHelpCenter: vi.fn(), searchHelp: vi.fn() }));

function portal(entry: string, loadArticle?: () => Promise<void>) {
  const root = createRootRoute({
    loader: () => ({ workspace: { id: "default", name: "Chain" }, supportInbox: true }),
    component: () => createElement("div", null, createElement(Outlet), createElement(Footer)),
  });
  const feedback = createRoute({ getParentRoute: () => root, path: "/feedback", validateSearch: readFeedbackSearch, component: () => "Feedback board" });
  const article = createRoute({ getParentRoute: () => root, path: "/help/$slug", loader: loadArticle, component: () => "Article detail" });
  const collection = createRoute({ getParentRoute: () => root, path: "/help/collections/$slug" });
  const routeTree = root.addChildren([
    Home.update({ id: "/", path: "/", getParentRoute: () => root } as never),
    Help.update({ id: "/help/", path: "/help/", getParentRoute: () => root } as never),
    feedback, article, collection,
  ]);
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [entry] }) });
  render(createElement(RouterProvider, { router }));
  return router;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
  vi.mocked(getHelpCenter).mockResolvedValue({ total: 0, popular: [], collections: [], uncategorised: [] });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("support portal", () => {
  it("renders a useful help-first home even before articles are published", async () => {
    const router = portal("/");
    await screen.findByRole("heading", { name: "How can we help?" });
    const main = screen.getByRole("main");
    expect(within(main).getByText("No articles have been published yet.")).toBeTruthy();
    expect(within(main).getByRole("link", { name: "Help center" }).getAttribute("href")).toBe("/help");
    expect(within(main).getByRole("link", { name: "Feedback" }).getAttribute("href")).toBe("/feedback");
    expect(within(main).getByRole("link", { name: "Roadmap" }).getAttribute("href")).toBe("/roadmap");
    expect(within(main).getByRole("link", { name: "Changelog" }).getAttribute("href")).toBe("/changelog");
    expect(within(main).getByRole("link", { name: "Get help without posting in public." }).getAttribute("href")).toBe("/contact");
    expect(within(main).getAllByRole("link", { name: "support@chainpasswords.com" })[0]?.getAttribute("href")).toBe("mailto:support@chainpasswords.com");
    expect(within(screen.getByRole("contentinfo")).getByRole("link", { name: "Corresponding source (AGPL)" }).getAttribute("href")).toBe("https://github.com/polyphonic/openheard");
    const input = screen.getByRole("textbox", { name: "Search help articles and FAQs" });
    const form = screen.getByRole("search", { name: "Help search" });
    expect(form.getAttribute("method")).toBe("get");
    expect(form.getAttribute("action")).toBe("/help");
    expect(input.getAttribute("name")).toBe("q");
    fireEvent.change(input, { target: { value: "email" } });
    expect(await screen.findByText("How do I get help with a problem?")).toBeTruthy();
    expect(screen.queryByText("Where can I suggest an improvement?")).toBeNull();
    await waitFor(() => expect(router.state.location.searchStr).toBe("?query=email"));
    expect(searchHelp).not.toHaveBeenCalled();
  });

  it("sends old board-filter links to feedback without asking for articles", async () => {
    const router = portal("/?board=ideas&status=planned&q=login&sort=top");
    await screen.findByText("Feedback board");
    expect(router.state.location.pathname).toBe("/feedback");
    expect(router.state.location.search).toMatchObject({ board: "ideas", status: "planned", q: "login", sort: "top" });
    expect(getHelpCenter).not.toHaveBeenCalled();
  });

  it.each(["/", "/help"])("keeps a slow article open after a quick search result click on %s", async (entry) => {
    vi.mocked(getHelpCenter).mockResolvedValue({ total: 1, popular: [], uncategorised: [], collections: [] });
    vi.mocked(searchHelp).mockResolvedValue([{
      id: 1, slug: "example-guide", title: "Example guide", excerpt: "A test article", collection: null,
    }]);
    const router = portal(entry, () => new Promise(resolve => setTimeout(resolve, 400)));
    const input = await screen.findByRole("textbox", { name: "Search help articles and FAQs" });
    fireEvent.change(input, { target: { value: "example" } });
    fireEvent.click(await screen.findByRole("link", { name: /Example guide/ }));
    await screen.findByText("Article detail");
    expect(router.state.location.pathname).toBe("/help/example-guide");
  });

  it("shows published collections and opens a native article result from /help", async () => {
    const article = { id: 1, slug: "example-guide", title: "Example guide", excerpt: "A test article", collectionId: 1, updatedAt: new Date("2026-01-01T00:00:00Z") };
    vi.mocked(getHelpCenter).mockResolvedValue({ total: 1, popular: [], uncategorised: [], collections: [
      { id: 1, slug: "example-collection", title: "Example collection", description: null, icon: null, articles: [article] },
    ] });
    vi.mocked(searchHelp).mockResolvedValue([{ ...article, collection: null }]);
    const router = portal("/help?q=example");
    await screen.findByRole("heading", { name: "Help center" });
    expect(screen.getByRole("link", { name: "Example collection" }).getAttribute("href")).toBe("/help/collections/example-collection");
    expect(within(screen.getByRole("main")).getByRole("link", { name: "Corresponding source (AGPL)" }).getAttribute("href")).toBe("https://github.com/polyphonic/openheard");
    const results = screen.getByRole("region", { name: "Search results" });
    expect((await within(results).findByRole("link", { name: /Example guide/ })).getAttribute("href")).toBe("/help/example-guide");
    expect(searchHelp).toHaveBeenCalledWith({ data: { q: "example" } });
    fireEvent.submit(screen.getByRole("search", { name: "Help search" }));
    await screen.findByText("Article detail");
    expect(router.state.location.pathname).toBe("/help/example-guide");
  });
});
