import type { Database } from "@/integrations/supabase/types";

export type TransactionRow = Database["public"]["Tables"]["transactions"]["Row"];
export type PayoutMethod = Database["public"]["Enums"]["payout_method"];
export type TransactionStatus = Database["public"]["Enums"]["transaction_status"];
export type TransactionKind = Database["public"]["Enums"]["transaction_kind"];

/** Montant minimum d'un retrait, identique à la règle appliquée côté base de données. */
export const MIN_WITHDRAWAL_GNF = 10_000;

export function formatGNF(amount: number): string {
  const n = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(Math.round(amount));
  return `${n.replace(/\u202f|\u00a0/g, " ")} GNF`;
}

export function validateWithdrawal(amount: number, available: number): string | null {
  if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount <= 0) {
    return "Saisissez un montant valide en GNF.";
  }
  if (amount < MIN_WITHDRAWAL_GNF) {
    return `Le montant minimum de retrait est de ${formatGNF(MIN_WITHDRAWAL_GNF)}.`;
  }
  if (amount > available) {
    return "Solde disponible insuffisant.";
  }
  return null;
}

export const PAYOUT_METHODS: { value: PayoutMethod; label: string; hint: string; available: boolean }[] = [
  { value: "orange_money", label: "Orange Money", hint: "Numéro Orange Money", available: true },
  { value: "mtn_momo", label: "MTN Mobile Money", hint: "Numéro MTN MoMo", available: true },
  { value: "autre_momo", label: "Autre Mobile Money", hint: "Opérateur et numéro", available: true },
  { value: "carte_bancaire", label: "Carte bancaire", hint: "Bientôt disponible", available: false },
];

export const KIND_LABELS: Record<TransactionKind, string> = {
  sondage: "Sondage",
  video: "Vidéo",
  tournoi: "Tournoi",
  vente: "Vente boutique",
  achat: "Achat boutique",
  retrait: "Retrait",
  ajustement: "Ajustement",
};

export const STATUS_LABELS: Record<TransactionStatus, string> = {
  en_attente: "En attente de validation",
  valide: "Validé",
  rejete: "Rejeté",
};

export function payoutLabel(method: PayoutMethod | null): string {
  return PAYOUT_METHODS.find((m) => m.value === method)?.label ?? "";
}
