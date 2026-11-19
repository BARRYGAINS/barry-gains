import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ArrowDownLeft, ArrowUpRight, Info, RefreshCw, Smartphone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { transactionsQuery, walletSummaryQuery, profileQuery } from "@/lib/queries";
import {
  DEPOSIT_METHODS,
  MAX_DEPOSIT_GNF,
  MIN_DEPOSIT_GNF,
  MIN_WITHDRAWAL_GNF,
  PAYOUT_METHODS,
  formatGNF,
  validateDeposit,
  validateWithdrawal,
  type DepositMethod,
  type PayoutMethod,
} from "@/lib/wallet";
import { refreshMyDeposits, startMobileMoneyDeposit } from "@/lib/mobile-money.functions";
import { TransactionList } from "@/components/transaction-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/portefeuille")({
  head: () => ({
    meta: [
      { title: "Portefeuille · BARRY GAINS" },
      { name: "description", content: "Vos gains validés, vos retraits et votre solde en GNF." },
      { property: "og:title", content: "Portefeuille · BARRY GAINS" },
      { property: "og:description", content: "Gains, retraits et solde en francs guinéens." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(walletSummaryQuery()),
      context.queryClient.ensureQueryData(transactionsQuery(context.user.id)),
    ]);
  },
  component: WalletPage,
});

type Filter = "tout" | "gains" | "recharges" | "retraits";

function WalletPage() {
  const { user } = Route.useRouteContext();
  const { data: summary } = useSuspenseQuery(walletSummaryQuery());
  const { data: items } = useSuspenseQuery(transactionsQuery(user.id));
  const [filter, setFilter] = useState<Filter>("tout");
  const [open, setOpen] = useState(false);
  const [depositOpen, setDepositOpen] = useState(false);
  const { checking, check } = useDepositConfirmation(summary.pending_deposits > 0);

  const filtered = items.filter((t) =>
    filter === "tout"
      ? true
      : filter === "gains"
        ? t.direction === "credit" && t.kind !== "depot"
        : filter === "recharges"
          ? t.kind === "depot"
          : t.kind === "retrait",
  );

  return (
    <div className="space-y-6">
      <h1 className="animate-rise text-2xl font-bold">Portefeuille</h1>

      <section className="animate-rise relative overflow-hidden rounded-3xl border border-border bg-gradient-card p-6 shadow-glow">
        <div className="grid-glow pointer-events-none absolute inset-0" />
        <div className="relative">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Solde disponible</p>
          <p className="mt-2 font-display text-4xl font-bold tabular-nums">{formatGNF(summary.available)}</p>
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <Button variant="hero" size="lg" onClick={() => setDepositOpen(true)}>
              <ArrowDownLeft /> Recharger
            </Button>
            <Button variant="glass" size="lg" onClick={() => setOpen(true)}>
              <ArrowUpRight /> Retirer
            </Button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Stat label="Gains en attente" value={summary.pending_gains} tone="warning" />
        <Stat label="Total gagné" value={summary.total_earned} tone="success" />
        <Stat label="Retraits en cours" value={summary.pending_withdrawals} />
        <Stat label="Total retiré" value={summary.total_withdrawn} />
        <Stat label="Recharges en attente" value={summary.pending_deposits} tone="warning" />
        <Stat label="Total rechargé" value={summary.total_deposited} />
      </div>

      {summary.pending_deposits > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Recharge en attente de confirmation par l'opérateur. Votre solde se met à jour automatiquement.
          </p>
          <Button variant="glass" size="sm" onClick={check} disabled={checking} className="shrink-0">
            <RefreshCw className={cn(checking && "animate-spin")} /> Vérifier
          </Button>
        </div>
      )}

      <div className="flex gap-2.5 rounded-2xl border border-border bg-surface p-4 text-xs leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-primary-glow" />
        <p>
          Seuls les gains <strong className="text-foreground">validés</strong> par notre équipe sont ajoutés à votre solde
          disponible. Une recharge s'ajoute au solde dès que l'opérateur confirme le paiement. Les retraits sont traités manuellement vers votre compte Mobile Money. Minimum :{" "}
          {formatGNF(MIN_WITHDRAWAL_GNF)}.
        </p>
      </div>

      <section>
        <div className="mb-3 space-y-2.5">
          <h2 className="text-base font-semibold">Historique</h2>
          <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
            <TabsList className="grid h-9 w-full grid-cols-4 rounded-xl bg-muted">
              <TabsTrigger value="tout" className="rounded-lg text-xs">Tout</TabsTrigger>
              <TabsTrigger value="gains" className="rounded-lg text-xs">Gains</TabsTrigger>
              <TabsTrigger value="recharges" className="rounded-lg text-xs">Recharges</TabsTrigger>
              <TabsTrigger value="retraits" className="rounded-lg text-xs">Retraits</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <TransactionList items={filtered} />
      </section>

      <DepositDrawer open={depositOpen} onOpenChange={setDepositOpen} userId={user.id} />
      <WithdrawDrawer open={open} onOpenChange={setOpen} available={summary.available} userId={user.id} />
    </div>
  );
}

const CHECK_EVERY_MS = 15_000;
const MAX_AUTO_CHECKS = 20;

/** While a top-up is pending, asks the operator (through our server) whether the member has paid. */
function useDepositConfirmation(hasPending: boolean) {
  const queryClient = useQueryClient();
  const [checking, setChecking] = useState(false);
  const busy = useRef(false);

  const check = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setChecking(true);
    try {
      const r = await refreshMyDeposits();
      if (r.confirmed > 0) toast.success("Recharge confirmée : votre solde a été crédité.");
      if (r.failed > 0) toast.error("Une recharge n'a pas abouti chez l'opérateur. Aucun montant n'a été crédité.");
      if (r.confirmed > 0 || r.failed > 0) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["wallet-summary"] }),
          queryClient.invalidateQueries({ queryKey: ["transactions"] }),
        ]);
      }
    } catch {
      // Silent: the next check (or the operator's notification) will catch up.
    } finally {
      busy.current = false;
      setChecking(false);
    }
  }, [queryClient]);

  useEffect(() => {
    if (!hasPending) return;
    let count = 0;
    void check();
    const timer = setInterval(() => {
      count += 1;
      if (count >= MAX_AUTO_CHECKS) clearInterval(timer);
      void check();
    }, CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [hasPending, check]);

  return { checking, check };
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: "success" | "warning" }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1 text-base font-bold tabular-nums",
          tone === "success" && "text-success",
          tone === "warning" && "text-warning",
        )}
      >
        {formatGNF(value)}
      </p>
    </div>
  );
}

function WithdrawDrawer({
  open,
  onOpenChange,
  available,
  userId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  available: number;
  userId: string;
}) {
  const queryClient = useQueryClient();
  const { data: profile } = useSuspenseQuery(profileQuery(userId));
  const [method, setMethod] = useState<PayoutMethod>("orange_money");

  const mutation = useMutation({
    mutationFn: async (input: { amount: number; account: string }) => {
      const { error } = await supabase.rpc("request_withdrawal", {
        _amount: input.amount,
        _method: method,
        _account: input.account,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Demande de retrait enregistrée. Elle sera traitée après vérification.");
      queryClient.invalidateQueries({ queryKey: ["wallet-summary"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message || "Demande impossible."),
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const amount = Number(String(fd.get("amount")).replace(/\s/g, ""));
    const account = String(fd.get("account")).trim();
    const problem = validateWithdrawal(amount, available);
    if (problem) {
      toast.error(problem);
      return;
    }
    if (account.length < 6) {
      toast.error("Indiquez un numéro valide.");
      return;
    }
    mutation.mutate({ amount, account });
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="border-border bg-card">
        <form onSubmit={onSubmit} className="mx-auto w-full max-w-md px-5 pb-8">
          <DrawerHeader className="px-0">
            <DrawerTitle className="font-display">Demander un retrait</DrawerTitle>
            <DrawerDescription>Disponible : {formatGNF(available)}</DrawerDescription>
          </DrawerHeader>

          <Label className="text-xs font-semibold text-muted-foreground">Moyen de paiement</Label>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {PAYOUT_METHODS.map((m) => (
              <button
                key={m.value}
                type="button"
                disabled={!m.available}
                onClick={() => setMethod(m.value)}
                className={cn(
                  "rounded-2xl border border-border bg-surface p-3 text-left transition-colors disabled:opacity-45",
                  method === m.value && "border-primary bg-accent",
                )}
              >
                <p className="text-sm font-semibold">{m.label}</p>
                <p className="text-[11px] text-muted-foreground">{m.hint}</p>
              </button>
            ))}
          </div>

          <div className="mt-4 space-y-1.5">
            <Label htmlFor="account" className="text-xs font-semibold text-muted-foreground">
              Numéro du compte
            </Label>
            <Input
              id="account"
              name="account"
              type="tel"
              inputMode="tel"
              defaultValue={profile?.phone ?? ""}
              placeholder="+224 6XX XX XX XX"
              required
              className="h-12 rounded-xl bg-surface text-base"
            />
          </div>
          <div className="mt-4 space-y-1.5">
            <Label htmlFor="amount" className="text-xs font-semibold text-muted-foreground">
              Montant (GNF)
            </Label>
            <Input
              id="amount"
              name="amount"
              inputMode="numeric"
              placeholder={`Minimum ${formatGNF(MIN_WITHDRAWAL_GNF)}`}
              required
              className="h-12 rounded-xl bg-surface text-base"
            />
          </div>

          <Button type="submit" variant="hero" size="lg" className="mt-6 w-full" disabled={mutation.isPending}>
            {mutation.isPending ? "Envoi…" : "Confirmer la demande"}
          </Button>
        </form>
      </DrawerContent>
    </Drawer>
  );
}

const QUICK_AMOUNTS = [5_000, 10_000, 25_000, 50_000];

function DepositDrawer({
  open,
  onOpenChange,
  userId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  userId: string;
}) {
  const queryClient = useQueryClient();
  const { data: profile } = useSuspenseQuery(profileQuery(userId));
  const [method, setMethod] = useState<DepositMethod>("orange_money");
  const [amount, setAmount] = useState("");
  const [sent, setSent] = useState<number | null>(null);
  const amountValue = Number(amount.replace(/\s/g, ""));
  const methodLabel = DEPOSIT_METHODS.find((m) => m.value === method)?.label ?? "";

  const mutation = useMutation({
    mutationFn: async (input: { amount: number; phone: string }) => {
      const res = await startMobileMoneyDeposit({ data: { ...input, method } });
      if (!res.ok) throw new Error(res.error);
      if (res.redirectUrl) window.location.href = res.redirectUrl;
      return input.amount;
    },
    onSuccess: (value) => {
      setSent(value);
      queryClient.invalidateQueries({ queryKey: ["wallet-summary"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
    },
    onError: (e: Error) => toast.error(e.message || "Paiement impossible."),
  });

  function close(v: boolean) {
    onOpenChange(v);
    if (!v) {
      setSent(null);
      setAmount("");
    }
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const phone = String(fd.get("phone")).trim();
    const problem = validateDeposit(amountValue, phone);
    if (problem) {
      toast.error(problem);
      return;
    }
    mutation.mutate({ amount: amountValue, phone });
  }

  return (
    <Drawer open={open} onOpenChange={close}>
      <DrawerContent className="border-border bg-card">
        {sent !== null ? (
          <div className="mx-auto w-full max-w-md px-5 pb-8 text-center">
            <DrawerHeader className="px-0">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-accent text-primary-glow">
                <Smartphone className="size-7" />
              </span>
              <DrawerTitle className="font-display">Confirmez sur votre téléphone</DrawerTitle>
              <DrawerDescription>
                Une demande de paiement de {formatGNF(sent)} a été envoyée à votre {methodLabel}. Saisissez votre code
                secret sur votre téléphone pour valider. Votre solde sera crédité dès la confirmation.
              </DrawerDescription>
            </DrawerHeader>
            <Button variant="hero" size="lg" className="w-full" onClick={() => close(false)}>
              Compris
            </Button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mx-auto w-full max-w-md px-5 pb-8">
            <DrawerHeader className="px-0">
              <DrawerTitle className="font-display">Recharger mon portefeuille</DrawerTitle>
              <DrawerDescription>
                De {formatGNF(MIN_DEPOSIT_GNF)} à {formatGNF(MAX_DEPOSIT_GNF)} par recharge.
              </DrawerDescription>
            </DrawerHeader>

            <Label className="text-xs font-semibold text-muted-foreground">Payer avec</Label>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {DEPOSIT_METHODS.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  aria-pressed={method === m.value}
                  onClick={() => setMethod(m.value)}
                  className={cn(
                    "rounded-2xl border border-border bg-surface p-3 text-left transition-colors",
                    method === m.value && "border-primary bg-accent",
                  )}
                >
                  <p className="text-sm font-semibold">{m.label}</p>
                  <p className="text-[11px] text-muted-foreground">{m.hint}</p>
                </button>
              ))}
            </div>

            <div className="mt-4 space-y-1.5">
              <Label htmlFor="deposit-phone" className="text-xs font-semibold text-muted-foreground">
                Numéro {methodLabel}
              </Label>
              <Input
                id="deposit-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                defaultValue={profile?.phone ?? ""}
                placeholder="+224 6XX XX XX XX"
                required
                className="h-12 rounded-xl bg-surface text-base"
              />
            </div>
            <div className="mt-4 space-y-1.5">
              <Label htmlFor="deposit-amount" className="text-xs font-semibold text-muted-foreground">
                Montant (GNF)
              </Label>
              <Input
                id="deposit-amount"
                name="amount"
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))}
                placeholder={`Minimum ${formatGNF(MIN_DEPOSIT_GNF)}`}
                required
                className="h-12 rounded-xl bg-surface text-base"
              />
              <div className="flex flex-wrap gap-2 pt-1">
                {QUICK_AMOUNTS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setAmount(String(v))}
                    className={cn(
                      "rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold tabular-nums",
                      amountValue === v && "border-primary bg-accent",
                    )}
                  >
                    {formatGNF(v)}
                  </button>
                ))}
              </div>
            </div>

            <Button type="submit" variant="hero" size="lg" className="mt-6 w-full" disabled={mutation.isPending}>
              {mutation.isPending
                ? "Envoi de la demande…"
                : amountValue > 0
                  ? `Payer ${formatGNF(amountValue)}`
                  : "Payer"}
            </Button>
            <p className="mt-3 text-center text-[11px] text-muted-foreground">
              Vous confirmerez le paiement avec votre code secret sur votre téléphone. BARRY GAINS ne vous le demandera
              jamais.
            </p>
          </form>
        )}
      </DrawerContent>
    </Drawer>
  );
}
