// Server-only: talks to Orange Money Guinée (Web Payment) and MTN MoMo Guinée (Collection).
// Never import from browser code. Env vars are read inside functions (Worker injects them per request).
import type { DepositMethod } from "@/lib/wallet";

export type CollectionRequest = {
  /** Our transaction id (uuid), sent to the operator so its confirmation can be matched back. */
  reference: string;
  amount: number;
  phone: string;
  /** Public origin of the app, used for callback / return URLs. */
  origin: string;
};

export type CollectionStart = {
  providerReference: string;
  /** Secret token the operator echoes back in its notification (Orange). */
  providerToken?: string | undefined;
  /** Page where the member finishes the payment (Orange). */
  redirectUrl?: string | undefined;
};

export type PendingDeposit = { id: string; amount: number; provider_reference: string | null };
export type DepositOutcome = "pending" | "success" | "failed";

export interface MobileMoneyProvider {
  requestPayment(req: CollectionRequest): Promise<CollectionStart>;
  checkStatus(tx: PendingDeposit): Promise<DepositOutcome>;
}

const env = (k: string) => (process.env[k] ?? "").trim();

/** Guinean numbers: keep digits, add the 224 country code when the member typed a local 9-digit number. */
export function toMsisdn(phone: string): string {
  const digits = phone.replace(/\D/g, "").replace(/^00/, "");
  return digits.length === 9 ? `224${digits}` : digits;
}

/* ---------------------------------- MTN ---------------------------------- */

export type MtnStatus = { status?: string; amount?: string | number };

/** Only a SUCCESSFUL payment for exactly the requested amount credits the wallet. */
export function mtnOutcome(json: MtnStatus, expectedAmount: number): DepositOutcome {
  const status = String(json.status ?? "").toUpperCase();
  if (status === "SUCCESSFUL") return Number(json.amount) === expectedAmount ? "success" : "failed";
  if (status === "FAILED" || status === "REJECTED" || status === "TIMEOUT") return "failed";
  return "pending";
}

function mtnConfig() {
  const subscriptionKey = env("MTN_MOMO_SUBSCRIPTION_KEY");
  const apiUser = env("MTN_MOMO_API_USER");
  const apiKey = env("MTN_MOMO_API_KEY");
  if (!subscriptionKey || !apiUser || !apiKey) return null;
  const targetEnv = env("MTN_MOMO_TARGET_ENVIRONMENT") || "mtnguineaconakry";
  const baseUrl = (env("MTN_MOMO_BASE_URL") || "https://proxy.momoapi.mtn.com").replace(/\/$/, "");
  return { subscriptionKey, apiUser, apiKey, targetEnv, baseUrl, currency: targetEnv === "sandbox" ? "EUR" : "GNF" };
}

async function mtnToken(c: NonNullable<ReturnType<typeof mtnConfig>>) {
  const res = await fetch(`${c.baseUrl}/collection/token/`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${c.apiUser}:${c.apiKey}`)}`,
      "Ocp-Apim-Subscription-Key": c.subscriptionKey,
    },
  });
  if (!res.ok) throw new Error(`MTN token ${res.status}: ${await res.text()}`);
  const json = (await res.json()) as { access_token?: string };
  if (!json.access_token) throw new Error("MTN token missing");
  return json.access_token;
}

function mtnProvider(c: NonNullable<ReturnType<typeof mtnConfig>>): MobileMoneyProvider {
  return {
    async requestPayment(req) {
      const token = await mtnToken(c);
      const res = await fetch(`${c.baseUrl}/collection/v1_0/requesttopay`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Reference-Id": req.reference,
          "X-Target-Environment": c.targetEnv,
          "X-Callback-Url": `${req.origin}/api/public/mobile-money/mtn?ref=${req.reference}`,
          "Ocp-Apim-Subscription-Key": c.subscriptionKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: String(req.amount),
          currency: c.currency,
          externalId: req.reference,
          payer: { partyIdType: "MSISDN", partyId: toMsisdn(req.phone) },
          payerMessage: "Recharge BARRY GAINS",
          payeeNote: "Recharge portefeuille BARRY GAINS",
        }),
      });
      if (res.status !== 202) throw new Error(`MTN requesttopay ${res.status}: ${await res.text()}`);
      return { providerReference: req.reference };
    },
    async checkStatus(tx) {
      const token = await mtnToken(c);
      const res = await fetch(`${c.baseUrl}/collection/v1_0/requesttopay/${tx.provider_reference ?? tx.id}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Target-Environment": c.targetEnv,
          "Ocp-Apim-Subscription-Key": c.subscriptionKey,
        },
      });
      if (res.status === 404) return "failed";
      if (!res.ok) throw new Error(`MTN status ${res.status}: ${await res.text()}`);
      return mtnOutcome((await res.json()) as MtnStatus, tx.amount);
    },
  };
}

/* --------------------------------- Orange -------------------------------- */

export type OrangeStatus = { status?: string };

export function orangeOutcome(json: OrangeStatus): DepositOutcome {
  const status = String(json.status ?? "").toUpperCase();
  if (status === "SUCCESS") return "success";
  if (status === "FAILED" || status === "EXPIRED") return "failed";
  return "pending";
}

function orangeConfig() {
  const clientId = env("ORANGE_MONEY_CLIENT_ID");
  const clientSecret = env("ORANGE_MONEY_CLIENT_SECRET");
  const merchantKey = env("ORANGE_MONEY_MERCHANT_KEY");
  if (!clientId || !clientSecret || !merchantKey) return null;
  const country = env("ORANGE_MONEY_COUNTRY") || "gn";
  return {
    clientId,
    clientSecret,
    merchantKey,
    apiUrl: `https://api.orange.com/orange-money-webpay/${country}/v1`,
    currency: country === "dev" ? "OUV" : "GNF",
  };
}

/** Orange order ids must be short and unique: our uuid without dashes. */
export const orangeOrderId = (id: string) => id.replace(/-/g, "");

async function orangeToken(c: NonNullable<ReturnType<typeof orangeConfig>>) {
  const res = await fetch("https://api.orange.com/oauth/v3/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${c.clientId}:${c.clientSecret}`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: "grant_type=client_credentials",
  });
  if (!res.ok) throw new Error(`Orange token ${res.status}: ${await res.text()}`);
  const json = (await res.json()) as { access_token?: string };
  if (!json.access_token) throw new Error("Orange token missing");
  return json.access_token;
}

function orangeProvider(c: NonNullable<ReturnType<typeof orangeConfig>>): MobileMoneyProvider {
  return {
    async requestPayment(req) {
      const token = await orangeToken(c);
      const res = await fetch(`${c.apiUrl}/webpayment`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          merchant_key: c.merchantKey,
          currency: c.currency,
          order_id: orangeOrderId(req.reference),
          amount: req.amount,
          return_url: `${req.origin}/portefeuille`,
          cancel_url: `${req.origin}/portefeuille`,
          notif_url: `${req.origin}/api/public/mobile-money/orange`,
          lang: "fr",
          reference: "BARRY GAINS",
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        pay_token?: string;
        payment_url?: string;
        notif_token?: string;
      };
      if (!res.ok || !json.pay_token || !json.payment_url) {
        throw new Error(`Orange webpayment ${res.status}: ${JSON.stringify(json)}`);
      }
      return { providerReference: json.pay_token, providerToken: json.notif_token, redirectUrl: json.payment_url };
    },
    async checkStatus(tx) {
      if (!tx.provider_reference) return "failed";
      const token = await orangeToken(c);
      const res = await fetch(`${c.apiUrl}/transactionstatus`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ order_id: orangeOrderId(tx.id), amount: tx.amount, pay_token: tx.provider_reference }),
      });
      if (!res.ok) throw new Error(`Orange status ${res.status}: ${await res.text()}`);
      return orangeOutcome((await res.json()) as OrangeStatus);
    },
  };
}

/* -------------------------------- Shared --------------------------------- */

/** Returns the operator for a method, or null while its merchant keys are not stored as secrets. */
export function getMobileMoneyProvider(method: DepositMethod): MobileMoneyProvider | null {
  if (method === "mtn_momo") {
    const c = mtnConfig();
    return c ? mtnProvider(c) : null;
  }
  const c = orangeConfig();
  return c ? orangeProvider(c) : null;
}

/**
 * Asks the operator for the real status of a pending deposit and records it.
 * Only the operator's own API answer can confirm a deposit — callbacks merely trigger this check.
 */
export type SyncableDeposit = PendingDeposit & { payout_method: string | null };
const DEPOSIT_COLUMNS = "id, amount, provider_reference, payout_method";

export async function syncDeposit(tx: PendingDeposit & { payout_method: string | null }): Promise<DepositOutcome> {
  const method = tx.payout_method === "mtn_momo" ? "mtn_momo" : tx.payout_method === "orange_money" ? "orange_money" : null;
  const provider = method ? getMobileMoneyProvider(method) : null;
  if (!provider) return "pending";
  const outcome = await provider.checkStatus(tx);
  if (outcome === "pending") return outcome;

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin
    .from("transactions")
    .update({
      status: outcome === "success" ? "valide" : "rejete",
      admin_note: outcome === "success" ? "Paiement confirmé par l'opérateur" : "Paiement non abouti chez l'opérateur",
      validated_at: new Date().toISOString(),
    })
    .eq("id", tx.id)
    .eq("kind", "depot")
    .eq("status", "en_attente");
  return outcome;
}

/** Looks up a still-pending deposit (by our id or by Orange's notification token) and re-checks it with the operator. */
export async function syncPendingDeposit(match: { id: string } | { orangeNotifToken: string }): Promise<DepositOutcome | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  let query = supabaseAdmin
    .from("transactions")
    .select(DEPOSIT_COLUMNS)
    .eq("kind", "depot")
    .eq("status", "en_attente");
  query = "id" in match ? query.eq("id", match.id) : query.eq("provider_token", match.orangeNotifToken);
  const { data } = await query.maybeSingle();
  if (!data) return null;
  return syncDeposit({ ...data, amount: Number(data.amount) });
}
