import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { ChevronRight, ClipboardList, Clock, Hourglass, Info, ListChecks, Users } from "lucide-react";
import { memberSurveysQuery, walletSummaryQuery } from "@/lib/queries";
import { placesLeft, type MemberSurvey } from "@/lib/surveys";
import { formatGNF } from "@/lib/wallet";
import { StatusBadge } from "@/components/transaction-list";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/sondages")({
  head: () => ({
    meta: [
      { title: "Sondages rémunérés · BARRY GAINS" },
      { name: "description", content: "Répondez à des sondages et recevez des récompenses validées en GNF." },
      { property: "og:title", content: "Sondages rémunérés · BARRY GAINS" },
      { property: "og:description", content: "Donnez votre avis, gagnez des récompenses vérifiées." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(memberSurveysQuery(context.user.id)),
      context.queryClient.ensureQueryData(walletSummaryQuery()),
    ]);
  },
  errorComponent: ({ error }) => (
    <div role="alert" className="rounded-2xl border border-destructive/40 p-6 text-sm text-destructive">
      Impossible de charger les sondages. {error instanceof Error ? error.message : ""}
    </div>
  ),
  notFoundComponent: () => <p className="p-6 text-sm text-muted-foreground">Aucun sondage trouvé.</p>,
  component: SurveysPage,
});

function SurveysPage() {
  const { user } = Route.useRouteContext();
  const { data: surveys } = useSuspenseQuery(memberSurveysQuery(user.id));
  const { data: summary } = useSuspenseQuery(walletSummaryQuery());

  const available = surveys.filter((s) => s.status === "publie" && !s.my_response_at);
  const mine = surveys
    .filter((s) => s.my_response_at)
    .sort((a, b) => (b.my_response_at ?? "").localeCompare(a.my_response_at ?? ""));
  const pendingSurveyGains = mine
    .filter((s) => s.my_status === "en_attente")
    .reduce((sum, s) => sum + s.reward_gnf, 0);

  return (
    <div className="space-y-6">
      <div className="animate-rise">
        <h1 className="text-2xl font-bold">Sondages</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Donnez votre avis. Chaque réponse est vérifiée avant que la récompense soit ajoutée à votre solde.
        </p>
      </div>

      <section className="animate-rise relative overflow-hidden rounded-3xl border border-border bg-gradient-card p-5 shadow-glow">
        <div className="grid-glow pointer-events-none absolute inset-0" />
        <div className="relative flex items-center gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-background/40 text-warning">
            <Hourglass className="size-6" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Gains sondages en attente
            </p>
            <p className="font-display text-2xl font-bold tabular-nums">{formatGNF(pendingSurveyGains)}</p>
            <p className="text-[11px] text-muted-foreground">
              Total de vos gains en attente : {formatGNF(summary.pending_gains)}
            </p>
          </div>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-base font-semibold">Disponibles ({available.length})</h2>
        {available.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border px-6 py-10 text-center">
            <ClipboardList className="size-7 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Aucun nouveau sondage pour le moment. Revenez bientôt.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {available.map((s) => (
              <AvailableCard key={s.id} survey={s} />
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-base font-semibold">Mes participations ({mine.length})</h2>
        {mine.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border px-6 py-8 text-center text-sm text-muted-foreground">
            Vous n'avez encore répondu à aucun sondage.
          </p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
            {mine.map((s) => (
              <li key={s.id} className="flex items-center gap-3 px-4 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{s.title}</p>
                  <p className="text-xs text-muted-foreground">
                    Répondu le {format(new Date(s.my_response_at!), "d MMM yyyy, HH:mm", { locale: fr })}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="text-sm font-bold tabular-nums">{formatGNF(s.reward_gnf)}</span>
                  {s.my_status && <StatusBadge status={s.my_status} />}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex gap-2.5 rounded-2xl border border-border bg-surface p-4 text-xs leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-primary-glow" />
        <p>
          Une seule participation par sondage. Répondez sincèrement : les réponses incohérentes ou faites trop vite
          sont rejetées et ne donnent pas de récompense.
        </p>
      </div>
    </div>
  );
}

function AvailableCard({ survey: s }: { survey: MemberSurvey }) {
  const left = placesLeft(s.max_participants, s.responses_count);
  const full = left === 0;
  return (
    <li className={cn("rounded-2xl border border-border bg-card p-4", full && "opacity-60")}>
      <p className="text-sm font-semibold leading-snug">{s.title}</p>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <ListChecks className="size-3.5" /> {s.questions.length} questions
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock className="size-3.5" /> {s.estimated_minutes} min
        </span>
        {left !== null && (
          <span className="inline-flex items-center gap-1">
            <Users className="size-3.5" /> {full ? "Complet" : `${left} place${left > 1 ? "s" : ""} restante${left > 1 ? "s" : ""}`}
          </span>
        )}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="rounded-full bg-accent px-3 py-1 text-sm font-bold tabular-nums text-primary-glow">
          {formatGNF(s.reward_gnf)}
        </span>
        {full ? (
          <Button size="sm" variant="glass" disabled>
            Complet
          </Button>
        ) : (
          <Button size="sm" variant="hero" asChild>
            <Link to="/sondages/$surveyId" params={{ surveyId: s.id }}>
              Répondre <ChevronRight />
            </Link>
          </Button>
        )}
      </div>
    </li>
  );
}
