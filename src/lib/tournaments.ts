import type { Database } from "@/integrations/supabase/types";

export type TournamentRow = Database["public"]["Tables"]["tournaments"]["Row"];
export type TeamRow = Database["public"]["Tables"]["tournament_teams"]["Row"];
export type MatchRow = Database["public"]["Tables"]["tournament_matches"]["Row"];
export type AbsenceReportRow = Database["public"]["Tables"]["tournament_absence_reports"]["Row"];
export type TournamentStatus = Database["public"]["Enums"]["tournament_status"];
export type TeamStatus = Database["public"]["Enums"]["team_status"];
export type MatchStatus = Database["public"]["Enums"]["match_status"];
export type MemberTournament = Database["public"]["Functions"]["list_member_tournaments"]["Returns"][number];

export const TOURNAMENT_STATUS_LABELS: Record<TournamentStatus, string> = {
  brouillon: "Brouillon",
  inscriptions: "Inscriptions ouvertes",
  en_cours: "En cours",
  termine: "Terminé",
  annule: "Annulé",
};

export const TEAM_STATUS_LABELS: Record<TeamStatus, string> = {
  en_attente: "En attente de validation",
  acceptee: "Acceptée",
  refusee: "Refusée",
};

export const MATCH_STATUS_LABELS: Record<MatchStatus, string> = {
  prevu: "Prévu",
  joue: "Joué",
  annule: "Annulé",
};

export const PLACE_LABELS = ["1re place", "2e place", "3e place"] as const;

/** Points attribués par match, comme dans un championnat classique. */
export const POINTS_WIN = 3;
export const POINTS_DRAW = 1;

export type StandingRow = {
  teamId: string;
  name: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
};

/**
 * Classement calculé à partir des seuls matchs joués entre équipes acceptées.
 * Tri : points, différence de buts, buts marqués, puis nom.
 */
export function computeStandings(
  teams: Pick<TeamRow, "id" | "name" | "status">[],
  matches: Pick<MatchRow, "home_team_id" | "away_team_id" | "home_score" | "away_score" | "status">[],
): StandingRow[] {
  const rows = new Map<string, StandingRow>();
  for (const t of teams) {
    if (t.status !== "acceptee") continue;
    rows.set(t.id, {
      teamId: t.id,
      name: t.name,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDiff: 0,
      points: 0,
    });
  }
  for (const m of matches) {
    if (m.status !== "joue" || m.home_score == null || m.away_score == null) continue;
    const home = rows.get(m.home_team_id);
    const away = rows.get(m.away_team_id);
    if (!home || !away) continue;
    home.played++;
    away.played++;
    home.goalsFor += m.home_score;
    home.goalsAgainst += m.away_score;
    away.goalsFor += m.away_score;
    away.goalsAgainst += m.home_score;
    if (m.home_score > m.away_score) {
      home.won++;
      away.lost++;
      home.points += POINTS_WIN;
    } else if (m.home_score < m.away_score) {
      away.won++;
      home.lost++;
      away.points += POINTS_WIN;
    } else {
      home.drawn++;
      away.drawn++;
      home.points += POINTS_DRAW;
      away.points += POINTS_DRAW;
    }
  }
  return [...rows.values()]
    .map((r) => ({ ...r, goalDiff: r.goalsFor - r.goalsAgainst }))
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.goalDiff - a.goalDiff ||
        b.goalsFor - a.goalsFor ||
        a.name.localeCompare(b.name, "fr"),
    );
}

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/** Nettoie la liste des joueurs comme `register_team` : espaces, lignes vides et doublons retirés. */
export function cleanPlayers(raw: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of raw.map(squash)) {
    if (!p || seen.has(p.toLowerCase())) continue;
    seen.add(p.toLowerCase());
    out.push(p);
  }
  return out;
}

/** Même contrôle que `register_team` côté base de données, pour un message immédiat. */
export function findTeamProblem(
  name: string,
  players: string[],
  t: { min_players: number; max_players: number },
): string | null {
  const n = squash(name);
  if (n.length < 2 || n.length > 60) return "Le nom de l'équipe doit faire entre 2 et 60 caractères.";
  const cleaned = cleanPlayers(players);
  if (cleaned.some((p) => p.length > 60)) return "Chaque nom de joueur doit faire 60 caractères au maximum.";
  if (cleaned.length < t.min_players || cleaned.length > t.max_players) {
    return `Votre équipe doit compter entre ${t.min_players} et ${t.max_players} joueurs.`;
  }
  return null;
}

export function teamsLeft(maxTeams: number, taken: number): number {
  return Math.max(0, maxTeams - taken);
}

export function registrationOpen(
  t: { status: TournamentStatus; registration_deadline: string | null; max_teams: number },
  taken: number,
  now = new Date(),
): boolean {
  if (t.status !== "inscriptions") return false;
  if (t.registration_deadline && new Date(t.registration_deadline) < now) return false;
  return teamsLeft(t.max_teams, taken) > 0;
}

export type TournamentForm = {
  title: string;
  description: string;
  rules: string;
  location: string;
  starts_on: string;
  registration_deadline: string;
  max_teams: string;
  min_players: string;
  max_players: string;
  prize_first: string;
  prize_second: string;
  prize_third: string;
  forfeit_score: string;
};

export const EMPTY_TOURNAMENT_FORM: TournamentForm = {
  title: "",
  description: "",
  rules: "",
  location: "Conakry",
  starts_on: "",
  registration_deadline: "",
  max_teams: "8",
  min_players: "5",
  max_players: "10",
  prize_first: "0",
  prize_second: "0",
  prize_third: "0",
  forfeit_score: "2",
};

const int = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : NaN);

/** Vérifie le formulaire admin avec les mêmes limites que la table `tournaments`. */
export function validateTournamentForm(f: TournamentForm): string | null {
  const title = f.title.trim();
  if (title.length < 3 || title.length > 120) return "Le titre doit faire entre 3 et 120 caractères.";
  const maxTeams = int(f.max_teams);
  if (!(maxTeams >= 2 && maxTeams <= 64)) return "Le nombre d'équipes doit être entre 2 et 64.";
  const minP = int(f.min_players);
  const maxP = int(f.max_players);
  if (!(minP >= 1 && minP <= 11)) return "Le minimum de joueurs doit être entre 1 et 11.";
  if (!(maxP >= minP && maxP <= 25)) return "Le maximum de joueurs doit être entre le minimum et 25.";
  for (const p of [f.prize_first, f.prize_second, f.prize_third]) {
    const v = int(p || "0");
    if (!(v >= 0 && v <= 100_000_000)) return "Chaque prix doit être un montant entre 0 et 100 000 000 GNF.";
  }
  const forfeitScore = int(f.forfeit_score);
  if (!(forfeitScore >= 0 && forfeitScore <= 20)) return "Le score de forfait doit être entre 0 et 20 buts.";
  return null;
}

export function formToRow(f: TournamentForm) {
  return {
    title: f.title.trim(),
    description: f.description.trim(),
    rules: f.rules.trim(),
    location: f.location.trim(),
    starts_on: f.starts_on || null,
    registration_deadline: f.registration_deadline ? new Date(f.registration_deadline).toISOString() : null,
    max_teams: int(f.max_teams),
    min_players: int(f.min_players),
    max_players: int(f.max_players),
    prize_first: int(f.prize_first || "0"),
    prize_second: int(f.prize_second || "0"),
    prize_third: int(f.prize_third || "0"),
    forfeit_score: int(f.forfeit_score),
  };
}

function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function rowToForm(t: TournamentRow): TournamentForm {
  return {
    title: t.title,
    description: t.description,
    rules: t.rules,
    location: t.location,
    starts_on: t.starts_on ?? "",
    registration_deadline: toLocalInput(t.registration_deadline),
    max_teams: String(t.max_teams),
    min_players: String(t.min_players),
    max_players: String(t.max_players),
    prize_first: String(t.prize_first),
    prize_second: String(t.prize_second),
    prize_third: String(t.prize_third),
    forfeit_score: String(t.forfeit_score),
  };
}

export { toLocalInput };
