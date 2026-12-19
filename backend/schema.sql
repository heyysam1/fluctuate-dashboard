-- ============================================================================
-- Fluctuate Dashboard — Supabase Postgres schema (Chunk 4, staging)
-- ----------------------------------------------------------------------------
-- HOW TO RUN: Supabase dashboard -> SQL Editor -> paste whole file -> Run.
-- Safe to re-run on a fresh project ("idempotent-ish"): enums/tables use
-- IF NOT EXISTS, policies/triggers are dropped and recreated, plan seed is
-- an upsert. It does NOT drop or alter existing data. If you later change a
-- column type, write a separate migration instead of editing history here.
--
-- SECURITY MODEL
--   * RLS is enabled on EVERY table. anon (public, logged-out) gets nothing.
--   * owner   : full access to own shop only (never another client's shop).
--   * staff   : only the shop they are assigned to, by role:
--               manager = read/write shop operations, NO staff mgmt, no billing
--               handler = read/write orders/products, no billing, no staff mgmt
--               viewer  = read-only, and customer phone/address/email,
--                         raw_payload, staff phone/invite hash are masked
--                         or withheld (safe views + column privileges)
--   * Staff rows are created ONLY by the owner/admin via the
--     create_staff_invite RPC and linked ONLY via claim_staff_invite;
--     managers have no staff insert/update/delete at the DB level.
--   * admin   : profiles.role = 'admin' OR JWT app_metadata.role = 'admin'.
--   * service_role (webhook / server functions) bypasses RLS by design in
--     Supabase. The service key must live ONLY in server env vars, never in
--     the PWA/frontend. WooCommerce webhooks write through that path.
--   * Billing (subscriptions, payments_manual) is owner+admin only: staff
--     never see billing, matching the app UI rule.
--   * Webhook auth is per-shop: shops.webhook_secret (write-only for the
--     owner, unreadable via REST column privileges, read server-side by
--     the service role). The global env secret works for the pilot shop only.
--   * Suspended/closed shops: staff lose access, owner keeps read/billing
--     only, writes are blocked (admin exempt).
--   * Plan limits + active-subscription checks are DB triggers on INSERT
--     and on UPDATE paths that could dodge them (shop_id moves, staff
--     re-activation, order created_at changes), so no client path can
--     bypass them.
--   * Staff linking is by single-use invite token only, never phone match.
-- ============================================================================

create extension if not exists pgcrypto;  -- gen_random_uuid()

-- ----------------------------------------------------------------------------
-- Enums (create-if-missing pattern so re-runs do not error)
-- ----------------------------------------------------------------------------
do $$ begin create type public.profile_role as enum ('admin', 'owner', 'staff');
exception when duplicate_object then null; end $$;

do $$ begin create type public.staff_role as enum ('manager', 'handler', 'viewer');
exception when duplicate_object then null; end $$;

do $$ begin create type public.shop_status as enum ('active', 'suspended', 'closed');
exception when duplicate_object then null; end $$;

do $$ begin create type public.order_status as enum (
  'pending', 'confirmed', 'processing', 'on_hold', 'shipped',
  'delivered', 'completed', 'cancelled', 'returned', 'refunded', 'failed');
exception when duplicate_object then null; end $$;

do $$ begin create type public.order_source as enum (
  'woocommerce', 'manual', 'facebook', 'whatsapp', 'phone', 'other');
exception when duplicate_object then null; end $$;

do $$ begin create type public.product_status as enum ('draft', 'active', 'archived');
exception when duplicate_object then null; end $$;

do $$ begin create type public.stock_status as enum ('in_stock', 'out_of_stock', 'on_backorder');
exception when duplicate_object then null; end $$;

do $$ begin create type public.plan_code as enum ('free', 'basic', 'premium', 'business');
exception when duplicate_object then null; end $$;

do $$ begin create type public.subscription_status as enum (
  'trialing', 'active', 'past_due', 'expired', 'cancelled', 'suspended');
exception when duplicate_object then null; end $$;

do $$ begin create type public.payment_method as enum (
  'bkash', 'nagad', 'rocket', 'bank', 'cash', 'other');
exception when duplicate_object then null; end $$;

do $$ begin create type public.payment_status as enum (
  'pending', 'submitted', 'verified', 'rejected', 'refunded');
exception when duplicate_object then null; end $$;

do $$ begin create type public.notification_channel as enum (
  'in_app', 'telegram', 'whatsapp', 'messenger', 'email');
exception when duplicate_object then null; end $$;

do $$ begin create type public.notification_status as enum (
  'queued', 'sent', 'failed', 'read');
exception when duplicate_object then null; end $$;

do $$ begin create type public.payment_period as enum ('monthly', 'six_months', 'yearly');
exception when duplicate_object then null; end $$;

do $$ begin create type public.automation_status as enum (
  'queued', 'success', 'failed', 'skipped');
exception when duplicate_object then null; end $$;

-- ----------------------------------------------------------------------------
-- Tables
-- ----------------------------------------------------------------------------

-- One row per Supabase Auth user. Created by the auth trigger below.
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  role        public.profile_role not null default 'owner',
  full_name   text,
  phone       text,
  avatar_url  text check (avatar_url is null or avatar_url like 'https://%'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- A client business. One owner can own several shops; staff attach per shop.
create table if not exists public.shops (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null references public.profiles (id) on delete restrict,
  name             text not null,
  slug             text unique,
  phone            text,
  email            text,
  website_url      text check (website_url is null or website_url like 'https://%'),
  woo_store_url    text check (woo_store_url is null or woo_store_url like 'https://%'),
  address          text,
  district         text,
  currency         text not null default 'BDT',
  timezone         text not null default 'Asia/Dhaka',
  status           public.shop_status not null default 'active',
  telegram_chat_id text,               -- where order alerts go (not a secret)
  webhook_secret   text check (webhook_secret is null or length(webhook_secret) >= 32),
                                       -- per-shop Woo secret, min 32 chars;
                                       -- owner write-only, service-role read
  settings         jsonb not null default '{}'::jsonb,  -- delivery charges, toggles, etc.
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- Staff assignment. profile_id is null until the invited person signs up
-- and is linked (match by email/phone in app logic or by admin).
create table if not exists public.staff (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid not null references public.shops (id) on delete cascade,
  profile_id  uuid references public.profiles (id) on delete set null,
  full_name   text,
  email       text,
  phone       text,
  role        public.staff_role not null default 'viewer',
  is_active   boolean not null default true,
  invited_by  uuid references public.profiles (id) on delete set null,
  invite_token_hash text,              -- sha256 hex of the single-use invite
                                       -- token; raw token is never stored
  invite_expires_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (shop_id, profile_id)
);
create unique index if not exists staff_shop_email_uniq
  on public.staff (shop_id, lower(email)) where email is not null;

create table if not exists public.products (
  id             uuid primary key default gen_random_uuid(),
  shop_id        uuid not null references public.shops (id) on delete cascade,
  woo_product_id bigint,               -- null for manually added products
  name           text not null,
  sku            text,
  category       text,
  description    text,
  price          numeric(12, 2) not null default 0 check (price >= 0),
  compare_at_price numeric(12, 2) check (compare_at_price is null or compare_at_price >= 0),
  stock_quantity integer check (stock_quantity is null or stock_quantity >= 0),
  stock_status   public.stock_status not null default 'in_stock',
  status         public.product_status not null default 'active',
  image_url      text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  -- Full (not partial) unique so PostgREST upsert on_conflict works;
  -- NULL woo ids never collide in Postgres, so manual products are fine.
  unique (shop_id, woo_product_id),
  unique (id, shop_id)                 -- target for composite FKs
);
create unique index if not exists products_shop_sku_uniq
  on public.products (shop_id, sku) where sku is not null and sku <> '';

create table if not exists public.orders (
  id              uuid primary key default gen_random_uuid(),
  shop_id         uuid not null references public.shops (id) on delete cascade,
  woo_order_id    bigint,              -- null for manual orders
  order_number    text,                -- display number from Woo / app
  source          public.order_source not null default 'manual',
  status          public.order_status not null default 'pending',
  customer_name   text,
  customer_phone  text,
  customer_email  text,
  customer_address text,
  customer_district text,
  subtotal        numeric(12, 2) not null default 0 check (subtotal >= 0),
  delivery_charge numeric(12, 2) not null default 0 check (delivery_charge >= 0),
  discount        numeric(12, 2) not null default 0 check (discount >= 0),
  total           numeric(12, 2) not null default 0 check (total >= 0),
  currency        text not null default 'BDT',
  payment_method  text,                -- free text: cod / bkash / card ... as sent by Woo
  payment_status  text,                -- free text: unpaid / paid / partially_paid
  courier_name    text,
  tracking_id     text,
  note            text,
  raw_payload     jsonb,               -- original webhook body, for debugging/replay
  ordered_at      timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (shop_id, woo_order_id),      -- webhook retries upsert, never duplicate
  unique (id, shop_id)                 -- target for composite FKs (C4)
);

create table if not exists public.order_items (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null,
  shop_id     uuid not null references public.shops (id) on delete cascade,  -- denorm for RLS
  foreign key (order_id, shop_id) references public.orders (id, shop_id)
    on delete cascade,
  product_id  uuid,                    -- composite FK below: product must
                                       -- belong to the same shop as the item
  foreign key (product_id, shop_id) references public.products (id, shop_id)
    on delete set null (product_id),
  name        text not null,           -- snapshot: survives product edits/deletes
  sku         text,
  quantity    integer not null default 1 check (quantity > 0),
  unit_price  numeric(12, 2) not null default 0 check (unit_price >= 0),
  line_total  numeric(12, 2) generated always as (quantity * unit_price) stored,
  created_at  timestamptz not null default now()
);

create table if not exists public.plans (
  id                   uuid primary key default gen_random_uuid(),
  code                 public.plan_code not null unique,
  name                 text not null,
  price_monthly        numeric(12, 2) not null check (price_monthly >= 0),
  price_6_months       numeric(12, 2) check (price_6_months is null or price_6_months >= 0),
  price_yearly         numeric(12, 2) check (price_yearly is null or price_yearly >= 0),
  max_orders_per_month integer check (max_orders_per_month is null or max_orders_per_month >= 0),
  max_products         integer check (max_products is null or max_products >= 0),
  max_staff            integer check (max_staff is null or max_staff >= 0),
  -- NULL limit = unlimited. Free: 60 orders/mo, 15 products, 0 staff.
  -- Basic: 0 staff, Premium: 5 staff, Business: unlimited staff.
  -- Enforced by enforce_plan_limits trigger.
  features             jsonb not null default '{}'::jsonb,
  is_active            boolean not null default true,
  sort_order           integer not null default 0,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create table if not exists public.subscriptions (
  id            uuid primary key default gen_random_uuid(),
  shop_id       uuid not null references public.shops (id) on delete cascade,
  plan_id       uuid not null references public.plans (id) on delete restrict,
  status        public.subscription_status not null default 'active',
  starts_at     timestamptz not null default now(),
  ends_at       timestamptz,            -- null = no expiry (Free)
  trial_ends_at timestamptz,
  cancelled_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
-- At most one live subscription per shop.
create unique index if not exists subscriptions_one_live_per_shop
  on public.subscriptions (shop_id)
  where status in ('trialing', 'active', 'past_due');

-- Manual mobile-banking payments (bKash/Nagad/...): owner submits the
-- transaction id, admin verifies it, then the subscription is activated.
create table if not exists public.payments_manual (
  id             uuid primary key default gen_random_uuid(),
  shop_id        uuid not null references public.shops (id) on delete cascade,
  plan_id        uuid references public.plans (id) on delete set null,
  subscription_id uuid references public.subscriptions (id) on delete set null,
  amount         numeric(12, 2) not null check (amount > 0),
  period         public.payment_period not null default 'monthly',
  method         public.payment_method not null default 'bkash',
  sender_number  text not null
    check (length(regexp_replace(sender_number, '\D', '', 'g')) between 11 and 13),
  transaction_id text not null check (transaction_id ~ '^[A-Za-z0-9]{6,20}$'),
  -- Normalized TrxID: case/punctuation variants of one TrxID collide (M2).
  transaction_id_normalized text generated always as
    (upper(regexp_replace(coalesce(transaction_id, ''), '[^A-Za-z0-9]', '', 'g'))) stored,
  status         public.payment_status not null default 'submitted',
  submitted_by   uuid references public.profiles (id) on delete set null,
  verified_by    uuid references public.profiles (id) on delete set null,
  verified_at    timestamptz,
  note           text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
-- Same TrxID cannot be claimed twice across ANY method (bKash/Nagad/...),
-- in any casing variant, while submitted/verified: one payment activates
-- at most one shop. Rejected/refunded rows free the TrxID for resubmission.
create unique index if not exists payments_manual_txn_norm_uniq
  on public.payments_manual (transaction_id_normalized)
  where transaction_id_normalized <> ''
    and status in ('submitted', 'verified');

create table if not exists public.notifications (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid not null references public.shops (id) on delete cascade,
  profile_id  uuid references public.profiles (id) on delete cascade,  -- null = whole shop
  order_id    uuid,
  foreign key (order_id, shop_id) references public.orders (id, shop_id)
    on delete set null (order_id),
  channel     public.notification_channel not null default 'in_app',
  title       text not null,
  body        text,
  status      public.notification_status not null default 'queued',
  metadata    jsonb not null default '{}'::jsonb,
  sent_at     timestamptz,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);

create table if not exists public.automation_log (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid references public.shops (id) on delete cascade,  -- null = system event
  order_id    uuid,
  foreign key (order_id, shop_id) references public.orders (id, shop_id)
    on delete set null (order_id),
  check (order_id is null or shop_id is not null),
  event_type  text not null,           -- e.g. woo_webhook_received, telegram_sent
  status      public.automation_status not null default 'success',
  message     text,
  payload     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Indexes (FK + common filter paths)
-- ----------------------------------------------------------------------------
create index if not exists shops_owner_idx            on public.shops (owner_id);
create index if not exists staff_profile_idx          on public.staff (profile_id);
create index if not exists staff_shop_idx             on public.staff (shop_id);
create index if not exists products_shop_status_idx   on public.products (shop_id, status);
create index if not exists orders_shop_status_idx     on public.orders (shop_id, status);
create index if not exists orders_shop_ordered_idx    on public.orders (shop_id, ordered_at desc);
create index if not exists orders_customer_phone_idx  on public.orders (shop_id, customer_phone);
create index if not exists order_items_order_idx      on public.order_items (order_id);
create index if not exists order_items_shop_idx       on public.order_items (shop_id);
create index if not exists subscriptions_shop_idx     on public.subscriptions (shop_id, status);
create index if not exists payments_shop_status_idx   on public.payments_manual (shop_id, status);
create index if not exists notifications_shop_idx     on public.notifications (shop_id, created_at desc);
create index if not exists notifications_profile_idx  on public.notifications (profile_id, status);
create index if not exists automation_log_shop_idx    on public.automation_log (shop_id, created_at desc);

-- ----------------------------------------------------------------------------
-- updated_at trigger
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['profiles','shops','staff','products','orders',
                           'plans','subscriptions','payments_manual']
  loop
    execute format('drop trigger if exists %I on public.%I', t || '_set_updated_at', t);
    execute format(
      'create trigger %I before update on public.%I
         for each row execute function public.set_updated_at()',
      t || '_set_updated_at', t);
  end loop;
end $$;

-- ----------------------------------------------------------------------------
-- Auth: auto-create a profile when a user signs up.
-- Role is NEVER taken from signup metadata (that would let anyone self-claim
-- admin); new users are 'owner', admin promotes staff/admin manually.
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, role, full_name, phone)
  values (
    new.id,
    'owner',
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'phone'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- RLS helper functions (SECURITY DEFINER so policy checks do not recurse
-- into the same tables' policies; search_path pinned).
-- ----------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin'
      or exists (
           select 1 from public.profiles p
           where p.id = auth.uid() and p.role = 'admin'
         );
$$;

-- Caller's relationship to a shop: 'owner' | 'manager' | 'handler' | 'viewer' | null
create or replace function public.shop_role(p_shop_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when exists (
      select 1 from public.shops s
      where s.id = p_shop_id and s.owner_id = auth.uid()
    ) then 'owner'
    else (
      -- Staff lose all access while the shop is suspended/closed.
      -- The owner keeps read + billing access (to pay/reactivate);
      -- can_write_shop/can_manage_shop block owner writes when inactive.
      select st.role::text
      from public.staff st
      join public.shops s on s.id = st.shop_id and s.status = 'active'
      where st.shop_id = p_shop_id
        and st.profile_id = auth.uid()
        and st.is_active
      limit 1
    )
  end;
$$;

create or replace function public.shop_is_active(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.shops s
    where s.id = p_shop_id and s.status = 'active'
  );
$$;

create or replace function public.can_read_shop(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() or public.shop_role(p_shop_id) is not null;
$$;

-- Write = owner/manager/handler. Viewer is read-only.
create or replace function public.can_write_shop(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin()
      or (public.shop_is_active(p_shop_id)
          and public.shop_role(p_shop_id) in ('owner', 'manager', 'handler'));
$$;

-- Manage = owner/manager (staff management, deletes). Billing stays owner-only.
create or replace function public.can_manage_shop(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin()
      or (public.shop_is_active(p_shop_id)
          and public.shop_role(p_shop_id) in ('owner', 'manager'));
$$;

create or replace function public.is_shop_owner(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() or public.shop_role(p_shop_id) = 'owner';
$$;

-- Current stored role of a profile (used to stop self-promotion via UPDATE).
create or replace function public.profile_role_of(p_id uuid)
returns public.profile_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = p_id;
$$;

-- ----------------------------------------------------------------------------
-- Row Level Security: enable everywhere, then policies.
-- ----------------------------------------------------------------------------
alter table public.profiles        enable row level security;
alter table public.shops           enable row level security;
alter table public.staff           enable row level security;
alter table public.products        enable row level security;
alter table public.orders          enable row level security;
alter table public.order_items     enable row level security;
alter table public.plans           enable row level security;
alter table public.subscriptions   enable row level security;
alter table public.payments_manual enable row level security;
alter table public.notifications   enable row level security;
alter table public.automation_log  enable row level security;

-- Grants: RLS still decides row access. anon gets nothing at all.
-- Explicit base-table list ONLY: "all tables" would, on re-run, also grant
-- insert/update/delete on the orders_safe/staff_safe/notifications_safe
-- views (simple views are auto-updatable and run with owner rights, so
-- view DML would bypass RLS and viewer masking).
revoke all on public.profiles, public.shops, public.staff, public.products,
  public.orders, public.order_items, public.plans, public.subscriptions,
  public.payments_manual, public.notifications, public.automation_log
  from anon;
grant select, insert, update, delete on public.profiles, public.shops,
  public.staff, public.products, public.orders, public.order_items,
  public.plans, public.subscriptions, public.payments_manual,
  public.notifications, public.automation_log to authenticated;
grant all on public.profiles, public.shops, public.staff, public.products,
  public.orders, public.order_items, public.plans, public.subscriptions,
  public.payments_manual, public.notifications, public.automation_log
  to service_role;
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.shop_role(uuid) from public, anon;
revoke execute on function public.shop_is_active(uuid) from public, anon;
revoke execute on function public.can_read_shop(uuid) from public, anon;
revoke execute on function public.can_write_shop(uuid) from public, anon;
revoke execute on function public.can_manage_shop(uuid) from public, anon;
revoke execute on function public.is_shop_owner(uuid) from public, anon;
revoke execute on function public.profile_role_of(uuid) from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.shop_role(uuid) to authenticated, service_role;
grant execute on function public.shop_is_active(uuid) to authenticated, service_role;
grant execute on function public.can_read_shop(uuid) to authenticated, service_role;
grant execute on function public.can_write_shop(uuid) to authenticated, service_role;
grant execute on function public.can_manage_shop(uuid) to authenticated, service_role;
grant execute on function public.is_shop_owner(uuid) to authenticated, service_role;
-- profile_role_of is internal/service only (L4): the profiles policy no
-- longer calls it; a trigger guards role changes instead.
revoke execute on function public.profile_role_of(uuid) from authenticated;
grant execute on function public.profile_role_of(uuid) to service_role;
-- Trigger-only functions: nobody calls these directly (L4).
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
-- shops.webhook_secret is write-only for authenticated users (C1): column
-- privileges replace the table grant. Owner may UPDATE (rotate) the secret
-- but can never SELECT it back; only the service role reads it.
revoke select, insert, update, delete on public.shops from authenticated;
grant select (id, owner_id, name, slug, phone, email, website_url,
  woo_store_url, address, district, currency, timezone, status,
  settings, created_at, updated_at)
  on public.shops to authenticated;  -- telegram_chat_id + webhook_secret
                                      -- are write-only for authenticated
grant insert (id, owner_id, name, slug, phone, email, website_url,
  woo_store_url, address, district, currency, timezone, status,
  telegram_chat_id, settings, created_at, updated_at)
  on public.shops to authenticated;
grant update (id, owner_id, name, slug, phone, email, website_url,
  woo_store_url, address, district, currency, timezone, status,
  telegram_chat_id, webhook_secret, settings, created_at, updated_at)
  on public.shops to authenticated;
grant delete on public.shops to authenticated;
-- M3: notifications are marked read via RPC only; automation_log is
-- written by the service role only.
revoke update on public.notifications from authenticated;
revoke insert, update, delete on public.automation_log from authenticated;
-- Viewer PII (round-2): column privileges are per DB role, and viewer /
-- owner / manager all share the `authenticated` role, so sensitive
-- columns are withheld from direct table access for EVERYONE and reads
-- go through the masking safe views below (orders_safe / staff_safe /
-- notifications_safe). The app must select explicit columns or the
-- views; `select *` on these tables will fail by design.
-- orders: customer phone/email/address, note and raw_payload are never
-- directly readable; raw_payload is service-role/admin-view only.
revoke select, insert, update, delete on public.orders from authenticated;
grant select (id, shop_id, woo_order_id, order_number, source, status,
  customer_name, customer_district, subtotal, delivery_charge, discount,
  total, currency, payment_method, payment_status, courier_name,
  tracking_id, ordered_at, created_at, updated_at)
  on public.orders to authenticated;
grant insert (id, shop_id, woo_order_id, order_number, source, status,
  customer_name, customer_phone, customer_email, customer_address,
  customer_district, subtotal, delivery_charge, discount, total, currency,
  payment_method, payment_status, courier_name, tracking_id, note,
  ordered_at)
  on public.orders to authenticated;
grant update (status, customer_name, customer_phone, customer_email,
  customer_address, customer_district, subtotal, delivery_charge, discount,
  total, currency, payment_method, payment_status, courier_name,
  tracking_id, note)
  on public.orders to authenticated;
grant delete on public.orders to authenticated;
-- staff: phone/email/invite hash never directly readable; NO direct
-- insert at all (create_staff_invite RPC only); update cannot move a
-- row to another shop or link a profile (claim RPC only).
revoke select, insert, update, delete on public.staff from authenticated;
grant select (id, shop_id, profile_id, full_name, role, is_active,
  invited_by, created_at, updated_at)
  on public.staff to authenticated;
-- Invite hash/expiry are NOT updatable directly: only create_staff_invite
-- sets them and claim_staff_invite clears them.
grant update (full_name, email, phone, role, is_active)
  on public.staff to authenticated;
grant delete on public.staff to authenticated;
-- notifications: body/metadata can embed customer phone, so reads go
-- through notifications_safe (masked for viewer).
revoke select, insert, delete on public.notifications from authenticated;
grant select (id, shop_id, profile_id, order_id, channel, title, status,
  sent_at, read_at, created_at)
  on public.notifications to authenticated;
grant insert (shop_id, profile_id, order_id, channel, title, body, metadata)
  on public.notifications to authenticated;
grant delete on public.notifications to authenticated;
-- automation_log: payload withheld; message readable by non-viewer
-- shop members only (policy below).
revoke select on public.automation_log from authenticated;
grant select (id, shop_id, order_id, event_type, status, message, created_at)
  on public.automation_log to authenticated;

-- ---- profiles ---------------------------------------------------------------
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles
  for insert to authenticated
  with check (id = auth.uid() and role in ('owner', 'staff') or public.is_admin());

-- Users may edit their own profile but cannot change their own role.
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (public.is_admin() or id = auth.uid());
-- Role immutability for non-admins is enforced by trigger below (L4).

drop policy if exists profiles_delete on public.profiles;
create policy profiles_delete on public.profiles
  for delete to authenticated
  using (public.is_admin());

-- ---- shops ------------------------------------------------------------------
drop policy if exists shops_select on public.shops;
create policy shops_select on public.shops
  for select to authenticated
  using (public.can_read_shop(id));

drop policy if exists shops_insert on public.shops;
create policy shops_insert on public.shops
  for insert to authenticated
  with check (owner_id = auth.uid() or public.is_admin());

-- Only the owner (or admin) edits shop settings; staff cannot. A
-- suspended/closed shop's owner is read+billing only (shop_role keeps
-- 'owner' for that), so writes additionally require an active shop;
-- admin is exempt (e.g. reactivating the shop).
drop policy if exists shops_update on public.shops;
create policy shops_update on public.shops
  for update to authenticated
  using (public.is_shop_owner(id)
         and (public.is_admin() or public.shop_is_active(id)))
  with check (public.is_shop_owner(id)
              and (public.is_admin() or public.shop_is_active(id)));

-- Deleting a shop is admin-only (prevents accidental data loss by owners).
drop policy if exists shops_delete on public.shops;
create policy shops_delete on public.shops
  for delete to authenticated
  using (public.is_admin());

-- ---- staff ------------------------------------------------------------------
-- Staff list: owner/admin and manager may read (safe columns only);
-- handler/viewer see only their own row. Phone/email/invite hash are
-- withheld by column privileges and exposed, masked by role, through
-- staff_safe below.
drop policy if exists staff_select on public.staff;
create policy staff_select on public.staff
  for select to authenticated
  using (
    public.is_shop_owner(shop_id)
    or public.shop_role(shop_id) = 'manager'
    or profile_id = auth.uid()
  );

-- No direct staff INSERT (round-2): rows are created only by the
-- owner/admin through create_staff_invite, and profile linking happens
-- only through claim_staff_invite. Managers have no staff write access.
drop policy if exists staff_insert on public.staff;

-- Staff writes follow the same suspension rule as shops_update: the
-- owner of a suspended/closed shop cannot update/delete staff rows;
-- only an active shop's owner, or admin, can.
drop policy if exists staff_update on public.staff;
create policy staff_update on public.staff
  for update to authenticated
  using (public.is_shop_owner(shop_id)
         and (public.is_admin() or public.shop_is_active(shop_id)))
  with check (public.is_shop_owner(shop_id)
              and (public.is_admin() or public.shop_is_active(shop_id)));

drop policy if exists staff_delete on public.staff;
create policy staff_delete on public.staff
  for delete to authenticated
  using (public.is_shop_owner(shop_id)
         and (public.is_admin() or public.shop_is_active(shop_id)));

-- ---- products ---------------------------------------------------------------
drop policy if exists products_select on public.products;
create policy products_select on public.products
  for select to authenticated
  using (public.can_read_shop(shop_id));

drop policy if exists products_insert on public.products;
create policy products_insert on public.products
  for insert to authenticated
  with check (public.can_write_shop(shop_id));

drop policy if exists products_update on public.products;
create policy products_update on public.products
  for update to authenticated
  using (public.can_write_shop(shop_id))
  with check (public.can_write_shop(shop_id));

drop policy if exists products_delete on public.products;
create policy products_delete on public.products
  for delete to authenticated
  using (public.can_manage_shop(shop_id));

-- ---- orders -----------------------------------------------------------------
drop policy if exists orders_select on public.orders;
create policy orders_select on public.orders
  for select to authenticated
  using (public.can_read_shop(shop_id));

drop policy if exists orders_insert on public.orders;
create policy orders_insert on public.orders
  for insert to authenticated
  with check (public.can_write_shop(shop_id));

drop policy if exists orders_update on public.orders;
create policy orders_update on public.orders
  for update to authenticated
  using (public.can_write_shop(shop_id))
  with check (public.can_write_shop(shop_id));

drop policy if exists orders_delete on public.orders;
create policy orders_delete on public.orders
  for delete to authenticated
  using (public.can_manage_shop(shop_id));

-- ---- order_items ------------------------------------------------------------
drop policy if exists order_items_select on public.order_items;
create policy order_items_select on public.order_items
  for select to authenticated
  using (public.can_read_shop(shop_id));

drop policy if exists order_items_insert on public.order_items;
create policy order_items_insert on public.order_items
  for insert to authenticated
  with check (public.can_write_shop(shop_id));

drop policy if exists order_items_update on public.order_items;
create policy order_items_update on public.order_items
  for update to authenticated
  using (public.can_write_shop(shop_id))
  with check (public.can_write_shop(shop_id));

drop policy if exists order_items_delete on public.order_items;
create policy order_items_delete on public.order_items
  for delete to authenticated
  using (public.can_write_shop(shop_id));

-- ---- plans (price list: any signed-in user may read, only admin writes) -----
drop policy if exists plans_select on public.plans;
create policy plans_select on public.plans
  for select to authenticated
  using (true);

drop policy if exists plans_write on public.plans;
create policy plans_write on public.plans
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---- subscriptions (billing: owner + admin only, staff never) ---------------
drop policy if exists subscriptions_select on public.subscriptions;
create policy subscriptions_select on public.subscriptions
  for select to authenticated
  using (public.is_shop_owner(shop_id));

drop policy if exists subscriptions_write on public.subscriptions;
create policy subscriptions_write on public.subscriptions
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---- payments_manual (owner submits, admin verifies) ------------------------
drop policy if exists payments_select on public.payments_manual;
create policy payments_select on public.payments_manual
  for select to authenticated
  using (public.is_shop_owner(shop_id));

drop policy if exists payments_insert on public.payments_manual;
create policy payments_insert on public.payments_manual
  for insert to authenticated
  with check (
    public.is_admin()
    or (public.shop_role(shop_id) = 'owner'
        and submitted_by = auth.uid()
        and status = 'submitted'
        and verified_by is null
        and verified_at is null
        and subscription_id is null)
  );

-- Only admin can verify/reject (status change), never the payer.
drop policy if exists payments_update on public.payments_manual;
create policy payments_update on public.payments_manual
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists payments_delete on public.payments_manual;
create policy payments_delete on public.payments_manual
  for delete to authenticated
  using (public.is_admin());

-- ---- notifications ----------------------------------------------------------
drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications
  for select to authenticated
  using (
    public.is_admin()
    or (public.can_read_shop(shop_id)
        and (profile_id is null or profile_id = auth.uid()))
  );

drop policy if exists notifications_insert on public.notifications;
create policy notifications_insert on public.notifications
  for insert to authenticated
  with check (public.can_manage_shop(shop_id));

drop policy if exists notifications_update on public.notifications;
-- No direct UPDATE policy (M3): recipients mark read via the
-- mark_notification_read RPC, which can only flip status/read_at.

drop policy if exists notifications_delete on public.notifications;
create policy notifications_delete on public.notifications
  for delete to authenticated
  using (public.can_manage_shop(shop_id));

-- ---- automation_log (read by shop members, written by system/service) -------
drop policy if exists automation_log_select on public.automation_log;
create policy automation_log_select on public.automation_log
  for select to authenticated
  using (
    public.is_admin()
    or (shop_id is not null
        and public.shop_role(shop_id) in ('owner', 'manager', 'handler'))
  );

-- No authenticated INSERT policy (M3): service role writes the log.
drop policy if exists automation_log_insert on public.automation_log;

drop policy if exists automation_log_update on public.automation_log;
create policy automation_log_update on public.automation_log
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists automation_log_delete on public.automation_log;
create policy automation_log_delete on public.automation_log
  for delete to authenticated
  using (public.is_admin());

-- ----------------------------------------------------------------------------
-- Plan seed (prices in BDT/month; 6-month and yearly from the app price list)
-- ----------------------------------------------------------------------------
insert into public.plans
  (code, name, price_monthly, price_6_months, price_yearly,
   max_orders_per_month, max_products, max_staff, features, sort_order)
values
  ('free',     'Free',        0,    null, null,  60,   15,   0,
   '{"manual_orders": true, "automation": false}'::jsonb, 1),
  ('basic',    'Basic',       299,  1499, 2499,  null, null, 0,
   '{"automation": true}'::jsonb, 2),
  ('premium',  'Premium',     699,  3499, 5999,  null, null, 5,
   '{"automation": true, "ai": true}'::jsonb, 3),
  ('business', 'Business',    1499, 7499, 12999, null, null, null,
   '{"automation": true, "ai": true, "everything": true}'::jsonb, 4)
on conflict (code) do update set
  name                 = excluded.name,
  price_monthly        = excluded.price_monthly,
  price_6_months       = excluded.price_6_months,
  price_yearly         = excluded.price_yearly,
  max_orders_per_month = excluded.max_orders_per_month,
  max_products         = excluded.max_products,
  max_staff            = excluded.max_staff,
  features             = excluded.features,
  sort_order           = excluded.sort_order,
  is_active            = true;


-- ============================================================================
-- Security-audit hardening (C1-C4, M2, M3, L4, L6): columns/constraints for
-- existing databases, enforcement triggers, and RPCs. Idempotent.
-- ============================================================================

alter table public.shops  add column if not exists webhook_secret text;
alter table public.staff  add column if not exists invite_token_hash text;
alter table public.staff  add column if not exists invite_expires_at timestamptz;
alter table public.payments_manual
  add column if not exists period public.payment_period not null default 'monthly';
alter table public.payments_manual
  add column if not exists transaction_id_normalized text generated always as
    (upper(regexp_replace(coalesce(transaction_id, ''), '[^A-Za-z0-9]', '', 'g'))) stored;
-- Loud failure if legacy rows lack TrxID/sender: fix the data, re-run (M2).
alter table public.payments_manual alter column sender_number set not null;
alter table public.payments_manual alter column transaction_id set not null;
-- TrxID uniqueness index, re-run safe with NO unprotected window:
-- never drop-then-recreate (a duplicate TrxID could slip in between,
-- and every re-run would churn the index). If the correctly-defined
-- index already exists this is a no-op. Only a legacy index of this
-- name with a wrong definition (e.g. the older (method, normalized)
-- shape) is swapped, and the replacement is built FIRST, then the old
-- one dropped and the replacement renamed, all inside this one DO
-- block (a single transaction, so no write can interleave). The older
-- payments_manual_txn_uniq name is dropped only after the correct
-- index is in place. If cross-method duplicates already exist, the
-- CREATE fails loudly and the legacy index stays.
do $$
declare
  v_def text;
begin
  select pg_get_indexdef(i.indexrelid) into v_def
  from pg_index i
  join pg_class c on c.oid = i.indexrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname = 'payments_manual_txn_norm_uniq';
  if v_def is null then
    create unique index payments_manual_txn_norm_uniq
      on public.payments_manual (transaction_id_normalized)
      where transaction_id_normalized <> ''
        and status in ('submitted', 'verified');
  elsif v_def not like 'CREATE UNIQUE INDEX%'
     or v_def not like '%(transaction_id_normalized)%'
     or v_def like '%method%'
     or v_def not like '%<>%'
     or v_def not like '%submitted%'
     or v_def not like '%verified%' then
    create unique index if not exists payments_manual_txn_norm_uniq_v2
      on public.payments_manual (transaction_id_normalized)
      where transaction_id_normalized <> ''
        and status in ('submitted', 'verified');
    drop index public.payments_manual_txn_norm_uniq;
    alter index public.payments_manual_txn_norm_uniq_v2
      rename to payments_manual_txn_norm_uniq;
  end if;
  drop index if exists public.payments_manual_txn_uniq;
end $$;
-- At most one pending (submitted) payment per shop: no queue flooding and
-- no parallel TrxID guessing against one shop. Fails loudly if legacy
-- duplicate submitted rows exist; reject the extras, then re-run.
create unique index if not exists payments_one_submitted_per_shop
  on public.payments_manual (shop_id)
  where status = 'submitted';
create unique index if not exists products_id_shop_uniq
  on public.products (id, shop_id);
create unique index if not exists orders_id_shop_uniq
  on public.orders (id, shop_id);
create unique index if not exists staff_invite_token_uniq
  on public.staff (invite_token_hash) where invite_token_hash is not null;

do $$
begin
  -- L6: https-only URLs.
  if not exists (select 1 from pg_constraint where conname = 'shops_website_https') then
    alter table public.shops add constraint shops_website_https
      check (website_url is null or website_url like 'https://%');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'shops_woo_https') then
    alter table public.shops add constraint shops_woo_https
      check (woo_store_url is null or woo_store_url like 'https://%');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_avatar_https') then
    alter table public.profiles add constraint profiles_avatar_https
      check (avatar_url is null or avatar_url like 'https://%');
  end if;
  -- M2: TrxID/sender shape. TrxID is alphanumeric only, 6-20 chars
  -- (round-2: punctuation variants are rejected, not normalized away).
  if not exists (select 1 from pg_constraint where conname = 'payments_sender_shape') then
    alter table public.payments_manual add constraint payments_sender_shape
      check (length(regexp_replace(sender_number, '\D', '', 'g')) between 11 and 13);
  end if;
  if exists (select 1 from pg_constraint where conname = 'payments_trxid_shape') then
    alter table public.payments_manual drop constraint payments_trxid_shape;
  end if;
  alter table public.payments_manual add constraint payments_trxid_shape
    check (transaction_id ~ '^[A-Za-z0-9]{6,20}$');
  -- Round-2: per-shop webhook secret minimum length. Existing shorter
  -- secrets fail loudly here; rotate them to 32+ chars and re-run.
  if not exists (select 1 from pg_constraint where conname = 'shops_webhook_secret_min32') then
    alter table public.shops add constraint shops_webhook_secret_min32
      check (webhook_secret is null or length(webhook_secret) >= 32);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'automation_log_order_needs_shop') then
    alter table public.automation_log add constraint automation_log_order_needs_shop
      check (order_id is null or shop_id is not null);
  end if;
  -- C4: composite FKs so (order_id, shop_id) can never point across shops.
  if exists (select 1 from pg_constraint where conname = 'order_items_order_id_fkey') then
    alter table public.order_items drop constraint order_items_order_id_fkey;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'order_items_order_shop_fk') then
    alter table public.order_items add constraint order_items_order_shop_fk
      foreign key (order_id, shop_id) references public.orders (id, shop_id)
      on delete cascade;
  end if;
  if exists (select 1 from pg_constraint where conname = 'order_items_product_id_fkey') then
    alter table public.order_items drop constraint order_items_product_id_fkey;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'order_items_product_shop_fk') then
    alter table public.order_items add constraint order_items_product_shop_fk
      foreign key (product_id, shop_id) references public.products (id, shop_id)
      on delete set null (product_id);
  end if;
  if exists (select 1 from pg_constraint where conname = 'notifications_order_id_fkey') then
    alter table public.notifications drop constraint notifications_order_id_fkey;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'notifications_order_shop_fk') then
    alter table public.notifications add constraint notifications_order_shop_fk
      foreign key (order_id, shop_id) references public.orders (id, shop_id)
      on delete set null (order_id);
  end if;
  if exists (select 1 from pg_constraint where conname = 'automation_log_order_id_fkey') then
    alter table public.automation_log drop constraint automation_log_order_id_fkey;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'automation_log_order_shop_fk') then
    alter table public.automation_log add constraint automation_log_order_shop_fk
      foreign key (order_id, shop_id) references public.orders (id, shop_id)
      on delete set null (order_id);
  end if;
end $$;

-- ---- C2: subscription + plan-limit enforcement ------------------------------
-- The shop's currently active plan, or null. Trialing/active and unexpired
-- only: expired, suspended, past_due and cancelled all block writes.
-- Append-only order-usage ledger: deleting an order must NOT refund the
-- monthly plan allowance (Free 60/mo), so usage is counted from here, not
-- from live orders. Rows survive order deletion (order_id has no FK);
-- only deleting the whole shop cascades them away. Authenticated users
-- get no access at all; the trigger (security definer) writes, the
-- service role may read for support.
-- Each row is one usage EVENT (its own id is the event id): there is
-- deliberately NO unique (order_id, shop_id) key. Keying the ledger by
-- order id let delete+reinsert of the same order UUID churn forever
-- against one ledger row; now every insert (including a same-UUID
-- reinsert) and every shop move into a shop appends a new event, and
-- the limit check counts events.
create table if not exists public.order_usage (
  id         uuid primary key default gen_random_uuid(),
  shop_id    uuid not null references public.shops (id) on delete cascade,
  order_id   uuid not null,
  created_at timestamptz not null default now()
);
-- Existing databases: drop the old order-keyed unique constraint/index
-- (default Postgres name) so same-UUID reinserts can append new events.
alter table public.order_usage
  drop constraint if exists order_usage_order_id_shop_id_key;
drop index if exists public.order_usage_order_id_shop_id_key;
create index if not exists order_usage_shop_month_idx
  on public.order_usage (shop_id, created_at desc);
alter table public.order_usage enable row level security;
revoke all on public.order_usage from public, anon, authenticated;
grant all on public.order_usage to service_role;
-- Backfill from orders that still exist (orders deleted before this
-- migration cannot be recovered; they simply never counted). Guarded
-- by NOT EXISTS instead of ON CONFLICT, so re-running this schema
-- never duplicates an order that already has a usage event.
insert into public.order_usage (shop_id, order_id, created_at)
select o.shop_id, o.id, o.created_at from public.orders o
where not exists (
  select 1 from public.order_usage u
  where u.order_id = o.id and u.shop_id = o.shop_id
);

create or replace function public.record_order_usage()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- An UPDATE that merely sets shop_id to its current value (webhook
  -- upserts rewrite every column) is not a move and consumes nothing;
  -- only a real shop change counts in the destination shop. Every
  -- INSERT counts, including reinserting a previously deleted order
  -- UUID: that is a new usage event, not the old one.
  if tg_op = 'UPDATE' and new.shop_id is not distinct from old.shop_id then
    return new;
  end if;
  insert into public.order_usage (shop_id, order_id)
  values (new.shop_id, new.id);
  return new;
end;
$$;
drop trigger if exists orders_record_usage on public.orders;
create trigger orders_record_usage
  after insert or update of shop_id on public.orders
  for each row execute function public.record_order_usage();
revoke execute on function public.record_order_usage()
  from public, anon, authenticated;

-- The shop's currently effective plan, or null.
--   * trialing: only while trial_ends_at is in the future (a trial with
--     no end date is not a lifetime trial).
--   * active paid plan: ends_at is required and must be in the future
--     (no lifetime paid plan from a null ends_at); Free may have null.
--   * expired-by-time (ends_at/trial_ends_at passed, or status='expired')
--     falls back to Free limits. Suspended/cancelled/past_due do NOT
--     fall back: they block writes until admin resolves them.
create or replace function public.active_plan_of(p_shop_id uuid)
returns public.plans
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_plan public.plans;
begin
  select p.* into v_plan
  from public.subscriptions s
  join public.plans p on p.id = s.plan_id
  where s.shop_id = p_shop_id
    and s.starts_at <= now()
    and (
      (s.status = 'trialing'
        and s.trial_ends_at is not null and s.trial_ends_at > now()
        and (s.ends_at is null or s.ends_at > now()))
      or
      (s.status = 'active'
        and (s.ends_at > now()
             or (s.ends_at is null and p.code = 'free')))
    )
  order by s.created_at desc
  limit 1;
  if v_plan.id is not null then
    return v_plan;
  end if;
  -- Expired fallback to Free (no Free subscription row is created here;
  -- the backfill below only seeds shops that never had a subscription).
  if exists (
       select 1 from public.subscriptions s
       where s.shop_id = p_shop_id
         and (s.status = 'expired'
              or (s.status = 'trialing'
                  and (s.trial_ends_at is null or s.trial_ends_at <= now()
                       or (s.ends_at is not null and s.ends_at <= now())))
              or (s.status = 'active'
                  and s.ends_at is not null and s.ends_at <= now()))
     )
     and not exists (
       select 1 from public.subscriptions s
       where s.shop_id = p_shop_id
         and s.status in ('past_due', 'suspended', 'cancelled')
         and s.starts_at <= now()
         and (s.ends_at is null or s.ends_at > now())
     ) then
    select p.* into v_plan from public.plans p where p.code = 'free';
    return v_plan;
  end if;
  return null;
end;
$$;

create or replace function public.enforce_plan_limits()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan public.plans;
  v_count bigint;
  v_check boolean := false;
begin
  if public.is_admin() then
    return new;  -- admin support actions are exempt; service role is NOT
                 -- (webhook orders must respect the shop's plan too)
  end if;
  if tg_op = 'INSERT' then
    v_check := true;
  elsif tg_table_name = 'orders' then
    -- created_at is the plan-counting clock: only admin may move it.
    -- ordered_at may be corrected by the service role (Woo) but not by
    -- authenticated users. A shop_id move is checked as a fresh insert
    -- into the destination shop.
    if new.created_at is distinct from old.created_at then
      raise exception 'order created_at cannot be changed'
        using errcode = 'check_violation';
    end if;
    if new.ordered_at is distinct from old.ordered_at
       and current_user not in ('service_role', 'postgres') then
      raise exception 'order ordered_at cannot be changed'
        using errcode = 'check_violation';
    end if;
    v_check := new.shop_id is distinct from old.shop_id;
  elsif tg_table_name = 'products' then
    v_check := new.shop_id is distinct from old.shop_id;
  elsif tg_table_name = 'staff' then
    -- Re-activating an inactive staff row, or moving an active row to
    -- another shop, must respect the destination shop's staff limit.
    v_check := (new.is_active and not old.is_active)
               or (new.is_active and new.shop_id is distinct from old.shop_id);
  end if;
  if not v_check then
    return new;
  end if;
  -- Serialize limit checks per shop+table so concurrent inserts cannot
  -- both pass a count check (released at transaction end).
  perform pg_advisory_xact_lock(
    hashtextextended(new.shop_id::text || ':' || tg_table_name, 0));
  if not public.shop_is_active(new.shop_id) then
    raise exception 'shop is not active' using errcode = 'check_violation';
  end if;
  v_plan := public.active_plan_of(new.shop_id);
  if v_plan.id is null then
    raise exception 'no active subscription for shop' using errcode = 'check_violation';
  end if;
  if tg_table_name = 'orders' and v_plan.max_orders_per_month is not null then
    -- Count usage EVENTS from the append-only ledger, not live orders:
    -- deleting an order does not refund this month's allowance, and a
    -- same-UUID reinsert (or a move back into this shop) is a new
    -- event, so prior events for this order id are NOT excluded. The
    -- current insert/move has no ledger row yet (record_order_usage
    -- runs AFTER), so counting all prior events is exact.
    select count(*) into v_count from public.order_usage
    where shop_id = new.shop_id
      and created_at >= date_trunc('month', now());
    if v_count >= v_plan.max_orders_per_month then
      raise exception 'plan order limit reached' using errcode = 'check_violation';
    end if;
  elsif tg_table_name = 'products' and v_plan.max_products is not null then
    select count(*) into v_count from public.products
    where shop_id = new.shop_id and id is distinct from new.id;
    if v_count >= v_plan.max_products then
      raise exception 'plan product limit reached' using errcode = 'check_violation';
    end if;
  elsif tg_table_name = 'staff' and v_plan.max_staff is not null then
    select count(*) into v_count from public.staff
    where shop_id = new.shop_id and is_active
      and id is distinct from new.id;
    if v_count >= v_plan.max_staff then
      raise exception 'plan staff limit reached' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists orders_plan_limits on public.orders;
create trigger orders_plan_limits
  before insert or update of shop_id, created_at, ordered_at on public.orders
  for each row execute function public.enforce_plan_limits();
drop trigger if exists products_plan_limits on public.products;
create trigger products_plan_limits
  before insert or update of shop_id on public.products
  for each row execute function public.enforce_plan_limits();
drop trigger if exists staff_plan_limits on public.staff;
create trigger staff_plan_limits
  before insert or update of shop_id, is_active on public.staff
  for each row execute function public.enforce_plan_limits();

-- One shop per owner unless admin creates it (C2).
create or replace function public.enforce_shop_insert_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(
    hashtextextended('shop-owner:' || new.owner_id::text, 0));
  if not public.is_admin()
     and exists (select 1 from public.shops where owner_id = new.owner_id) then
    raise exception 'one shop per owner' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists shops_insert_limit on public.shops;
create trigger shops_insert_limit before insert on public.shops
  for each row execute function public.enforce_shop_insert_limit();

-- Every new shop starts on an active Free subscription so plan enforcement
-- has something to check; admin upgrades it after manual payment.
create or replace function public.create_free_subscription()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.subscriptions (shop_id, plan_id, status, ends_at)
  select new.id, p.id, 'active', null
  from public.plans p
  where p.code = 'free'
    and not exists (
      select 1 from public.subscriptions s
      where s.shop_id = new.id);  -- only if no subscription ever
  return new;
end;
$$;
drop trigger if exists shops_free_subscription on public.shops;
create trigger shops_free_subscription after insert on public.shops
  for each row execute function public.create_free_subscription();

-- Backfill: existing shops that never had any subscription get Free.
-- Shops whose subscription expired/cancelled are NOT resurrected here;
-- active_plan_of falls back to Free limits for expired-by-time only.
insert into public.subscriptions (shop_id, plan_id, status, ends_at)
select sh.id, p.id, 'active', null
from public.shops sh
cross join public.plans p
where p.code = 'free'
  and not exists (
    select 1 from public.subscriptions s
    where s.shop_id = sh.id);

-- ---- C3: shop status/owner immutable unless admin ---------------------------
create or replace function public.enforce_shop_immutable()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin()
     and (new.status is distinct from old.status
          or new.owner_id is distinct from old.owner_id) then
    raise exception 'shop status/owner can only be changed by admin'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists shops_immutable on public.shops;
create trigger shops_immutable before update on public.shops
  for each row execute function public.enforce_shop_immutable();

-- Profile role immutable unless admin (replaces policy-side role check, L4).
create or replace function public.enforce_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() and new.role is distinct from old.role then
    raise exception 'profile role can only be changed by admin'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_role_immutable on public.profiles;
create trigger profiles_role_immutable before update on public.profiles
  for each row execute function public.enforce_profile_role();

-- ---- M2/C4: payment amount vs plan price/period; subscription ownership ----
create or replace function public.enforce_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_expected numeric(12, 2);
begin
  -- Round-2: a non-admin insert is a submission only. It can never
  -- arrive pre-verified, linked to a subscription, or submitted in
  -- someone else's name (policy says the same; trigger is the backstop
  -- for any future policy change). Service role / admin verify later.
  if tg_op = 'INSERT'
     and not public.is_admin()
     and current_user not in ('service_role', 'postgres') then
    if new.status is distinct from 'submitted'
       or new.verified_by is not null
       or new.verified_at is not null
       or new.subscription_id is not null
       or new.submitted_by is distinct from auth.uid() then
      raise exception 'payment submission cannot set verification fields'
        using errcode = 'check_violation';
    end if;
  end if;
  if new.plan_id is null then
    raise exception 'payment must name a plan' using errcode = 'check_violation';
  end if;
  select case new.period
           when 'monthly' then price_monthly
           when 'six_months' then price_6_months
           when 'yearly' then price_yearly
         end
    into v_expected
  from public.plans where id = new.plan_id;
  if v_expected is null or new.amount is distinct from v_expected then
    raise exception 'payment amount does not match plan price for period'
      using errcode = 'check_violation';
  end if;
  if new.subscription_id is not null and not exists (
       select 1 from public.subscriptions s
       where s.id = new.subscription_id and s.shop_id = new.shop_id) then
    raise exception 'subscription does not belong to shop'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists payments_enforce on public.payments_manual;
create trigger payments_enforce
  before insert or update of amount, plan_id, period, subscription_id, shop_id,
    status, verified_by, verified_at, submitted_by
  on public.payments_manual
  for each row execute function public.enforce_payment();

-- ---- M3: mark-notification-read RPC (the only update path) ------------------
create or replace function public.mark_notification_read(p_notification_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated integer;
begin
  update public.notifications n
  set status = 'read', read_at = coalesce(n.read_at, now())
  where n.id = p_notification_id
    and (public.is_admin()
         or (public.can_read_shop(n.shop_id)
             and public.shop_role(n.shop_id) is distinct from 'viewer'
             and (n.profile_id is null or n.profile_id = auth.uid())));
  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$$;
revoke execute on function public.mark_notification_read(uuid) from public, anon;
grant execute on function public.mark_notification_read(uuid)
  to authenticated, service_role;

-- ---- M5: staff invite-token claim (never phone matching) --------------------
-- Owner creates the staff row, stores sha256(token) in invite_token_hash,
-- and sends the raw token to the staff member (email link). After signup
-- the staff member claims it once; the token is cleared on use.
create or replace function public.claim_staff_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions  -- pgcrypto digest() lives there on Supabase
as $$
declare
  v_shop_id uuid;
begin
  if auth.uid() is null or p_token is null or length(p_token) < 16 then
    raise exception 'invalid invite' using errcode = 'check_violation';
  end if;
  update public.staff st
  set profile_id = auth.uid(),
      invite_token_hash = null,
      invite_expires_at = null
  where st.invite_token_hash = encode(digest(p_token, 'sha256'), 'hex')
    and st.profile_id is null
    and st.is_active
    and st.invite_expires_at is not null
    and st.invite_expires_at > now()
    and public.shop_is_active(st.shop_id)
  returning st.shop_id into v_shop_id;
  if v_shop_id is null then
    raise exception 'invalid or expired invite' using errcode = 'check_violation';
  end if;
  return v_shop_id;
end;
$$;
revoke execute on function public.claim_staff_invite(text) from public, anon;
grant execute on function public.claim_staff_invite(text)
  to authenticated, service_role;

-- ---- Round-2: masking safe views (viewer PII) -------------------------------
-- Views run with the view owner's rights (RLS on the base table does not
-- apply), so each view carries its own shop/role filter using auth.uid()
-- via the helper functions. security_barrier stops user-supplied WHERE
-- functions from seeing unmasked values. Direct table SELECT of the
-- sensitive columns is revoked above; these views are the read path.
create or replace view public.orders_safe
with (security_barrier = true) as
select
  o.id, o.shop_id, o.woo_order_id, o.order_number, o.source, o.status,
  o.customer_name,
  case when public.shop_role(o.shop_id) = 'viewer' then null
       else o.customer_phone end as customer_phone,
  case when public.shop_role(o.shop_id) = 'viewer' then null
       else o.customer_email end as customer_email,
  case when public.shop_role(o.shop_id) = 'viewer' then null
       else o.customer_address end as customer_address,
  o.customer_district,
  o.subtotal, o.delivery_charge, o.discount, o.total, o.currency,
  o.payment_method, o.payment_status, o.courier_name, o.tracking_id,
  case when public.shop_role(o.shop_id) = 'viewer' then null
       else o.note end as note,
  case when public.is_admin() then o.raw_payload else null end as raw_payload,
  o.ordered_at, o.created_at, o.updated_at
from public.orders o
where public.can_read_shop(o.shop_id);
revoke all on public.orders_safe from public, anon;
grant select on public.orders_safe to authenticated, service_role;
revoke insert, update, delete on public.orders_safe from authenticated;

create or replace view public.staff_safe
with (security_barrier = true) as
select
  st.id, st.shop_id, st.profile_id, st.full_name,
  case when public.is_shop_owner(st.shop_id)
         or public.shop_role(st.shop_id) = 'manager'
         or st.profile_id = auth.uid()
       then st.email else null end as email,
  case when public.is_shop_owner(st.shop_id)
         or public.shop_role(st.shop_id) = 'manager'
         or st.profile_id = auth.uid()
       then st.phone else null end as phone,
  st.role, st.is_active, st.invited_by,
  case when public.is_shop_owner(st.shop_id) then st.invite_expires_at
       else null end as invite_expires_at,
  st.created_at, st.updated_at
  -- invite_token_hash is never exposed by any view or grant.
from public.staff st
where public.is_shop_owner(st.shop_id)
   or public.shop_role(st.shop_id) = 'manager'
   or st.profile_id = auth.uid();
revoke all on public.staff_safe from public, anon;
grant select on public.staff_safe to authenticated, service_role;
revoke insert, update, delete on public.staff_safe from authenticated;

create or replace view public.notifications_safe
with (security_barrier = true) as
select
  n.id, n.shop_id, n.profile_id, n.order_id, n.channel, n.title,
  case when public.shop_role(n.shop_id) = 'viewer' then null
       else n.body end as body,
  n.status,
  case when public.shop_role(n.shop_id) = 'viewer' then null
       else n.metadata end as metadata,
  n.sent_at, n.read_at, n.created_at
from public.notifications n
where public.is_admin()
   or (public.can_read_shop(n.shop_id)
       and (n.profile_id is null or n.profile_id = auth.uid()));
revoke all on public.notifications_safe from public, anon;
grant select on public.notifications_safe to authenticated, service_role;
revoke insert, update, delete on public.notifications_safe from authenticated;

-- ---- Round-2: staff creation only via invite RPC (owner/admin) -------------
-- The owner generates a long random token, sends the raw token to the
-- staff member, and passes only sha256(token) hex here. Direct INSERT
-- on public.staff is revoked for authenticated users; claim_staff_invite
-- (above) is the only way profile_id gets linked.
create or replace function public.create_staff_invite(
  p_shop_id uuid,
  p_full_name text,
  p_email text,
  p_phone text,
  p_role public.staff_role,
  p_invite_token_hash text,
  p_invite_expires_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.is_shop_owner(p_shop_id) then
    raise exception 'only the shop owner can invite staff'
      using errcode = 'check_violation';
  end if;
  if not public.is_admin() and not public.shop_is_active(p_shop_id) then
    raise exception 'shop is not active' using errcode = 'check_violation';
  end if;
  if p_invite_token_hash is null
     or p_invite_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invite token hash must be sha256 hex'
      using errcode = 'check_violation';
  end if;
  if p_invite_expires_at is null
     or p_invite_expires_at <= now()
     or p_invite_expires_at > now() + interval '30 days' then
    raise exception 'invite expiry must be within 30 days'
      using errcode = 'check_violation';
  end if;
  insert into public.staff
    (shop_id, profile_id, full_name, email, phone, role, is_active,
     invited_by, invite_token_hash, invite_expires_at)
  values
    (p_shop_id, null, p_full_name, p_email, p_phone,
     coalesce(p_role, 'viewer'), true,
     auth.uid(), p_invite_token_hash, p_invite_expires_at)
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.create_staff_invite(
  uuid, text, text, text, public.staff_role, text, timestamptz)
  from public, anon;
grant execute on function public.create_staff_invite(
  uuid, text, text, text, public.staff_role, text, timestamptz)
  to authenticated, service_role;

-- Trigger/helper functions are not callable APIs (L4).
revoke execute on function public.active_plan_of(uuid) from public, anon, authenticated;
revoke execute on function public.enforce_plan_limits() from public, anon, authenticated;
revoke execute on function public.enforce_shop_insert_limit() from public, anon, authenticated;
revoke execute on function public.create_free_subscription() from public, anon, authenticated;
revoke execute on function public.enforce_shop_immutable() from public, anon, authenticated;
revoke execute on function public.enforce_profile_role() from public, anon, authenticated;
revoke execute on function public.enforce_payment() from public, anon, authenticated;
grant execute on function public.active_plan_of(uuid) to service_role;

-- ============================================================================
-- MANUAL STEP AFTER FIRST ADMIN SIGNUP (run once, replace the email):
--   update public.profiles set role = 'admin'
--   where id = (select id from auth.users where email = 'ADMIN_EMAIL_HERE');
-- ============================================================================
