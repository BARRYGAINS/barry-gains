import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ClipboardList, PlaySquare, ShoppingBag, Trophy, ArrowRight, Hourglass, TrendingUp } from "lucide-react";
import { profileQuery, transactionsQuery, walletSummaryQuery } from "@/lib/queries";
import { formatGNF } from "@/lib/wallet";
import { TransactionList } from "@/components/transaction-list";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/tableau-de-bord")({
  head: () => ({
    meta: [
      { title: "Tableau de bord · BARRY GAINS" },
      { name: "description", content: "Votre solde, vos gains et vos activités BARRY GAINS." },
      { property: "og:title", content: "Tableau de bord · BARRY GAINS" },
      { property: "og:description", content: "Votre solde et l'historique de vos gains." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context }) => {
    const uid = context.user.id;
    await Promise.all([
      context.queryClient.ensureQueryData(walletSummaryQuery()),
      context.queryClient.ensureQueryData(transactionsQuery(uid, 5)),
      context.queryClient.ensureQueryData(profileQuery(uid)),
    ]);
  },
  component: Dashboard,
});

const ACTIONS = [
  { to: "/sondages", label: "Sondages", sub: "Donnez votre avis", icon: ClipboardList },
  { to: "/videos", label: "Vidéos", sub: "Publiez & gagnez", icon: PlaySquare },
  { to: "/boutique", label: "Boutique", sub: "Produits numériques", icon: ShoppingBag },
  { to: "/tournois", label: "Tournois", sub: "Football", icon: Trophy },
] as const;

function Dashboard() {
  const { user } = Route.useRouteContext();
  const { data: summary } = useSuspenseQuery(walletSummaryQuery());
  const { data: recent } = useSuspenseQuery(transactionsQuery(user.id, 5));
  const { data: profile } = useSuspenseQuery(profileQuery(user.id));
  const firstName = profile?.full_name?.split(" ")[0] || "";

  return (
    <div className="space-y-6">
      <div className="animate-rise">
        <p className="text-sm text-muted-foreground">Bonjour{firstName ? `, ${firstName}` : ""} 👋</p>
        <h1 className="mt-0.5 text-2xl font-bold">Votre espace</h1>
      </div>

      <section className="animate-rise relative overflow-hidden rounded-3xl border border-border bg-gradient-card p-6 shadow-glow">
        <div className="grid-glow pointer-events-none absolute inset-0" />
        <div className="relative">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Solde disponible</p>
          <p className="mt-2 font-display text-4xl font-bold tabular-nums">{formatGNF(summary.available)}</p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-background/40 p-3 backdrop-blur">
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Hourglass className="size-3.5" /> En attente de validation
              </p>
              <p className="mt-1 text-sm font-bold tabular-nums text-warning">{formatGNF(summary.pending_gains)}</p>
            </div>
            <div className="rounded-2xl bg-background/40 p-3 backdrop-blur">
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <TrendingUp className="size-3.5" /> Total gagné
              </p>
              <p className="mt-1 text-sm font-bold tabular-nums text-success">{formatGNF(summary.total_earned)}</p>
            </div>
          </div>
          <Button asChild variant="hero" className="mt-5 w-full">
            <Link to="/portefeuille">
              Ouvrir le portefeuille <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-base font-semibold">Gagner avec BARRY GAINS</h2>
        <div className="grid grid-cols-2 gap-3">
          {ACTIONS.map((a) => (
            <Link
              key={a.to}
              to={a.to}
              className="group rounded-2xl border border-border bg-card p-4 transition-colors active:bg-accent"
            >
              <span className="grid size-10 place-items-center rounded-xl bg-accent text-primary-glow">
                <a.icon className="size-5" />
              </span>
              <p className="mt-3 text-sm font-semibold">{a.label}</p>
              <p className="text-xs text-muted-foreground">{a.sub}</p>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">Historique récent</h2>
          <Link to="/portefeuille" className="text-xs font-semibold text-primary-glow">
            Tout voir
          </Link>
        </div>
        <TransactionList
          items={recent}
          emptyText="Aucun gain pour l'instant. Vos gains apparaîtront ici dès qu'ils seront validés."
        />
      </section>
    </div>
  );
}
