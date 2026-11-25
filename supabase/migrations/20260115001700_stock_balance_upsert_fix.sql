-- =============================================================================
-- Pasteleria Manager - 0017: saldo inicial con movimientos negativos
-- =============================================================================
-- `apply_stock_movement()` hacia `insert ... on conflict do update`. PostgreSQL
-- valida el CHECK de la fila candidata antes de resolver el conflicto, asi que
-- un movimiento negativo (merma, consumo, salida) proponia un `on_hand`
-- negativo y fallaba con `stock_balances_on_hand_check` incluso existiendo ya
-- una fila con existencias.
--
-- La sustitucion hace el UPDATE explicito y solo inserta cuando la fila no
-- existe. Un movimiento negativo sin saldo previo sigue fallando (correcto:
-- no se puede gastar lo que nunca entro), pero ahora con el mensaje del guard
-- cuando es manual.
-- =============================================================================

create or replace function public.apply_stock_movement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.stock_balances
     set on_hand          = on_hand + new.quantity,
         last_movement_at = new.occurred_at
   where ingredient_id = new.ingredient_id
     and warehouse_id = new.warehouse_id;

  if found then
    return new;
  end if;

  begin
    insert into public.stock_balances (
      ingredient_id,
      warehouse_id,
      on_hand,
      reserved,
      last_movement_at
    )
    values (
      new.ingredient_id,
      new.warehouse_id,
      new.quantity,
      0,
      new.occurred_at
    );
  exception when unique_violation then
    -- Two devices inserted the first movement for the same pair at once.
    -- The loser applies its quantity to the row the winner just created.
    update public.stock_balances
       set on_hand          = on_hand + new.quantity,
           last_movement_at = new.occurred_at
     where ingredient_id = new.ingredient_id
       and warehouse_id = new.warehouse_id;
  end;

  return new;
end;
$$;
