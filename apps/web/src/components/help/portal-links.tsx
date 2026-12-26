import { ArrowUpRightIcon, CodeIcon, EnvelopeSimpleIcon } from "@phosphor-icons/react";
import { Link, useLoaderData } from "@tanstack/react-router";

import { cn } from "@openheard/ui/lib/utils";

export const SUPPORT_EMAIL = "support@chainpasswords.com";
declare const __CHAIN_SOURCE_REVISION__: string;
const revision = typeof __CHAIN_SOURCE_REVISION__ === "string" ? __CHAIN_SOURCE_REVISION__ : "";
const SOURCE_URL = "https://github.com/polyphonic/openheard" + (revision ? `/tree/${revision}` : "");

export function isChainPortal(workspace: { id: string; name: string; website?: string | null }) {
  if (workspace.id === "default" || /^chain(?: support| passwords)?$/i.test(workspace.name.trim())) return true;
  if (!workspace.website) return false;
  try {
    const { hostname, protocol } = new URL(workspace.website);
    return ["https:", "http:"].includes(protocol) && ["chainpasswords.com", "www.chainpasswords.com", "support.chainpasswords.com"].includes(hostname);
  } catch {
    return false;
  }
}

export function SourceLink({ className, embedded = false }: { className?: string; embedded?: boolean }) {
  return (
    <a href={SOURCE_URL} target={embedded ? "_blank" : undefined} rel={embedded ? "noopener noreferrer" : undefined} className={cn("inline-flex items-center gap-1.5 rounded-sm font-semibold text-foreground underline decoration-link/50 underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-4", className)}>
      <CodeIcon aria-hidden className="size-4 shrink-0" />
      {embedded ? "Source (AGPL)" : "Corresponding source (AGPL)"}
    </a>
  );
}

export function SupportLink({ className }: { className?: string }) {
  const { supportInbox } = useLoaderData({ from: "__root__" });
  if (!supportInbox) return <Link to="/contact" className={cn("inline-flex min-h-11 items-center font-medium underline underline-offset-4", className)}>Report privately</Link>;
  return (
    <a href={`mailto:${SUPPORT_EMAIL}`} className={cn("inline-flex min-h-11 w-fit items-center gap-2 rounded-md text-sm font-medium text-link hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4", className)}>
      <EnvelopeSimpleIcon aria-hidden className="size-4 shrink-0" />
      {SUPPORT_EMAIL}
      <ArrowUpRightIcon aria-hidden className="size-3 shrink-0" />
    </a>
  );
}
