-- =============================================================================
-- Pasteleria Manager - 0019: gastos (expenses)
-- =============================================================================
-- Sustituye el apartado de Stock en la navegacion por Gastos / Beneficios.
-- Los importes se almacenan en centimos enteros (`bigint`) y los borrados son
-- logicos (`deleted_at`) para que la sincronizacion offline los propague a
-- todos los dispositivos sin perder la pista de auditoria.
-- =============================================================================

create table public.expenses (
  id            uuid primary key default gen_random_uuid(),
  supplier_name text not null check (char_length(btrim(supplier_name)) > 0),
  amount        bigint not null check (amount > 0),
  purchased_at  date not null,
  created_by    uuid references public.profiles (id) on delete set null,
  deleted_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index expenses_purchased_at_idx
  on public.expenses (purchased_at desc)
  where deleted_at is null;

create index expenses_supplier_idx
  on public.expenses (lower(supplier_name))
  where deleted_at is null;

create index expenses_updated_at_idx
  on public.expenses (updated_at);

alter table public.expenses enable row level security;

create policy expenses_read on public.expenses
  for select to authenticated
  using (
    public.has_permission('inventory.read')
    or public.has_permission('orders.read')
    or public.has_permission('reports.read')
  );

create policy expenses_write on public.expenses
  for all to authenticated
  using (
    public.has_permission('inventory.write')
    or public.has_permission('orders.write')
  )
  with check (
    public.has_permission('inventory.write')
    or public.has_permission('orders.write')
  );

create trigger expenses_set_updated_at
  before update on public.expenses
  for each row execute function public.set_updated_at();

create trigger expenses_audit
  after insert or update or delete on public.expenses
  for each row execute function public.write_audit_log();
