import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { useState } from "react";
import { toast } from "sonner";
import { Users, Hourglass, Banknote, ClipboardList, PlaySquare, ShoppingBag, Trophy, Check, X, Eye } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { adminTournamentsQuery, isAdminQuery } from "@/lib/queries";
import AdminTournaments from "@/components/admin-tournaments";
import { KIND_LABELS, formatGNF, payoutLabel } from "@/lib/wallet";
import { Button } from "@/components/ui/button";
import { SurveyResponseReview } from "@/components/survey-response-review";

const overviewQuery = () =>
  queryOptions({
    queryKey: ["admin", "overview"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_overview");
      if (error) throw error;
      return data?.[0] ?? { users_count: 0, pending_count: 0, pending_withdrawals_amount: 0 };
    },
  });

const pendingQuery = () =>
  queryOptions({
    queryKey: ["admin", "pending"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("transactions")
        .select("*")
        .eq("status", "en_attente")
        .order("created_at", { ascending: true })
        .limit(100);
      if (error) throw error;
      const ids = [...new Set(data.map((t) => t.user_id))];
      const { data: profiles } = ids.length
        ? await supabase.from("profiles").select("id, full_name, phone").in("id", ids)
        : { data: [] };
      const byId = new Map((profiles ?? []).map((p) => [p.id, p]));
      return data.map((t) => ({ ...t, profile: byId.get(t.user_id) }));
    },
  });

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Administration · BARRY GAINS" },
      { name: "description", content: "Espace administrateur BARRY GAINS." },
      { property: "og:title", content: "Administration · BARRY GAINS" },
      { property: "og:description", content: "Gestion des utilisateurs et validations." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  beforeLoad: async ({ context }) => {
    const isAdmin = await context.queryClient.fetchQuery(isAdminQuery(context.user.id));
    if (!isAdmin) throw redirect({ to: "/tableau-de-bord" });
  },
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(overviewQuery()),
      context.queryClient.ensureQueryData(pendingQuery()),
      context.queryClient.ensureQueryData(adminTournamentsQuery()),
    ]);
  },
  component: AdminPage,
});

const MODULES = [
  { label: "Vidéos", icon: PlaySquare },
  { label: "Produits", icon: ShoppingBag },
];

function AdminPage() {
  const { data: overview } = useSuspenseQuery(overviewQuery());
  const { data: pending } = useSuspenseQuery(pendingQuery());
  const queryClient = useQueryClient();
  const [openReview, setOpenReview] = useState<string | null>(null);

  const decide = useMutation({
    mutationFn: async (v: { id: string; status: "valide" | "rejete" }) => {
      const { error } = await supabase.rpc("admin_set_transaction_status", { _id: v.id, _status: v.status });
      if (error) throw new Error(error.message);
    },
    onSuccess: (_d, v) => {
      toast.success(v.status === "valide" ? "Opération validée." : "Opération rejetée.");
      queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Administration</h1>

      <AdminTournaments />

      <div className="grid grid-cols-3 gap-2.5">
        <Kpi icon={Users} label="Utilisateurs" value={String(overview.users_count)} />
        <Kpi icon={Hourglass} label="À valider" value={String(overview.pending_count)} />
        <Kpi icon={Banknote} label="Retraits en attente" value={formatGNF(overview.pending_withdrawals_amount)} />
      </div>

      <section>
        <h2 className="mb-3 text-base font-semibold">Opérations à valider</h2>
        {pending.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            Aucune opération en attente.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {pending.map((t) => (
              <li key={t.id} className="rounded-2xl border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{t.profile?.full_name || "Utilisateur"}</p>
                    <p className="text-xs text-muted-foreground">
                      {KIND_LABELS[t.kind]}
                      {t.payout_method ? ` · ${payoutLabel(t.payout_method)} ${t.payout_account ?? ""}` : ""}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {format(new Date(t.created_at), "d MMM yyyy, HH:mm", { locale: fr })}
                    </p>
                  </div>
                  <p className="text-sm font-bold tabular-nums">
                    {t.direction === "credit" ? "+" : "−"}
                    {formatGNF(t.amount)}
                  </p>
                </div>
                {t.kind === "depot" && (
                  <p className="mt-3 rounded-xl bg-warning/10 p-2.5 text-[11px] text-warning">
                    Recharge en attente de confirmation de l'opérateur. Ne validez que si l'argent est bien arrivé sur
                    votre compte marchand.
                  </p>
                )}
                {t.kind === "sondage" && t.reference_id && (
                  <div className="mt-3 space-y-2">
                    {t.description && <p className="text-xs font-medium">{t.description}</p>}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 px-2 text-xs"
                      onClick={() => setOpenReview(openReview === t.id ? null : t.id)}
                    >
                      <Eye /> {openReview === t.id ? "Masquer les réponses" : "Voir les réponses"}
                    </Button>
                    {openReview === t.id && <SurveyResponseReview responseId={t.reference_id} />}
                  </div>
                )}
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button
                    size="sm"
                    variant="hero"
                    disabled={decide.isPending}
                    onClick={() => decide.mutate({ id: t.id, status: "valide" })}
                  >
                    <Check /> Valider
                  </Button>
                  <Button
                    size="sm"
                    variant="glass"
                    disabled={decide.isPending}
                    onClick={() => decide.mutate({ id: t.id, status: "rejete" })}
                  >
                    <X /> Rejeter
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Link
        to="/admin/sondages"
        className="flex items-center gap-3 rounded-2xl border border-primary/40 bg-gradient-card p-4 shadow-soft"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-background/40 text-primary-glow">
          <ClipboardList className="size-5" />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold">Créer et gérer les sondages</span>
          <span className="block text-[11px] text-muted-foreground">
            Décrivez un sondage, l'assistant propose les questions et les critères de validation.
          </span>
        </span>
      </Link>

      <section>
        <h2 className="mb-3 text-base font-semibold">Modules à venir</h2>
        <div className="grid grid-cols-2 gap-2.5">
          {MODULES.map((m) => (
            <div key={m.label} className="rounded-2xl border border-border bg-surface p-4">
              <m.icon className="size-5 text-primary-glow" />
              <p className="mt-2 text-sm font-semibold">Gérer les {m.label.toLowerCase()}</p>
              <p className="text-[11px] text-muted-foreground">Bientôt disponible</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Kpi({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-3">
      <Icon className="size-4 text-primary-glow" />
      <p className="mt-2 text-sm font-bold tabular-nums leading-tight">{value}</p>
      <p className="text-[10px] text-muted-foreground">{label}</p>
    </div>
  );
}
