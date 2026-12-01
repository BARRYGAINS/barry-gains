export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      football_games: {
        Row: {
          away_input: Json
          away_ready: boolean
          away_user_id: string
          created_at: string
          finished_at: string | null
          home_input: Json
          home_ready: boolean
          home_user_id: string
          last_tick_at: string | null
          match_id: string
          started_at: string | null
          state: Json
          status: Database["public"]["Enums"]["football_game_status"]
          tournament_id: string
          version: number
        }
        Insert: {
          away_input?: Json
          away_ready?: boolean
          away_user_id: string
          created_at?: string
          finished_at?: string | null
          home_input?: Json
          home_ready?: boolean
          home_user_id: string
          last_tick_at?: string | null
          match_id: string
          started_at?: string | null
          state?: Json
          status?: Database["public"]["Enums"]["football_game_status"]
          tournament_id: string
          version?: number
        }
        Update: {
          away_input?: Json
          away_ready?: boolean
          away_user_id?: string
          created_at?: string
          finished_at?: string | null
          home_input?: Json
          home_ready?: boolean
          home_user_id?: string
          last_tick_at?: string | null
          match_id?: string
          started_at?: string | null
          state?: Json
          status?: Database["public"]["Enums"]["football_game_status"]
          tournament_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "football_games_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: true
            referencedRelation: "tournament_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "football_games_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_numbers: {
        Row: {
          holder_name: string
          method: Database["public"]["Enums"]["payout_method"]
          phone: string
          updated_at: string
        }
        Insert: {
          holder_name: string
          method: Database["public"]["Enums"]["payout_method"]
          phone: string
          updated_at?: string
        }
        Update: {
          holder_name?: string
          method?: Database["public"]["Enums"]["payout_method"]
          phone?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          city: string | null
          country: string
          created_at: string
          full_name: string
          id: string
          phone: string | null
          updated_at: string
        }
        Insert: {
          city?: string | null
          country?: string
          created_at?: string
          full_name?: string
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          city?: string | null
          country?: string
          created_at?: string
          full_name?: string
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      survey_responses: {
        Row: {
          answers: Json
          created_at: string
          id: string
          survey_id: string
          transaction_id: string | null
          user_id: string
        }
        Insert: {
          answers: Json
          created_at?: string
          id?: string
          survey_id: string
          transaction_id?: string | null
          user_id: string
        }
        Update: {
          answers?: Json
          created_at?: string
          id?: string
          survey_id?: string
          transaction_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "survey_responses_survey_id_fkey"
            columns: ["survey_id"]
            isOneToOne: false
            referencedRelation: "surveys"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_responses_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      surveys: {
        Row: {
          audience: string
          brief: string
          created_at: string
          created_by: string
          estimated_minutes: number
          id: string
          max_participants: number | null
          questions: Json
          reward_gnf: number
          status: Database["public"]["Enums"]["survey_status"]
          title: string
          updated_at: string
          validation_criteria: Json
        }
        Insert: {
          audience?: string
          brief?: string
          created_at?: string
          created_by?: string
          estimated_minutes?: number
          id?: string
          max_participants?: number | null
          questions?: Json
          reward_gnf: number
          status?: Database["public"]["Enums"]["survey_status"]
          title: string
          updated_at?: string
          validation_criteria?: Json
        }
        Update: {
          audience?: string
          brief?: string
          created_at?: string
          created_by?: string
          estimated_minutes?: number
          id?: string
          max_participants?: number | null
          questions?: Json
          reward_gnf?: number
          status?: Database["public"]["Enums"]["survey_status"]
          title?: string
          updated_at?: string
          validation_criteria?: Json
        }
        Relationships: []
      }
      tournament_absence_reports: {
        Row: {
          created_at: string
          id: string
          match_id: string
          note: string
          reported_by: string
          resolved_at: string | null
          resolved_by: string | null
          status: Database["public"]["Enums"]["absence_status"]
          team_id: string
          tournament_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          match_id: string
          note?: string
          reported_by: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["absence_status"]
          team_id: string
          tournament_id: string
        }
        Update: {
          created_at?: string
          id?: string
          match_id?: string
          note?: string
          reported_by?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["absence_status"]
          team_id?: string
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_absence_reports_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "tournament_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_absence_reports_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_absence_reports_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_matches: {
        Row: {
          away_score: number | null
          away_team_id: string
          created_at: string
          external_event_id: string | null
          external_match_id: string | null
          forfeit_team_id: string | null
          home_score: number | null
          home_team_id: string
          id: string
          result_source: string
          result_verified_at: string | null
          result_verified_by: string | null
          round: string
          scheduled_at: string | null
          status: Database["public"]["Enums"]["match_status"]
          tournament_id: string
          updated_at: string
          venue: string
        }
        Insert: {
          away_score?: number | null
          away_team_id: string
          created_at?: string
          external_event_id?: string | null
          external_match_id?: string | null
          forfeit_team_id?: string | null
          home_score?: number | null
          home_team_id: string
          id?: string
          result_source?: string
          result_verified_at?: string | null
          result_verified_by?: string | null
          round?: string
          scheduled_at?: string | null
          status?: Database["public"]["Enums"]["match_status"]
          tournament_id: string
          updated_at?: string
          venue?: string
        }
        Update: {
          away_score?: number | null
          away_team_id?: string
          created_at?: string
          external_event_id?: string | null
          external_match_id?: string | null
          forfeit_team_id?: string | null
          home_score?: number | null
          home_team_id?: string
          id?: string
          result_source?: string
          result_verified_at?: string | null
          result_verified_by?: string | null
          round?: string
          scheduled_at?: string | null
          status?: Database["public"]["Enums"]["match_status"]
          tournament_id?: string
          updated_at?: string
          venue?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_matches_forfeit_team_id_fkey"
            columns: ["forfeit_team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "tournament_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_matches_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_teams: {
        Row: {
          captain_id: string
          created_at: string
          final_rank: number | null
          id: string
          name: string
          players: string[]
          status: Database["public"]["Enums"]["team_status"]
          tournament_id: string
          updated_at: string
        }
        Insert: {
          captain_id: string
          created_at?: string
          final_rank?: number | null
          id?: string
          name: string
          players?: string[]
          status?: Database["public"]["Enums"]["team_status"]
          tournament_id: string
          updated_at?: string
        }
        Update: {
          captain_id?: string
          created_at?: string
          final_rank?: number | null
          id?: string
          name?: string
          players?: string[]
          status?: Database["public"]["Enums"]["team_status"]
          tournament_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_teams_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournaments: {
        Row: {
          created_at: string
          created_by: string
          description: string
          drawn_at: string | null
          forfeit_score: number
          game_name: string
          id: string
          location: string
          max_players: number
          max_teams: number
          min_players: number
          prize_first: number
          prize_second: number
          prize_third: number
          prizes_awarded_at: string | null
          registration_deadline: string | null
          rules: string
          starts_on: string | null
          status: Database["public"]["Enums"]["tournament_status"]
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string
          description?: string
          drawn_at?: string | null
          forfeit_score?: number
          game_name?: string
          id?: string
          location?: string
          max_players?: number
          max_teams?: number
          min_players?: number
          prize_first?: number
          prize_second?: number
          prize_third?: number
          prizes_awarded_at?: string | null
          registration_deadline?: string | null
          rules?: string
          starts_on?: string | null
          status?: Database["public"]["Enums"]["tournament_status"]
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string
          drawn_at?: string | null
          forfeit_score?: number
          game_name?: string
          id?: string
          location?: string
          max_players?: number
          max_teams?: number
          min_players?: number
          prize_first?: number
          prize_second?: number
          prize_third?: number
          prizes_awarded_at?: string | null
          registration_deadline?: string | null
          rules?: string
          starts_on?: string | null
          status?: Database["public"]["Enums"]["tournament_status"]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          admin_note: string | null
          amount: number
          created_at: string
          description: string
          direction: Database["public"]["Enums"]["transaction_direction"]
          id: string
          kind: Database["public"]["Enums"]["transaction_kind"]
          payout_account: string | null
          payout_method: Database["public"]["Enums"]["payout_method"] | null
          provider_reference: string | null
          provider_token: string | null
          reference_id: string | null
          status: Database["public"]["Enums"]["transaction_status"]
          user_id: string
          validated_at: string | null
          validated_by: string | null
        }
        Insert: {
          admin_note?: string | null
          amount: number
          created_at?: string
          description?: string
          direction: Database["public"]["Enums"]["transaction_direction"]
          id?: string
          kind: Database["public"]["Enums"]["transaction_kind"]
          payout_account?: string | null
          payout_method?: Database["public"]["Enums"]["payout_method"] | null
          provider_reference?: string | null
          provider_token?: string | null
          reference_id?: string | null
          status?: Database["public"]["Enums"]["transaction_status"]
          user_id: string
          validated_at?: string | null
          validated_by?: string | null
        }
        Update: {
          admin_note?: string | null
          amount?: number
          created_at?: string
          description?: string
          direction?: Database["public"]["Enums"]["transaction_direction"]
          id?: string
          kind?: Database["public"]["Enums"]["transaction_kind"]
          payout_account?: string | null
          payout_method?: Database["public"]["Enums"]["payout_method"] | null
          provider_reference?: string | null
          provider_token?: string | null
          reference_id?: string | null
          status?: Database["public"]["Enums"]["transaction_status"]
          user_id?: string
          validated_at?: string | null
          validated_by?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_overview: {
        Args: never
        Returns: {
          pending_count: number
          pending_withdrawals_amount: number
          users_count: number
        }[]
      }
      admin_set_transaction_status: {
        Args: {
          _id: string
          _note?: string
          _status: Database["public"]["Enums"]["transaction_status"]
        }
        Returns: undefined
      }
      advance_football_game_state: {
        Args: {
          _expected_version: number
          _match_id: string
          _state: Json
          _status: Database["public"]["Enums"]["football_game_status"]
        }
        Returns: boolean
      }
      award_tournament_prizes: {
        Args: { _team_ids: string[]; _tournament_id: string }
        Returns: number
      }
      declare_manual_deposit: {
        Args: {
          _amount: number
          _method: Database["public"]["Enums"]["payout_method"]
          _reference: string
          _sender: string
        }
        Returns: string
      }
      declare_match_forfeit: {
        Args: { _forfeit_team_id: string; _match_id: string }
        Returns: undefined
      }
      draw_tournament: { Args: { _tournament_id: string }; Returns: number }
      get_wallet_summary: {
        Args: never
        Returns: {
          available: number
          pending_deposits: number
          pending_gains: number
          pending_withdrawals: number
          total_deposited: number
          total_earned: number
          total_withdrawn: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      join_football_game: { Args: { _match_id: string }; Returns: undefined }
      list_member_surveys: {
        Args: never
        Returns: {
          created_at: string
          estimated_minutes: number
          id: string
          max_participants: number
          my_response_at: string
          my_status: Database["public"]["Enums"]["transaction_status"]
          questions: Json
          responses_count: number
          reward_gnf: number
          status: Database["public"]["Enums"]["survey_status"]
          title: string
        }[]
      }
      list_member_tournaments: {
        Args: never
        Returns: {
          created_at: string
          description: string
          id: string
          location: string
          max_players: number
          max_teams: number
          min_players: number
          prize_first: number
          prize_second: number
          prize_third: number
          registration_deadline: string
          rules: string
          starts_on: string
          status: Database["public"]["Enums"]["tournament_status"]
          teams_taken: number
          title: string
        }[]
      }
      record_game_result: {
        Args: {
          _away_score: number
          _event_id: string
          _external_match_id?: string
          _home_score: number
          _match_id: string
        }
        Returns: undefined
      }
      register_team: {
        Args: { _name: string; _players: string[]; _tournament_id: string }
        Returns: string
      }
      report_match_absence: {
        Args: { _match_id: string; _note?: string; _team_id: string }
        Returns: string
      }
      request_withdrawal: {
        Args: {
          _account: string
          _amount: number
          _method: Database["public"]["Enums"]["payout_method"]
        }
        Returns: string
      }
      review_absence_report: {
        Args: {
          _decision: Database["public"]["Enums"]["absence_status"]
          _report_id: string
        }
        Returns: undefined
      }
      review_tournament_team: {
        Args: {
          _status: Database["public"]["Enums"]["team_status"]
          _team_id: string
        }
        Returns: undefined
      }
      save_match_result: {
        Args: { _away_score: number; _home_score: number; _match_id: string }
        Returns: undefined
      }
      set_football_input: {
        Args: { _kick: boolean; _match_id: string; _x: number; _y: number }
        Returns: undefined
      }
      start_deposit: {
        Args: {
          _account: string
          _amount: number
          _method: Database["public"]["Enums"]["payout_method"]
        }
        Returns: string
      }
      submit_survey_response: {
        Args: { _answers: Json; _survey_id: string }
        Returns: string
      }
    }
    Enums: {
      absence_status: "signale" | "confirme" | "rejete"
      app_role: "admin" | "moderator" | "user"
      football_game_status: "attente" | "en_cours" | "termine"
      match_status: "prevu" | "joue" | "annule"
      payout_method:
        | "orange_money"
        | "mtn_momo"
        | "autre_momo"
        | "carte_bancaire"
      survey_status: "brouillon" | "publie" | "ferme"
      team_status: "en_attente" | "acceptee" | "refusee"
      tournament_status:
        | "brouillon"
        | "inscriptions"
        | "en_cours"
        | "termine"
        | "annule"
      transaction_direction: "credit" | "debit"
      transaction_kind:
        | "sondage"
        | "video"
        | "tournoi"
        | "vente"
        | "achat"
        | "retrait"
        | "ajustement"
        | "depot"
      transaction_status: "en_attente" | "valide" | "rejete"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      absence_status: ["signale", "confirme", "rejete"],
      app_role: ["admin", "moderator", "user"],
      football_game_status: ["attente", "en_cours", "termine"],
      match_status: ["prevu", "joue", "annule"],
      payout_method: [
        "orange_money",
        "mtn_momo",
        "autre_momo",
        "carte_bancaire",
      ],
      survey_status: ["brouillon", "publie", "ferme"],
      team_status: ["en_attente", "acceptee", "refusee"],
      tournament_status: [
        "brouillon",
        "inscriptions",
        "en_cours",
        "termine",
        "annule",
      ],
      transaction_direction: ["credit", "debit"],
      transaction_kind: [
        "sondage",
        "video",
        "tournoi",
        "vente",
        "achat",
        "retrait",
        "ajustement",
        "depot",
      ],
      transaction_status: ["en_attente", "valide", "rejete"],
    },
  },
} as const
