-- =============================================================================
-- Pasteleria Manager - 0012: editar y eliminar pedidos
-- =============================================================================
-- Eliminar es un borrado logico (`deleted_at`): la fila desaparece de la app en
-- todos los dispositivos porque el borrado viaja por la sincronizacion normal,
-- y el historial contable (cobros, auditoria) se conserva.
--
-- Editar sustituye las lineas en una sola transaccion (`update_order_details`)
-- para que un fallo a mitad no deje el pedido sin lineas ni con totales a cero.
-- =============================================================================

alter table public.orders add column deleted_at timestamptz;
alter table public.order_lines add column deleted_at timestamptz;

-- Las lineas borradas dejan de sumar en los totales del pedido.
create or replace function public.recalc_order_totals()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_order uuid := coalesce(new.order_id, old.order_id);
  net bigint;
begin
  select coalesce(sum(l.line_total), 0) into net
  from public.order_lines l
  where l.order_id = target_order
    and l.deleted_at is null;

  update public.orders
     set subtotal = net,
         tax_total = 0,
         total = net
   where id = target_order;

  return null;
end;
$$;

-- -----------------------------------------------------------------------------
-- Document fields are immutable
-- -----------------------------------------------------------------------------
-- `code` is the customer-facing reference issued by next_code(); rewriting it
-- would break the paper trail. `created_by` records who took the order.

create or replace function public.guard_order_mutation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.code is distinct from old.code then
    raise exception 'el codigo del pedido no se puede modificar'
      using errcode = 'check_violation';
  end if;

  if new.created_by is distinct from old.created_by then
    raise exception 'created_by es inmutable'
      using errcode = 'check_violation';
  end if;

  if new.deleted_at is not null and old.deleted_at is null
     and not public.has_permission('orders.cancel') then
    raise exception 'no tienes permiso para eliminar pedidos'
      using errcode = 'insufficient_privilege';
  end if;

  return new;
end;
$$;

create trigger orders_guard_mutation
  before update on public.orders
  for each row execute function public.guard_order_mutation();

-- -----------------------------------------------------------------------------
-- update_order_details: header + lines, atomically
-- -----------------------------------------------------------------------------

create or replace function public.update_order_details(
  p_order_id uuid,
  p_customer_id uuid,
  p_channel public.order_channel,
  p_delivery_date date,
  p_delivery_slot text,
  p_delivery_address text,
  p_notes text,
  p_lines jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.orders;
begin
  if not public.has_permission('orders.write') then
    raise exception 'no tienes permiso para modificar pedidos'
      using errcode = 'insufficient_privilege';
  end if;

  select * into target from public.orders where id = p_order_id;
  if not found then
    raise exception 'el pedido no existe' using errcode = 'no_data_found';
  end if;
  if target.deleted_at is not null then
    raise exception 'el pedido esta eliminado' using errcode = 'check_violation';
  end if;
  if target.status = 'cancelled' then
    raise exception 'un pedido cancelado no se puede editar' using errcode = 'check_violation';
  end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'el pedido necesita al menos una linea' using errcode = 'check_violation';
  end if;

  update public.orders
     set customer_id = p_customer_id,
         channel = p_channel,
         delivery_date = p_delivery_date,
         delivery_slot = nullif(btrim(p_delivery_slot), ''),
         delivery_address = nullif(btrim(p_delivery_address), ''),
         notes = nullif(btrim(p_notes), '')
   where id = p_order_id;

  -- Old lines are kept for the audit trail but stop counting.
  update public.order_lines
     set deleted_at = now()
   where order_id = p_order_id
     and deleted_at is null;

  insert into public.order_lines (order_id, product_id, quantity, unit_price, discount_percent, notes)
  select p_order_id,
         (line ->> 'product_id')::uuid,
         (line ->> 'quantity')::numeric,
         (line ->> 'unit_price')::bigint,
         coalesce((line ->> 'discount_percent')::numeric, 0),
         nullif(line ->> 'notes', '')
    from jsonb_array_elements(p_lines) as line;
end;
$$;
