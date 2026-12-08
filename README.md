# ReviewDock

A white-label review request and review management app, modeled on the public feature sets of Grade.us and EasyBizReview. Clean-room build: original code, copy and branding.

## Run locally

```bash
npm install
npm run build && npm start      # or: npm run dev
```

Open http://localhost:3000, create an account, add a business profile. With no `DATABASE_URL`, an embedded Postgres (PGlite) stores data in `.data/pg`. Email and SMS are logged to the `messages` table instead of sent until you add provider keys (see `.env.example`).

## Deploy (Vercel + Supabase)

1. Create a Postgres database (Supabase works). Set `DATABASE_URL` in Vercel. Tables are created automatically on first request.
2. Set `SESSION_SECRET`, `APP_URL`, and optionally `RESEND_API_KEY`, `DEFAULT_FROM`, Twilio keys, `GOOGLE_PLACES_API_KEY`, `CRON_SECRET`.
3. `vercel.json` already schedules `/api/cron/tick` every 15 minutes to send due drip messages. Vercel Hobby plans only allow daily cron, so use Pro or an external pinger for 15-minute sends.

## What is in it

| Area | Features |
| --- | --- |
| Review page `/r/<short-name>` | Star rating, public review links to any site (all ratings see all links), private feedback form with optional "may publish" consent, classic and modern layouts, per-profile color and logo |
| Requests | Contacts, CSV import, staff add form, kiosk page for customers to self-enter, email and SMS drips with editable steps, tracking link per request, stop-on-engagement, unsubscribe, SMS consent flag |
| Distribution | QR code (PNG, large download), "Review us" button snippet, email signature line |
| Monitoring | Review command center with site and status filters, notes, CSV import, manual add, Google sync (Places API, up to 5 recent reviews) |
| Marketing | Review stream widget, floating carousel, schema.org JSON-LD endpoint |
| Reports | Request funnel, clicks by site, ratings, reviews by month, CSV export |
| Review Scan `/scan` | Public reputation report: Google lookup (with API key) plus hand-entered Facebook, Yellow Pages, BBB |
| White label | Brand name, color, logo, sender name and address per workspace |
| Multi-tenant | Workspace per signup, every query scoped to the org |

## Not included

Billing and plans, extra team members and invitations, SSO, a public REST API and Zapier app, Facebook and other site monitoring (only Google sync and CSV import), custom domain routing (the domain is stored; point a CNAME at the host and set `APP_URL`), open tracking for email.

## Compliance note

The review page shows the public review links to every customer regardless of rating. Hiding them from unhappy customers is review gating, which Google's policy prohibits. SMS needs recorded consent and, in the US, 10DLC sender registration before production use.
