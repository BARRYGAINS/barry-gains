import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ArrowUpRight, Info } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { transactionsQuery, walletSummaryQuery, profileQuery } from "@/lib/queries";
import { MIN_WITHDRAWAL_GNF, PAYOUT_METHODS, formatGNF, validateWithdrawal, type PayoutMethod } from "@/lib/wallet";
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

type Filter = "tout" | "gains" | "retraits";

function WalletPage() {
  const { user } = Route.useRouteContext();
  const { data: summary } = useSuspenseQuery(walletSummaryQuery());
  const { data: items } = useSuspenseQuery(transactionsQuery(user.id));
  const [filter, setFilter] = useState<Filter>("tout");
  const [open, setOpen] = useState(false);

  const filtered = items.filter((t) =>
    filter === "tout" ? true : filter === "gains" ? t.direction === "credit" : t.kind === "retrait",
  );

  return (
    <div className="space-y-6">
      <h1 className="animate-rise text-2xl font-bold">Portefeuille</h1>

      <section className="animate-rise relative overflow-hidden rounded-3xl border border-border bg-gradient-card p-6 shadow-glow">
        <div className="grid-glow pointer-events-none absolute inset-0" />
        <div className="relative">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Solde disponible</p>
          <p className="mt-2 font-display text-4xl font-bold tabular-nums">{formatGNF(summary.available)}</p>
          <Button variant="hero" size="lg" className="mt-5 w-full" onClick={() => setOpen(true)}>
            <ArrowUpRight /> Demander un retrait
          </Button>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Stat label="Gains en attente" value={summary.pending_gains} tone="warning" />
        <Stat label="Total gagné" value={summary.total_earned} tone="success" />
        <Stat label="Retraits en cours" value={summary.pending_withdrawals} />
        <Stat label="Total retiré" value={summary.total_withdrawn} />
      </div>

      <div className="flex gap-2.5 rounded-2xl border border-border bg-surface p-4 text-xs leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-primary-glow" />
        <p>
          Seuls les gains <strong className="text-foreground">validés</strong> par notre équipe sont ajoutés à votre solde
          disponible. Les retraits sont traités manuellement vers votre compte Mobile Money. Minimum :{" "}
          {formatGNF(MIN_WITHDRAWAL_GNF)}.
        </p>
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Historique</h2>
          <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
            <TabsList className="h-9 rounded-xl bg-muted">
              <TabsTrigger value="tout" className="rounded-lg text-xs">Tout</TabsTrigger>
              <TabsTrigger value="gains" className="rounded-lg text-xs">Gains</TabsTrigger>
              <TabsTrigger value="retraits" className="rounded-lg text-xs">Retraits</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <TransactionList items={filtered} />
      </section>

      <WithdrawDrawer open={open} onOpenChange={setOpen} available={summary.available} userId={user.id} />
    </div>
  );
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
