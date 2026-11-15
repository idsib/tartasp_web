-- =============================================================================
-- Pasteleria Manager - 0007: production orders and steps
-- =============================================================================
-- Consuming stock happens through stock_movements, never by editing balances:
-- completing a production order emits one `consumption` movement per recipe
-- line. The ledger stays the single source of truth.
-- =============================================================================

create table public.production_orders (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique,
  product_id       uuid not null references public.products (id) on delete restrict,
  recipe_id        uuid not null references public.recipes (id) on delete restrict,
  planned_quantity numeric(14,3) not null check (planned_quantity > 0),
  produced_quantity numeric(14,3),
  status           public.production_status not null default 'planned',
  scheduled_for    date not null,
  started_at       timestamptz,
  completed_at     timestamptz,
  order_id         uuid references public.orders (id) on delete set null,
  created_by       uuid references public.profiles (id) on delete set null,
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index production_orders_status_idx on public.production_orders (status);
create index production_orders_scheduled_idx on public.production_orders (scheduled_for);
create index production_orders_product_idx on public.production_orders (product_id);
create index production_orders_order_idx on public.production_orders (order_id);

create table public.production_steps (
  id                  uuid primary key default gen_random_uuid(),
  production_order_id uuid not null references public.production_orders (id) on delete cascade,
  seq                 int not null,
  description         text not null,
  status              public.production_step_status not null default 'pending',
  assigned_to         uuid references public.profiles (id) on delete set null,
  started_at          timestamptz,
  completed_at        timestamptz,
  notes               text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),

  unique (production_order_id, seq)
);

create index production_steps_order_idx on public.production_steps (production_order_id, seq);
create index production_steps_assigned_idx on public.production_steps (assigned_to);

alter table public.production_orders enable row level security;
alter table public.production_steps enable row level security;

create policy production_orders_read on public.production_orders
  for select to authenticated using (public.has_permission('production.read'));
create policy production_orders_write on public.production_orders
  for all to authenticated
  using (public.has_permission('production.write'))
  with check (public.has_permission('production.write'));

create policy production_steps_read on public.production_steps
  for select to authenticated using (public.has_permission('production.read'));
create policy production_steps_write on public.production_steps
  for all to authenticated
  using (public.has_permission('production.write'))
  with check (public.has_permission('production.write'));

create trigger production_orders_set_updated_at
  before update on public.production_orders
  for each row execute function public.set_updated_at();

create trigger production_steps_set_updated_at
  before update on public.production_steps
  for each row execute function public.set_updated_at();
