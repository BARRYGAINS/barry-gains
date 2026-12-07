import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { parseQuestions, type MemberSurvey } from "@/lib/surveys";

const EMPTY_SUMMARY = {
  available: 0,
  pending_gains: 0,
  total_earned: 0,
  total_withdrawn: 0,
  pending_withdrawals: 0,
  total_deposited: 0,
  pending_deposits: 0,
};

export const walletSummaryQuery = () =>
  queryOptions({
    queryKey: ["wallet-summary"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_wallet_summary");
      if (error) throw error;
      return data?.[0] ?? EMPTY_SUMMARY;
    },
  });

export const transactionsQuery = (userId: string, limit = 100) =>
  queryOptions({
    queryKey: ["transactions", userId, limit],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("transactions")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return data;
    },
  });

export const profileQuery = (userId: string) =>
  queryOptions({
    queryKey: ["profile", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

export const isAdminQuery = (userId: string) =>
  queryOptions({
    queryKey: ["is-admin", userId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
      if (error) throw error;
      return Boolean(data);
    },
  });

export const memberSurveysQuery = (userId: string) =>
  queryOptions({
    queryKey: ["member-surveys", userId],
    queryFn: async (): Promise<MemberSurvey[]> => {
      const { data, error } = await supabase.rpc("list_member_surveys");
      if (error) throw error;
      return (data ?? []).map((s) => ({
        id: s.id,
        title: s.title,
        reward_gnf: Number(s.reward_gnf),
        estimated_minutes: s.estimated_minutes,
        max_participants: s.max_participants ?? null,
        status: s.status,
        questions: parseQuestions(s.questions),
        created_at: s.created_at,
        responses_count: Number(s.responses_count),
        my_response_at: s.my_response_at ?? null,
        my_status: s.my_status ?? null,
      }));
    },
  });

export const memberTournamentsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["member-tournaments", userId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_member_tournaments");
      if (error) throw error;
      return (data ?? []).map((t) => ({
        ...t,
        prize_first: Number(t.prize_first),
        prize_second: Number(t.prize_second),
        prize_third: Number(t.prize_third),
        teams_taken: Number(t.teams_taken),
      }));
    },
  });

/** Équipes d'un tournoi : un membre voit les équipes acceptées et la sienne, un admin voit tout. */
export const tournamentTeamsQuery = (tournamentId: string) =>
  queryOptions({
    queryKey: ["tournament-teams", tournamentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tournament_teams")
        .select("*")
        .eq("tournament_id", tournamentId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data;
    },
  });

export const tournamentMatchesQuery = (tournamentId: string) =>
  queryOptions({
    queryKey: ["tournament-matches", tournamentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tournament_matches")
        .select("*")
        .eq("tournament_id", tournamentId)
        .order("scheduled_at", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data;
    },
  });

export const tournamentQuery = (tournamentId: string) =>
  queryOptions({
    queryKey: ["tournament", tournamentId],
    queryFn: async () => {
      const { data, error } = await supabase.from("tournaments").select("*").eq("id", tournamentId).single();
      if (error) throw error;
      return data;
    },
  });

export const tournamentAbsencesQuery = (tournamentId: string) =>
  queryOptions({
    queryKey: ["tournament-absences", tournamentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tournament_absence_reports")
        .select("*")
        .eq("tournament_id", tournamentId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

export const adminTournamentsQuery = () =>
  queryOptions({
    queryKey: ["admin", "tournaments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tournaments")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data;
    },
  });

export const captainProfilesQuery = (ids: string[]) =>
  queryOptions({
    queryKey: ["admin", "captains", [...ids].sort().join(",")],
    queryFn: async () => {
      if (ids.length === 0) return {} as Record<string, { full_name: string; phone: string | null }>;
      const { data, error } = await supabase.from("profiles").select("id, full_name, phone").in("id", ids);
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((p) => [p.id, { full_name: p.full_name, phone: p.phone }]));
    },
  });

export type MyOfficialMatch = {
  id: string; tournamentTitle: string; round: string; scheduledAt: string | null; venue: string;
  status: "prevu" | "joue" | "annule"; isHome: boolean; myTeam: string; opponent: string;
  homeScore: number | null; awayScore: number | null; homeCaptain: string;
};

/** Matchs officiels des équipes acceptées dont l'utilisateur est capitaine. */
export const myOfficialMatchesQuery = (userId: string) =>
  queryOptions({
    queryKey: ["my-official-matches", userId],
    queryFn: async (): Promise<MyOfficialMatch[]> => {
      const { data: mine, error } = await supabase.from("tournament_teams")
        .select("id").eq("captain_id", userId).eq("status", "acceptee");
      if (error) throw error;
      const ids = (mine ?? []).map(t => t.id);
      if (!ids.length) return [];
      const list = ids.join(",");
      const { data: matches, error: e2 } = await supabase.from("tournament_matches")
        .select("id, round, scheduled_at, venue, status, home_team_id, away_team_id, home_score, away_score, tournaments(title)")
        .or(`home_team_id.in.(${list}),away_team_id.in.(${list})`)
        .order("scheduled_at", { ascending: true, nullsFirst: false });
      if (e2) throw e2;
      const teamIds = [...new Set((matches ?? []).flatMap(m => [m.home_team_id, m.away_team_id]))];
      const { data: teams, error: e3 } = teamIds.length
        ? await supabase.from("tournament_teams").select("id, name, captain_id").in("id", teamIds)
        : { data: [], error: null };
      if (e3) throw e3;
      const byId = new Map((teams ?? []).map(t => [t.id, t]));
      return (matches ?? []).map(m => {
        const isHome = ids.includes(m.home_team_id);
        const t = m.tournaments as { title: string } | null;
        return { id: m.id, tournamentTitle: t?.title ?? "Tournoi", round: m.round, scheduledAt: m.scheduled_at, venue: m.venue,
          status: m.status, isHome, myTeam: byId.get(isHome ? m.home_team_id : m.away_team_id)?.name ?? "Mon équipe",
          opponent: byId.get(isHome ? m.away_team_id : m.home_team_id)?.name ?? "Adversaire",
          homeScore: m.home_score, awayScore: m.away_score, homeCaptain: byId.get(m.home_team_id)?.captain_id ?? "" };
      });
    },
  });
