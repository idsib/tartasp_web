-- =============================================================================
-- Pasteleria Manager - 0024: una factura emitida no se puede borrar
-- =============================================================================
-- La 0022 impide modificar una factura emitida y la 0023 sus lineas, pero la
-- politica `invoices_write` es `for all`: un DELETE fisico seguia permitido y
-- se llevaba las lineas en cascada (cuando el guard de lineas se evalua, la
-- factura ya no existe). Un documento emitido es definitivo: ni se modifica ni
-- se borra. Los borradores se pueden seguir eliminando.
-- =============================================================================

create or replace function public.guard_issued_invoice_delete()
returns trigger
language plpgsql
as $$
begin
  if old.status = 'issued' then
    raise exception 'una factura emitida no se puede eliminar';
  end if;
  return old;
end;
$$;

drop trigger if exists invoices_guard_issued_delete on public.invoices;
create trigger invoices_guard_issued_delete
  before delete on public.invoices
  for each row execute function public.guard_issued_invoice_delete();
