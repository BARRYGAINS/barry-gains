import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Gamepad2, CalendarDays, ChevronRight, Info, MapPin, Trophy, Users } from "lucide-react";
import { isAdminQuery, memberTournamentsQuery } from "@/lib/queries";
import { TournamentCreateButton } from "@/components/tournament-admin";
import { registrationOpen, teamsLeft, type MemberTournament } from "@/lib/tournaments";
import { formatGNF } from "@/lib/wallet";
import { TournamentStatusBadge } from "@/components/tournament-parts";

export const Route = createFileRoute("/_authenticated/tournois")({
  head: () => ({
    meta: [
      { title: "Tournois de football · BARRY GAINS" },
      { name: "description", content: "Inscrivez votre équipe, suivez les matchs et le classement des tournois de football." },
      { property: "og:title", content: "Tournois de football · BARRY GAINS" },
      { property: "og:description", content: "Inscrivez votre équipe, jouez et gagnez des prix validés en GNF." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(memberTournamentsQuery(context.user.id)),
      context.queryClient.ensureQueryData(isAdminQuery(context.user.id)),
    ]);
  },
  errorComponent: ({ error }) => (
    <div role="alert" className="rounded-2xl border border-destructive/40 p-6 text-sm text-destructive">
      Impossible de charger les tournois. {error instanceof Error ? error.message : ""}
    </div>
  ),
  component: TournamentsPage,
});

function TournamentsPage() {
  const { user } = Route.useRouteContext();
  const { data: tournaments } = useSuspenseQuery(memberTournamentsQuery(user.id));
  const { data: isAdmin } = useSuspenseQuery(isAdminQuery(user.id));

  const drafts = isAdmin ? tournaments.filter((t) => t.status === "brouillon") : [];
  const open = tournaments.filter((t) => t.status === "inscriptions");
  const live = tournaments.filter((t) => t.status === "en_cours");
  const past = tournaments.filter((t) => t.status === "termine" || t.status === "annule");

  return (
    <div className="space-y-6">
      <div className="animate-rise">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-2xl font-bold">Tournois de football</h1>
          {isAdmin && <TournamentCreateButton />}
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Inscrivez votre équipe gratuitement, suivez les matchs et le classement. Les prix sont versés après validation
          du classement final.
        </p>
        <Link to="/football" className="mt-4 flex h-14 items-center justify-center gap-2 rounded-2xl bg-primary text-base font-bold tracking-wide text-primary-foreground shadow-lg hover:bg-primary/90">
          <Gamepad2 className="size-5" /> JOUER AU FOOTBALL
        </Link>
      </div>

      {tournaments.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border px-6 py-12 text-center">
          <Trophy className="size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Aucun tournoi pour le moment. Revenez bientôt.</p>
        </div>
      ) : (
        <>
          {isAdmin && <Section title="Brouillons" items={drafts} />}
          <Section title="Inscriptions ouvertes" items={open} empty="Aucune inscription ouverte pour le moment." />
          <Section title="En cours" items={live} />
          <Section title="Terminés" items={past} />
        </>
      )}

      <div className="flex gap-2.5 rounded-2xl border border-border bg-surface p-4 text-xs leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-primary-glow" />
        <p>
          Une équipe par capitaine et par tournoi. Chaque équipe est vérifiée par l'organisateur avant d'être acceptée.
          Le prix est versé au capitaine de l'équipe gagnante.
        </p>
      </div>
    </div>
  );
}

function Section({ title, items, empty }: { title: string; items: MemberTournament[]; empty?: string }) {
  if (items.length === 0 && !empty) return null;
  return (
    <section>
      <h2 className="mb-3 text-base font-semibold">
        {title} ({items.length})
      </h2>
      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-6 text-center text-sm text-muted-foreground">
          {empty}
        </p>
      ) : (
        <ul className="space-y-3">
          {items.map((t) => (
            <TournamentCard key={t.id} t={t} />
          ))}
        </ul>
      )}
    </section>
  );
}

function TournamentCard({ t }: { t: MemberTournament & { teams_taken: number } }) {
  const left = teamsLeft(t.max_teams, Number(t.teams_taken));
  const canJoin = registrationOpen(t, Number(t.teams_taken));
  return (
    <li>
      <Link
        to="/tournois/$tournamentId"
        params={{ tournamentId: t.id }}
        className="block rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary/50"
      >
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm font-semibold leading-snug">{t.title}</p>
          <TournamentStatusBadge status={t.status} />
        </div>
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {t.location && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5" /> {t.location}
            </span>
          )}
          {t.starts_on && (
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="size-3.5" /> {format(new Date(`${t.starts_on}T12:00:00`), "d MMM yyyy", { locale: fr })}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <Users className="size-3.5" />
            {t.status === "inscriptions" ? `${left} place${left > 1 ? "s" : ""} sur ${t.max_teams}` : `${t.max_teams} équipes max`}
          </span>
        </div>
        <div className="mt-3 flex items-center justify-between gap-3">
          {Number(t.prize_first) > 0 ? (
            <span className="rounded-full bg-accent px-3 py-1 text-xs font-bold tabular-nums text-primary-glow">
              1er prix : {formatGNF(Number(t.prize_first))}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">Sans prix en argent</span>
          )}
          <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-primary-glow">
            {canJoin ? "S'inscrire" : "Voir"} <ChevronRight className="size-4" />
          </span>
        </div>
      </Link>
    </li>
  );
}
