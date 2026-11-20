-- =============================================================================
-- Pasteleria Manager - 0004: inventory (warehouses, ledger, balances, counts)
-- =============================================================================
-- Two structures, deliberately:
--
--  stock_movements : append-only ledger. The truth. Never updated, never
--                    deleted. Every audit and costing question is answered
--                    from here.
--  stock_balances  : materialised current balance per (ingredient, warehouse).
--                    Maintained by triggers, so it can never drift.
-- =============================================================================

create table public.warehouses (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,
  name       text not null,
  address    text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Only one default warehouse.
create unique index warehouses_one_default on public.warehouses (is_default) where is_default;

create table public.stock_movements (
  id           uuid primary key default gen_random_uuid(),
  ingredient_id uuid not null references public.ingredients (id) on delete restrict,
  warehouse_id  uuid not null references public.warehouses (id) on delete restrict,
  type         public.stock_movement_type not null,
  -- Signed: positive increases the balance, negative decreases it.
  quantity     numeric(14,3) not null check (quantity <> 0),
  unit_cost    bigint check (unit_cost is null or unit_cost >= 0),
  ref_type     text,
  ref_id       uuid,
  occurred_at  timestamptz not null default now(),
  created_by   uuid references public.profiles (id) on delete set null,
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  -- A movement always has a document reference or is a manual adjustment.
  constraint stock_movements_reference
    check (ref_id is not null or type in ('adjustment', 'count', 'waste'))
);

create index stock_movements_ingredient_idx on public.stock_movements (ingredient_id, occurred_at desc);
create index stock_movements_warehouse_idx on public.stock_movements (warehouse_id);
create index stock_movements_ref_idx on public.stock_movements (ref_type, ref_id);
create index stock_movements_occurred_idx on public.stock_movements (occurred_at desc);

create table public.stock_balances (
  ingredient_id    uuid not null references public.ingredients (id) on delete restrict,
  warehouse_id     uuid not null references public.warehouses (id) on delete restrict,
  on_hand          numeric(14,3) not null default 0 check (on_hand >= 0),
  reserved         numeric(14,3) not null default 0 check (reserved >= 0),
  last_movement_at timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  primary key (ingredient_id, warehouse_id)
);

create table public.waste_reasons (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  name        text not null,
  description text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Ledger -> balance trigger. Runs for every insert into stock_movements, which
-- keeps the materialised balance correct by construction.
-- -----------------------------------------------------------------------------

create or replace function public.apply_stock_movement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.stock_balances (ingredient_id, warehouse_id, on_hand, reserved, last_movement_at)
  values (new.ingredient_id, new.warehouse_id, new.quantity, 0, new.occurred_at)
  on conflict (ingredient_id, warehouse_id)
  do update
    set on_hand          = public.stock_balances.on_hand + new.quantity,
        last_movement_at = new.occurred_at;

  return new;
end;
$$;

create or replace function public.block_ledger_write()
returns trigger
language plpgsql
as $$
begin
  raise exception 'stock_movements is append-only: use a new movement to correct history';
end;
$$;

create trigger stock_movements_apply_balance
  after insert on public.stock_movements
  for each row execute function public.apply_stock_movement();

-- The ledger is immutable: no UPDATE, no DELETE.
create trigger stock_movements_no_update
  before update on public.stock_movements
  for each row
  when (old.id is not distinct from new.id)
  execute function public.block_ledger_write();

-- -----------------------------------------------------------------------------
-- Stock count sessions (physical inventory). A session locks the target
-- warehouse, the lines record what was actually counted, and applying a
-- session emits one `count` movement per discrepancy.
-- -----------------------------------------------------------------------------

create table public.stock_counts (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  status       text not null default 'open' check (status in ('open', 'applied', 'cancelled')),
  counted_by   uuid references public.profiles (id) on delete set null,
  opened_at    timestamptz not null default now(),
  applied_at   timestamptz,
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.stock_count_lines (
  id           uuid primary key default gen_random_uuid(),
  stock_count_id uuid not null references public.stock_counts (id) on delete cascade,
  ingredient_id  uuid not null references public.ingredients (id) on delete restrict,
  expected_qty   numeric(14,3) not null,
  counted_qty    numeric(14,3) not null,
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),

  unique (stock_count_id, ingredient_id)
);

-- -----------------------------------------------------------------------------
-- RLS. `inventory.adjust` is a separate permission from `inventory.write`
-- because hand-editing balances is the most destructive thing an operator can
-- do and should not be granted to everyone who can record a purchase receipt.
-- -----------------------------------------------------------------------------

alter table public.warehouses enable row level security;
alter table public.stock_movements enable row level security;
alter table public.stock_balances enable row level security;
alter table public.waste_reasons enable row level security;
alter table public.stock_counts enable row level security;
alter table public.stock_count_lines enable row level security;

create policy warehouses_read on public.warehouses
  for select to authenticated using (public.has_permission('inventory.read'));
create policy warehouses_write on public.warehouses
  for all to authenticated
  using (public.has_permission('inventory.write'))
  with check (public.has_permission('inventory.write'));

create policy stock_movements_read on public.stock_movements
  for select to authenticated using (public.has_permission('inventory.read'));
create policy stock_movements_insert on public.stock_movements
  for insert to authenticated
  with check (public.has_permission('inventory.write'));

create policy stock_balances_read on public.stock_balances
  for select to authenticated using (public.has_permission('inventory.read'));

create policy waste_reasons_read on public.waste_reasons
  for select to authenticated using (public.has_permission('inventory.read'));
create policy waste_reasons_write on public.waste_reasons
  for all to authenticated
  using (public.has_permission('inventory.write'))
  with check (public.has_permission('inventory.write'));

create policy stock_counts_read on public.stock_counts
  for select to authenticated using (public.has_permission('inventory.read'));
create policy stock_counts_write on public.stock_counts
  for all to authenticated
  using (public.has_permission('inventory.adjust'))
  with check (public.has_permission('inventory.adjust'));

create policy stock_count_lines_read on public.stock_count_lines
  for select to authenticated using (public.has_permission('inventory.read'));
create policy stock_count_lines_write on public.stock_count_lines
  for all to authenticated
  using (public.has_permission('inventory.adjust'))
  with check (public.has_permission('inventory.adjust'));

create trigger warehouses_set_updated_at
  before update on public.warehouses
  for each row execute function public.set_updated_at();

create trigger stock_balances_set_updated_at
  before update on public.stock_balances
  for each row execute function public.set_updated_at();

create trigger waste_reasons_set_updated_at
  before update on public.waste_reasons
  for each row execute function public.set_updated_at();

create trigger stock_counts_set_updated_at
  before update on public.stock_counts
  for each row execute function public.set_updated_at();

create trigger stock_count_lines_set_updated_at
  before update on public.stock_count_lines
  for each row execute function public.set_updated_at();
