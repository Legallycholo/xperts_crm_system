// Mirrors the live Supabase schema (public). Tables from Phase 2 on use the compact Tbl helper;
// keep this in step with supabase/migrations whenever a table changes.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];


/** Row type plus the column names that are optional on insert (they have defaults). */
type Tbl<R, Opt extends keyof R = never> = {
  Row: R;
  ComputedFields: never;
  Insert: { [K in Exclude<keyof R, Opt>]: R[K] } & { [K in Opt]?: R[K] };
  Update: Partial<R>;
  Relationships: [];
};
type Id = string;
type Ts = string;
type Day = string;
export type InvitationStatus = "pending" | "accepted" | "declined" | "revoked";
export type AccessRequestStatus = "pending" | "approved" | "rejected" | "withdrawn";

type MetaTotals = { spend: number; impressions: number; link_clicks: number; leads: number; results: number; result_value: number; video_starts: number; video_3s: number; video_thruplays: number; video_p25: number; video_p50: number; video_p75: number; video_p100: number; watch_seconds: number };

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      ad_campaigns: Tbl<{ id: Id; company_id: Id; external_id: string; name: string; campaign_type: string; status: string; created_at: Ts }, "id" | "campaign_type" | "status" | "created_at">;
      ad_daily_stats: Tbl<{ company_id: Id; campaign_id: Id; stat_date: Day; impressions: number; clicks: number; spend: number; conversions: number; conversion_value: number }, "impressions" | "clicks" | "spend" | "conversions" | "conversion_value">;
      ad_dimension_daily: Tbl<{ company_id: Id; stat_date: Day; dimension: string; value: string; spend: number; clicks: number; conversions: number }, "spend" | "clicks" | "conversions">;
      analytics_daily: Tbl<{ company_id: Id; stat_date: Day; sessions: number; users: number; engaged_sessions: number; conversions: number }, "sessions" | "users" | "engaged_sessions" | "conversions">;
      analytics_source_daily: Tbl<{ company_id: Id; stat_date: Day; source_medium: string; sessions: number; conversions: number }, "sessions" | "conversions">;
      analytics_page_daily: Tbl<{ company_id: Id; stat_date: Day; landing_page: string; sessions: number; conversions: number }, "sessions" | "conversions">;
      budgets: Tbl<{ id: Id; company_id: Id; campaign_id: Id | null; label: string; period_month: Day; amount: number; updated_at: Ts }, "id" | "campaign_id" | "updated_at">;
      expenses: Tbl<{ id: Id; company_id: Id; spent_on: Day; category: string; vendor: string; amount: number; note: string | null; created_by: Id | null; created_at: Ts }, "id" | "vendor" | "note" | "created_by" | "created_at">;
      revenue_entries: Tbl<{ id: Id; company_id: Id; earned_on: Day; source: string; method: string; amount: number; note: string | null; duplicate_checked: boolean; created_by: Id | null; created_at: Ts }, "id" | "duplicate_checked" | "method" | "source" | "note" | "created_by" | "created_at">;
      integrations: Tbl<{ id: Id; company_id: Id; provider: string; status: string; external_account_id: string | null; external_account_name: string | null; last_sync_at: Ts | null; last_error: string | null; test_mode: boolean; webhook_ready: boolean; sync_cursor: string | null; backfill_done: boolean; created_at: Ts }, "test_mode" | "webhook_ready" | "sync_cursor" | "backfill_done" | "id" | "status" | "external_account_id" | "external_account_name" | "last_sync_at" | "last_error" | "created_at">;
      integration_secrets: Tbl<{ integration_id: Id; secret_enc: string; updated_at: Ts }, "updated_at">;
      payments: Tbl<{ id: Id; company_id: Id; stripe_id: string; charge_id: string | null; customer_id: string | null; kind: string; amount: number; fee: number; net: number; currency: string; livemode: boolean; paid_at: Ts; contact_id: Id | null; contact_link: string | null; created_at: Ts }, "id" | "charge_id" | "customer_id" | "fee" | "contact_id" | "contact_link" | "created_at">;
      conversion_actions: Tbl<{ id: Id; company_id: Id; source: string; external_id: string; name: string; label: string; kind: string; counts_as_lead: boolean; confirmed: boolean; created_at: Ts }, "id" | "kind" | "counts_as_lead" | "confirmed" | "created_at">;
      conversion_daily: Tbl<{ id: number; company_id: Id; action_id: Id; campaign_id: Id | null; stat_date: Day; conversions: number; value: number }, "id" | "campaign_id" | "conversions" | "value">;
      meta_ads: Tbl<{ id: Id; company_id: Id; external_id: string; name: string; campaign_external_id: string; campaign_name: string; adset_name: string | null; status: string; objective: string | null; result_type: string; creative_type: string; thumbnail_url: string | null; frequency_7d: number | null; frequency_prev_7d: number | null; created_at: Ts }, "id" | "campaign_external_id" | "campaign_name" | "adset_name" | "status" | "objective" | "result_type" | "creative_type" | "thumbnail_url" | "frequency_7d" | "frequency_prev_7d" | "created_at">;
      meta_ad_daily: Tbl<{ company_id: Id; ad_id: Id; stat_date: Day } & MetaTotals, keyof MetaTotals>;
      meta_dimension_daily: Tbl<{ company_id: Id; stat_date: Day; dimension: string; value: string; spend: number; impressions: number; link_clicks: number; leads: number }, "spend" | "impressions" | "link_clicks" | "leads">;
      meta_reach: Tbl<{ company_id: Id; range_key: string; through: Day; reach: number; frequency: number }, "reach" | "frequency">;
      lead_intake: Tbl<{ company_id: Id; key_hash: string; created_at: Ts; last_lead_at: Ts | null }, "created_at" | "last_lead_at">;
      newsletter_subscribers: Tbl<{ id: Id; company_id: Id; email: string; status: string; source: string; token_hash: string | null; token_expires_at: Ts | null; confirm_sent_at: Ts | null; confirmed_at: Ts | null; unsubscribed_at: Ts | null; resend_contact_id: string | null; created_at: Ts }, "id" | "status" | "source" | "token_hash" | "token_expires_at" | "confirm_sent_at" | "confirmed_at" | "unsubscribed_at" | "resend_contact_id" | "created_at">;
      newsletter_issues: Tbl<{ id: Id; company_id: Id; subject: string; preview: string; body: string; status: string; broadcast_id: string | null; recipients: number; delivered: number; bounced: number; complained: number; unsubscribed: number; created_by: Id | null; created_at: Ts; updated_at: Ts; claimed_at: Ts | null; sent_at: Ts | null }, "id" | "preview" | "body" | "status" | "broadcast_id" | "recipients" | "delivered" | "bounced" | "complained" | "unsubscribed" | "created_by" | "created_at" | "updated_at" | "claimed_at" | "sent_at">;
      newsletter_settings: Tbl<{ company_id: Id; segment_id: string | null }, "segment_id">;
      sync_runs: Tbl<{ id: Id; company_id: Id; provider: string; started_at: Ts; finished_at: Ts | null; status: string; rows_written: number; error: string | null }, "id" | "started_at" | "finished_at" | "status" | "rows_written" | "error">;
      agent_runs: Tbl<{ id: Id; company_id: Id; agent: string; status: string; triggered_by: Id | null; range_key: string | null; data_through: Day | null; model: string | null; input_summary: Json; output: Json; error: string | null; created_at: Ts }, "id" | "status" | "triggered_by" | "range_key" | "data_through" | "model" | "input_summary" | "output" | "error" | "created_at">;
      recommendations: Tbl<{ id: Id; company_id: Id; run_id: Id | null; agent: string; kind: string; subject: string; body: string; figures: Json; status: string; decided_by: Id | null; decided_at: Ts | null; created_at: Ts }, "id" | "run_id" | "figures" | "status" | "decided_by" | "decided_at" | "created_at">;
      alerts: Tbl<{ id: Id; company_id: Id; dedupe_key: string; severity: string; title: string; body: string; metric: string | null; data_date: Day | null; dismissed_at: Ts | null; dismissed_by: Id | null; created_at: Ts; emailed_at: Ts | null }, "id" | "metric" | "data_date" | "dismissed_at" | "dismissed_by" | "created_at" | "emailed_at">;
      ai_usage: Tbl<{ id: number; company_id: Id; user_id: Id | null; agent: string; model: string; input_tokens: number; output_tokens: number; cost_usd: number; created_at: Ts }, "id" | "user_id" | "created_at">;
      contacts: Tbl<{ id: Id; company_id: Id; source: string; stage: string; lifetime_value: number; last_activity_at: Ts | null; created_by: Id | null; created_at: Ts }, "id" | "source" | "stage" | "lifetime_value" | "last_activity_at" | "created_by" | "created_at">;
      contact_pii: Tbl<{ contact_id: Id; company_id: Id; full_name: string; email: string | null; phone: string | null; message: string | null; click_id: string | null }, "email" | "phone" | "message" | "click_id">;
      contact_events: Tbl<{ id: Id; company_id: Id; contact_id: Id; event_type: string; occurred_at: Ts; value: number; note: string | null }, "id" | "occurred_at" | "value" | "note">;
      segments: Tbl<{ id: Id; company_id: Id; name: string; description: string; rules: Json; ai_suggested: boolean; created_by: Id | null; created_at: Ts }, "id" | "description" | "ai_suggested" | "created_by" | "created_at">;
      deals: Tbl<{ id: Id; company_id: Id; contact_id: Id | null; title: string; stage: string; amount: number; owner_id: Id | null; created_at: Ts; closed_at: Ts | null }, "id" | "contact_id" | "stage" | "amount" | "owner_id" | "created_at" | "closed_at">;
      flows: Tbl<{ id: Id; company_id: Id; name: string; segment_id: Id | null; steps: Json; status: string; created_by: Id | null; created_at: Ts }, "id" | "segment_id" | "steps" | "status" | "created_by" | "created_at">;
      company_join_settings: Tbl<{ company_id: Id; join_code: string; accepts_requests: boolean }, "join_code" | "accepts_requests">;
      access_requests: Tbl<{ id: Id; company_id: Id; user_id: Id; email: string; full_name: string | null; message: string | null; status: AccessRequestStatus; decided_by: Id | null; decided_at: Ts | null; created_at: Ts }, "id" | "full_name" | "message" | "status" | "decided_by" | "decided_at" | "created_at">;
      notification_prefs: Tbl<{ company_id: Id; user_id: Id; alerts_in_app: boolean; weekly_briefing_email: boolean; alert_emails: boolean; last_briefing_on: Day | null }, "alerts_in_app" | "weekly_briefing_email" | "alert_emails" | "last_briefing_on">;
      audit_log: {
        Row: { action: string; actor_id: string | null; company_id: string; created_at: string; details: NonNullable<Json>; entity: string; entity_id: string | null; id: number };
        ComputedFields: never;
        Insert: { action: string; actor_id?: string | null; company_id: string; created_at?: string; details?: NonNullable<Json>; entity: string; entity_id?: string | null; id?: never };
        Update: { action?: string; actor_id?: string | null; company_id?: string; created_at?: string; details?: NonNullable<Json>; entity?: string; entity_id?: string | null; id?: never };
        Relationships: [{ foreignKeyName: "audit_log_company_id_fkey"; columns: ["company_id"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] }];
      };
      companies: {
        Row: { created_at: string; created_by: string | null; currency: string; id: string; name: string; timezone: string; ai_monthly_cap: number };
        ComputedFields: never;
        Insert: { created_at?: string; created_by?: string | null; currency?: string; id?: string; name: string; timezone?: string; ai_monthly_cap?: number };
        Update: { created_at?: string; created_by?: string | null; currency?: string; id?: string; name?: string; timezone?: string; ai_monthly_cap?: number };
        Relationships: [];
      };
      invitations: {
        Row: { accepted_at: string | null; company_id: string; created_at: string; email: string; expires_at: string; id: string; invited_by: string | null; responded_at: string | null; role: Database["public"]["Enums"]["app_role"]; status: InvitationStatus };
        ComputedFields: never;
        Insert: { accepted_at?: string | null; company_id: string; created_at?: string; email: string; expires_at?: string; id?: string; invited_by?: string | null; responded_at?: string | null; role: Database["public"]["Enums"]["app_role"]; status?: InvitationStatus };
        Update: { accepted_at?: string | null; company_id?: string; created_at?: string; email?: string; expires_at?: string; id?: string; invited_by?: string | null; responded_at?: string | null; role?: Database["public"]["Enums"]["app_role"]; status?: InvitationStatus };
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
    Functions: {
      finance_lines: { Args: { p_company: string; p_from: string; p_to: string }; Returns: { month: Day; kind: string; label: string; amount: number; entries: number }[] };
      finance_possible_duplicates: { Args: { p_company: string }; Returns: { entry_id: Id; earned_on: Day; source: string; method: string; amount: number; stripe_paid_on: Day }[] };
      meta_ad_totals: { Args: { p_company: string; p_from: string; p_to: string }; Returns: ({ ad_id: Id } & MetaTotals)[] };
      meta_trend: { Args: { p_company: string; p_from: string; p_to: string }; Returns: { stat_date: Day; spend: number; leads: number }[] };
      meta_breakdown: { Args: { p_company: string; p_from: string; p_to: string }; Returns: { dimension: string; value: string; spend: number; impressions: number; link_clicks: number; leads: number }[] };
      ai_budget: { Args: { p_company: string }; Returns: { cap: number; spent: number; analyses_today: number }[] };
      lead_quality: { Args: { p_company: string; p_from: string; p_to: string }; Returns: { source: string; contacts: number; paying: number; income: number }[] };
      lead_totals: { Args: { p_company: string; p_from: string; p_to: string }; Returns: { source: string; kind: string; label: string; campaign_id: Id | null; campaign: string | null; leads: number }[] };
      lead_trend: { Args: { p_company: string; p_from: string; p_to: string }; Returns: { stat_date: Day; source: string; leads: number }[] };
      intake_lead: { Args: { p_key_hash: string; p_name: string; p_email: string | null; p_phone: string | null; p_message: string | null; p_source: string; p_click_id: string | null; p_note: string | null }; Returns: string };
      newsletter_counts: { Args: { p_company: string }; Returns: { status: string; people: number }[] };
      newsletter_subscribe: { Args: { p_key_hash: string; p_email: string; p_source: string; p_token_hash: string }; Returns: string };
      newsletter_confirm: { Args: { p_key_hash: string; p_token_hash: string }; Returns: string };
      finance_budgets: { Args: { p_company: string; p_from: string; p_to: string }; Returns: { id: Id; campaign_id: Id | null; label: string; period_month: Day; budget: number; spent: number }[] };
      my_pending_invitations: { Args: Record<string, never>; Returns: { id: string; company_name: string; role: Database["public"]["Enums"]["app_role"]; invited_by_name: string | null; expires_at: string }[] };
      respond_to_invitation: { Args: { p_invitation: string; p_accept: boolean }; Returns: string };
      request_access: { Args: { p_code: string; p_message?: string }; Returns: string };
      withdraw_access_request: { Args: Record<string, never>; Returns: undefined };
      decide_access_request: { Args: { p_request: string; p_approve: boolean; p_role?: Database["public"]["Enums"]["app_role"] }; Returns: string };
      regenerate_join_code: { Args: { p_company: string }; Returns: string };
      my_pending_request: { Args: Record<string, never>; Returns: { id: string; company_name: string; created_at: string }[] };
    };
    Enums: { app_role: "owner" | "marketer" | "viewer" };
    CompositeTypes: { [_ in never]: never };
  };
};
