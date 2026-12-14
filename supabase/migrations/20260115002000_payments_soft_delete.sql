-- =============================================================================
-- Pasteleria Manager - 0020: anular cobros (borrado logico)
-- =============================================================================
-- "Marcar no cobrado" anula los cobros de un pedido sin borrar el historial:
-- la fila queda con deleted_at y desaparece del saldo en todos los dispositivos
-- porque el cambio viaja por la sincronizacion normal.
-- =============================================================================

alter table public.payments add column deleted_at timestamptz;

create index payments_order_active_idx
  on public.payments (order_id)
  where deleted_at is null;

-- Sum only live payments, so anulled collections stop counting.
create or replace function public.recalc_paid_total()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_order uuid := coalesce(new.order_id, old.order_id);
  paid bigint;
begin
  select coalesce(sum(amount), 0) into paid
  from public.payments
  where order_id = target_order
    and deleted_at is null;

  update public.orders set paid_total = paid where id = target_order;
  return null;
end;
$$;

create policy payments_update on public.payments
  for update to authenticated
  using (public.has_permission('orders.write'))
  with check (public.has_permission('orders.write'));
