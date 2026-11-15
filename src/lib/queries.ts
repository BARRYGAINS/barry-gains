import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const EMPTY_SUMMARY = {
  available: 0,
  pending_gains: 0,
  total_earned: 0,
  total_withdrawn: 0,
  pending_withdrawals: 0,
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
