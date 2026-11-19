import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

// Orange calls this when a web payment ends. We match it with the secret notif_token Orange gave us
// for that payment, then confirm the status directly with the Orange API before crediting anything.
const bodySchema = z.object({
  status: z.string().max(40).optional(),
  notif_token: z.string().min(8).max(200),
  txnid: z.string().max(200).optional(),
});

export const Route = createFileRoute("/api/public/mobile-money/orange")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.json().catch(() => null);
        const body = bodySchema.safeParse(raw);
        if (!body.success) return new Response("ignored", { status: 200 });
        try {
          const { syncPendingDeposit } = await import("@/lib/mobile-money.server");
          await syncPendingDeposit({ orangeNotifToken: body.data.notif_token });
        } catch (e) {
          console.error("[mobile-money] Orange callback check failed", e);
        }
        return new Response("ok", { status: 200 });
      },
    },
  },
});
