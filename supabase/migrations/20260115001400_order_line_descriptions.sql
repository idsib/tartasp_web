-- =============================================================================
-- Pasteleria Manager - 0014: el pedido guarda el nombre de lo que se vende
-- =============================================================================
-- Tomar un pedido ya no da de alta productos en el catalogo. La linea guarda
-- su propia `description` (lo que escribio la persona) y `product_id` pasa a
-- ser opcional: solo se rellena cuando el nombre coincide con un producto que
-- ya existe en el catalogo.
--
-- Consecuencia buscada: escribir "Tarta de queso" en un pedido no crea nada en
-- Inventario. El catalogo se gestiona a mano.
--
-- `on delete set null` permite retirar un producto del catalogo sin romper el
-- historial: las lineas antiguas conservan su descripcion.
-- =============================================================================

alter table public.order_lines add column description text;

-- Backfill from the catalog so existing orders keep showing their product name.
update public.order_lines l
   set description = p.name
  from public.products p
 where p.id = l.product_id;

update public.order_lines
   set description = 'Producto'
 where description is null;

alter table public.order_lines alter column description set not null;

alter table public.order_lines
  add constraint order_lines_description_not_blank
  check (btrim(description) <> '');

alter table public.order_lines alter column product_id drop not null;

-- A catalog product is a convenience link, never the owner of the history.
alter table public.order_lines drop constraint order_lines_product_id_fkey;
alter table public.order_lines
  add constraint order_lines_product_id_fkey
  foreign key (product_id) references public.products (id) on delete set null;

-- -----------------------------------------------------------------------------
-- update_order_details: same transaction, now with the line description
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

  insert into public.order_lines
    (order_id, product_id, description, quantity, unit_price, discount_percent, notes)
  select p_order_id,
         nullif(line ->> 'product_id', '')::uuid,
         btrim(line ->> 'description'),
         (line ->> 'quantity')::numeric,
         (line ->> 'unit_price')::bigint,
         coalesce((line ->> 'discount_percent')::numeric, 0),
         nullif(btrim(line ->> 'notes'), '')
    from jsonb_array_elements(p_lines) as line;
end;
$$;
