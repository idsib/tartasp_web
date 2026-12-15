-- =============================================================================
-- Pasteleria Manager - 0027: un cobro no puede superar el total del pedido
-- =============================================================================
-- Dos dispositivos pueden marcar el mismo pedido como cobrado antes de
-- sincronizar. El trigger bloquea la fila del pedido, suma los cobros vivos y
-- rechaza el que dejaria `paid_total` por encima de `total`. El rechazo es
-- permanente para el outbox (check_violation), asi que la copia local se
-- deshace y el banner avisa.
-- =============================================================================

create or replace function public.guard_payment_overpay()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  order_total bigint;
  already_paid bigint;
begin
  select total into order_total
    from public.orders
   where id = new.order_id
   for update;

  if not found then
    raise exception 'el pedido no existe' using errcode = 'no_data_found';
  end if;

  select coalesce(sum(amount), 0) into already_paid
    from public.payments
   where order_id = new.order_id
     and deleted_at is null;

  if already_paid + new.amount > order_total then
    raise exception 'el cobro supera el total pendiente del pedido'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

drop trigger if exists payments_guard_overpay on public.payments;
create trigger payments_guard_overpay
  before insert on public.payments
  for each row execute function public.guard_payment_overpay();
