-- =============================================================================
-- Pasteleria Manager - 0006: customers, orders, payments
-- =============================================================================
-- Order totals are derived from lines by a trigger, never written by the
-- client. `unit_price` is frozen per line so repricing a product later does
-- not rewrite history.
-- =============================================================================

create table public.customers (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  kind       text not null default 'individual' check (kind in ('individual', 'company')),
  email      citext,
  phone      text,
  address    text,
  tax_id     text,
  notes      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index customers_name_trgm_idx on public.customers using gin (name gin_trgm_ops);
create index customers_phone_idx on public.customers (phone);

create table public.orders (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique,
  customer_id     uuid not null references public.customers (id) on delete restrict,
  status          public.order_status not null default 'draft',
  channel         public.order_channel not null default 'phone',
  delivery_date   date not null,
  delivery_slot   text,
  delivery_address text,
  notes           text,
  subtotal        bigint not null default 0 check (subtotal >= 0),
  tax_total       bigint not null default 0 check (tax_total >= 0),
  total           bigint not null default 0 check (total >= 0),
  paid_total      bigint not null default 0 check (paid_total >= 0),
  delivered_at    timestamptz,
  cancelled_at    timestamptz,
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index orders_customer_idx on public.orders (customer_id);
create index orders_status_idx on public.orders (status);
create index orders_delivery_date_idx on public.orders (delivery_date);
create index orders_code_idx on public.orders (code);

create table public.order_lines (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references public.orders (id) on delete cascade,
  product_id      uuid not null references public.products (id) on delete restrict,
  quantity        numeric(14,3) not null check (quantity > 0),
  unit_price      bigint not null check (unit_price >= 0),
  discount_percent numeric(5,2) not null default 0
    check (discount_percent >= 0 and discount_percent <= 100),
  line_total      bigint not null default 0 check (line_total >= 0),
  notes           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index order_lines_order_idx on public.order_lines (order_id);
create index order_lines_product_idx on public.order_lines (product_id);

create table public.payments (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders (id) on delete cascade,
  amount      bigint not null check (amount > 0),
  method      public.payment_method not null,
  paid_at     timestamptz not null default now(),
  reference   text,
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index payments_order_idx on public.payments (order_id);

-- -----------------------------------------------------------------------------
-- Order status machine. Mirrors `canTransition()` in
-- src/lib/domain/orders/order.ts so the rule holds even if a request bypasses
-- the application layer.
-- -----------------------------------------------------------------------------

create or replace function public.valid_order_transition(
  from_status public.order_status,
  to_status public.order_status
)
returns boolean
language sql
immutable
as $$
  select case from_status
    when 'draft'         then to_status in ('confirmed', 'cancelled')
    when 'confirmed'     then to_status in ('in_production', 'ready', 'cancelled')
    when 'in_production' then to_status in ('ready', 'cancelled')
    when 'ready'         then to_status in ('delivered', 'cancelled')
    when 'delivered'     then false
    when 'cancelled'     then false
  end;
$$;

create or replace function public.enforce_order_transition()
returns trigger
language plpgsql
as $$
begin
  if not public.valid_order_transition(old.status, new.status) then
    raise exception 'transicion de pedido no permitida: % -> %', old.status, new.status
      using errcode = 'check_violation';
  end if;

  if new.status = 'delivered' and new.delivered_at is null then
    new.delivered_at = now();
  end if;

  if new.status = 'cancelled' and new.cancelled_at is null then
    new.cancelled_at = now();
  end if;

  return new;
end;
$$;

create trigger orders_enforce_transition
  before update of status on public.orders
  for each row
  when (old.status is distinct from new.status)
  execute function public.enforce_order_transition();

-- -----------------------------------------------------------------------------
-- Line totals and order totals are recomputed on write.
-- -----------------------------------------------------------------------------

create or replace function public.recalc_order_totals()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_order uuid := coalesce(new.order_id, old.order_id);
  tax_rate numeric;
  net bigint;
  tax bigint;
begin
  select coalesce(max(p.tax_rate), 0) into tax_rate
  from public.order_lines l
  join public.products p on p.id = l.product_id
  where l.order_id = target_order;

  select coalesce(sum(l.line_total), 0) into net
  from public.order_lines l
  where l.order_id = target_order;

  tax := round(net * tax_rate / 100);
  tax := coalesce(tax, 0);

  update public.orders
     set subtotal = net,
         tax_total = tax,
         total = net + tax
   where id = target_order;

  return null;
end;
$$;

create or replace function public.recalc_line_total()
returns trigger
language plpgsql
as $$
begin
  new.line_total := round(new.unit_price * new.quantity * (1 - new.discount_percent / 100));
  return new;
end;
$$;

create trigger order_lines_recalc_total
  before insert or update on public.order_lines
  for each row execute function public.recalc_line_total();

create trigger order_lines_propagate_totals
  after insert or update or delete on public.order_lines
  for each row execute function public.recalc_order_totals();

create or replace function public.recalc_paid_total()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_order uuid := coalesce(new.order_id, old.order_id);
  paid bigint;
begin
  select coalesce(sum(amount), 0) into paid
  from public.payments
  where order_id = target_order;

  update public.orders set paid_total = paid where id = target_order;
  return null;
end;
$$;

create trigger payments_propagate_total
  after insert or update or delete on public.payments
  for each row execute function public.recalc_paid_total();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

alter table public.customers enable row level security;
alter table public.orders enable row level security;
alter table public.order_lines enable row level security;
alter table public.payments enable row level security;

create policy customers_read on public.customers
  for select to authenticated using (public.has_permission('orders.read'));
create policy customers_write on public.customers
  for all to authenticated
  using (public.has_permission('orders.write'))
  with check (public.has_permission('orders.write'));

create policy orders_read on public.orders
  for select to authenticated using (public.has_permission('orders.read'));
create policy orders_insert on public.orders
  for insert to authenticated
  with check (public.has_permission('orders.write'));
create policy orders_update on public.orders
  for update to authenticated
  using (public.has_permission('orders.write'))
  with check (public.has_permission('orders.write'));
create policy orders_delete on public.orders
  for delete to authenticated using (public.has_permission('orders.cancel'));

create policy order_lines_read on public.order_lines
  for select to authenticated using (public.has_permission('orders.read'));
create policy order_lines_write on public.order_lines
  for all to authenticated
  using (public.has_permission('orders.write'))
  with check (public.has_permission('orders.write'));

create policy payments_read on public.payments
  for select to authenticated using (public.has_permission('orders.read'));
create policy payments_insert on public.payments
  for insert to authenticated
  with check (public.has_permission('orders.write'));

create trigger customers_set_updated_at
  before update on public.customers
  for each row execute function public.set_updated_at();

create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

create trigger order_lines_set_updated_at
  before update on public.order_lines
  for each row execute function public.set_updated_at();

create trigger payments_set_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();
