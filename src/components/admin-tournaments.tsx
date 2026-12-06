import { Suspense, useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminTournamentPanel, TournamentCreateButton } from "@/components/tournament-admin";
import { TournamentStatusBadge } from "@/components/tournament-parts";
import { adminTournamentsQuery, tournamentQuery, tournamentTeamsQuery, tournamentMatchesQuery, tournamentAbsencesQuery } from "@/lib/queries";
import { computeStandings } from "@/lib/tournaments";

export default function AdminTournaments() {
  const { data: tournaments } = useSuspenseQuery(adminTournamentsQuery());
  const [selected, setSelected] = useState<string | null>(null);
  return <section className="space-y-4" aria-label="Administration des tournois">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-base font-semibold">Administration des tournois</h2>
      <TournamentCreateButton />
    </div>
    {selected ? <>
      <Button variant="ghost" size="sm" onClick={() => setSelected(null)}><ArrowLeft /> Tous les tournois</Button>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Chargement du tournoi…</p>}>
        <ManageTournament key={selected} id={selected} />
      </Suspense>
    </> : tournaments.length ? <ul className="divide-y divide-border">
      {tournaments.map(t => <li key={t.id}>
        <Button variant="ghost" className="h-auto w-full justify-between gap-3 whitespace-normal py-4 text-left" onClick={() => setSelected(t.id)}>
          <span className="flex min-w-0 items-center gap-2"><Trophy className="size-4 shrink-0" />{t.title}</span>
          <TournamentStatusBadge status={t.status} />
        </Button>
      </li>)}
    </ul> : <p className="text-sm text-muted-foreground">Aucun tournoi créé.</p>}
  </section>;
}

function ManageTournament({ id }: { id: string }) {
  const { data: tournament } = useSuspenseQuery(tournamentQuery(id));
  const { data: teams } = useSuspenseQuery(tournamentTeamsQuery(id));
  const { data: matches } = useSuspenseQuery(tournamentMatchesQuery(id));
  const { data: absences } = useSuspenseQuery(tournamentAbsencesQuery(id));
  return <div className="space-y-3">
    <h3 className="text-lg font-semibold">{tournament.title}</h3>
    <AdminTournamentPanel tournament={tournament} teams={teams} matches={matches} absences={absences} standings={computeStandings(teams, matches)} />
  </div>;
}