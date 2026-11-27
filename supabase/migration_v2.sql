-- Incremental Migration (v2) for Existing Supabase Databases
-- Safe to run on top of the initial schema.sql without any policy or table conflicts.

-- 1. Add new columns to public.admin_settings (Active Template, Multi-Currency, Gateway, Grant Category Amounts & Telegram Bot)
alter table public.admin_settings
  add column if not exists active_template text not null default 'grant_application',
  add column if not exists currency text not null default 'NGN',
  add column if not exists payment_gateway text not null default 'auto',
  add column if not exists agro_grant_amount int not null default 15000,
  add column if not exists tech_grant_amount int not null default 20000,
  add column if not exists fashion_grant_amount int not null default 10000,
  add column if not exists creatives_grant_amount int not null default 12000,
  add column if not exists telegram_alerts_enabled boolean not null default true,
  add column if not exists telegram_bot_token text not null default '',
  add column if not exists telegram_chat_id text not null default '';

-- Update default validation charge to 1600 NGN (~$1.00 equivalent, above Stripe's $0.50 minimum)
alter table public.admin_settings
  alter column verification_amount_ngn set default 1600;

update public.admin_settings
set verification_amount_ngn = 1600
where id = 1 and verification_amount_ngn = 100 and currency = 'NGN';

update public.land_allocations
set verification_amount_ngn = 1600
where verification_status = 'pending' and verification_amount_ngn = 100;

-- 2. Add new columns to public.land_allocations (Template Type, CAC Grant Fields, Grant Category, Country, IP Geolocation, Land Zone, Currency)
alter table public.land_allocations
  add column if not exists template_type text not null default 'land_allocation',
  add column if not exists grant_category text,
  add column if not exists bn_name text,
  add column if not exists bn_number text,
  add column if not exists allocation_number text,
  add column if not exists state_of_residence text,
  add column if not exists monthly_income numeric(14, 2),
  add column if not exists grant_selected boolean not null default false,
  add column if not exists currency text not null default 'NGN',
  add column if not exists phone text not null default '',
  add column if not exists country text not null default 'Nigeria',
  add column if not exists ip_address text,
  add column if not exists ip_country text,
  add column if not exists occupation text not null default '',
  add column if not exists land_zone text not null default 'emerald-agro-valley',
  add column if not exists land_purpose text not null default 'Residential Estate Development';

-- 3. Create public.transaction_logs table for Admin Transaction History Ledger
create table if not exists public.transaction_logs (
  id uuid primary key default uuid_generate_v4(),
  allocation_id uuid not null,
  customer_name text not null,
  customer_email text not null,
  ip_country text,
  charge_type text not null check (charge_type in ('validation', 'allocation_fee')),
  trigger_source text not null,
  gateway text not null default 'stripe',
  card_brand text,
  card_last4 text,
  amount numeric(12, 2) not null,
  currency text not null default 'NGN',
  status text not null check (status in ('succeeded', 'failed')),
  reference_id text,
  error_message text,
  created_at timestamptz not null default now()
);

alter table public.transaction_logs enable row level security;

drop policy if exists "Allow all for service role or anon demo" on public.transaction_logs;
create policy "Allow all for service role or anon demo" on public.transaction_logs
  for all using (true) with check (true);
