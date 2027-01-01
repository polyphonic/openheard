import { Dialog, DialogContent } from "@openheard/ui/components/dialog";
import { useLoaderData, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

import { AuthForm } from "@/components/auth-form";
import { WorkspaceLogo } from "@/components/logo";
import { chainBuild } from "@/lib/chain-brand";
import { closeSignIn, consumePendingAction, useSignInDialog } from "@/lib/pending-action";
import { toggleVote, addComment } from "@/functions/posts";

export function SignInDialog() {
  const root = useLoaderData({ from: "__root__" });
  const router = useRouter();
  const { open, action } = useSignInDialog();

  useEffect(() => {
    if (!root.user) return;
    replayPendingAction(router);
  }, [root.user, router]);

  const wsName = chainBuild ? "Chain Support" : root.workspace?.name ?? "openheard";
  const hasGoogle = root.googleSignIn;
  const handoff = chainBuild && typeof window !== "undefined" && action?.type === "compose" && location.pathname === "/feedback" &&
    (location.hash === "#chain-idea" || location.hash === "#chain-bug");
  const callbackURL = handoff ? `/feedback${location.hash}` :
    typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}${window.location.hash}` : "/";

  function cancel() {
    if (handoff) history.replaceState(history.state, "", location.pathname + location.search);
    closeSignIn();
  }

  async function onSuccess() {
    closeSignIn();
    await router.invalidate();
    await replayPendingAction(router);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) cancel(); }}>
      <DialogContent className="max-w-[min(380px,calc(100vw-2rem))]">
        {chainBuild ? <div className="flex justify-center"><WorkspaceLogo size={32} /></div> : null}
        <AuthForm
          wsName={wsName}
          hasGoogle={hasGoogle}
          hasEmail={root.emailSignIn}
          callbackURL={callbackURL}
          onSuccess={onSuccess}
        />
      </DialogContent>
    </Dialog>
  );
}

async function replayPendingAction(router: ReturnType<typeof useRouter>) {
  const action = consumePendingAction();
  if (!action) return;
  try {
    if (action.type === "vote") {
      await toggleVote({ data: { postId: action.postId } });
      router.invalidate();
    } else if (action.type === "comment" && action.body) {
      await addComment({ data: { postId: action.postId, body: action.body } });
      router.invalidate();
    } else if (action.type === "compose") {
      window.dispatchEvent(new CustomEvent("openheard:open-composer"));
    }
  } catch {
    // action replay failed — user is still signed in
  }
}
