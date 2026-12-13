# Xperts CRM

Marketing performance, finances and AI agents in one place, for desktop and phone. Blue and white. See [`structure.md`](./structure.md) for the full plan.

## Status

Phases 0 to 5 are built. The app starts on **sample data** and switches to real numbers as soon as a company imports a CSV (Integrations page) or connects Google. Sign-in, companies, roles, budgets, expenses, revenue, contacts, segments, deals, flows, AI agent results and alerts all live in Supabase (Postgres with row-level security).

What needs your credentials before it can run against real services: Google Analytics 4 and Google Ads connections, the daily sync, Claude-powered Ask AI answers and any email sending. Without them the app still works with CSV import and the built-in rule-based agents.

## Run it

```bash
npm install
cp .env.example .env.local   # fill in the Supabase URL and publishable key; the rest is optional
npm run dev      # http://localhost:3000
npm test         # unit tests: metrics, import, Google parsing, agents, segments, flows
npm run lint
npm run build
```

Pages: Home, Ads & traffic (`/marketing`: Google Ads and Analytics), Money, Customers (contacts, segments, deals), AI Agents, Flows, Integrations, Settings, and `/design` (Owner only), the living style guide with every color, glass level, animation and component.

On phones the app uses a floating glass tab bar (Home, Ads, Ask AI, Money, Customers), a side drawer from the menu button or a swipe from the left edge, swipeable sub-tabs and pull to refresh. Desktop uses a glass sidebar that collapses to an icon rail.

## Supabase setup

The schema lives in `supabase/migrations/` and is already applied to the project. Things only the project owner can do in the Supabase dashboard (Authentication, URL Configuration):

1. Set **Site URL** to the deployed address, and add `http://localhost:3000/auth/callback` plus the deployed `/auth/callback` URL under **Redirect URLs**. Without this, the email confirmation link will not work.
2. Keep **Confirm email** turned on. Invitations are only accepted for confirmed email addresses.
3. Before real users arrive, add a custom SMTP provider: the built-in email sender is limited to a few emails per hour.

Team flow: an Owner invites an email address with a role in Settings. If that person already has a confirmed account they join immediately; otherwise they join when they create an account with that address and confirm it. Invitation emails are not sent by the app yet, so tell the person to sign up.

## Where things live

- `src/components/ui/` buttons, cards, badges, tables, sheet and other building blocks
- `src/components/layout/` sidebar, top bar and mobile bottom tabs
- `src/lib/metrics.ts` ratio math and formatters (tested)
- `src/lib/data/` the dataset layer: sample generator, database loader and the pure calculations every page uses
- `src/lib/agents/` rule-based agents, the read-only tool layer and the optional Claude client
- `src/lib/google/` GA4 and Google Ads connectors, OAuth and token encryption; `src/app/api/` OAuth and cron routes
- `src/lib/import/` CSV parsing for each import kind
- `src/lib/crm/`, `src/lib/flows/` segments, contact loading and flow step validation
- `src/lib/auth/roles.ts` the Owner, Marketer and Viewer permission model, and `session.ts` which loads the signed-in user's role from the database
- `src/lib/supabase/` browser, server and session-refresh clients; `src/proxy.ts` refreshes sessions
- `supabase/migrations/` database schema, security policies and triggers

## Environment variables

See `.env.example`. Only the two Supabase values are required. Server-only keys (`SUPABASE_SECRET_KEY`, `INTEGRATION_ENCRYPTION_KEY`, `CRON_SECRET`, `EMAIL_API_KEY`, Google and Anthropic keys) must be set in your hosting provider and never in a `NEXT_PUBLIC_` variable. `vercel.json` schedules the daily sync at 06:17 UTC; the endpoint requires `CRON_SECRET`.

Sign-up, sign-in, invitations and access requests need a few settings in the Supabase dashboard (Site URL, redirect URLs, an email sender). The step-by-step list is in `supa_base.md`.

## Google connections (manual setup)

1. In Google Cloud, create an OAuth client (Web application) and enable the Google Analytics Data API, Google Analytics Admin API and Google Ads API. Add `<your app URL>/api/integrations/google/callback` as an authorised redirect URI.
2. Apply for a Google Ads developer token (API Center in a manager account). Approval can take days or weeks. Until then use CSV import for ads data.
3. Check the current Google Ads API version and set `GOOGLE_ADS_API_VERSION`.
4. Add the variables, then press Connect on the Integrations page.
