# Saved for later (checklist)

How this works: items you chose to do later live here. Ask "what was saved for later" and Claude shows this file. When something is finished, its box becomes `[x]` and gets a date.

Last updated: 2026-12-12 (Facebook.md section added)

## Supabase (dashboard, yours)

- [x] Real sign-up works: you signed up and the confirmation worked (reported 2026-12-12). This implies Confirm email is on and the Site URL / redirect URLs (steps 1 and 2) are good enough for sign-up.
- [ ] **Step 3: custom email sender (SMTP).** Verify a sending domain at an email provider, then enter host, port, username, password and the sender address under Authentication, Emails, SMTP Settings. Saved for later by you. Until then Supabase's built-in sender is used, which allows only a few emails an hour and can land in spam.
- [ ] Step 4: check the Confirm sign up and Reset password templates still contain `{{ .ConfirmationURL }}` (do after the SMTP step).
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

## Facebook.md plan (Meta video ads, Google connections, month/quarter money, AI) — plan only, nothing built

Full step list with Claude's own checklist is in `Facebook.md`, section 0.

- [ ] Answer the 14 questions in `Facebook.md` section 9 (accept that Facebook is now in scope; the old design said Google only).
- [ ] Google Cloud: project, three APIs, OAuth client with the redirect URI from `Facebook.md` 1.2.
- [ ] Google Ads developer token (manager account, API Center), then Basic access approval.
- [ ] Anthropic Console: workspace with a monthly spend limit, API key, set `ANTHROPIC_API_KEY` in Vercel.
- [ ] Vercel server variables from `Facebook.md` 1.5, then redeploy.
- [ ] Connect Google Analytics 4 and Google Ads on the Integrations page, press Sync now.
- [ ] Meta: Business Manager access, developer app, system user with `ads_read`, token stored (never in chat).
- [ ] Claude builds, in order: Meta data and sync, Facebook page, month/quarter money, AI agents (after you say go).
