-- =============================================================================
-- Pasteleria Manager - 0026: el numero de una factura eliminada queda libre
-- =============================================================================
-- La 0025 reservaba el numero de una factura eliminada para siempre. Ahora la
-- siguiente factura vuelve a usar ese numero:
--   - la unicidad se aplica solo a las facturas vivas;
--   - la fila eliminada conserva su numero para el historial y el audit log;
--   - el trigger de la 0025 sigue impidiendo modificar una factura emitida.
-- =============================================================================

alter table public.invoices drop constraint if exists invoices_number_key;

create unique index if not exists invoices_number_live_unique
  on public.invoices (number)
  where deleted_at is null;
