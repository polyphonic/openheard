import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/email-test")({
  server: {
    handlers: {
      // A browser GET must never send email, even for an administrator.
      GET: () => new Response(null, { status: 404 }),
    },
  },
});
