import { useLoaderData } from "@tanstack/react-router";

import { chainBuild } from "@/lib/chain-brand";

export function postDetails(boardId?: string) {
  if (boardId === "bugs") return "What happened? What did you expect? How can we reproduce it?";
  if (boardId === "questions") return "What do you need help with?";
  return "What would you like to change and why?";
}

export function PublicPostNotice({ composing = false, official = false }: { composing?: boolean; official?: boolean }) {
  const { reportUrl } = useLoaderData({ from: "__root__" });
  if (!chainBuild) return null;
  return (
    <p className="text-sm leading-5 text-muted-foreground">
      <strong className="font-medium text-foreground">Public feedback.</strong>{" "}
      {official
        ? "You’re posting as Polyphonic. Leave out passwords, recovery codes and vault contents."
        : composing
        ? "Your name and photo may appear with your post. Leave out passwords, recovery codes and vault contents."
        : "Keep personal details out of posts and screenshots."}{" "}
      <a href={reportUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-link underline underline-offset-4">Report privately</a>
    </p>
  );
}
