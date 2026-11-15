-- =============================================================================
-- Pasteleria Manager - 0001: extensions and enums
-- =============================================================================
-- Extensions first: gen_random_uuid() needs pgcrypto (built-in in PG13+ but
-- declared explicitly so the intent is visible), citext for case-insensitive
-- emails/SKUs, and pg_trgm for the fuzzy search used by the catalog screens.
-- =============================================================================

create extension if not exists pgcrypto;
create extension if not exists citext;
create extension if not exists pg_trgm;

-- -----------------------------------------------------------------------------
-- Enums. Declared once, used everywhere. Adding a value later is a trivial
-- ALTER TYPE ... ADD VALUE; renaming or removing one is not, which is exactly
-- the trade-off we want: statuses are a closed vocabulary.
-- -----------------------------------------------------------------------------

create type staff_role as enum (
  'admin',
  'manager',
  'pastry_chef',
  'baker',
  'sales',
  'accountant'
);

create type product_kind as enum (
  'cake',
  'tart',
  'pastry',
  'semi_elaborated',
  'beverage',
  'other'
);

create type unit_of_measure as enum ('g', 'kg', 'ml', 'l', 'unit', 'dozen');

create type stock_movement_type as enum (
  'purchase',
  'adjustment',
  'consumption',
  'waste',
  'transfer_in',
  'transfer_out',
  'return',
  'count'
);

create type order_status as enum (
  'draft',
  'confirmed',
  'in_production',
  'ready',
  'delivered',
  'cancelled'
);

create type order_channel as enum ('phone', 'whatsapp', 'web', 'walk_in', 'other');

create type payment_method as enum ('cash', 'card', 'transfer', 'credit');

create type production_status as enum ('planned', 'in_progress', 'completed', 'cancelled');

create type production_step_status as enum ('pending', 'in_progress', 'done', 'blocked');

create type staff_role_key as enum ('admin', 'manager', 'pastry_chef', 'baker', 'sales', 'accountant');

create type contract_type as enum ('permanent', 'temporary', 'part_time', 'apprentice');

create type work_log_status as enum ('draft', 'approved', 'rejected');

create type absence_type as enum ('sick', 'vacation', 'unpaid', 'training', 'other');

create type purchase_order_status as enum (
  'draft',
  'ordered',
  'partially_received',
  'received',
  'cancelled'
);

-- -----------------------------------------------------------------------------
-- updated_at: the sync engine relies on it for last-write-wins, so it is set
-- by a trigger and never trusted from the client.
-- -----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Monetary values are stored as bigint in MINOR UNITS (cents). Floating point
-- arithmetic on currency is banned by construction; see src/lib/core/money.ts.
-- Quantities are numeric(14,3) so recipes can ask for 0.125 kg.
-- -----------------------------------------------------------------------------
comment on schema public is 'Pasteleria Manager domain schema (single tenant)';
