# Saved for later (checklist)

How this works: items you chose to do later live here. Ask "what was saved for later" and Claude shows this file. When something is finished, its box becomes `[x]` and gets a date.

Last updated: 2026-12-12 (Facebook.md plan completed)

## Supabase (dashboard, yours)

- [x] Real sign-up works: you signed up and the confirmation worked (reported 2026-12-12). This implies Confirm email is on and the Site URL / redirect URLs (steps 1 and 2) are good enough for sign-up.
- [ ] **Step 3: custom email sender (SMTP).** Verify a sending domain at an email provider, then enter host, port, username, password and the sender address under Authentication, Emails, SMTP Settings. Saved for later by you. Until then Supabase's built-in sender is used, which allows only a few emails an hour and can land in spam. 2026-12-21: provider chosen, Resend, domain `updates.tanygrowth.com` verified; waiting on you to connect it to Supabase (Resend, Integrations, Supabase).
- [ ] Step 4: paste the new templates from `supabase/templates/` into Authentication, Emails (Confirm sign up and Reset password). They use `{{ .ConfirmationURL }}`.
- [ ] Step 5: email rate limit (Authentication, Rate Limits), for example 30 an hour once custom SMTP is on.
- [ ] Step 6: turn on leaked-password protection (the security advisor still warns about it; may need a paid plan).
- [ ] Step 6: turn on CAPTCHA (Cloudflare Turnstile or hCaptcha). Put the **secret key** in Supabase only.
- [ ] Confirm that the preview-deployment redirect URL was added (`https://*-legallycholo3-6791s-projects.vercel.app/auth/callback`).

## Tests with real inboxes (yours)

- [ ] Forgot password: request a reset, click the emailed link, set a new password, sign in.
- [ ] Two-person test (step 8): invite and **decline**; invite again and **accept**; join-code request **rejected**; join-code request **approved** as Marketer.

## Needs you first, then Claude builds or wires it

- [ ] CAPTCHA on the sign-in, sign-up and reset forms. Needs the public **site key** from the CAPTCHA step above. (Claude)
- [ ] Invitation emails. Needs an email provider, then `EMAIL_API_KEY` and `EMAIL_FROM` set in Vercel by you. The code exists for Resend only. If you pick another provider, Claude rewrites `src/lib/email/send.ts`. Provider: not chosen yet.
- [ ] Weekly briefing and alert emails. The Settings checkbox saves but nothing sends. Needs the email provider above. (Claude)

## Settings in Vercel (yours, server-only values typed by you, never pasted in chat)

- [ ] `NEXT_PUBLIC_APP_URL` = `https://xpertscrmsystem.vercel.app` (optional, makes it explicit).
- [ ] `SUPABASE_SECRET_KEY`, `INTEGRATION_ENCRYPTION_KEY`, `CRON_SECRET` (needed for the Google connections and the daily sync).
- [ ] `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_ADS_DEVELOPER_TOKEN` (and optionally `GOOGLE_ADS_LOGIN_CUSTOMER_ID`, `GOOGLE_ADS_API_VERSION`) to connect Google Analytics 4 and Google Ads. Not yet run against real Google accounts.
- [ ] `ANTHROPIC_API_KEY` (and optionally `ANTHROPIC_MODEL`) for Claude answers in Ask AI. Without it the built-in rules answer.

## Later product decisions

- [ ] Company switcher (one company per person today). Only if people need to belong to more than one company.

## Facebook.md plan (Google + Meta ads, leads, Stripe, month/quarter money, AI) — plan complete, nothing built

Your answers are recorded in `Facebook.md` section 1. Claude's own phase checklist (F1 to F10) is in section 2. Implementation starts only when you say **go**.

- [x] Questions answered (2026-12-12): Meta admin access, company Pressure Washing Xperts (reusable later), lead definition, Stripe included, AI budget later, keep Google sign-in.
- [x] Look, glass design, animations and Claude-simple phone tabs added to the plan as Phase F0 (2026-12-12).
- [x] You say **go** (2026-12-13: "start with Phase F0").
- [x] F0 look, glass design, animations and phone navigation built by Claude (2026-12-13).
- [ ] F0: review the phone / tablet / desktop screenshots Claude sends and say what to change (yours).
- [ ] F0: Lighthouse phone speed check (LCP under 2.5 s, CLS under 0.1) on the live site; not run yet (Claude, later).

### F1 Google data and AI key (yours, accounts)
- [ ] Google Cloud: project, three APIs, OAuth client "Xperts CRM data" with the redirect URI from `Facebook.md` 3.2.
- [ ] Publish the Google consent screen to In production (Testing expires tokens after 7 days).
- [ ] Google Ads developer token (manager account, API Center), then Basic access approval.
- [ ] Anthropic Console: workspace, API key, `ANTHROPIC_API_KEY` in Vercel (spend limit later, a small one is recommended).
- [ ] Vercel server variables from `Facebook.md` 3.5, then redeploy.
- [ ] Connect Google Analytics 4 and Google Ads on the Integrations page, press Sync now.

### F2 Google sign-in for the team (yours)
- [ ] Second Google OAuth client "Xperts CRM sign-in" with redirect `https://iosojcoyozrcqxqypttc.supabase.co/auth/v1/callback`.
- [ ] Supabase, Authentication, Providers, Google: turn on and enter the client ID and secret in the dashboard (never in chat).

### F3 Leads (yours, tracking check)
- [ ] Confirm in Google Ads that conversion actions exist for ad calls, website calls and the website form; tell Claude how website calls and forms are tracked (`Facebook.md` D2, D3).

### F4 Meta (yours)
- [ ] Meta ad account ID (`act_...`), Business Manager, developer app, system user with `ads_read`; token entered in the app form (never in chat).

### F7 Stripe (yours)
- [ ] Stripe restricted read-only key (test mode first), webhook endpoint and signing secret entered in the app form (never in chat). How customers pay (D4).

### Claude builds after "go"
- [ ] F3 leads and conversions, F5 Meta data and sync, F6 Facebook dashboard, F8 month/quarter money, F9 AI agents, F10 hardening (see `Facebook.md` sections 2 and 17).
