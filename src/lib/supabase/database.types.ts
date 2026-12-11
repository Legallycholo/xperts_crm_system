// Generated from the live Supabase schema (public). Regenerate after every migration.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      audit_log: {
        Row: { action: string; actor_id: string | null; company_id: string; created_at: string; details: NonNullable<Json>; entity: string; entity_id: string | null; id: number };
        ComputedFields: never;
        Insert: { action: string; actor_id?: string | null; company_id: string; created_at?: string; details?: NonNullable<Json>; entity: string; entity_id?: string | null; id?: never };
        Update: { action?: string; actor_id?: string | null; company_id?: string; created_at?: string; details?: NonNullable<Json>; entity?: string; entity_id?: string | null; id?: never };
        Relationships: [{ foreignKeyName: "audit_log_company_id_fkey"; columns: ["company_id"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] }];
      };
      companies: {
        Row: { created_at: string; created_by: string | null; currency: string; id: string; name: string; timezone: string };
        ComputedFields: never;
        Insert: { created_at?: string; created_by?: string | null; currency?: string; id?: string; name: string; timezone?: string };
        Update: { created_at?: string; created_by?: string | null; currency?: string; id?: string; name?: string; timezone?: string };
        Relationships: [];
      };
      invitations: {
        Row: { accepted_at: string | null; company_id: string; created_at: string; email: string; expires_at: string; id: string; invited_by: string | null; role: Database["public"]["Enums"]["app_role"] };
        ComputedFields: never;
        Insert: { accepted_at?: string | null; company_id: string; created_at?: string; email: string; expires_at?: string; id?: string; invited_by?: string | null; role: Database["public"]["Enums"]["app_role"] };
        Update: { accepted_at?: string | null; company_id?: string; created_at?: string; email?: string; expires_at?: string; id?: string; invited_by?: string | null; role?: Database["public"]["Enums"]["app_role"] };
        Relationships: [{ foreignKeyName: "invitations_company_id_fkey"; columns: ["company_id"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] }];
      };
      memberships: {
        Row: { company_id: string; created_at: string; role: Database["public"]["Enums"]["app_role"]; user_id: string };
        ComputedFields: never;
        Insert: { company_id: string; created_at?: string; role: Database["public"]["Enums"]["app_role"]; user_id: string };
        Update: { company_id?: string; created_at?: string; role?: Database["public"]["Enums"]["app_role"]; user_id?: string };
        Relationships: [{ foreignKeyName: "memberships_company_id_fkey"; columns: ["company_id"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] }];
      };
      profiles: {
        Row: { created_at: string; email: string | null; full_name: string | null; id: string };
        ComputedFields: never;
        Insert: { created_at?: string; email?: string | null; full_name?: string | null; id: string };
        Update: { created_at?: string; email?: string | null; full_name?: string | null; id?: string };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { app_role: "owner" | "marketer" | "viewer" };
    CompositeTypes: { [_ in never]: never };
  };
};
