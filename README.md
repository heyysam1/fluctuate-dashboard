# Fluctuate Dashboard

A Bangla-first dashboard for Bangladeshi online shops to manage orders,
products, stock, customers, courier shipments, messages and automation
from one place. Installable as a PWA, with complete Bangla and English
interfaces and light and dark themes.

## Try it

Serve this folder with any static server:

```bash
python3 -m http.server 8932
```

Then open `http://localhost:8932`.

- **Demo mode:** choose **ডেমো মোডে ঢুকুন / Enter Demo Mode** on the
  login page to explore the dashboard with sample shop data.
- **Clean mode:** sign in as an owner to see the empty starting state,
  empty-state screens and plan limits.
- **Staff views:** the staff login demonstrates order-handler, manager
  and read-only viewer roles, including customer-data masking for viewers.

The current frontend is a working product demo. Login and shop data are
stored locally in the browser; they are not real customer accounts or
production data.

## What is included

- Orders, order detail, confirmation flow, manual orders and incomplete orders
- Products, stock, customers, coupons and delivery-charge settings
- Courier settings, shipments and tracking views
- Unified inbox, website messages and notification controls
- Automation settings and activity log
- Reports and sales charts
- Staff accounts, roles and permission controls
- Free, Basic, Premium and Business plan comparison and plan hubs
- Manual subscription payment flow with admin verification
- Privacy Policy, Terms, Refund Policy, FAQ and Help pages
- Admin panel for clients, feature toggles and system settings
- Category-specific home views for different business types

Some connected services are demonstrated in the interface until their
production integrations are enabled. Payment details shown in the demo
are placeholders and must be replaced before accepting real payments.

## Plans

| Plan | Monthly | 6 months | Yearly |
| --- | ---: | ---: | ---: |
| Free | ৳0 | ৳0 | ৳0 |
| Basic | ৳299 | ৳1,499 | ৳2,499 |
| Premium | ৳699 | ৳3,499 | ৳5,999 |
| Business | ৳1,499 | ৳7,499 | ৳12,999 |

Free includes up to 60 orders per month and 15 products. Higher plans
unlock automation, courier tools, reports, staff controls and advanced
integrations as shown in the in-app plan comparison.

## Project structure

- `index.html`, `styles.css` — app shell and design system
- `js/app.js` — router, views, state and interactions
- `js/data.js` — demo and clean data layers
- `js/i18n.js` — Bangla and English interface text
- `js/pwa-register.js`, `sw.js`, `manifest.webmanifest` — PWA support
- `functions/api/` — Cloudflare Pages Functions for webhooks and alerts
- `backend/` — database schema and backend setup notes
- `assets/`, `icons/` — logo, fonts and app icons

## Configuration and security

Copy `.env.example` to `.env` for local configuration and fill in values
only in your deployment environment. Never commit real credentials,
database keys, bot tokens or webhook secrets. Server-side keys must
never be exposed in frontend code.

Backend setup and security notes are in
[`backend/README.md`](backend/README.md).
