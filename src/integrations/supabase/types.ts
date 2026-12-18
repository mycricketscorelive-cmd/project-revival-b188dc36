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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      friendships: {
        Row: {
          created_at: string
          id: string
          receiver_id: string
          requester_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          receiver_id: string
          requester_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          receiver_id?: string
          requester_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "friendships_receiver_id_fkey"
            columns: ["receiver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friendships_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      migrated_profiles: {
        Row: {
          avatar: number
          claimed_at: string | null
          claimed_by: string | null
          coins: number
          email: string
          name: string
          original_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          avatar?: number
          claimed_at?: string | null
          claimed_by?: string | null
          coins?: number
          email: string
          name?: string
          original_user_id?: string | null
        }
        Update: {
          avatar?: number
          claimed_at?: string | null
          claimed_by?: string | null
          coins?: number
          email?: string
          name?: string
          original_user_id?: string | null
        }
        Relationships: []
      }
      online_table_players: {
        Row: {
          active: boolean
          joined_at: string
          seen_at: string
          table_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          joined_at?: string
          seen_at?: string
          table_id: string
          user_id: string
        }
        Update: {
          active?: boolean
          joined_at?: string
          seen_at?: string
          table_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "online_table_players_table_id_fkey"
            columns: ["table_id"]
            isOneToOne: false
            referencedRelation: "online_tables"
            referencedColumns: ["id"]
          },
        ]
      }
      online_tables: {
        Row: {
          city: string
          code: string | null
          config: Json | null
          created_at: string
          id: string
          state: Json | null
          status: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          city: string
          code?: string | null
          config?: Json | null
          created_at?: string
          id?: string
          state?: Json | null
          status?: string
          updated_at?: string
          version?: number
        }
        Update: {
          city?: string
          code?: string | null
          config?: Json | null
          created_at?: string
          id?: string
          state?: Json | null
          status?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          art_count: number
          art_day: string | null
          avatar: number
          coins: number
          created_at: string
          figure_path: string | null
          id: string
          last_seen_at: string | null
          look: Json | null
          name: string
          photo_path: string | null
          player_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          art_count?: number
          art_day?: string | null
          avatar?: number
          coins?: number
          created_at?: string
          figure_path?: string | null
          id: string
          last_seen_at?: string | null
          look?: Json | null
          name?: string
          photo_path?: string | null
          player_id?: string | null
          updated_at?: string
        }
        Update: {
          art_count?: number
          art_day?: string | null
          avatar?: number
          coins?: number
          created_at?: string
          figure_path?: string | null
          id?: string
          last_seen_at?: string | null
          look?: Json | null
          name?: string
          photo_path?: string | null
          player_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      city_table_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          city: string
          players: number
        }[]
      }
      claim_migrated_profile: {
        Args: { p_email: string; p_user: string }
        Returns: boolean
      }
      create_friends_table: {
        Args: { p_code: string; p_config: Json; p_user: string }
        Returns: string
      }
      join_city_table: {
        Args: {
          p_city: string
          p_max: number
          p_stale_seconds: number
          p_user: string
        }
        Returns: string
      }
      join_friends_table: {
        Args: { p_code: string; p_stale_seconds: number; p_user: string }
        Returns: string
      }
      new_player_id: { Args: Record<PropertyKey, never>; Returns: string }
      save_online_table: {
        Args: {
          p_deltas: Json
          p_id: string
          p_release: string[]
          p_state: Json
          p_status: string
          p_version: number
        }
        Returns: boolean
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
