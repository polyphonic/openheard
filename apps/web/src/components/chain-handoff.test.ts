// @vitest-environment jsdom
import { createElement, useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NewPostDialog } from "./new-post-dialog";

const state = vi.hoisted(() => ({
  user: { role: "member" } as { role: string } | null,
  workspace: { whoCanPost: "anyone", requireApproval: true },
  post: vi.fn(() => new Promise(() => {})),
}));
vi.mock("@/lib/chain-brand", () => ({ chainBuild: true }));
vi.mock("@tanstack/react-router", () => ({
  useLoaderData: () => state, useNavigate: () => vi.fn(), useRouter: () => ({}),
}));
vi.mock("@/functions/posts", () => ({ createPost: state.post }));
vi.mock("@/functions/help", () => ({ searchHelp: vi.fn() }));
vi.mock("@/lib/status", () => ({ useStatuses: () => [] }));
vi.mock("@/lib/demo", () => ({ isDemo: () => false }));
vi.mock("./bits", () => ({ Kbd: "kbd" }));

const boards = [{ id: "bugs", name: "Bugs" }, { id: "features", name: "Ideas" }];
function Composer() {
  const [open, onOpenChange] = useState(false);
  return createElement(NewPostDialog, { open, onOpenChange, boards, signedIn: !!state.user });
}
function fill(detail: unknown) {
  const event = new CustomEvent("chain:public-draft", { cancelable: true, detail });
  act(() => { window.dispatchEvent(event); });
  return event.defaultPrevented;
}
beforeEach(() => {
  history.replaceState({}, "", "/feedback");
  state.user = { role: "member" };
  state.workspace.whoCanPost = "anyone";
  state.post.mockClear();
});
afterEach(cleanup);

it.each([["bug", "Bugs", "bugs"], ["idea", "Ideas", "features"]])("fills the %s draft without submitting", async (board, label, boardId) => {
  render(createElement(Composer));
  const body = "A fictional example for review.";
  expect(fill({ board, body })).toBe(true);
  const field = await screen.findByLabelText("Post details");
  expect((field as HTMLTextAreaElement).value).toBe(body);
  expect(screen.getByText(label)).toBeTruthy();
  expect(fill({ board, body: "Overwrite" })).toBe(false);
  expect(location.href).not.toContain("fictional");
  expect(state.post).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Post title"), { target: { value: "Demo" } });
  expect(state.post).not.toHaveBeenCalled();
  await act(async () => { fireEvent.click(screen.getByText("Send for review")); });
  expect(state.post).toHaveBeenCalledWith({ data: { title: "Demo", boardId, body, tags: [], attachments: [] } });
});

it("rejects private fields, invalid boards, oversized drafts, other pages and unauthorized users", () => {
  const { rerender } = render(createElement(Composer));
  const draft = { board: "bug", body: "A fictional example" };
  for (const extra of [{ email: "test@example.com" }, { specs: "Mac" }, { board: "other" }, { body: " " }, { body: "x".repeat(5001) }]) {
    expect(fill({ ...draft, ...extra })).toBe(false);
  }
  history.replaceState({}, "", "/help");
  expect(fill(draft)).toBe(false);
  history.replaceState({}, "", "/feedback");
  state.user = null;
  rerender(createElement(Composer));
  expect(fill(draft)).toBe(false);
  state.user = { role: "guest" };
  state.workspace.whoCanPost = "members";
  rerender(createElement(Composer));
  expect(fill(draft)).toBe(false);
  expect(state.post).not.toHaveBeenCalled();
});
