-- =============================================================================
-- Pasteleria Manager - 0022: facturas
-- =============================================================================
-- Facturas para pedidos de empresa. Se guardan como el resto de documentos:
-- filas propias en PostgreSQL, sincronizadas a Dexie para trabajar sin red.
--
-- Totales no se almacenan: se derivan de las lineas + envio + IVA, de modo que
-- no puedan contradecir el documento. El numero es unico y correlativo por ano.
-- =============================================================================

create table public.invoices (
  id               uuid primary key default gen_random_uuid(),
  number           text unique,
  status           text not null default 'draft' check (status in ('draft', 'issued')),
  order_id         uuid references public.orders (id) on delete set null,
  customer_id      uuid references public.customers (id) on delete set null,
  customer_name    text not null default '',
  customer_tax_id  text not null default '',
  customer_address text not null default '',
  issued_at        date not null,
  shipping         bigint not null default 0 check (shipping >= 0),
  vat_rate         numeric(5,2) not null default 0 check (vat_rate >= 0 and vat_rate <= 100),
  deleted_at       timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index invoices_issued_at_idx on public.invoices (issued_at desc) where deleted_at is null;
create index invoices_order_idx on public.invoices (order_id) where deleted_at is null;
create index invoices_updated_at_idx on public.invoices (updated_at);

create table public.invoice_lines (
  id            uuid primary key default gen_random_uuid(),
  invoice_id    uuid not null references public.invoices (id) on delete cascade,
  delivery_note text not null default '',
  line_date     date,
  description   text not null default '',
  quantity      integer not null default 1 check (quantity > 0),
  unit_price    bigint not null default 0 check (unit_price >= 0),
  sort_order    integer not null default 0,
  deleted_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index invoice_lines_invoice_idx
  on public.invoice_lines (invoice_id, sort_order)
  where deleted_at is null;
create index invoice_lines_updated_at_idx on public.invoice_lines (updated_at);

alter table public.invoices enable row level security;
alter table public.invoice_lines enable row level security;

-- Invoices are part of the orders workflow: whoever reads orders can consult
-- them, and whoever writes orders can issue them.
create policy invoices_read on public.invoices
  for select to authenticated
  using (public.has_permission('orders.read'));

create policy invoices_write on public.invoices
  for all to authenticated
  using (public.has_permission('orders.write'))
  with check (public.has_permission('orders.write'));

create policy invoice_lines_read on public.invoice_lines
  for select to authenticated
  using (public.has_permission('orders.read'));

create policy invoice_lines_write on public.invoice_lines
  for all to authenticated
  using (public.has_permission('orders.write'))
  with check (public.has_permission('orders.write'));

create trigger invoices_set_updated_at
  before update on public.invoices
  for each row execute function public.set_updated_at();

create trigger invoice_lines_set_updated_at
  before update on public.invoice_lines
  for each row execute function public.set_updated_at();

create trigger invoices_audit
  after insert or update or delete on public.invoices
  for each row execute function public.write_audit_log();

create trigger invoice_lines_audit
  after insert or update or delete on public.invoice_lines
  for each row execute function public.write_audit_log();

-- An issued invoice is a legal document: only a no-op update is allowed.
create or replace function public.guard_issued_invoice()
returns trigger
language plpgsql
as $$
begin
  if old.status = 'issued'
     and (to_jsonb(new) - 'updated_at') <> (to_jsonb(old) - 'updated_at') then
    raise exception 'una factura emitida no se puede modificar';
  end if;
  return new;
end;
$$;

create trigger invoices_guard_issued
  before update on public.invoices
  for each row execute function public.guard_issued_invoice();
