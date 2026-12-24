# Saved for later (checklist)

How this works: items you chose to do later live here. Ask "what was saved for later" and Claude shows this file. When something is finished, its box becomes `[x]` and gets a date.

Last updated: 2026-12-23 (everything is built; connecting accounts is what is left)

## Supabase (dashboard, yours)

- [x] Real sign-up works: you signed up and the confirmation worked (reported 2026-12-12). This implies Confirm email is on and the Site URL / redirect URLs (steps 1 and 2) are good enough for sign-up.
- [x] **Step 3: custom email sender (SMTP).** Done 2026-12-21: Resend, `updates.tanygrowth.com`, sender "Pressure Washing Xperts". Test emails delivered.
- [x] Step 4: Confirm sign up and Reset password templates pasted from `supabase/templates/` and verified by test email (2026-12-21).
- [ ] Step 5: email rate limit (Authentication, Rate Limits), for example 30 an hour once custom SMTP is on.
- [ ] Step 6: turn on leaked-password protection (the security advisor still warns about it; may need a paid plan).
- [ ] Step 6: turn on CAPTCHA (Cloudflare Turnstile or hCaptcha). Put the **secret key** in Supabase only.
- [ ] Confirm that the preview-deployment redirect URL was added (`https://*-legallycholo3-6791s-projects.vercel.app/auth/callback`).

## Tests with real inboxes (yours)

- [ ] Forgot password: request a reset, click the emailed link, set a new password, sign in.
- [ ] Two-person test (step 8): invite and **decline**; invite again and **accept**; join-code request **rejected**; join-code request **approved** as Marketer.

## Needs you first, then Claude builds or wires it

- [x] CAPTCHA code on the sign-in, sign-up and reset forms (2026-12-23). To switch on, in this order: add `NEXT_PUBLIC_TURNSTILE_SITE_KEY` in Vercel, redeploy, then turn CAPTCHA on in Supabase. The other order locks everyone out.
- [ ] Invitation emails. Code, sender (`EMAIL_FROM`) and Resend domain are ready (2026-12-23). Left: `EMAIL_API_KEY` typed into Vercel by you, then a redeploy and one test invite.
- [x] Weekly briefing and alert emails built (2026-12-23). They start once `EMAIL_API_KEY`, `EMAIL_FROM`, `SUPABASE_SECRET_KEY` and `CRON_SECRET` are in Vercel.

## Newsletter (built 2026-12-24, not switched on yet)

The website and this app share one key. Until every step is done, the website tells visitors honestly that signing up did not work.

- [x] Applied `supabase/migrations/20261224000100_newsletter.sql` to the live database (2026-12-24).
- [ ] Yours, Resend: create an API key with **Full access** (a "Sending access" key can send the confirmation emails but not newsletters). Type it into Vercel as `EMAIL_API_KEY`.
- [ ] Yours, Vercel, this app: `NEWSLETTER_FROM` = `Pressure Washing Xperts <news@updates.tanygrowth.com>`, `NEWSLETTER_REPLY_TO` = the business inbox, `NEWSLETTER_SITE_URL` = `https://www.pressurewashingxpert.com`, plus `SUPABASE_SECRET_KEY` and `CRON_SECRET` if they are not there yet. Redeploy.
- [ ] Yours: Integrations, create the website form address. In the **website's** Vercel project set `CRM_URL` = `https://xpertscrmsystem.vercel.app` and `CRM_INTAKE_KEY` = the key (shown once). Redeploy the website. Making a new address later replaces the key, so update the website then too.
- [ ] Together: sign up with your own email, confirm it, send yourself a test, send one newsletter, unsubscribe, press Update results.
- [ ] Later: send from the business's own domain instead of tanygrowth.com (add the domain in Resend, then change `NEWSLETTER_FROM`).

Limits: Resend's free plan holds 1,000 contacts and 100 single emails a day (confirmation emails and lead alerts share that; newsletters do not count). The app sends at most 50 confirmation emails a day.

## Settings in Vercel (yours, server-only values typed by you, never pasted in chat)

- [ ] `NEXT_PUBLIC_APP_URL` = `https://xpertscrmsystem.vercel.app` (optional, makes it explicit).
- [ ] `SUPABASE_SECRET_KEY`, `INTEGRATION_ENCRYPTION_KEY`, `CRON_SECRET` (needed for the Google connections and the daily sync).
- [ ] `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_ADS_DEVELOPER_TOKEN` (and optionally `GOOGLE_ADS_LOGIN_CUSTOMER_ID`, `GOOGLE_ADS_API_VERSION`) to connect Google Analytics 4 and Google Ads. Not yet run against real Google accounts.
- [x] `ANTHROPIC_API_KEY` for Claude answers in Ask AI.
- [ ] Delete the unused `Anthropic_key` variable, and replace the Anthropic keys that were pasted in chat.
- [ ] Ask one question in Ask AI on the live site and check it says "Answered by Claude".

## Later product decisions

- [x] Decided 2026-12-23: this app is for one company only, so no company switcher.

## Facebook.md plan (Google + Meta ads, leads, Stripe, month/quarter money, AI) — built 2026-12-23, not connected yet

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
- [x] F3 leads, F5 and F6 Facebook, F7 Stripe (read only), F8 month/quarter/year money, F9 AI advisors and spending limit, F10 checks (2026-12-23).

### After it is live (yours)
- [ ] Settings: choose your company time zone (it is UTC now, which can put an evening payment in the wrong day or month).
- [x] One company only (2026-12-23): the duplicate is gone, and nobody can create another company.
- [ ] Ads & traffic, Leads: confirm what counts as a lead, after Google is connected.
- [ ] Integrations: create the website form address and give it to whoever runs the website.
