-- =============================================================================
-- Pasteleria Manager - 0010: audit log action vocabulary
-- =============================================================================
-- PL/pgSQL exposes `TG_OP` in uppercase ('INSERT' | 'UPDATE' | 'DELETE'), but
-- `audit_log.action` only accepts the lowercase vocabulary documented in 0009.
-- Without this normalisation every audited insert (orders, payments, stock
-- movements, ...) fails its check constraint, which rolls back the business
-- write too: creating an order was impossible.
-- =============================================================================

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
    lower(tg_op::text),
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end
  );

  return null;
end;
$$;
