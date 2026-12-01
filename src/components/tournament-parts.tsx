import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { CalendarDays, MapPin, Medal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatGNF } from "@/lib/wallet";
import {
  MATCH_STATUS_LABELS,
  PLACE_LABELS,
  TEAM_STATUS_LABELS,
  TOURNAMENT_STATUS_LABELS,
  type MatchRow,
  type StandingRow,
  type TeamStatus,
  type TournamentStatus,
} from "@/lib/tournaments";
import { cn } from "@/lib/utils";

export function TournamentStatusBadge({ status }: { status: TournamentStatus }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "rounded-full border-transparent text-[10px] font-semibold",
        status === "inscriptions" && "bg-success/15 text-success",
        status === "en_cours" && "bg-accent text-primary-glow",
        status === "termine" && "bg-muted text-muted-foreground",
        status === "annule" && "bg-destructive/15 text-destructive",
        status === "brouillon" && "bg-warning/15 text-warning",
      )}
    >
      {TOURNAMENT_STATUS_LABELS[status]}
    </Badge>
  );
}

export function TeamStatusBadge({ status }: { status: TeamStatus }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "rounded-full border-transparent text-[10px] font-semibold",
        status === "acceptee" && "bg-success/15 text-success",
        status === "en_attente" && "bg-warning/15 text-warning",
        status === "refusee" && "bg-destructive/15 text-destructive",
      )}
    >
      {TEAM_STATUS_LABELS[status]}
    </Badge>
  );
}

export function PrizeList({ prizes }: { prizes: number[] }) {
  const items = prizes.map((p, i) => ({ p, i })).filter((x) => x.p > 0);
  if (items.length === 0) {
    return <p className="text-xs text-muted-foreground">Aucun prix en argent pour ce tournoi.</p>;
  }
  return (
    <ul className="grid grid-cols-3 gap-2">
      {items.map(({ p, i }) => (
        <li key={i} className="rounded-2xl border border-border bg-surface p-3 text-center">
          <Medal className={cn("mx-auto size-5", i === 0 ? "text-warning" : "text-primary-glow")} />
          <p className="mt-1 text-[10px] text-muted-foreground">{PLACE_LABELS[i]}</p>
          <p className="text-xs font-bold tabular-nums">{formatGNF(p)}</p>
        </li>
      ))}
    </ul>
  );
}

export function StandingsTable({ rows, highlight }: { rows: StandingRow[]; highlight?: string | null }) {
  if (rows.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        Le classement apparaîtra quand des équipes seront acceptées.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card">
      <table className="w-full text-xs tabular-nums">
        <thead className="text-[10px] uppercase tracking-wider text-muted-foreground">
          <tr className="border-b border-border">
            <th className="px-3 py-2 text-left">#</th>
            <th className="px-1 py-2 text-left">Équipe</th>
            <th className="px-1.5 py-2" title="Matchs joués">J</th>
            <th className="px-1.5 py-2" title="Victoires">G</th>
            <th className="px-1.5 py-2" title="Nuls">N</th>
            <th className="px-1.5 py-2" title="Défaites">P</th>
            <th className="px-1.5 py-2" title="Différence de buts">Diff</th>
            <th className="px-3 py-2">Pts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.teamId} className={cn("border-b border-border/60 last:border-0", highlight === r.teamId && "bg-accent/60")}>
              <td className="px-3 py-2.5 font-semibold text-muted-foreground">{i + 1}</td>
              <td className="max-w-[9rem] truncate px-1 py-2.5 font-semibold">{r.name}</td>
              <td className="px-1.5 py-2.5 text-center">{r.played}</td>
              <td className="px-1.5 py-2.5 text-center">{r.won}</td>
              <td className="px-1.5 py-2.5 text-center">{r.drawn}</td>
              <td className="px-1.5 py-2.5 text-center">{r.lost}</td>
              <td className="px-1.5 py-2.5 text-center">{r.goalDiff > 0 ? `+${r.goalDiff}` : r.goalDiff}</td>
              <td className="px-3 py-2.5 text-center font-bold text-primary-glow">{r.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t border-border/60 px-3 py-2 text-[10px] text-muted-foreground">
        Victoire 3 pts · Nul 1 pt · Défaite 0 pt
      </p>
    </div>
  );
}

export function MatchLine({ match: m, names }: { match: MatchRow; names: Record<string, string> }) {
  const played = m.status === "joue";
  return (
    <div className="rounded-2xl border border-border bg-card p-3.5">
      <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span className="truncate">{m.round || "Match"}</span>
        <span className={cn(m.status === "annule" && "text-destructive")}>{MATCH_STATUS_LABELS[m.status]}</span>
      </div>
      <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <span className="truncate text-right text-sm font-semibold">{names[m.home_team_id] ?? "Équipe"}</span>
        <span className="rounded-lg bg-surface px-2.5 py-1 text-sm font-bold tabular-nums">
          {played ? `${m.home_score} – ${m.away_score}` : "vs"}
        </span>
        <span className="truncate text-sm font-semibold">{names[m.away_team_id] ?? "Équipe"}</span>
      </div>
      {played && (m.forfeit_team_id || m.result_source === "jeu") && (
        <p className="mt-2 text-center text-[11px] font-medium text-primary-glow">
          {m.forfeit_team_id
            ? `Forfait de ${names[m.forfeit_team_id] ?? "l'équipe"} · score réglementaire`
            : "Score transmis et vérifié par le jeu"}
        </p>
      )}
      {(m.scheduled_at || m.venue) && (
        <div className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          {m.scheduled_at && (
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="size-3" />
              {format(new Date(m.scheduled_at), "EEE d MMM, HH:mm", { locale: fr })}
            </span>
          )}
          {m.venue && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3" /> {m.venue}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
