-- =============================================================================
-- Pasteleria Manager - 0005: suppliers and purchasing
-- =============================================================================

create table public.suppliers (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  contact_name  text,
  email         text,
  phone         text,
  address       text,
  tax_id        text,
  lead_time_days int not null default 0 check (lead_time_days >= 0),
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index suppliers_name_trgm_idx on public.suppliers using gin (name gin_trgm_ops);

create table public.purchase_orders (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique,
  supplier_id  uuid not null references public.suppliers (id) on delete restrict,
  status       public.purchase_order_status not null default 'draft',
  ordered_at   timestamptz,
  expected_at  timestamptz,
  received_at  timestamptz,
  total        bigint not null default 0 check (total >= 0),
  created_by   uuid references public.profiles (id) on delete set null,
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index purchase_orders_supplier_idx on public.purchase_orders (supplier_id);
create index purchase_orders_status_idx on public.purchase_orders (status);

create table public.purchase_order_lines (
  id              uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders (id) on delete cascade,
  ingredient_id   uuid not null references public.ingredients (id) on delete restrict,
  quantity_ordered  numeric(14,3) not null check (quantity_ordered > 0),
  quantity_received numeric(14,3) not null default 0 check (quantity_received >= 0),
  unit_cost       bigint not null default 0 check (unit_cost >= 0),
  line_total      bigint not null default 0 check (line_total >= 0),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index purchase_order_lines_po_idx on public.purchase_order_lines (purchase_order_id);

alter table public.suppliers enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_lines enable row level security;

create policy suppliers_read on public.suppliers
  for select to authenticated using (public.has_permission('inventory.read'));
create policy suppliers_write on public.suppliers
  for all to authenticated
  using (public.has_permission('inventory.write'))
  with check (public.has_permission('inventory.write'));

create policy purchase_orders_read on public.purchase_orders
  for select to authenticated using (public.has_permission('inventory.read'));
create policy purchase_orders_write on public.purchase_orders
  for all to authenticated
  using (public.has_permission('inventory.write'))
  with check (public.has_permission('inventory.write'));

create policy purchase_order_lines_read on public.purchase_order_lines
  for select to authenticated using (public.has_permission('inventory.read'));
create policy purchase_order_lines_write on public.purchase_order_lines
  for all to authenticated
  using (public.has_permission('inventory.write'))
  with check (public.has_permission('inventory.write'));

create trigger suppliers_set_updated_at
  before update on public.suppliers
  for each row execute function public.set_updated_at();

create trigger purchase_orders_set_updated_at
  before update on public.purchase_orders
  for each row execute function public.set_updated_at();

create trigger purchase_order_lines_set_updated_at
  before update on public.purchase_order_lines
  for each row execute function public.set_updated_at();
