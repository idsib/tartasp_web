-- =============================================================================
-- Pasteleria Manager - 0011: pedidos sin IVA
-- =============================================================================
-- Los pedidos se cotizan con el precio final: lo que se habla con el cliente
-- es lo que se cobra. `tax_total` se conserva en la tabla (a cero) para no
-- romper el esquema ni los informes historicos, pero el total ya no lo suma.
-- El catalogo sigue guardando `tax_rate` por producto para uso contable futuro.
-- =============================================================================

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
  where l.order_id = target_order;

  update public.orders
     set subtotal = net,
         tax_total = 0,
         total = net
   where id = target_order;

  return null;
end;
$$;

-- Backfill: orders created while IVA was still added on top.
update public.orders
   set tax_total = 0,
       total = subtotal
 where tax_total <> 0
    or total <> subtotal;
