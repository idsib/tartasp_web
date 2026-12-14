-- =============================================================================
-- Pasteleria Manager - 0021: permisos de finanzas y cobros inmutables
-- =============================================================================
-- 0019 ya esta aplicada en produccion con politicas demasiado amplias: dejar
-- que quien toca el almacen o los pedidos lea y escriba el dinero. Esta
-- migracion las sustituye sin tocar los datos.
--
-- Tambien cierra el hueco abierto al permitir UPDATE en payments: la unica
-- modificacion legal es el borrado logico del cobro.
-- =============================================================================

drop policy if exists expenses_read on public.expenses;
create policy expenses_read on public.expenses
  for select to authenticated
  using (public.has_permission('reports.read'));

drop policy if exists expenses_write on public.expenses;
create policy expenses_write on public.expenses
  for all to authenticated
  using (public.has_permission('inventory.write'))
  with check (public.has_permission('inventory.write'));

-- Comparing the whole row means a column added later is protected by default.
create or replace function public.guard_payment_update()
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

  raise exception 'payments es un libro append-only: solo se puede anular un cobro';
end;
$$;

drop trigger if exists payments_guard_update on public.payments;
create trigger payments_guard_update
  before update on public.payments
  for each row execute function public.guard_payment_update();
