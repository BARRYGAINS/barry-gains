import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DEPOSIT_METHODS, normalizePhone, validateDeposit, type DepositMethod } from "@/lib/wallet";

type DepositInput = { amount: number; method: DepositMethod; phone: string };
type DepositResult = { ok: true; transactionId: string; redirectUrl: string | null } | { ok: false; error: string };

export const startMobileMoneyDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: DepositInput) => {
    const amount = Math.round(Number(input?.amount));
    const phone = normalizePhone(String(input?.phone ?? ""));
    const method = DEPOSIT_METHODS.find((m) => m.value === input?.method)?.value;
    if (!method) throw new Error("Choisissez Orange Money ou MTN Mobile Money.");
    const problem = validateDeposit(amount, phone);
    if (problem) throw new Error(problem);
    return { amount, phone, method };
  })
  .handler(async ({ data, context }): Promise<DepositResult> => {
    const { getMobileMoneyProvider } = await import("@/lib/mobile-money.server");
    const provider = getMobileMoneyProvider(data.method);
    const label = DEPOSIT_METHODS.find((m) => m.value === data.method)?.label ?? "Mobile Money";
    if (!provider) {
      return {
        ok: false,
        error: `Le paiement par ${label} n'est pas encore activé sur BARRY GAINS. Aucun montant n'a été prélevé.`,
      };
    }

    const { data: transactionId, error } = await context.supabase.rpc("start_deposit", {
      _amount: data.amount,
      _method: data.method,
      _account: data.phone,
    });
    if (error || !transactionId) return { ok: false, error: error?.message ?? "Recharge impossible." };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    try {
      const { getRequestUrl } = await import("@tanstack/react-start/server");
      const origin = getRequestUrl().origin;
      const started = await provider.requestPayment({
        reference: transactionId,
        amount: data.amount,
        phone: data.phone,
        origin,
      });
      await supabaseAdmin
        .from("transactions")
        .update({ provider_reference: started.providerReference, provider_token: started.providerToken ?? null })
        .eq("id", transactionId);
      return { ok: true, transactionId, redirectUrl: started.redirectUrl ?? null };
    } catch (e) {
      console.error("[mobile-money] payment request failed", e);
      await supabaseAdmin
        .from("transactions")
        .update({ status: "rejete", admin_note: "Demande de paiement refusée par l'opérateur", validated_at: new Date().toISOString() })
        .eq("id", transactionId)
        .eq("status", "en_attente");
      return { ok: false, error: `${label} n'a pas pu lancer le paiement. Aucun montant n'a été prélevé. Réessayez.` };
    }
  });

type RefreshResult = { confirmed: number; failed: number; pending: number };

/** Re-checks the signed-in member's pending top-ups with the operator; only the operator's answer credits the wallet. */
export const refreshMyDeposits = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<RefreshResult> => {
    const result: RefreshResult = { confirmed: 0, failed: 0, pending: 0 };
    const { data: rows, error } = await context.supabase
      .from("transactions")
      .select("id")
      .eq("user_id", context.userId)
      .eq("kind", "depot")
      .eq("status", "en_attente")
      .limit(5);
    if (error || !rows?.length) return result;

    const { syncPendingDeposit } = await import("@/lib/mobile-money.server");
    for (const row of rows) {
      try {
        const outcome = await syncPendingDeposit({ id: row.id });
        if (outcome === "success") result.confirmed++;
        else if (outcome === "failed") result.failed++;
        else result.pending++;
      } catch (e) {
        console.error("[mobile-money] status check failed", row.id, e);
        result.pending++;
      }
    }
    return result;
  });
