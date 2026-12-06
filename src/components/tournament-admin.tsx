import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Flag,
  Loader2,
  Pencil,
  Plus,
  Save,
  ShieldCheck,
  Shuffle,
  Trophy,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  EMPTY_TOURNAMENT_FORM,
  PLACE_LABELS,
  TOURNAMENT_STATUS_LABELS,
  formToRow,
  rowToForm,
  toLocalInput,
  validateTournamentForm,
  type AbsenceReportRow,
  type MatchRow,
  type StandingRow,
  type TeamRow,
  type TournamentForm,
  type TournamentRow,
  type TournamentStatus,
} from "@/lib/tournaments";
import { formatGNF } from "@/lib/wallet";
import { MatchLine, TeamStatusBadge } from "@/components/tournament-parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

function useTournamentRefresh(tournamentId: string) {
  const queryClient = useQueryClient();
  return () => {
    for (const key of [
      ["member-tournaments"],
      ["admin", "tournaments"],
      ["tournament", tournamentId],
      ["tournament-teams", tournamentId],
      ["tournament-matches", tournamentId],
      ["tournament-absences", tournamentId],
    ]) {
      void queryClient.invalidateQueries({ queryKey: key });
    }
  };
}

export function TournamentCreateButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="hero" size="sm" onClick={() => setOpen(true)}>
        <Plus /> Créer un tournoi
      </Button>
      {open && <TournamentFormDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function TournamentFormDialog({ tournament, onClose }: { tournament?: TournamentRow; onClose: () => void }) {
  const [form, setForm] = useState<TournamentForm>(() => (tournament ? rowToForm(tournament) : EMPTY_TOURNAMENT_FORM));
  const refresh = useTournamentRefresh(tournament?.id ?? "");
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: async (status: TournamentStatus) => {
      const problem = validateTournamentForm(form);
      if (problem) throw new Error(problem);
      const row = { ...formToRow(form), game_name: tournament?.game_name || "BARRY GAINS Football" };
      const { error } = tournament
        ? await supabase.from("tournaments").update(row).eq("id", tournament.id)
        : await supabase.from("tournaments").insert({ ...row, status });
      if (error) throw new Error(error.message);
    },
    onSuccess: (_data, status) => {
      toast.success(tournament ? "Tournoi modifié." : status === "inscriptions" ? "Tournoi publié." : "Brouillon enregistré.");
      if (tournament) refresh();
      else {
        void queryClient.invalidateQueries({ queryKey: ["member-tournaments"] });
        void queryClient.invalidateQueries({ queryKey: ["admin", "tournaments"] });
      }
      onClose();
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const set = <K extends keyof TournamentForm>(key: K, value: TournamentForm[K]) =>
    setForm((previous) => ({ ...previous, [key]: value }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(tournament?.status ?? "brouillon");
  };

  return (
    <Dialog open onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-3xl border-border bg-card">
        <DialogHeader>
          <DialogTitle>{tournament ? "Modifier le tournoi" : "Créer un tournoi"}</DialogTitle>
          <DialogDescription>Inscription gratuite · matchs dans BARRY GAINS Football</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Titre" htmlFor="tournament-title">
            <Input id="tournament-title" value={form.title} maxLength={120} onChange={(e) => set("title", e.target.value)} placeholder="Ex. Coupe de Conakry" />
          </Field>
          <Field label="Description" htmlFor="tournament-description">
            <Textarea id="tournament-description" rows={3} value={form.description} maxLength={3000} onChange={(e) => set("description", e.target.value)} />
          </Field>
          <Field label="Règlement" htmlFor="tournament-rules">
            <Textarea id="tournament-rules" rows={4} value={form.rules} maxLength={3000} onChange={(e) => set("rules", e.target.value)} placeholder="Durée, fair-play, retards, égalités…" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Lieu" htmlFor="tournament-location">
              <Input id="tournament-location" value={form.location} maxLength={150} onChange={(e) => set("location", e.target.value)} />
            </Field>
            <Field label="Date de début" htmlFor="tournament-start">
              <Input id="tournament-start" type="date" value={form.starts_on} onChange={(e) => set("starts_on", e.target.value)} />
            </Field>
            <Field label="Fin des inscriptions" htmlFor="tournament-deadline">
              <Input id="tournament-deadline" type="datetime-local" value={form.registration_deadline} onChange={(e) => set("registration_deadline", e.target.value)} />
            </Field>
            <Field label="Équipes maximum" htmlFor="tournament-max-teams">
              <Input id="tournament-max-teams" type="number" min={2} max={64} value={form.max_teams} onChange={(e) => set("max_teams", e.target.value)} />
            </Field>
            <Field label="Joueurs minimum" htmlFor="tournament-min-players">
              <Input id="tournament-min-players" type="number" min={1} max={11} value={form.min_players} onChange={(e) => set("min_players", e.target.value)} />
            </Field>
            <Field label="Joueurs maximum" htmlFor="tournament-max-players">
              <Input id="tournament-max-players" type="number" min={1} max={25} value={form.max_players} onChange={(e) => set("max_players", e.target.value)} />
            </Field>
            <Field label="1er prix (GNF)" htmlFor="tournament-prize-first">
              <Input id="tournament-prize-first" type="number" min={0} value={form.prize_first} onChange={(e) => set("prize_first", e.target.value)} />
            </Field>
            <Field label="2e prix (GNF)" htmlFor="tournament-prize-second">
              <Input id="tournament-prize-second" type="number" min={0} value={form.prize_second} onChange={(e) => set("prize_second", e.target.value)} />
            </Field>
            <Field label="3e prix (GNF)" htmlFor="tournament-prize-third">
              <Input id="tournament-prize-third" type="number" min={0} value={form.prize_third} onChange={(e) => set("prize_third", e.target.value)} />
            </Field>
            <Field label="Buts gagnés sur forfait" htmlFor="tournament-forfeit">
              <Input id="tournament-forfeit" type="number" min={0} max={20} value={form.forfeit_score} onChange={(e) => set("forfeit_score", e.target.value)} />
            </Field>
          </div>
          <p className="rounded-xl bg-surface p-3 text-[11px] leading-relaxed text-muted-foreground">
            Un forfait donne {form.forfeit_score || "0"}–0 à l’adversaire. Les récompenses restent en attente jusqu’à leur validation dans Administration.
          </p>
          {tournament ? (
            <Button type="submit" variant="hero" className="w-full" disabled={save.isPending}>
              {save.isPending ? <Loader2 className="animate-spin" /> : <Save />} Enregistrer les modifications
            </Button>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Button type="submit" variant="glass" disabled={save.isPending}>Brouillon</Button>
              <Button type="button" variant="hero" disabled={save.isPending} onClick={() => save.mutate("inscriptions")}>
                {save.isPending ? <Loader2 className="animate-spin" /> : <Check />} Publier
              </Button>
            </div>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}

export function AdminTournamentPanel({
  tournament,
  teams,
  matches,
  absences,
  standings,
}: {
  tournament: TournamentRow;
  teams: TeamRow[];
  matches: MatchRow[];
  absences: AbsenceReportRow[];
  standings: StandingRow[];
}) {
  const refresh = useTournamentRefresh(tournament.id);
  const [editing, setEditing] = useState(false);
  const accepted = teams.filter((team) => team.status === "acceptee");
  const pending = teams.filter((team) => team.status === "en_attente");
  const names = Object.fromEntries(teams.map((team) => [team.id, team.name]));

  const reviewTeam = useMutation({
    mutationFn: async ({ teamId, status }: { teamId: string; status: "acceptee" | "refusee" }) => {
      const { error } = await supabase.rpc("review_tournament_team", { _team_id: teamId, _status: status });
      if (error) throw new Error(error.message);
    },
    onSuccess: (_data, variables) => {
      toast.success(variables.status === "acceptee" ? "Équipe acceptée." : "Équipe refusée.");
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const draw = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("draw_tournament", { _tournament_id: tournament.id });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: (count) => {
      toast.success(`Tirage terminé : ${count} matchs créés.`);
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const changeStatus = useMutation({
    mutationFn: async (status: TournamentStatus) => {
      const { error } = await supabase.from("tournaments").update({ status }).eq("id", tournament.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Statut du tournoi mis à jour.");
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <section className="overflow-hidden rounded-3xl border border-primary/40 bg-gradient-card shadow-soft">
      <div className="border-b border-border/60 p-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-5 text-primary-glow" />
          <h2 className="text-base font-semibold">Gestion administrateur</h2>
        </div>
        <div className="mt-3 grid grid-cols-4 gap-2 text-center">
          <AdminKpi label="Demandes" value={pending.length} />
          <AdminKpi label="Acceptées" value={accepted.length} />
          <AdminKpi label="Joués" value={matches.filter((m) => m.status === "joue").length} />
          <AdminKpi label="Absences" value={absences.filter((a) => a.status === "signale").length} />
        </div>
      </div>

      <Tabs defaultValue="equipes" className="p-3">
        <TabsList className="grid h-9 w-full grid-cols-4 rounded-xl bg-muted">
          <TabsTrigger value="equipes" className="rounded-lg px-1 text-[11px]">Équipes</TabsTrigger>
          <TabsTrigger value="matchs" className="rounded-lg px-1 text-[11px]">Matchs</TabsTrigger>
          <TabsTrigger value="prix" className="rounded-lg px-1 text-[11px]">Prix</TabsTrigger>
          <TabsTrigger value="reglages" className="rounded-lg px-1 text-[11px]">Réglages</TabsTrigger>
        </TabsList>

        <TabsContent value="equipes" className="mt-3 space-y-3">
          {!tournament.drawn_at && matches.length === 0 && (
            <div className="rounded-2xl border border-border bg-card p-4">
              <h3 className="flex items-center gap-2 text-sm font-semibold"><Shuffle className="size-4 text-primary-glow" /> Tirage au sort</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Les équipes acceptées sont mélangées, puis un calendrier en journées est créé. Chaque équipe rencontre toutes les autres.
              </p>
              <Button
                variant="hero"
                className="mt-3 w-full"
                disabled={accepted.length < 2 || draw.isPending}
                onClick={() => {
                  if (window.confirm(`Mélanger les ${accepted.length} équipes et créer tous les matchs ?`)) draw.mutate();
                }}
              >
                {draw.isPending ? <Loader2 className="animate-spin" /> : <Shuffle />}
                {accepted.length < 2 ? "Acceptez au moins 2 équipes" : "Effectuer le tirage"}
              </Button>
            </div>
          )}
          {teams.length === 0 ? (
            <EmptyAdmin text="Aucune demande d’inscription pour le moment." />
          ) : (
            <ul className="space-y-2">
              {teams.map((team) => (
                <li key={team.id} className="rounded-2xl border border-border bg-card p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{team.name}</p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{team.players.join(", ")}</p>
                    </div>
                    <TeamStatusBadge status={team.status} />
                  </div>
                  {team.status !== "acceptee" && (
                    <Button size="sm" variant="hero" className="mt-3" disabled={reviewTeam.isPending} onClick={() => reviewTeam.mutate({ teamId: team.id, status: "acceptee" })}>
                      <Check /> Accepter
                    </Button>
                  )}
                  {team.status !== "refusee" && (
                    <Button size="sm" variant="ghost" className="mt-3 text-destructive" disabled={reviewTeam.isPending} onClick={() => reviewTeam.mutate({ teamId: team.id, status: "refusee" })}>
                      <X /> Refuser
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="matchs" className="mt-3 space-y-3">
          {absences.length > 0 && (
            <div className="space-y-2 rounded-2xl border border-warning/40 bg-card p-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold"><AlertTriangle className="size-4 text-warning" /> Signalements d’absence</h3>
              {absences.map((report) => (
                <AbsenceAdminLine key={report.id} report={report} names={names} onChanged={refresh} />
              ))}
            </div>
          )}
          {matches.length === 0 ? (
            <EmptyAdmin text="Effectuez le tirage dans l’onglet Équipes pour créer le calendrier." />
          ) : (
            matches.map((match) => <AdminMatchCard key={match.id} match={match} names={names} onChanged={refresh} />)
          )}
        </TabsContent>

        <TabsContent value="prix" className="mt-3">
          <PrizeAssignment tournament={tournament} teams={accepted} standings={standings} onChanged={refresh} />
        </TabsContent>

        <TabsContent value="reglages" className="mt-3 space-y-3">
          <div className="space-y-2 rounded-2xl border border-border bg-card p-4">
            <Label>Statut du tournoi</Label>
            <Select value={tournament.status} onValueChange={(value) => changeStatus.mutate(value as TournamentStatus)} disabled={changeStatus.isPending}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(TOURNAMENT_STATUS_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="glass" className="w-full" onClick={() => setEditing(true)}><Pencil /> Modifier les règles, dates et prix</Button>
          </div>
          <p className="rounded-2xl border border-border bg-surface p-3 text-xs leading-relaxed text-muted-foreground">
            Score de forfait actuel : <strong className="text-foreground">{tournament.forfeit_score}–0</strong>. Les prix sont crédités au capitaine seulement après une seconde validation dans Administration.
          </p>
        </TabsContent>
      </Tabs>
      {editing && <TournamentFormDialog tournament={tournament} onClose={() => setEditing(false)} />}
    </section>
  );
}

function AdminKpi({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-background/35 p-2">
      <p className="text-sm font-bold tabular-nums">{value}</p>
      <p className="text-[9px] text-muted-foreground">{label}</p>
    </div>
  );
}

function EmptyAdmin({ text }: { text: string }) {
  return <p className="rounded-2xl border border-dashed border-border p-5 text-center text-xs text-muted-foreground">{text}</p>;
}

function AbsenceAdminLine({ report, names, onChanged }: { report: AbsenceReportRow; names: Record<string, string>; onChanged: () => void }) {
  const review = useMutation({
    mutationFn: async (decision: "confirme" | "rejete") => {
      const { error } = await supabase.rpc("review_absence_report", { _report_id: report.id, _decision: decision });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { toast.success("Signalement examiné."); onChanged(); },
    onError: (error: Error) => toast.error(error.message),
  });
  const labels = { signale: "À vérifier", confirme: "Absence confirmée", rejete: "Signalement rejeté" } as const;
  return (
    <div className="rounded-xl bg-surface p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold">{names[report.team_id] ?? "Équipe"}</p>
          {report.note && <p className="mt-1 text-[11px] text-muted-foreground">{report.note}</p>}
        </div>
        <span className="text-[10px] text-warning">{labels[report.status]}</span>
      </div>
      {report.status === "signale" && (
        <div className="mt-2 flex gap-2">
          <Button size="sm" variant="glass" disabled={review.isPending} onClick={() => review.mutate("confirme")}><Check /> Vérifier</Button>
          <Button size="sm" variant="ghost" disabled={review.isPending} onClick={() => review.mutate("rejete")}><X /> Rejeter</Button>
        </div>
      )}
    </div>
  );
}

function AdminMatchCard({ match, names, onChanged }: { match: MatchRow; names: Record<string, string>; onChanged: () => void }) {
  const [scheduledAt, setScheduledAt] = useState(toLocalInput(match.scheduled_at));
  const [venue, setVenue] = useState(match.venue);
  const [homeScore, setHomeScore] = useState(match.home_score?.toString() ?? "");
  const [awayScore, setAwayScore] = useState(match.away_score?.toString() ?? "");
  const [externalId, setExternalId] = useState(match.external_match_id ?? "");
  const schedule = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("tournament_matches").update({
        scheduled_at: scheduledAt ? new Date(scheduledAt).toISOString() : null,
        venue: venue.trim(),
        external_match_id: externalId.trim() || null,
      }).eq("id", match.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { toast.success("Calendrier du match enregistré."); onChanged(); },
    onError: (error: Error) => toast.error(error.message),
  });
  const result = useMutation({
    mutationFn: async () => {
      if (!/^\d+$/.test(homeScore) || !/^\d+$/.test(awayScore)) throw new Error("Saisissez les deux scores.");
      const { error } = await supabase.rpc("save_match_result", {
        _match_id: match.id,
        _home_score: Number(homeScore),
        _away_score: Number(awayScore),
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { toast.success("Résultat vérifié et classement actualisé."); onChanged(); },
    onError: (error: Error) => toast.error(error.message),
  });
  const forfeit = useMutation({
    mutationFn: async (teamId: string) => {
      const { error } = await supabase.rpc("declare_match_forfeit", { _match_id: match.id, _forfeit_team_id: teamId });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { toast.success("Forfait appliqué et classement actualisé."); onChanged(); },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="space-y-2">
      <MatchLine match={match} names={names} />
      <details className="rounded-2xl border border-border bg-card p-3">
        <summary className="cursor-pointer text-xs font-semibold text-primary-glow">Programmer, saisir le score ou déclarer un forfait</summary>
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Date et heure" htmlFor={`schedule-${match.id}`}>
              <Input id={`schedule-${match.id}`} type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
            </Field>
            <Field label="Lieu / salon de jeu" htmlFor={`venue-${match.id}`}>
              <Input id={`venue-${match.id}`} value={venue} maxLength={150} onChange={(e) => setVenue(e.target.value)} />
            </Field>
          </div>
          <Field label="Identifiant du match dans le jeu (facultatif)" htmlFor={`external-${match.id}`}>
            <Input id={`external-${match.id}`} value={externalId} maxLength={200} onChange={(e) => setExternalId(e.target.value)} placeholder="Fourni par le jeu en ligne" />
          </Field>
          <Button size="sm" variant="glass" className="w-full" disabled={schedule.isPending} onClick={() => schedule.mutate()}>
            <CalendarClock /> Enregistrer le calendrier
          </Button>
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
            <Field label={names[match.home_team_id] ?? "Domicile"} htmlFor={`home-score-${match.id}`}>
              <Input id={`home-score-${match.id}`} inputMode="numeric" type="number" min={0} max={99} value={homeScore} onChange={(e) => setHomeScore(e.target.value)} />
            </Field>
            <span className="pb-3 text-xs text-muted-foreground">–</span>
            <Field label={names[match.away_team_id] ?? "Extérieur"} htmlFor={`away-score-${match.id}`}>
              <Input id={`away-score-${match.id}`} inputMode="numeric" type="number" min={0} max={99} value={awayScore} onChange={(e) => setAwayScore(e.target.value)} />
            </Field>
          </div>
          <Button size="sm" variant="hero" className="w-full" disabled={result.isPending} onClick={() => result.mutate()}>
            <Check /> Vérifier ce résultat
          </Button>
          {match.status === "prevu" && (
            <div className="grid grid-cols-2 gap-2 border-t border-border pt-3">
              {[match.home_team_id, match.away_team_id].map((teamId) => (
                <Button
                  key={teamId}
                  size="sm"
                  variant="ghost"
                  className="h-auto whitespace-normal py-2 text-[11px] text-destructive"
                  disabled={forfeit.isPending}
                  onClick={() => {
                    if (window.confirm(`Déclarer ${names[teamId]} forfait ? Le score réglementaire sera appliqué.`)) forfeit.mutate(teamId);
                  }}
                >
                  <Flag /> Forfait de {names[teamId]}
                </Button>
              ))}
            </div>
          )}
        </div>
      </details>
    </div>
  );
}

function PrizeAssignment({ tournament, teams, standings, onChanged }: { tournament: TournamentRow; teams: TeamRow[]; standings: StandingRow[]; onChanged: () => void }) {
  const [winners, setWinners] = useState<string[]>(() => [0, 1, 2].map((index) => standings[index]?.teamId ?? "none"));
  const award = useMutation({
    mutationFn: async () => {
      const ids = winners.filter((id) => id !== "none");
      if (ids.length === 0) throw new Error("Choisissez au moins un gagnant.");
      if (new Set(ids).size !== ids.length) throw new Error("Une équipe ne peut occuper qu’une seule place.");
      const { data, error } = await supabase.rpc("award_tournament_prizes", { _tournament_id: tournament.id, _team_ids: ids });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: (count) => {
      toast.success(`${count} récompense${count > 1 ? "s" : ""} placée${count > 1 ? "s" : ""} en attente de validation.`);
      onChanged();
    },
    onError: (error: Error) => toast.error(error.message),
  });
  if (tournament.prizes_awarded_at) {
    return <p className="rounded-2xl border border-success/30 bg-card p-5 text-center text-sm text-success"><Trophy className="mx-auto mb-2 size-6" /> Les gagnants sont enregistrés et leurs récompenses attendent la validation financière.</p>;
  }
  return (
    <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div>
        <h3 className="flex items-center gap-2 text-sm font-semibold"><Trophy className="size-4 text-warning" /> Valider les gagnants</h3>
        <p className="mt-1 text-xs text-muted-foreground">Le classement propose les trois premiers ; vous pouvez modifier ce choix après vérification.</p>
      </div>
      {[0, 1, 2].map((index) => (
        <div key={index} className="space-y-1.5">
          <Label>{PLACE_LABELS[index]} · {formatGNF([tournament.prize_first, tournament.prize_second, tournament.prize_third][index] ?? 0)}</Label>
          <Select value={winners[index] ?? "none"} onValueChange={(value) => setWinners((previous) => previous.map((old, i) => i === index ? value : old))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Aucune équipe</SelectItem>
              {teams.map((team) => <SelectItem key={team.id} value={team.id}>{team.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      ))}
      <Button variant="hero" className="w-full" disabled={award.isPending || teams.length === 0} onClick={() => award.mutate()}>
        {award.isPending ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Enregistrer les récompenses
      </Button>
      <p className="text-[11px] leading-relaxed text-muted-foreground">Aucun solde n’est crédité ici : chaque récompense devra encore être validée dans Administration.</p>
    </div>
  );
}
