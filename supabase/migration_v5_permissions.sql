-- Migration v5: Fix Supabase Table Permissions (Error 42501: permission denied for table)
-- & Ensure All Columns Exist on public.admin_settings, public.land_allocations, and public.transaction_logs.
-- Run this script in your Supabase Dashboard -> SQL Editor -> New Query -> Run.

-- 1. Ensure all v2, v3, v4 columns exist on admin_settings and land_allocations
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

alter table public.land_allocations add column if not exists template_type text not null default 'land_allocation';
alter table public.land_allocations add column if not exists grant_category text;
alter table public.land_allocations add column if not exists bn_name text;
alter table public.land_allocations add column if not exists bn_number text;
alter table public.land_allocations add column if not exists allocation_number text;
alter table public.land_allocations add column if not exists potential_grant_amount numeric(14, 2);
alter table public.land_allocations add column if not exists state_of_residence text;
alter table public.land_allocations add column if not exists monthly_income numeric(14, 2);
alter table public.land_allocations add column if not exists grant_selected boolean not null default false;
alter table public.land_allocations add column if not exists currency text not null default 'NGN';

-- 2. Grant schema and table privileges to Supabase API roles (anon, authenticated, service_role)
-- This fixes PostgreSQL error 42501 ("permission denied for table admin_settings / land_allocations")
grant usage on schema public to postgres, anon, authenticated, service_role;

grant all privileges on table public.admin_settings to postgres, anon, authenticated, service_role;
grant all privileges on table public.land_allocations to postgres, anon, authenticated, service_role;
grant all privileges on table public.transaction_logs to postgres, anon, authenticated, service_role;

grant all privileges on all sequences in schema public to postgres, anon, authenticated, service_role;

alter default privileges in schema public
  grant all on tables to postgres, anon, authenticated, service_role;

alter default privileges in schema public
  grant all on sequences to postgres, anon, authenticated, service_role;

-- 3. Ensure Row Level Security policies permit API operations
alter table public.admin_settings enable row level security;
alter table public.land_allocations enable row level security;
alter table public.transaction_logs enable row level security;

drop policy if exists "Allow all for service role or anon demo" on public.admin_settings;
create policy "Allow all for service role or anon demo" on public.admin_settings
  for all to anon, authenticated, service_role
  using (true) with check (true);

drop policy if exists "Allow all for service role or anon demo" on public.land_allocations;
create policy "Allow all for service role or anon demo" on public.land_allocations
  for all to anon, authenticated, service_role
  using (true) with check (true);

drop policy if exists "Allow all for service role or anon demo" on public.transaction_logs;
create policy "Allow all for service role or anon demo" on public.transaction_logs
  for all to anon, authenticated, service_role
  using (true) with check (true);
