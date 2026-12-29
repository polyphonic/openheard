import { createFileRoute, Link, useLoaderData } from "@tanstack/react-router";

import { SupportLink } from "@/components/help/portal-links";
import { chainBuild, descriptionMeta, pageTitleMeta } from "@/lib/chain-brand";

export const Route = createFileRoute("/contact")({
  head: () => ({ meta: chainBuild ? [...pageTitleMeta("Contact"), ...descriptionMeta("Report a problem to Chain privately and find out what to include without sharing vault contents.")] : [{ title: "Contact Chain Support" }] }),
  component: Contact,
});

function Contact() {
  const { reportUrl, supportInbox } = useLoaderData({ from: "__root__" });
  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-12">
      <Link to="/" className="text-sm text-muted-foreground underline underline-offset-4">Chain Support</Link>
      <h1 className="mt-5 text-3xl font-semibold tracking-tight">Contact support</h1>
      <p className="mt-3 leading-7">Use the private form to report a problem. You don’t need an account. Include your device, app version and the steps that led to the problem.</p>
      <p className="mt-5 rounded-xl border bg-card p-4 leading-6">Use a made-up example. Never send passwords, recovery codes, sign-in links or anything from your vault.</p>
      {reportUrl ? <a href={reportUrl} referrerPolicy="no-referrer" className="mt-6 inline-flex min-h-11 items-center rounded-md bg-primary px-5 font-medium text-primary-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-4">Report privately</a> : null}
      {supportInbox ? <div className="mt-4"><SupportLink /></div> : null}
      <h2 className="mt-10 text-xl font-semibold">Have an idea?</h2>
      <p className="mt-2 leading-7">Search <Link to="/feedback" className="font-medium underline underline-offset-4">public feedback</Link> to find similar ideas before posting. Keep personal details out of public posts.</p>
    </main>
  );
}
