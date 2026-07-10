-- ============================================================================
-- NifaTech migration 0001 — password auth + in-app orders (replaces WhatsApp)
-- ----------------------------------------------------------------------------
-- Run this ONCE in the Supabase SQL editor (Dashboard → SQL Editor → New query).
-- It is written to be safe to re-run (IF NOT EXISTS / IF NOT EXISTS columns).
--
-- Context: WhatsApp (WAHA) was blocking the business numbers because every login
-- and every order sent messages. This migration adds the tables the new Nitro
-- backend needs so auth + orders no longer depend on WhatsApp. The existing
-- `products` table (written by the n8n CSV import) is only ALTERED, never dropped.
-- ============================================================================

create extension if not exists pgcrypto;  -- gen_random_uuid()

-- ---------------------------------------------------------------------------
-- users — replaces the phone+WhatsApp-code login. Password is bcrypt-hashed by
-- the Nitro server (never stored in plaintext, never hashed in the browser).
-- ---------------------------------------------------------------------------
create table if not exists public.users (
  id                uuid primary key default gen_random_uuid(),
  phone             text not null unique,          -- digits only, e.g. 19912345678
  password_hash     text not null,
  name              text,
  is_admin          boolean not null default false,
  -- Customer chooses their type at registration. A 'reseller' only gets the
  -- immediate-reservation behaviour once an admin approves them; until then they
  -- are treated as a regular customer (deferred/soft reservation).
  account_type      text not null default 'regular'
                      check (account_type in ('regular','reseller')),
  reseller_approved boolean not null default false,
  created_at        timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- orders — one row per checkout. Status drives the admin fulfilment workflow.
-- ---------------------------------------------------------------------------
create table if not exists public.orders (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.users(id) on delete cascade,
  status         text not null default 'pending'
                   check (status in ('pending','confirmed','preparing',
                                     'out_for_delivery','completed','cancelled')),
  -- Snapshot of the buyer's effective type at order time (regular vs reseller),
  -- so inventory behaviour is auditable even if the account changes later.
  customer_type  text not null default 'regular'
                   check (customer_type in ('regular','reseller')),
  total          numeric not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists orders_user_id_idx on public.orders(user_id);
create index if not exists orders_status_idx  on public.orders(status);
create index if not exists orders_created_idx on public.orders(created_at desc);

-- ---------------------------------------------------------------------------
-- order_items — line items. product_name / unit_price are SNAPSHOTTED so a past
-- order stays accurate even after the catalog is re-imported (products.id churns
-- on every CSV upload). product_id is kept only as a soft reference.
-- ---------------------------------------------------------------------------
create table if not exists public.order_items (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders(id) on delete cascade,
  product_id   bigint,
  product_name text not null,
  category     text,
  unit_price   numeric not null default 0,
  quantity     integer not null default 1 check (quantity > 0),
  created_at   timestamptz not null default now()
);

create index if not exists order_items_order_id_idx on public.order_items(order_id);

-- ---------------------------------------------------------------------------
-- products — add an OPTIONAL image. When null the storefront shows a per-category
-- placeholder, so this never blocks the catalog.
-- ---------------------------------------------------------------------------
alter table public.products add column if not exists image_url text;

-- ---------------------------------------------------------------------------
-- keep orders.updated_at fresh on status changes
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Lock the new tables down. The Nitro server uses the Supabase SERVICE ROLE key,
-- which bypasses RLS — so enabling RLS with no public policies means the public
-- anon key cannot read/write these tables directly. All access goes through the
-- server. (products RLS is intentionally left untouched to not disturb n8n.)
-- ---------------------------------------------------------------------------
alter table public.users       enable row level security;
alter table public.orders      enable row level security;
alter table public.order_items enable row level security;

-- ============================================================================
-- AFTER you register the owner account in the app, promote it to admin:
--   update public.users set is_admin = true where phone = '<owner digits>';
-- (Optionally pre-approve known resellers:
--   update public.users set reseller_approved = true where phone = '<digits>';)
-- ============================================================================
