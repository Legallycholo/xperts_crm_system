create index ad_daily_stats_company_campaign_idx on public.ad_daily_stats (company_id, campaign_id);
comment on table public.integration_secrets is 'Deny-all by design: RLS on, no policies, no grants. Only the server-side secret key reads or writes encrypted refresh tokens.';
