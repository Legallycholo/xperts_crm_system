# Xperts CRM

Marketing performance, finances and AI agents in one place, for desktop and phone. Blue and white. See [`structure.md`](./structure.md) for the full plan.

## Status

Phase 0 (foundations), the Phase 1 app shell and Phase 1b (real sign-in with roles) are built. Dashboard numbers are still **sample data**: nothing is connected to real Google Ads, Google Analytics or finance sources yet.

Sign-in, companies, team invitations and the Owner / Marketer / Viewer roles are real and run on Supabase (Postgres with row-level security).

## Run it

```bash
npm install
cp .env.example .env.local   # then fill in your Supabase URL and publishable key
npm run dev      # http://localhost:3000
npm test         # unit tests for metric math and sample data
npm run lint
npm run build
```

Pages: Home, Marketing (Google Ads and Analytics), Money, Customers, AI Agents, Integrations, Settings, and `/styleguide` for every button and component.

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
- `src/lib/mock-data.ts` deterministic sample data, to be replaced by live connectors in Phase 2
- `src/lib/auth/roles.ts` the Owner, Marketer and Viewer permission model, and `session.ts` which loads the signed-in user's role from the database
- `src/lib/supabase/` browser, server and session-refresh clients; `src/proxy.ts` refreshes sessions
- `supabase/migrations/` database schema, security policies and triggers
