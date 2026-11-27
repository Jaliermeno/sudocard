-- Incremental Migration (v4) for Existing Supabase Databases
-- Adds potential_grant_amount column to public.land_allocations for storing
-- the randomized grant award allocation ([adminAmount * 0.70, adminAmount * 1.20]).
-- Safe to run on top of schema.sql, migration_v2.sql, and migration_v3.sql.

alter table public.land_allocations
  add column if not exists potential_grant_amount numeric(14, 2);

-- Optional index if filtering or sorting by potential grant award
create index if not exists idx_land_allocations_potential_grant
  on public.land_allocations (potential_grant_amount);
