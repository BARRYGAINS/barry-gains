import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ArrowLeft, CalendarDays, Clock, Loader2, MapPin, Plus, Shield, Trash2, Users, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  isAdminQuery,
  memberTournamentsQuery,
  tournamentAbsencesQuery,
  tournamentMatchesQuery,
  tournamentQuery,
  tournamentTeamsQuery,
} from "@/lib/queries";
import { AdminTournamentPanel } from "@/components/tournament-admin";
import type { AbsenceReportRow, MatchRow } from "@/lib/tournaments";
import {
  PLACE_LABELS,
  cleanPlayers,
  computeStandings,
  findTeamProblem,
  registrationOpen,
  teamsLeft,
} from "@/lib/tournaments";
import { MatchLine, PrizeList, StandingsTable, TeamStatusBadge, TournamentStatusBadge } from "@/components/tournament-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/_authenticated/tournois_/$tournamentId")({
  head: () => ({
    meta: [
      { title: "Tournoi de football · BARRY GAINS" },
      { name: "description", content: "Détails du tournoi, inscription de votre équipe, matchs et classement." },
      { property: "og:title", content: "Tournoi de football · BARRY GAINS" },
      { property: "og:description", content: "Inscrivez votre équipe et suivez le classement en direct." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: async ({ context, params }) => {
    const list = await context.queryClient.ensureQueryData(memberTournamentsQuery(context.user.id));
    if (!list.some((t) => t.id === params.tournamentId)) throw notFound();
    await Promise.all([
      context.queryClient.ensureQueryData(tournamentQuery(params.tournamentId)),
      context.queryClient.ensureQueryData(tournamentTeamsQuery(params.tournamentId)),
      context.queryClient.ensureQueryData(tournamentMatchesQuery(params.tournamentId)),
      context.queryClient.ensureQueryData(tournamentAbsencesQuery(params.tournamentId)),
      context.queryClient.ensureQueryData(isAdminQuery(context.user.id)),
    ]);
  },
  errorComponent: ({ error }) => (
    <div role="alert" className="rounded-2xl border border-destructive/40 p-6 text-sm text-destructive">
      Impossible de charger ce tournoi. {error instanceof Error ? error.message : ""}
    </div>
  ),
  notFoundComponent: () => (
    <div className="space-y-4 rounded-2xl border border-dashed border-border p-8 text-center">
      <p className="text-sm text-muted-foreground">Ce tournoi n'est pas disponible.</p>
      <Button variant="glass" asChild>
        <Link to="/tournois">Voir les tournois</Link>
      </Button>
    </div>
  ),
  component: TournamentPage,
});

function TournamentPage() {
  const { user } = Route.useRouteContext();
  const { tournamentId } = Route.useParams();
  const { data: teams } = useSuspenseQuery(tournamentTeamsQuery(tournamentId));
  const { data: matches } = useSuspenseQuery(tournamentMatchesQuery(tournamentId));
  const { data: t } = useSuspenseQuery(tournamentQuery(tournamentId));
  const { data: absences } = useSuspenseQuery(tournamentAbsencesQuery(tournamentId));
  const { data: isAdmin } = useSuspenseQuery(isAdminQuery(user.id));

  const myTeam = teams.find((x) => x.captain_id === user.id) ?? null;
  const accepted = teams.filter((x) => x.status === "acceptee");
  const names = Object.fromEntries(teams.map((x) => [x.id, x.name]));
  const standings = computeStandings(teams, matches);
  const podium = [...accepted].filter((x) => x.final_rank).sort((a, b) => a.final_rank! - b.final_rank!);
  const taken = teams.filter((x) => x.status !== "refusee").length;
  const left = teamsLeft(t.max_teams, taken);
  const canJoin = registrationOpen(t, taken) && !myTeam;
  const myMatches = myTeam ? matches.filter((m) => m.home_team_id === myTeam.id || m.away_team_id === myTeam.id) : [];

  return (
    <div className="space-y-5">
      <div>
        <Link to="/tournois" className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <ArrowLeft className="size-3.5" /> Tournois
        </Link>
        <div className="mt-2 flex items-start justify-between gap-3">
          <h1 className="text-xl font-bold leading-snug">{t.title}</h1>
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
              <CalendarDays className="size-3.5" /> Début le{" "}
              {format(new Date(`${t.starts_on}T12:00:00`), "d MMMM yyyy", { locale: fr })}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <Users className="size-3.5" /> {t.min_players} à {t.max_players} joueurs par équipe
          </span>
        </div>
      </div>

      {isAdmin && (
        <AdminTournamentPanel tournament={t} teams={teams} matches={matches} absences={absences} standings={standings} />
      )}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Prix</h2>
        <PrizeList prizes={[t.prize_first, t.prize_second, t.prize_third]} />
        {podium.length > 0 && (
          <ul className="space-y-1.5 rounded-2xl border border-primary/40 bg-gradient-card p-3">
            {podium.map((p) => (
              <li key={p.id} className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{PLACE_LABELS[p.final_rank! - 1]}</span>
                <span className="font-semibold">{p.name}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {myTeam ? (
        <MyTeamCard team={myTeam} canWithdraw={t.status === "inscriptions" && myTeam.status === "en_attente"} />
      ) : canJoin ? (
        <RegisterForm tournamentId={t.id} minPlayers={t.min_players} maxPlayers={t.max_players} left={left} deadline={t.registration_deadline} />
      ) : t.status === "inscriptions" ? (
        <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
          Les inscriptions sont closes : le tournoi est complet ou la date limite est passée.
        </p>
      ) : null}

      <Tabs defaultValue={matches.length > 0 ? "matchs" : "equipes"}>
        <TabsList className={`grid h-9 w-full ${myTeam?.status === "acceptee" ? "grid-cols-4" : "grid-cols-3"} rounded-xl bg-muted`}>
          <TabsTrigger value="classement" className="rounded-lg px-1 text-[11px]">Classement</TabsTrigger>
          <TabsTrigger value="matchs" className="rounded-lg px-1 text-[11px]">Matchs ({matches.length})</TabsTrigger>
          {myTeam?.status === "acceptee" && <TabsTrigger value="mes-matchs" className="rounded-lg px-1 text-[11px]">Mes matchs ({myMatches.length})</TabsTrigger>}
          <TabsTrigger value="equipes" className="rounded-lg px-1 text-[11px]">Équipes ({accepted.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="classement" className="mt-3">
          <StandingsTable rows={standings} highlight={myTeam?.id ?? null} />
        </TabsContent>
        <TabsContent value="matchs" className="mt-3 space-y-2.5">
          {matches.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              Le calendrier des matchs n'est pas encore publié.
            </p>
          ) : (
            matches.map((m) => <MatchLine key={m.id} match={m} names={names} />)
          )}
        </TabsContent>
        {myTeam?.status === "acceptee" && (
          <TabsContent value="mes-matchs" className="mt-3 space-y-2.5">
            <p className="rounded-2xl bg-surface p-3 text-[11px] text-muted-foreground">
              Votre adversaire, la date, l’heure et vos résultats précédents sont réunis ici.
            </p>
            {myMatches.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Votre calendrier sera visible après le tirage.</p>
            ) : (
              myMatches.map((m) => (
                <MemberMatch key={m.id} match={m} names={names} myTeamId={myTeam.id} reports={absences.filter((a) => a.reported_by === user.id)} />
              ))
            )}
          </TabsContent>
        )}
        <TabsContent value="equipes" className="mt-3">
          {accepted.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              Aucune équipe acceptée pour le moment.
            </p>
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
              {accepted.map((x) => (
                <li key={x.id} className="px-4 py-3">
                  <p className="text-sm font-semibold">{x.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{x.players.join(", ")}</p>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>
      </Tabs>

      {(t.description || t.rules) && (
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-4 text-sm">
          {t.description && <p className="whitespace-pre-line leading-relaxed">{t.description}</p>}
          {t.rules && (
            <div>
              <h2 className="mb-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Règlement</h2>
              <p className="whitespace-pre-line text-xs leading-relaxed text-muted-foreground">{t.rules}</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function MemberMatch({ match, names, myTeamId, reports }: { match: MatchRow; names: Record<string, string>; myTeamId: string; reports: AbsenceReportRow[] }) {
  const [open, setOpen] = useState(false);
  const opponentId = match.home_team_id === myTeamId ? match.away_team_id : match.home_team_id;
  const [teamId, setTeamId] = useState(opponentId);
  const [note, setNote] = useState("");
  const queryClient = useQueryClient();
  const myReports = reports.filter((r) => r.match_id === match.id);
  const report = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("report_match_absence", { _match_id: match.id, _team_id: teamId, _note: note.trim() });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Absence signalée. L’organisateur doit la vérifier.");
      setOpen(false);
      setNote("");
      queryClient.invalidateQueries({ queryKey: ["tournament-absences", match.tournament_id] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  return (
    <div className="space-y-2">
      <MatchLine match={match} names={names} />
      {myReports.length > 0 && (
        <p className="text-center text-[11px] text-warning">Signalement envoyé · {myReports[0]?.status === "signale" ? "en attente de vérification" : myReports[0]?.status === "confirme" ? "absence confirmée" : "signalement rejeté"}</p>
      )}
      {match.status === "prevu" && (
        <>
          <Button size="sm" variant="ghost" className="w-full text-xs" onClick={() => setOpen(!open)}>
            <X /> Signaler une absence
          </Button>
          {open && (
            <div className="space-y-3 rounded-2xl border border-border bg-surface p-3">
              <label className="block space-y-1.5 text-xs font-medium">
                Équipe absente
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={teamId} onChange={(e) => setTeamId(e.target.value)}>
                  {[match.home_team_id, match.away_team_id].map((id) => <option key={id} value={id}>{names[id]}</option>)}
                </select>
              </label>
              <label className="block space-y-1.5 text-xs font-medium">
                Précision pour l’organisateur
                <textarea className="min-h-20 w-full rounded-md border border-input bg-background p-3 text-sm" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex. personne n’est connecté à l’heure du match" />
              </label>
              <Button size="sm" variant="hero" className="w-full" disabled={report.isPending} onClick={() => report.mutate()}>Envoyer le signalement</Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function MyTeamCard({
  team,
  canWithdraw,
}: {
  team: { id: string; name: string; players: string[]; status: "en_attente" | "acceptee" | "refusee"; tournament_id: string };
  canWithdraw: boolean;
}) {
  const queryClient = useQueryClient();
  const withdraw = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("tournament_teams").delete().eq("id", team.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Votre équipe a été retirée du tournoi.");
      queryClient.invalidateQueries({ queryKey: ["tournament-teams", team.tournament_id] });
      queryClient.invalidateQueries({ queryKey: ["member-tournaments"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <section className="rounded-2xl border border-primary/40 bg-gradient-card p-4 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Shield className="size-5 text-primary-glow" />
          <div>
            <p className="text-[11px] text-muted-foreground">Mon équipe</p>
            <p className="text-sm font-semibold">{team.name}</p>
          </div>
        </div>
        <TeamStatusBadge status={team.status} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{team.players.join(", ")}</p>
      {team.status === "en_attente" && (
        <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-warning">
          <Clock className="size-3.5" /> L'organisateur doit encore vérifier votre équipe.
        </p>
      )}
      {team.status === "refusee" && (
        <p className="mt-2 text-[11px] text-destructive">Votre équipe n'a pas été retenue pour ce tournoi.</p>
      )}
      {canWithdraw && (
        <Button
          size="sm"
          variant="ghost"
          className="mt-2 h-8 px-2 text-xs text-destructive"
          disabled={withdraw.isPending}
          onClick={() => {
            if (window.confirm("Retirer votre équipe de ce tournoi ?")) withdraw.mutate();
          }}
        >
          <X /> Retirer mon équipe
        </Button>
      )}
    </section>
  );
}

function RegisterForm({
  tournamentId,
  minPlayers,
  maxPlayers,
  left,
  deadline,
}: {
  tournamentId: string;
  minPlayers: number;
  maxPlayers: number;
  left: number;
  deadline: string | null;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [players, setPlayers] = useState<string[]>(() => Array.from({ length: minPlayers }, () => ""));

  const register = useMutation({
    mutationFn: async () => {
      const problem = findTeamProblem(name, players, { min_players: minPlayers, max_players: maxPlayers });
      if (problem) throw new Error(problem);
      const { error } = await supabase.rpc("register_team", {
        _tournament_id: tournamentId,
        _name: name,
        _players: cleanPlayers(players),
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Équipe inscrite ! L'organisateur va la vérifier.");
      queryClient.invalidateQueries({ queryKey: ["tournament-teams", tournamentId] });
      queryClient.invalidateQueries({ queryKey: ["member-tournaments"] });
    },
    onError: (e: Error) => toast.error(e.message || "Inscription impossible."),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    register.mutate();
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-border bg-card p-4">
      <div>
        <h2 className="text-base font-semibold">Inscrire mon équipe</h2>
        <p className="text-xs text-muted-foreground">
          Gratuit · {left} place{left > 1 ? "s" : ""} restante{left > 1 ? "s" : ""}
          {deadline && ` · jusqu'au ${format(new Date(deadline), "d MMM à HH:mm", { locale: fr })}`}
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="team-name">Nom de l'équipe</Label>
        <Input id="team-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Ex. Les Lions de Matoto" />
      </div>
      <div className="space-y-2">
        <Label>
          Joueurs ({minPlayers} à {maxPlayers}) — vous inclus si vous jouez
        </Label>
        {players.map((p, i) => (
          <div key={i} className="flex gap-2">
            <Input
              aria-label={`Joueur ${i + 1}`}
              value={p}
              maxLength={60}
              placeholder={`Joueur ${i + 1}`}
              onChange={(e) => setPlayers((prev) => prev.map((x, j) => (j === i ? e.target.value : x)))}
            />
            {players.length > minPlayers && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label={`Retirer le joueur ${i + 1}`}
                onClick={() => setPlayers((prev) => prev.filter((_, j) => j !== i))}
              >
                <Trash2 />
              </Button>
            )}
          </div>
        ))}
        {players.length < maxPlayers && (
          <Button type="button" size="sm" variant="glass" onClick={() => setPlayers((prev) => [...prev, ""])}>
            <Plus /> Ajouter un joueur
          </Button>
        )}
      </div>
      <Button type="submit" variant="hero" className="w-full" disabled={register.isPending}>
        {register.isPending ? <Loader2 className="animate-spin" /> : <Shield />} Inscrire l'équipe
      </Button>
    </form>
  );
}
