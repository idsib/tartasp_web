-- =============================================================================
-- Pasteleria Manager - 0016: ajustes manuales de stock
-- =============================================================================
-- `stock_movements` ya admitia INSERT con `inventory.write` para cualquier tipo.
-- Eso permitia que quien solo registra documentos (compras, consumo) pudiera
-- escribir un ajuste a mano, que es justo lo que `inventory.adjust` separa.
--
-- Ahora cada permiso tiene su puerta:
--   inventory.write  -> movimientos nacidos de un documento
--   inventory.adjust -> entrada/salida manual, merma y recuento
--
-- El guard evita dejar existencias negativas. El check de `stock_balances` ya
-- lo impide, pero su error no dice cuanto habia; aqui el mensaje es util para
-- el movil que sincroniza en segundo plano.
-- =============================================================================

drop policy if exists stock_movements_insert on public.stock_movements;
create policy stock_movements_insert on public.stock_movements
  for insert to authenticated
  with check (
    public.has_permission('inventory.write')
    and type in ('purchase', 'consumption', 'transfer_in', 'transfer_out', 'return')
  );

drop policy if exists stock_movements_adjust on public.stock_movements;
create policy stock_movements_adjust on public.stock_movements
  for insert to authenticated
  with check (
    public.has_permission('inventory.adjust')
    and type in ('adjustment', 'waste', 'count')
  );

create or replace function public.guard_manual_stock_movement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  current_qty numeric(14,3);
begin
  if new.type not in ('adjustment', 'waste', 'count') then
    return new;
  end if;

  select on_hand into current_qty
    from public.stock_balances
   where ingredient_id = new.ingredient_id
     and warehouse_id = new.warehouse_id;

  if coalesce(current_qty, 0) + new.quantity < 0 then
    raise exception 'no hay existencias suficientes: quedan %', coalesce(current_qty, 0)
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

drop trigger if exists stock_movements_guard_manual on public.stock_movements;
create trigger stock_movements_guard_manual
  before insert on public.stock_movements
  for each row execute function public.guard_manual_stock_movement();

-- The ledger is immutable in both directions. UPDATE was already blocked in
-- 0004; DELETE is blocked here too so the claim "append-only" is literal even
-- for a maintenance session.
drop trigger if exists stock_movements_no_delete on public.stock_movements;
create trigger stock_movements_no_delete
  before delete on public.stock_movements
  for each row execute function public.block_ledger_write();
