-- =============================================================================
-- Pasteleria Manager - 0023: inmutabilidad de facturas emitidas
-- =============================================================================
-- La 0022 protege la fila de `invoices`, pero no sus lineas. Una factura es un
-- documento legal: ni el importe ni el detalle pueden cambiar despues de
-- emitirse. Esta migracion cierra la ultima via de escritura.
-- =============================================================================

create or replace function public.guard_issued_invoice_lines()
returns trigger
language plpgsql
as $$
declare
  parent_status text;
  parent_id     uuid := coalesce(new.invoice_id, old.invoice_id);
begin
  select status into parent_status from public.invoices where id = parent_id;
  if parent_status = 'issued' then
    raise exception 'las lineas de una factura emitida no se pueden modificar';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger invoice_lines_guard_issued
  before insert or update or delete on public.invoice_lines
  for each row execute function public.guard_issued_invoice_lines();

-- Un numero correlativo es obligatorio en cuanto la factura se emite.
alter table public.invoices
  add constraint invoices_issued_has_number
  check (status = 'draft' or number is not null);