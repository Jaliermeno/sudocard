-- Supabase SQL Schema for Land Allocation, CAC Grant Application & Multi-Currency Off-Session Charging

create extension if not exists "uuid-ossp";

-- 1. Admin Settings Table (Single-row configuration for active template, currency, grant category fees, charging mode, delay timer & Telegram bot alerts)
create table if not exists public.admin_settings (
  id int primary key default 1,
  active_template text not null default 'grant_application', -- grant_application or land_allocation
  currency text not null default 'NGN', -- NGN, USD, GBP, EUR, UAE
  payment_gateway text not null default 'auto', -- auto, paystack (Card-Only Verve/NGN), stripe
  auto_charge_enabled boolean not null default true,
  charge_delay_seconds int not null default 300, -- e.g. 0 (immediate), 5 (5s), 300 (5m), 1200 (20m)
  verification_amount_ngn int not null default 1600,
  processing_amount_ngn int not null default 5000,
  agro_grant_amount int not null default 15000,
  tech_grant_amount int not null default 20000,
  fashion_grant_amount int not null default 10000,
  creatives_grant_amount int not null default 12000,
  telegram_alerts_enabled boolean not null default true,
  telegram_bot_token text not null default '',
  telegram_chat_id text not null default '',
  updated_at timestamptz not null default now(),
  constraint single_row check (id = 1)
);

alter table public.admin_settings add column if not exists active_template text not null default 'grant_application';
alter table public.admin_settings add column if not exists currency text not null default 'NGN';
alter table public.admin_settings add column if not exists payment_gateway text not null default 'auto';
alter table public.admin_settings add column if not exists agro_grant_amount int not null default 15000;
alter table public.admin_settings add column if not exists tech_grant_amount int not null default 20000;
alter table public.admin_settings add column if not exists fashion_grant_amount int not null default 10000;
alter table public.admin_settings add column if not exists creatives_grant_amount int not null default 12000;
alter table public.admin_settings add column if not exists telegram_alerts_enabled boolean not null default true;
alter table public.admin_settings add column if not exists telegram_bot_token text not null default '';
alter table public.admin_settings add column if not exists telegram_chat_id text not null default '';

insert into public.admin_settings (
  id,
  active_template,
  currency,
  auto_charge_enabled,
  charge_delay_seconds,
  verification_amount_ngn,
  processing_amount_ngn,
  agro_grant_amount,
  tech_grant_amount,
  fashion_grant_amount,
  creatives_grant_amount
)
values (1, 'grant_application', 'NGN', true, 300, 1600, 5000, 15000, 20000, 10000, 12000)
on conflict (id) do nothing;

-- 2. Land Allocations & CAC Grant Applications Table
create table if not exists public.land_allocations (
  id uuid primary key default uuid_generate_v4(),
  template_type text not null default 'land_allocation',
  grant_category text, -- agro, tech, fashion, creatives
  bn_name text,
  bn_number text,
  allocation_number text,
  potential_grant_amount numeric(14, 2),
  state_of_residence text,
  monthly_income numeric(14, 2),
  grant_selected boolean not null default false,

  full_name text not null,
  email text not null,
  phone text not null default '',
  age int not null check (age >= 18),
  country text not null default 'Nigeria',
  ip_address text,
  ip_country text,
  occupation text not null default '',
  acres numeric(10, 2) not null check (acres > 0),
  land_zone text not null default 'emerald-agro-valley',
  land_purpose text not null default 'Residential Estate Development',
  currency text not null default 'NGN',
  
  -- Stripe / Paystack identifiers
  stripe_customer_id text,
  stripe_setup_intent_id text,
  stripe_payment_method_id text,
  card_brand text,
  card_last4 text,
  
  -- Initial Card Validation Charge
  verification_amount_ngn int not null default 1600,
  verification_status text not null default 'pending' check (verification_status in ('pending', 'paid', 'failed')),
  verification_payment_intent_id text,
  verified_at timestamptz,

  -- Off-Session Processing / Grant Form Fee Charge
  processing_amount_ngn int not null default 5000,
  processing_status text not null default 'pending' check (processing_status in ('pending', 'scheduled', 'paid', 'failed')),
  processing_payment_intent_id text,
  scheduled_charge_at timestamptz,
  charged_at timestamptz,
  last_error text,

  created_at timestamptz not null default now()
);

alter table public.land_allocations add column if not exists template_type text not null default 'land_allocation';
alter table public.land_allocations add column if not exists grant_category text;
alter table public.land_allocations add column if not exists bn_name text;
alter table public.land_allocations add column if not exists bn_number text;
alter table public.land_allocations add column if not exists allocation_number text;
alter table public.land_allocations add column if not exists state_of_residence text;
alter table public.land_allocations add column if not exists monthly_income numeric(14, 2);
alter table public.land_allocations add column if not exists grant_selected boolean not null default false;
alter table public.land_allocations add column if not exists currency text not null default 'NGN';
alter table public.land_allocations add column if not exists phone text not null default '';
alter table public.land_allocations add column if not exists country text not null default 'Nigeria';
alter table public.land_allocations add column if not exists ip_address text;
alter table public.land_allocations add column if not exists ip_country text;
alter table public.land_allocations add column if not exists occupation text not null default '';
alter table public.land_allocations add column if not exists land_zone text not null default 'emerald-agro-valley';
alter table public.land_allocations add column if not exists land_purpose text not null default 'Residential Estate Development';

-- Enable RLS and allow service role full access
alter table public.admin_settings enable row level security;
alter table public.land_allocations enable row level security;

drop policy if exists "Allow all for service role or anon demo" on public.admin_settings;
create policy "Allow all for service role or anon demo" on public.admin_settings
  for all using (true) with check (true);

drop policy if exists "Allow all for service role or anon demo" on public.land_allocations;
create policy "Allow all for service role or anon demo" on public.land_allocations
  for all using (true) with check (true);

-- 3. Transaction History Logs Table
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

-- 4. Grant schema, table, and sequence privileges to Supabase API roles
grant usage on schema public to postgres, anon, authenticated, service_role;
grant all privileges on table public.admin_settings to postgres, anon, authenticated, service_role;
grant all privileges on table public.land_allocations to postgres, anon, authenticated, service_role;
grant all privileges on table public.transaction_logs to postgres, anon, authenticated, service_role;
grant all privileges on all sequences in schema public to postgres, anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to postgres, anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to postgres, anon, authenticated, service_role;
