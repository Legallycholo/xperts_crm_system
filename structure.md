# Xperts CRM System: Implementation Plan

Status: everything is built (see section 11). The app shows sample data until a company has real numbers. Google, Stripe, Facebook and email need credentials that only the account owner can supply.

## 1. Purpose

One web app (desktop and mobile) where the team can see, in one place:

- Marketing performance: Google Analytics (GA4) traffic and conversions, Google Ads clicks, spend and results.
- Company finances as they relate to marketing: spend, revenue, ROI, budgets.
- Customers and leads (the CRM part): contacts, segments, lifecycle stage, activity.
- Newsletter: website sign-ups that confirm their email, and the newsletters written and sent to them.
- AI agents that read all of the above and tell us where to spend money and what to change.

The product should feel like a finance board first ("where should the next dollar go?") with CRM underneath. The reference for audience/segment/campaign-style structure is Klaviyo: a left-hand nav, a home dashboard of key metrics, segments and profiles, campaigns and flows, and per-channel analytics.

## 2. Decisions

Decided:

| # | Decision | Answer |
|---|----------|--------|
| 1 | Users and access | Multi-user sign-in with roles (Owner, Marketer, Viewer) |
| 4 | Ad platforms | Google (Ads + GA4) and, since 2026-12-13, Facebook/Instagram. No TikTok or Klaviyo |

Still open (defaults apply if not answered):

| # | Decision | Default if not answered |
|---|----------|--------------------------|
| 2 | Data live from day one, or mock data first? | Mock data first (Phase 1), live connectors in Phase 2 |
| 5 | Hosting | Vercel (app) + Supabase (database/auth) |
| 6 | Does the team already have a brand logo/typeface? | Inter font, placeholder wordmark |

Decided since: finances come from Stripe (read only), typed cash and check entries, and CSV import. Supabase for sign-in and database (project created by the owner).

## 3. Recommended stack

| Layer | Choice | Why |
|-------|--------|-----|
| Framework | Next.js (App Router) + TypeScript | One codebase for UI and API routes, strong mobile/responsive story, easy deploy |
| Styling | Tailwind CSS + shadcn/ui (Radix) | Accessible components, easy to theme blue/white, consistent buttons |
| Charts | Recharts (or Tremor) | Fast to build dashboards, good mobile behavior |
| Database/Auth | Supabase (Postgres + row-level security + auth) | Roles, per-company data isolation, SQL for finance rollups |
| Background jobs | Supabase cron / Edge Functions, or Inngest | Scheduled syncs from GA4 / Google Ads / finance sources |
| AI | Claude API (tool use) | Agents that call our own read-only data tools |
| Mobile | Responsive web + installable PWA | One codebase; no app-store work for v1 |
| Testing | Vitest + Playwright (desktop and mobile viewports) | Catches layout regressions on phones |

## 4. Design system: blue and white

### 4.1 Color tokens

| Token | Value | Use |
|-------|-------|-----|
| `--blue-600` (primary) | `#1D4ED8` | Primary buttons, active nav, key chart series |
| `--blue-500` | `#2563EB` | Hover for primary, links |
| `--blue-100` | `#DBEAFE` | Selected rows, subtle fills, chips |
| `--blue-50` | `#EFF6FF` | Page sections, hover on white |
| `--white` | `#FFFFFF` | Cards, surfaces, nav |
| `--ink-900` | `#0F172A` | Primary text |
| `--ink-600` | `#475569` | Secondary text, axis labels (passes AA contrast on white and light blue) |
| `--line` | `#E2E8F0` | Borders and dividers |

Semantic colors, used sparingly so the app stays blue/white: green `#16A34A` for positive change, red `#DC2626` for negative change/destructive actions, amber `#D97706` for warnings. Every text/background pair must pass WCAG AA contrast (4.5:1). Charts use shades of blue plus one neutral gray; never rely on color alone (add labels or patterns).

### 4.2 Typography and layout

- Font: Inter (system fallback). Base 16px on mobile (prevents iOS input zoom), 14-16px on desktop.
- 8px spacing grid. Cards: white, 1px `--line` border, 12px radius, light shadow.
- Generous whitespace, one primary action per screen, numbers large and bold, labels small and gray.

### 4.3 Recommended buttons

| Button | Style | Where it is used |
|--------|-------|------------------|
| Primary | Solid `--blue-600`, white text, 44px tall | One per view: "Add budget", "Create segment", "Connect account", "Run analysis" |
| Secondary | White fill, blue border and text | "Export", "Compare", "Filter", "Cancel" |
| Tertiary / Ghost | No border, blue text, light blue hover | Inline actions: "View all", "Edit", "Reset" |
| Destructive | Solid red, used only inside a confirm dialog | "Disconnect account", "Delete" |
| Icon button | 44x44px, ghost style, tooltip on desktop | Refresh, more menu, close, notifications |
| Segmented control | Joined pill group | Date presets (7D / 30D / 90D / YTD), chart type, Daily/Weekly/Monthly |
| Date range picker | Secondary button that opens a popover/sheet | Global, sits top-right of every dashboard |
| "Ask AI" button | Primary with sparkle icon, always visible | Opens the AI assistant panel (side panel on desktop, bottom sheet on mobile) |
| Floating action button | Round blue 56px, bottom-right | Mobile only: quick add (contact, expense, note) |
| Toggle / switch | Blue when on | Settings, automations on/off |
| Dropdown / multi-select | White with chevron | Account, channel, campaign, segment filters |

Rules: minimum 44x44px touch target on mobile; a visible focus ring on every button (keyboard accessibility); loading state replaces the label with a spinner without changing width; disabled buttons explain why in a tooltip or helper text; use verbs ("Add budget") not vague labels ("Submit").

## 5. Information architecture

### 5.1 Navigation

Desktop: fixed left sidebar (white, blue active state), top bar with global date range, account switcher, search, and "Ask AI".
Mobile: floating glass tab bar with Home, Ads, a raised Ask AI button in the middle, Money and Customers; everything else is in the side drawer (menu button or swipe from the left edge). Tables become stacked cards; filters move into a bottom sheet. Design details: `Facebook.md` section 13 and the `/design` page.

### 5.2 Sections and pages

1. **Home (finance board)**
   - KPI row: total marketing spend, revenue, ROAS, cost per lead/acquisition, profit after marketing.
   - "Where to spend" card: AI-ranked channels/campaigns to increase, hold, or cut, each with a one-line reason.
   - Spend vs revenue chart, budget burn-down, top and bottom campaigns, alerts.
2. **Marketing**
   - Google Ads: spend, clicks, impressions, CTR, CPC, conversions, by campaign, ad group, keyword, device, and location (map/table). This answers "where are the clicks coming from".
   - Google Analytics: sessions, users, sources/mediums, landing pages, conversion funnel, goal/event conversions, audience breakdown.
   - Channel comparison: all channels side by side on a common cost-per-result basis.
3. **Money**
   - Budgets: monthly/quarterly budget per channel, actual vs plan, projected overspend.
   - Expenses: marketing costs by category and vendor (ads, tools, agencies, content).
   - Revenue and ROI: revenue attributed to channels, payback period, margin.
   - Forecast: simple projection from trends and planned spend.
4. **Customers (CRM)**
   - Contacts/profiles: source, lifecycle stage, value, activity timeline.
   - Segments: saved filters (Klaviyo-style), e.g. "Clicked ad, no purchase in 30 days".
   - Pipeline/deals: stages, owner, value (optional in v1).
5. **Campaigns and automations** (later phase)
   - Campaign list with results; simple automations (flows) triggered by segment membership or events.
6. **AI Agents**
   - Agent list, what each does, last run, findings, and an "Ask AI" chat that can answer questions across all data.
7. **Integrations**
   - Connect Google Analytics, Google Ads, finance source; sync status, last sync time, errors, reconnect.
8. **Settings**
   - Company, team and roles, notification preferences, currency/time zone, API keys, audit log.

## 6. AI agents

Agents read data through a fixed set of read-only tools that we write ("get_ads_performance", "get_budget_status", etc.). They never write to ad platforms or the books in v1; they produce recommendations that a human approves.

| Agent | Job | Output |
|-------|-----|--------|
| Budget Advisor | Compares channel/campaign cost per result and trends, recommends reallocating spend | Ranked "increase / hold / cut" list with reasoning and expected impact |
| Ads Analyst | Finds wasteful keywords, high-CPC campaigns, device/location outliers, click-quality issues | Prioritized findings with links to the underlying rows |
| Anomaly Watcher | Runs after each sync, flags sudden drops/spikes in spend, clicks, conversions, or revenue | Alert in-app (and email/push later) |
| Weekly Briefing | Summarizes the week in plain language, what changed and why | Short report on Home and by email |
| CRM Segmenter | Suggests segments (e.g. high-value, at-risk, ad-engaged but not converted) | One-click "Create segment" |
| Ask AI (chat) | Answers free-form questions across all connected data | Answer with the numbers and a link to the source view |

Guardrails: every AI statement cites the figures it used; recommendations show the date range and data freshness; no action executes without a confirm click; all agent runs are logged (input data, output, who approved); per-company data isolation enforced at the database level.

## 7. Data model (first draft)

- `companies`, `users`, `memberships` (role per user per company)
- `integrations` (provider, status, encrypted credentials, last_sync_at)
- `ad_campaigns`, `ad_daily_stats` (date, campaign, impressions, clicks, cost, conversions, conversion_value, device, location)
- `analytics_daily` (date, source/medium, landing_page, sessions, users, events, conversions)
- `budgets` (channel, period, amount), `expenses` (date, category, vendor, amount, channel), `revenue_entries` (date, amount, channel/source)
- `contacts`, `contact_events`, `segments`, `segment_members`, `deals` (v1 optional)
- `agent_runs` (agent, inputs, output, status, approved_by), `alerts`
- `audit_log`

Money is stored as integer minor units plus currency code. Raw API payloads are kept briefly for debugging; dashboards read from the normalized daily tables.

## 8. Integrations

| Source | Method | Notes |
|--------|--------|-------|
| Google Analytics 4 | GA4 Data API via OAuth | Read-only scope; daily and intraday pulls |
| Google Ads | Google Ads API via OAuth + developer token | Requires a developer token (approval can take days to weeks): start this application early |
| Finance | CSV/Google Sheets import first; then QuickBooks/Xero/Stripe connector | Decision #3 |
| Stripe | Restricted read-only key, signed webhook, daily reconcile | Payments, fees, refunds, disputes |
| Facebook / Instagram ads | Marketing API with an `ads_read` token | See `Facebook.md` |
| Out of scope for now | Klaviyo, TikTok, HubSpot | Revisit only if needed |

Syncs run on a schedule, are idempotent (re-running does not duplicate rows), and surface failures on the Integrations page.

## 9. Mobile and responsiveness

- Mobile-first layouts; breakpoints at 640 / 1024 / 1280px.
- Bottom tab bar, stacked KPI cards, horizontally scrollable chart/table regions with sticky first column, bottom-sheet filters.
- Installable PWA (home-screen icon, full-screen). Offline shows the last synced snapshot, read-only.
- Performance budget: first meaningful load under 2.5s on mid-range phone over 4G; charts lazy-loaded.

## 10. Security and privacy

- OAuth read-only scopes; tokens encrypted at rest; never exposed to the browser.
- Row-level security on every table keyed by company; role-based access (Viewers cannot see raw contacts' PII or edit budgets).
- Financial data and contact PII are not sent to the AI beyond what a given question needs; agent prompts and outputs are logged.
- Audit log for connects/disconnects, budget edits, exports, and agent approvals.
- Privacy/consent handling for contact data (GDPR/CCPA-style export and delete).

## 11. Delivery phases

| Phase | Scope | Done when |
|-------|-------|-----------|
| 0. Foundations | Repo scaffold, Next.js + Tailwind + shadcn, design tokens (blue/white), button/component library, CI, deploy preview | Style guide page shows every button and component on mobile and desktop |
| 1. Shell with mock data | Auth, roles, sidebar/bottom-tab navigation, Home, Marketing, Money pages using seeded mock data | Team can click through the full app on a phone and laptop |
| 2. Live data | GA4 and Google Ads connectors, finance import, daily sync jobs, Integrations page | Home and Marketing show real numbers, matching the platforms' own reports |
| 3. AI agents | Tool layer, Budget Advisor, Ads Analyst, Anomaly Watcher, Weekly Briefing, Ask AI panel | Recommendations cite real data and need approval to act |
| 4. CRM depth | Contacts, segments, deals, activity timeline, CRM Segmenter | Segments update from real behavior |
| 5. Campaigns and polish | Campaign/flow builder (Klaviyo-style), notifications, PWA offline, performance and accessibility pass | Passes accessibility and performance targets |

### Implementation status

| Item | State |
|------|-------|
| Design system, style guide, sidebar and bottom tabs, date range | Done |
| Real sign-in, companies, roles (Owner, Marketer, Viewer), team management, audit log | Done and tested against the live project |
| Phase 2: database tables for ads, analytics, budgets, expenses, revenue, integrations | Done, row-level security on every table |
| Phase 2: CSV import for ads campaigns, devices, locations, analytics, expenses, revenue, contacts | Done and tested live |
| Phase 2: budgets, expenses and revenue saved in the database (Owner and Marketer) | Done |
| Phase 2: Google Analytics 4 and Google Ads connectors, daily sync endpoint | Built and unit-tested on fixtures. Not yet run against real Google accounts: needs credentials (see README) |
| Phase 3: Budget Advisor, Ads Analyst, Anomaly Watcher, Weekly Briefing, CRM Segmenter | Done, rule-based, with approve / dismiss and a run log |
| Phase 3: Ask AI | Done. Built-in rules by default; Claude tool-use when `ANTHROPIC_API_KEY` is set (untested against the live API) |
| Phase 4: contacts (personal details split into a table only Owner and Marketer can read), segments, deals, activity | Done. Viewers get no personal details from the database |
| Phase 5: flows planner (emails, waits, tasks per segment) | Done as plans only; nothing is sent until an email provider is connected |
| Phase 5: notification bell, notification preferences, mobile quick add, offline page | Done. The offline page deliberately caches no company data |
| Invitations the person accepts or declines; join-code access requests the Owner approves or rejects; forgot / reset password; resend confirmation | Done and tested against the live project (see `supa_base.md`) |
| Invitation emails | Code is in place and switches on with `EMAIL_API_KEY` and `EMAIL_FROM` (Resend). Weekly briefing and alert emails use the same key |
| Newsletter (`/newsletter`): confirmed sign-ups from the website, write, test, send, results | Built (2026-12-24), tested locally with a stand-in for Resend. Database tables are live; starts once the newsletter settings are in place |
| Company money by month, quarter and year; read-only Stripe; leads; Facebook ads | Done (2026-12-23), tested on recorded examples. Not yet run against real accounts |
| Creative Analyst, Channel Advisor, Lead Quality, Quarter Planner, AI Strategist, monthly AI limit | Done (2026-12-23). Claude is tested with stand-in answers, not billed calls |
| Google sign-in and CAPTCHA | Built, hidden until their public settings exist |
| Accessibility audit with axe, performance budget | See section 12 |

## 12. Testing and quality

- Unit tests for metric math (ROAS, CPA, budget burn) against hand-checked fixtures.
- Reconciliation checks: our totals vs the platform's reported totals for a fixed date range (tolerance defined per metric).
- Playwright end-to-end tests on phone and desktop viewports for the main flows.
- Accessibility checks (axe) in CI; manual keyboard-only pass.
- AI evaluation set: fixed scenarios with known "right" recommendations, run before each agent change.

## 13. Risks

| Risk | Mitigation |
|------|------------|
| Google Ads developer token approval is slow | Apply during Phase 0; Phase 1 uses mock data so work is not blocked |
| Metrics differ from Google's own UI (attribution, time zones, sampling) | Show data freshness and definitions; reconcile in tests; store the account time zone |
| AI gives confident but wrong spend advice | Cite figures, require human approval, log and evaluate agent outputs |
| Scope creep into a full marketing-automation product | Keep Phases 4-5 optional; ship value after Phase 3 |
| Mobile dashboards get cluttered | Design mobile first; fewer cards per screen, progressive disclosure |

## 14. Next step

Work through the manual setup steps in the README (Supabase URLs, hosting variables, Google credentials, email provider), then connect real accounts and reconcile the numbers against Google's own reports.
