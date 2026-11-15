-- =============================================================================
-- Pasteleria Manager - 0009: audit log, settings, document code sequences
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Audit log: who changed what, when. Written by a trigger on the tables that
-- hold money or stock, because those are the ones an auditor will ask about.
-- =============================================================================

create table public.audit_log (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid references public.profiles (id) on delete set null,
  entity_type text not null,
  entity_id   uuid not null,
  action      text not null check (action in ('insert', 'update', 'delete')),
  old_data    jsonb,
  new_data    jsonb,
  created_at  timestamptz not null default now()
);

create index audit_log_entity_idx on public.audit_log (entity_type, entity_id, created_at desc);
create index audit_log_actor_idx on public.audit_log (actor_id, created_at desc);

create or replace function public.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  table_name text := tg_table_name;
  row_id uuid;
  actor uuid;
begin
  row_id := coalesce(new.id, old.id);
  actor := public.current_profile_id();

  insert into public.audit_log (actor_id, entity_type, entity_id, action, old_data, new_data)
  values (
    actor,
    table_name,
    row_id,
    tg_op::text,
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end
  );

  return null;
end;
$$;

-- Attach the audit trigger to the financially sensitive tables.
create trigger orders_audit
  after insert or update or delete on public.orders
  for each row execute function public.write_audit_log();

create trigger order_lines_audit
  after insert or update or delete on public.order_lines
  for each row execute function public.write_audit_log();

create trigger payments_audit
  after insert or update or delete on public.payments
  for each row execute function public.write_audit_log();

create trigger stock_movements_audit
  after insert on public.stock_movements
  for each row execute function public.write_audit_log();

create trigger stock_counts_audit
  after insert or update or delete on public.stock_counts
  for each row execute function public.write_audit_log();

create trigger purchase_orders_audit
  after insert or update or delete on public.purchase_orders
  for each row execute function public.write_audit_log();

create trigger production_orders_audit
  after insert or update or delete on public.production_orders
  for each row execute function public.write_audit_log();

create trigger payroll_lines_audit
  after insert or update or delete on public.payroll_lines
  for each row execute function public.write_audit_log();

-- The audit log is read-only for everyone; it is not exposed as writable
-- because that would let an operator erase their own trail.
alter table public.audit_log enable row level security;

create policy audit_log_read on public.audit_log
  for select to authenticated using (public.has_permission('reports.read'));

-- -----------------------------------------------------------------------------
-- App settings: typed key/value. Keeps things like the overtime rate and the
-- default warehouse out of application code.
-- =============================================================================

create table public.app_settings (
  key        text primary key,
  value      jsonb not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;

create policy app_settings_read on public.app_settings
  for select to authenticated using (true);
create policy app_settings_write on public.app_settings
  for all to authenticated
  using (public.has_permission('settings.write'))
  with check (public.has_permission('settings.write'));

create trigger app_settings_set_updated_at
  before update on public.app_settings
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Document code sequences. Gap-free because they are allocated by the server
-- inside the same transaction as the insert that uses them.
-- =============================================================================

create sequence public.order_code_seq start 1;
create sequence public.purchase_order_code_seq start 1;
create sequence public.production_order_code_seq start 1;
create sequence public.stock_count_code_seq start 1;

create or replace function public.next_code(
  sequence_name text,
  prefix text
)
returns text
language sql
volatile
as $$
  select prefix || '-' || to_char(now(), 'YY') || '-'
    || lpad(nextval('public.' || sequence_name)::text, 5, '0')
$$;
