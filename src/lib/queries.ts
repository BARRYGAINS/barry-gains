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
