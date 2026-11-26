-- =============================================================================
-- Pasteleria Manager - 0018: borrado logico de stock
-- =============================================================================
-- Corregir un error en el almacen (una entrada mal tecleada, un recuento que no
-- era) exigia un movimiento compensatorio. Ahora se puede *borrar* el
-- movimiento, pero sin romper las dos garantias del libro:
--
--   1. La fila no se destruye: `deleted_at` la oculta de la app y la conserva
--      para auditoria (igual que pedidos, clientes y productos).
--   2. El saldo se revierte con la misma cantidad, y nunca queda negativo: si
--      la entrada ya se consumio, el borrado se rechaza.
--
-- Solo se pueden borrar movimientos manuales (`adjustment`, `waste`, `count`),
-- que son los que crea una persona. Compras, consumos y traspasos nacen de un
-- documento y su correccion pertenece a ese documento, no al libro.
--
-- Tambien se anade `deleted_at` a `ingredients`: eliminar un producto del stock
-- lo oculta de la app sin borrar su historial ni romper las claves foraneas.
-- =============================================================================

alter table public.ingredients
  add column if not exists deleted_at timestamptz;

alter table public.stock_movements
  add column if not exists deleted_at timestamptz;

comment on column public.ingredients.deleted_at is
  'Borrado logico: el ingrediente desaparece de la app y su historial se conserva.';
comment on column public.stock_movements.deleted_at is
  'Borrado logico de un movimiento manual; el saldo se revierte al marcarlo.';

-- El motor de sync solo trae filas con `updated_at` mayor que su cursor, asi
-- que el borrado tiene que mover esa columna o las demas tablets no lo verian.
drop trigger if exists stock_movements_set_updated_at on public.stock_movements;
create trigger stock_movements_set_updated_at
  before update on public.stock_movements
  for each row execute function public.set_updated_at();

-- Lo unico editable en el libro es `deleted_at` (y `updated_at`, que lo pone el
-- trigger de arriba). Se comparan todas las columnas con `to_jsonb` en vez de
-- listarlas: una columna nueva queda protegida por defecto.
create or replace function public.guard_ledger_update()
returns trigger
language plpgsql
as $$
begin
  if (to_jsonb(new) - 'deleted_at' - 'updated_at')
       = (to_jsonb(old) - 'deleted_at' - 'updated_at')
     and new.deleted_at is not null
     and old.deleted_at is null then
    return new;
  end if;

  raise exception 'stock_movements es un libro append-only: solo se puede borrar un movimiento manual';
end;
$$;

drop trigger if exists stock_movements_no_update on public.stock_movements;
create trigger stock_movements_guard_update
  before update on public.stock_movements
  for each row execute function public.guard_ledger_update();

-- Deshacer una entrada ya gastada dejaria existencias negativas. El check de
-- `stock_balances` tambien lo impediria, pero este mensaje dice cuanto queda.
create or replace function public.guard_ledger_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  current_qty numeric(14,3);
begin
  if new.deleted_at is not null and old.deleted_at is null then
    select on_hand into current_qty
      from public.stock_balances
     where ingredient_id = old.ingredient_id
       and warehouse_id = old.warehouse_id;

    if coalesce(current_qty, 0) - old.quantity < 0 then
      raise exception 'no se puede borrar el movimiento: solo quedan %', coalesce(current_qty, 0)
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists stock_movements_guard_delete on public.stock_movements;
create trigger stock_movements_guard_delete
  before update on public.stock_movements
  for each row execute function public.guard_ledger_delete();

-- El saldo materializado se revierte en el mismo instante que el borrado.
create or replace function public.reverse_stock_movement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    update public.stock_balances
       set on_hand          = on_hand - old.quantity,
           last_movement_at = now()
     where ingredient_id = old.ingredient_id
       and warehouse_id = old.warehouse_id;
  end if;

  return new;
end;
$$;

drop trigger if exists stock_movements_reverse_balance on public.stock_movements;
create trigger stock_movements_reverse_balance
  after update on public.stock_movements
  for each row execute function public.reverse_stock_movement();

-- Queda constancia de quien borro que, con el saldo anterior y el nuevo.
drop trigger if exists stock_movements_audit_update on public.stock_movements;
create trigger stock_movements_audit_update
  after update on public.stock_movements
  for each row execute function public.write_audit_log();

-- RLS: el borrado logico es un UPDATE y necesita su propia puerta.
drop policy if exists stock_movements_soft_delete on public.stock_movements;
create policy stock_movements_soft_delete on public.stock_movements
  for update to authenticated
  using (
    public.has_permission('inventory.adjust')
    and type in ('adjustment', 'waste', 'count')
    and deleted_at is null
  )
  with check (
    public.has_permission('inventory.adjust')
    and type in ('adjustment', 'waste', 'count')
  );
