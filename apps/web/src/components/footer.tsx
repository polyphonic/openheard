import { useLoaderData, useLocation } from "@tanstack/react-router";

import { chainBuild } from "@/lib/chain-brand";
import { Kbd } from "./bits";
import { SourceLink } from "./help/portal-links";

export default function Footer() {
  const data = useLoaderData({ from: "__root__" });
  const links = data?.links ?? { terms: "/terms", privacy: "/privacy" };
  const { pathname } = useLocation();
  const board = pathname === "/feedback" || pathname === "/feedback/";
  return (
    <footer className="mx-auto flex w-full max-w-[1072px] flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t px-4 pt-5 pb-6 md:px-8 text-xs text-faint">
      {board ? <span className="hidden items-center gap-4 md:flex">
        <span className="inline-flex items-center gap-1.5">
          <Kbd>j</Kbd>
          <Kbd>k</Kbd> move
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Kbd>v</Kbd> vote
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Kbd>c</Kbd> new post
        </span>
      </span> : null}
      {chainBuild ? (
        <span className="w-full text-center text-balance leading-5 text-muted-foreground">
          <a href="https://chainpasswords.com/" className="font-medium text-foreground hover:underline">Chain</a>
          {" · Open-source password manager for humans and agents"}
        </span>
      ) : !data || data.workspace.poweredBy ? (
        <span className="md:pl-4">
          Powered by{" "}
          <a href="https://github.com/Heilonng23/openheard" className="font-semibold text-muted-foreground hover:text-foreground">
            openheard
          </a>
        </span>
      ) : null}
      <SourceLink />
      <a href={links.privacy} className="text-faint hover:text-muted-foreground">
        Privacy
      </a>
      <a href={links.terms} className="text-faint hover:text-muted-foreground">
        Terms
      </a>
    </footer>
  );
}
