// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, it, vi } from "vitest";

import { AuthorName, Avatar } from "./bits";

vi.mock("@/lib/status", () => ({}));
afterEach(cleanup);

it("uses the account image, falls back to initials and retries a changed image", () => {
  const avatar = (image: string) => createElement(Avatar, { name: "Example Studio", image, size: 26 });
  const view = render(avatar("/old.png"));
  const photo = view.container.querySelector("img")!;
  expect(photo.getAttribute("src")).toBe("/old.png");
  fireEvent.error(photo);
  expect(screen.getByText("ES")).toBeTruthy();
  view.rerender(avatar("/new.png"));
  expect(view.container.querySelector("img")?.getAttribute("src")).toBe("/new.png");
});

it("shows the verification mark only with the server's publisher flag", () => {
  const author = { name: "Polyphonic" };
  const view = render(createElement(AuthorName, { author }));
  expect(screen.queryByRole("img")).toBeNull();
  view.rerender(createElement(AuthorName, { author: { ...author, official: true } }));
  expect(screen.getByRole("img", { name: "Verified publisher" })).toBeTruthy();
});
