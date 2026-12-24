# Xperts CRM

Marketing performance, finances and AI agents in one place, for desktop and phone. Blue and white. See [`structure.md`](./structure.md) for the full plan.

## Status

Everything in `structure.md` and `Facebook.md` is built. Pages show labelled **sample data** until the company has real numbers, from a CSV import, a hand-typed entry or a connection.

- **Money:** month, quarter and year, against the period before and the same period last year. Profit is money received minus all recorded costs. Ad spend is counted once. This is a cash-basis management view in US dollars, not tax bookkeeping.
- **Stripe, read only:** payments, fees, refunds and disputes. The app never charges, refunds or sends invoices.
- **Leads:** calls, forms and other conversions, with cost per lead. A website form can post straight into Customers.
- **Newsletter:** people sign up on the website and confirm by email; you write, test and send newsletters to them. Resend delivers and handles unsubscribes.
- **Facebook:** each ad and video ranked by cost per result.
- **AI:** rule-based advisors, plus Claude on top within a monthly limit. It only suggests; a person decides.

Not yet proven against the real services: Google, Stripe and Facebook connections are tested on recorded examples only. What is left to connect is in `checklist.md`.

## Run it

```bash
npm install
cp .env.example .env.local   # fill in the Supabase URL and publishable key; the rest is optional
npm run dev      # http://localhost:3000
npm test         # unit tests: metrics, import, Google parsing, agents, segments, flows
npm run lint
npm run build
```

Pages: Home, Ads & traffic (`/marketing`: Google Ads, Leads and Website), Facebook, Money, Customers (contacts, segments, deals), Newsletter, AI Agents, Flows, Integrations, Settings, and `/design` (Owner only), the living style guide with every color, glass level, animation and component.

On phones the app uses a floating glass tab bar (Home, Ads, Ask AI, Money, Customers), a side drawer from the menu button or a swipe from the left edge, swipeable sub-tabs and pull to refresh. Desktop uses a glass sidebar that collapses to an icon rail.

## Supabase setup

The schema lives in `supabase/migrations/` and is already applied to the project. Things only the project owner can do in the Supabase dashboard (Authentication, URL Configuration):

1. Set **Site URL** to the deployed address, and add `http://localhost:3000/auth/callback` plus the deployed `/auth/callback` URL under **Redirect URLs**. Without this, the email confirmation link will not work.
2. Keep **Confirm email** turned on. Invitations are only accepted for confirmed email addresses.
3. Before real users arrive, add a custom SMTP provider: the built-in email sender is limited to a few emails per hour.

Team flow: an Owner invites an email address with a role in Settings. The person signs in (or signs up) with that exact address, confirms it, and accepts or declines. The app emails the invitation through Resend once `EMAIL_API_KEY` and `EMAIL_FROM` are set in Vercel; **Send again** in Settings emails a pending one again.

## Where things live

- `src/components/ui/` buttons, cards, badges, tables, sheet and other building blocks
- `src/components/layout/` sidebar, top bar and mobile bottom tabs
- `src/lib/metrics.ts` ratio math and formatters (tested)
- `src/lib/data/` the dataset layer: sample generator, database loader and the pure calculations every page uses
- `src/lib/agents/` rule-based agents, the read-only tool layer and the optional Claude client
- `src/lib/google/` GA4 and Google Ads connectors, OAuth and token encryption; `src/app/api/` OAuth and cron routes
- `src/lib/newsletter/` sign-ups, the email layout, sending through Resend Broadcasts and copying results back; `src/app/api/newsletter/` what the website calls
- `src/lib/finance/`, `src/lib/stripe/` company money and the read-only Stripe sync; `src/lib/leads/`; `src/lib/meta/`, `src/lib/facebook/` the Facebook sync and its ranking; `src/lib/sync.ts` picks the right sync
- `src/lib/email/` sending, plus the weekly briefing and alerts
- `src/lib/import/` CSV parsing for each import kind
- `src/lib/crm/`, `src/lib/flows/` segments, contact loading and flow step validation
- `src/lib/auth/roles.ts` the Owner, Marketer and Viewer permission model, and `session.ts` which loads the signed-in user's role from the database
- `src/lib/supabase/` browser, server and session-refresh clients; `src/proxy.ts` refreshes sessions
- `supabase/migrations/` database schema, security policies and triggers

## Environment variables

See `.env.example`. Only the two Supabase values are required. Server-only keys (`SUPABASE_SECRET_KEY`, `INTEGRATION_ENCRYPTION_KEY`, `CRON_SECRET`, `EMAIL_API_KEY`, Google and Anthropic keys) must be set in your hosting provider and never in a `NEXT_PUBLIC_` variable. `vercel.json` schedules the daily job (syncs, then emails) at 06:17 UTC; the endpoint requires `CRON_SECRET`.

Sign-up, sign-in, invitations and access requests need a few settings in the Supabase dashboard (Site URL, redirect URLs, an email sender). The step-by-step list is in `supa_base.md`.

## Google connections (manual setup)

1. In Google Cloud, create an OAuth client (Web application) and enable the Google Analytics Data API, Google Analytics Admin API and Google Ads API. Add `<your app URL>/api/integrations/google/callback` as an authorised redirect URI.
2. Apply for a Google Ads developer token (API Center in a manager account). Approval can take days or weeks. Until then use CSV import for ads data.
3. The app uses Google Ads API v26. Google retires versions about a year after release; `GOOGLE_ADS_API_VERSION` changes it without new code.
4. Add the variables, then press Connect on the Integrations page.

## Stripe and Facebook

Both need `SUPABASE_SECRET_KEY` and `INTEGRATION_ENCRYPTION_KEY` on the server. The Owner then pastes a restricted, read-only Stripe key or a Facebook `ads_read` token on the Integrations page, where it is stored encrypted. The page shows the webhook address to add in Stripe.
