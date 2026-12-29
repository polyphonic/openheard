export type FeedbackSearch = { board?: string; status?: string; q?: string; sort?: "top" | "new" };

export function readFeedbackSearch(s: Record<string, unknown>): FeedbackSearch {
  return {
    board: typeof s.board === "string" ? s.board : undefined,
    status: typeof s.status === "string" && s.status ? s.status : undefined,
    q: typeof s.q === "string" && s.q ? s.q : undefined,
    sort: s.sort === "top" || s.sort === "new" ? s.sort : undefined,
  };
}

export function readHelpQuery(value: unknown) {
  // TanStack parses version numbers such as ?q=4.1 as JSON numbers.
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return typeof value === "string" ? value.trim().slice(0, 120) || undefined : undefined;
}

export function readHomeSearch(s: Record<string, unknown>): { query?: string; feedback?: FeedbackSearch } {
  const feedback = readFeedbackSearch(s);
  // q was the board's search parameter before it moved. Home uses query so
  // old bookmarks still go to the board while new help searches stay here.
  return {
    query: readHelpQuery(s.query),
    feedback: Object.values(feedback).some((value) => value !== undefined) ? feedback : undefined,
  };
}
