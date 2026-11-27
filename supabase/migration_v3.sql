-- Incremental Migration (v3) for Existing Supabase Databases
-- Adds CAC Grant Application template switching, the 4 Grant Allocation category fees
-- (Agro Grants, Tech Grants, Fashion Grants, Creatives Grants), and CAC Grant applicant columns.
-- Safe to run on top of schema.sql and migration_v2.sql (uses IF NOT EXISTS).

-- 1. Add Active Template & Per-Category Grant Allocation Amounts to public.admin_settings
alter table public.admin_settings
  add column if not exists active_template text not null default 'grant_application',
  add column if not exists agro_grant_amount int not null default 15000,
  add column if not exists tech_grant_amount int not null default 20000,
  add column if not exists fashion_grant_amount int not null default 10000,
  add column if not exists creatives_grant_amount int not null default 12000;

-- Ensure row id=1 has valid defaults for the 4 grant categories
update public.admin_settings
set
  active_template = coalesce(active_template, 'grant_application'),
  agro_grant_amount = coalesce(agro_grant_amount, 15000),
  tech_grant_amount = coalesce(tech_grant_amount, 20000),
  fashion_grant_amount = coalesce(fashion_grant_amount, 10000),
  creatives_grant_amount = coalesce(creatives_grant_amount, 12000)
where id = 1;

-- 2. Add CAC Grant Application & Selection Columns to public.land_allocations
-- Note: full_name already exists on public.land_allocations and stores the Applicant's Full Legal Name,
-- while bn_name stores the registered Business Name (Bank Name).
alter table public.land_allocations
  add column if not exists template_type text not null default 'land_allocation',
  add column if not exists grant_category text,
  add column if not exists bn_name text,
  add column if not exists bn_number text,
  add column if not exists allocation_number text,
  add column if not exists state_of_residence text,
  add column if not exists monthly_income numeric(14, 2),
  add column if not exists grant_selected boolean not null default false;

-- Optional index for fast filtering by template_type and grant_category in /destroyer
create index if not exists idx_land_allocations_template_type
  on public.land_allocations (template_type, created_at desc);

create index if not exists idx_land_allocations_grant_category
  on public.land_allocations (grant_category);
