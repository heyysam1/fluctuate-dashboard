# Fluctuate Dashboard — Backend

Supabase (Postgres + Auth) for data, Cloudflare Pages Functions for the
WooCommerce webhook and Telegram alerts. The schema and functions are
written and reviewed but **not wired to the frontend yet** (the app
still runs demo auth + localStorage; wiring needs the real Supabase
project). No secret values exist in this folder — only env var **names**.

```
backend/
  schema.sql              Supabase schema: tables, enums, RLS, plan seed
  functions/api/
    _lib.js               shared helpers (Supabase REST, Telegram, HMAC)
    woo-webhook.js        POST /api/woo-webhook
    telegram-test.js      POST /api/telegram-test
  gitignore.txt           proposed .gitignore (rename when repo is created)
```

## 1. Create the Supabase project

1. supabase.com → New project.
2. **Region: Southeast Asia (Singapore)** — closest to Bangladesh, lowest latency.
3. Set a strong database password and store it in a password manager (never in code/chat).
4. Wait for provisioning, then open **SQL Editor**, paste all of `schema.sql`, Run.
   It is safe to re-run; it does not drop data.
5. Sign up once through the app (or Authentication → Add user), then make
   yourself admin with the one-liner at the bottom of `schema.sql`
   (replace the placeholder email).

## 2. Auth settings (Authentication → Providers / Settings)

- **Email provider: ON.** Clients sign in with email + password.
- **Confirm email: ON, mandatory — never turn it off, not even for pilot
  testing.** Unconfirmed accounts must not be able to sign in or claim a
  staff invite; fake-signup abuse is exactly what this stops.
- **Allow new signups: ON** (owners self-register; a profile row is created
  automatically by trigger with role `owner` — nobody can self-claim admin).
- Site URL / Redirect URLs: set to the deployed app URL once hosting exists
  (needed for password-reset emails to land back in the app).
- Staff do **not** get a separate signup flow, and linking is by
  **single-use invite token only — never by phone-number matching** (a
  phone number is not proof of identity; numbers get recycled and shared).
  Flow: owner generates a long random token and calls the
  `create_staff_invite(...)` RPC with only `sha256(token)` hex (plus an
  expiry within 30 days, e.g. 7 days) — direct INSERT on `staff` is
  revoked, and managers have no staff insert/update/delete at all
  (owner/admin only). The raw token goes to the staff member in an
  email link. The staff member signs up (email confirmed), then calls
  the `claim_staff_invite(token)` RPC, which links `staff.profile_id`
  and clears the token. Until claimed, staff sees nothing; a
  leaked/expired token is revoked by clearing the hash.

## 3. Env vars (names only — values live in the dashboards)

Cloudflare Pages project → Settings → Environment variables (Production):

| Name | What it is | Where to get it |
|---|---|---|
| `SUPABASE_URL` | Project URL | Supabase → Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Service-role key (bypasses RLS) | Supabase → Settings → API. **Server only, never in frontend/PWA** |
| `WOO_WEBHOOK_SECRET` | Pilot shop's webhook secret only (see §4) | Generate a long random string yourself |
| `DEFAULT_SHOP_ID` | `shops.id` UUID of the single-shop pilot | Supabase table editor after creating the shop |
| `TELEGRAM_BOT_TOKEN` | Bot token | Telegram @BotFather |
| `TELEGRAM_CHAT_ID` | Admin test chat for `/api/telegram-test` only — never a shop-alert fallback | Message the bot, read chat id via getUpdates |
| `ADMIN_TEST_SECRET` | Guards `/api/telegram-test` | Generate a long random string yourself |

Frontend/PWA (later, when wired): only `SUPABASE_URL` + the **anon/publishable**
key. The anon key is safe to ship because RLS decides row access; the
service-role key must never leave the server.

Deploy note: copy `backend/functions/` to the **root** of the Pages project
(so it becomes `functions/api/...`) — Pages file-routing turns
`functions/api/woo-webhook.js` into `POST /api/woo-webhook`.

## 4. WooCommerce webhook design

Per client shop, in their WordPress: WooCommerce → Settings → Advanced →
Webhooks → Add webhook:

- **Topic:** `Order created` (add a second webhook `Order updated` later if
  status sync back into the dashboard is wanted).
- **Delivery URL:** `https://<app-domain>/api/woo-webhook?shop=<shops.id>`
  (the `?shop=` value only identifies the shop; the secret authenticates).
  For the single-shop pilot the query can be omitted and `DEFAULT_SHOP_ID` used.
- **Secret (per shop):** each shop has its own secret in
  `shops.webhook_secret`, **minimum 32 characters** (DB check constraint
  + function-side refusal of shorter secrets; generate 32+ random chars). The function resolves the shop first, reads that
  shop's secret server-side with the service-role key, and verifies the
  delivery (`x-wc-webhook-signature` HMAC-SHA256, or the plain
  `x-fluctuate-webhook-secret` header for manual tests) against that shop
  only. The global env `WOO_WEBHOOK_SECRET` is accepted **only** when the
  resolved shop is the `DEFAULT_SHOP_ID` pilot shop — it is not a master
  key, so one shop's leaked secret cannot write into another shop.
- **Setting / rotating a shop secret (owner):** generate a long random
  string, set it in Woo, and store it with an UPDATE of
  `shops.webhook_secret` (owner account via REST/SQL, or admin). Column
  privileges make the secret **write-only** for authenticated users: the
  owner can rotate it but can never read it back through the API; only
  the service role reads it. Rotate both sides together; old deliveries
  signed with the previous secret will be rejected.
- **API Version:** WP REST API Integration v3 (default).

Flow: cap body at 256KB → resolve shop → verify that shop's secret →
reject if the shop is not `active` → validate types/field caps/dates →
**upsert** on `(shop_id, woo_order_id)` (retries and `order.updated`
never duplicate) → replace line items. `date_modified_gmt` is
**required** (missing = 400, never treated as fresh) and a date more
than 1 day in the future is rejected; a delivery older than the stored
order's is acked and ignored (replay guard). Notification + `automation_log` + Telegram fire
**only on a new order or a status change**, not on plain retries.
Telegram goes to `shops.telegram_chat_id` only — there is no global
fallback chat, so alerts can never land in the wrong client's chat.
Error responses are generic; details go to server logs only. DB failures
return 500 so Woo retries.

Status mapping: `pending→pending`, `on-hold→on_hold`, `processing→processing`,
`completed→completed`, `cancelled→cancelled`, `refunded→refunded`,
`failed→failed`. The full original payload is kept in `orders.raw_payload`.

## 5. Telegram design

- One Fluctuate bot (created via @BotFather); token only in env.
- Each shop owner starts the bot (or adds it to a group) and their chat id is
  saved in `shops.telegram_chat_id`. Alerts go per-shop, never cross-client.
- Message: new/updated order with name, phone, address, total, payment method.
- Verify setup any time (request body capped at 8KB): `POST /api/telegram-test` with header
  `x-fluctuate-admin-secret: <ADMIN_TEST_SECRET>`. It always sends to env
  `TELEGRAM_CHAT_ID`; a body `chat_id` naming any other chat is rejected,
  so the endpoint cannot message arbitrary chats.
- WhatsApp/Messenger alerts are a later channel; `notifications.channel`
  already has room for them.

## 6. Manual bKash activation flow (no payment gateway yet)

1. Owner picks a plan in the app → app shows the Fluctuate bKash/Nagad
   recipient number and amount (299 / 699 / 1499 per month; 6-month and
   yearly prices in `plans`). The number in the app is currently a
   marked placeholder (`01XXX-XXXXXX`) and must be set to the real
   number before launch.
2. Owner sends money (Send Money / Payment) and submits in the app:
   method (bKash/Nagad), sender number, **TrxID**, plan, and **period**
   (`monthly` / `six_months` / `yearly`) → row in `payments_manual`
   with `status='submitted'`. RLS + trigger: only the shop owner can
   insert, only as themselves, only with status `submitted`, and an
   insert can never set `verified_by` / `verified_at` /
   `subscription_id`. Sender number is shape-checked; TrxID must be
   alphanumeric, 6-20 chars; the amount must exactly match the plan
   price for the period (DB trigger); a normalized-TrxID unique index
   **across all methods** rejects claiming the same TrxID twice (bKash
   or Nagad), so one payment cannot activate two shops. The app never collects a
   bKash/Nagad PIN or card details, and submitting a TrxID never upgrades
   the plan by itself.
3. Admin checks the bKash statement, matches TrxID + amount + sender.
4. Admin verifies: set `payments_manual.status='verified'`,
   `verified_by`, `verified_at` (admin-only by RLS), then create/extend the
   shop's `subscriptions` row (`plan_id`, `status='active'`,
   `ends_at = now() + paid period`) and link `payments_manual.subscription_id`.
   Steps 4's two writes should become one admin RPC/transaction when the
   admin panel is wired to the real backend.
5. Rejected (wrong TrxID/amount): `status='rejected'` + `note`; owner sees it
   in the app and resubmits. Expired subscription: a daily check flips
   `active → expired` past `ends_at` and the shop falls back to Free limits.

## 7. Security summary

- RLS on every table; anon/public: **no access at all**.
- Owner: own shop only. Staff: assigned shop only, by role
  (manager/handler write, viewer read-only). Billing: owner + admin only.
  Staff management is owner/admin only in both UI and DB: managers have
  no staff insert/update/delete, staff rows are created only via
  `create_staff_invite` and linked only via `claim_staff_invite`.
- Viewer PII: customer phone/address/email, order note and
  `raw_payload`, staff phone/email/invite hash, and notification
  body/metadata are withheld from direct table SELECT for all
  authenticated users (column privileges) and read through the masking
  views `orders_safe` / `staff_safe` / `notifications_safe` (viewer
  gets NULL/masked values; `raw_payload` is admin-only;
  `invite_token_hash` is never exposed). `automation_log` is not
  readable by viewers at all. The app must select explicit columns or
  the views — `select *` on `orders`/`staff`/`notifications` fails by
  design, and inserts should use `return=minimal` + a view read.
- Admin: `profiles.role='admin'` or JWT `app_metadata.role='admin'`.
  Shop `status`/`owner_id` and profile `role` are immutable for
  non-admins (triggers), and one owner gets one shop unless admin creates
  more.
- **Plan enforcement is in the DB** (triggers on orders/products/staff
  insert **and** on update paths that could dodge the limits:
  `shop_id` moves are checked as fresh inserts into the destination
  shop, staff re-activation checks the staff limit, and order
  `created_at` cannot be changed by non-admins): an active, unexpired
  subscription is required (suspended / past-due / cancelled blocks
  writes, webhook orders included; admin is exempt, the service role
  is not; expired-by-time falls back to Free limits, and a paid plan
  with no `ends_at` is never a lifetime plan). Free limits: 60
  orders/month, 15 products, 0 staff. Staff caps: Basic 0, Premium 5,
  Business unlimited; paid order/product limits are `NULL` (unlimited).
  Monthly order usage is counted from the append-only `order_usage`
  ledger, so deleting an order does not refund the allowance, and
  limit checks take a per-shop advisory lock against concurrent inserts.
  Every new shop auto-gets an active Free subscription; admin replaces it
  after manual payment verification. Suspended/closed shops: staff lose
  access, the owner keeps read/billing only, writes and webhook orders
  are rejected (admin exempt).
- Cross-shop integrity: composite FKs `(order_id, shop_id)` on
  `order_items` / `notifications` / `automation_log`, `(product_id,
  shop_id)` on `order_items`, and a payment's subscription must belong
  to the payment's shop (trigger). TrxID uniqueness applies while a
  payment is `submitted`/`verified` (rejected rows free it for
  resubmission), and each shop may have only one `submitted` payment.
- Notifications: no direct UPDATE — recipients use the
  `mark_notification_read` RPC (viewer excluded). `automation_log` is
  service-role write-only.
- URLs (`website_url`, `woo_store_url`, `avatar_url`) must be `https://`.
- The only public write path is the per-shop-secret-verified webhook using
  the service-role key server-side.
- Known limits to confirm before launch: Basic/Premium/Business
  order/product limits are `NULL` (= unlimited) in the seed until
  decided. Two identical webhook deliveries racing concurrently can
  still both pass the replay check; closing that needs a transactional
  ingest RPC tested against a live DB.
