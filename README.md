# Xperts CRM

Marketing performance, finances and AI agents in one place, for desktop and phone. Blue and white. See [`structure.md`](./structure.md) for the full plan.

## Status

Phase 0 (foundations) and the Phase 1 app shell are built, running on **sample data**. Nothing is connected to real Google Ads, Google Analytics or finance sources yet, and there is no real sign-in yet (roles can be previewed in Settings).

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # unit tests for metric math and sample data
npm run lint
npm run build
```

Pages: Home, Marketing (Google Ads and Analytics), Money, Customers, AI Agents, Integrations, Settings, and `/styleguide` for every button and component.

## Where things live

- `src/components/ui/` buttons, cards, badges, tables, sheet and other building blocks
- `src/components/layout/` sidebar, top bar and mobile bottom tabs
- `src/lib/metrics.ts` ratio math and formatters (tested)
- `src/lib/mock-data.ts` deterministic sample data, to be replaced by live connectors in Phase 2
- `src/lib/auth/roles.ts` the Owner, Marketer and Viewer permission model
