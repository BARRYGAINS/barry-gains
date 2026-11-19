import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

// MTN calls this when a payment request changes. The body is never trusted:
// it only triggers a status check made directly against the MTN API.
const refSchema = z.string().uuid();

async function handle(request: Request) {
  const ref = refSchema.safeParse(new URL(request.url).searchParams.get("ref"));
  if (!ref.success) return new Response("ignored", { status: 200 });
  try {
    const { syncPendingDeposit } = await import("@/lib/mobile-money.server");
    await syncPendingDeposit({ id: ref.data });
  } catch (e) {
    console.error("[mobile-money] MTN callback check failed", e);
  }
  return new Response("ok", { status: 200 });
}

export const Route = createFileRoute("/api/public/mobile-money/mtn")({
  server: {
    handlers: {
      POST: ({ request }) => handle(request),
      PUT: ({ request }) => handle(request),
    },
  },
});
