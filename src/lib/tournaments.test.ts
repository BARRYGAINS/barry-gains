import { describe, expect, it } from "vitest";
import { cleanPlayers, computeStandings, findTeamProblem, registrationOpen, validateTournamentForm, EMPTY_TOURNAMENT_FORM } from "./tournaments";

const team = (id: string, status: "acceptee" | "en_attente" | "refusee" = "acceptee") => ({ id, name: id, status });
const match = (h: string, a: string, hs: number | null, as: number | null, status: "joue" | "prevu" = "joue") => ({
  home_team_id: h,
  away_team_id: a,
  home_score: hs,
  away_score: as,
  status,
});

describe("computeStandings", () => {
  it("donne 3 points pour une victoire, 1 pour un nul, 0 pour une défaite", () => {
    const s = computeStandings([team("A"), team("B"), team("C")], [match("A", "B", 2, 0), match("B", "C", 1, 1)]);
    const pts = Object.fromEntries(s.map((r) => [r.teamId, r.points]));
    expect(pts).toEqual({ A: 3, B: 1, C: 1 });
  });

  it("départage à égalité de points par la différence de buts", () => {
    const s = computeStandings([team("A"), team("B"), team("C")], [match("A", "C", 1, 0), match("B", "C", 4, 0)]);
    expect(s.map((r) => r.teamId)).toEqual(["B", "A", "C"]);
  });

  it("ignore les matchs non joués et les équipes non acceptées", () => {
    const s = computeStandings([team("A"), team("B"), team("X", "en_attente")], [match("A", "B", null, null, "prevu"), match("A", "X", 5, 0)]);
    expect(s.map((r) => r.teamId).sort()).toEqual(["A", "B"]);
    expect(s.every((r) => r.played === 0)).toBe(true);
  });
});

describe("inscription d'une équipe", () => {
  it("retire les lignes vides et les doublons de joueurs", () => {
    expect(cleanPlayers([" Mamadou  Diallo", "", "mamadou diallo", "Alpha"])).toEqual(["Mamadou Diallo", "Alpha"]);
  });

  it("refuse une équipe avec moins de joueurs que le minimum", () => {
    expect(findTeamProblem("Les Lions", ["A", "B"], { min_players: 5, max_players: 10 })).toMatch(/entre 5 et 10/);
    expect(findTeamProblem("Les Lions", ["A", "B", "C", "D", "E"], { min_players: 5, max_players: 10 })).toBeNull();
  });

  it("ferme les inscriptions après la date limite ou quand le tournoi est complet", () => {
    const t = { status: "inscriptions" as const, registration_deadline: "2026-01-10T12:00:00Z", max_teams: 4 };
    expect(registrationOpen(t, 0, new Date("2026-01-09T12:00:00Z"))).toBe(true);
    expect(registrationOpen(t, 0, new Date("2026-01-11T12:00:00Z"))).toBe(false);
    expect(registrationOpen(t, 4, new Date("2026-01-09T12:00:00Z"))).toBe(false);
  });
});

describe("validateTournamentForm", () => {
  it("refuse un maximum de joueurs inférieur au minimum", () => {
    expect(validateTournamentForm({ ...EMPTY_TOURNAMENT_FORM, title: "Coupe", min_players: "7", max_players: "5" })).toMatch(/maximum/);
    expect(validateTournamentForm({ ...EMPTY_TOURNAMENT_FORM, title: "Coupe" })).toBeNull();
  });

  it("applique un forfait 2-0 par défaut et refuse un score irréaliste", () => {
    expect(EMPTY_TOURNAMENT_FORM.forfeit_score).toBe("2");
    expect(validateTournamentForm({ ...EMPTY_TOURNAMENT_FORM, title: "Coupe", forfeit_score: "21" })).toMatch(/forfait/);
  });
});
