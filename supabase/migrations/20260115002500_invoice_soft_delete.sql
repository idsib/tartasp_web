-- =============================================================================
-- Pasteleria Manager - 0025: anular (borrar) facturas emitidas
-- =============================================================================
-- Una factura emitida sigue sin poder modificarse, pero ahora se puede eliminar
-- desde la app. El borrado es logico (`deleted_at`), como en el resto de
-- tablas sincronizadas:
--   - desaparece en todos los dispositivos con la sincronizacion normal;
--   - el numero no se reutiliza (sigue ocupando su valor `unique`), asi que la
--     siguiente factura nunca repite un numero ya entregado a un cliente;
--   - el audit log conserva quien la elimino y cuando.
-- El DELETE fisico sigue prohibido (0024) y una factura eliminada no se puede
-- restaurar ni tocar.
-- =============================================================================

create or replace function public.guard_issued_invoice()
returns trigger
language plpgsql
as $$
begin
  if old.status <> 'issued' then
    return new;
  end if;

  -- Only `deleted_at` (and the trigger-owned `updated_at`) may differ.
  if (to_jsonb(new) - 'updated_at' - 'deleted_at')
       = (to_jsonb(old) - 'updated_at' - 'deleted_at')
     and (
       new.deleted_at is not distinct from old.deleted_at        -- no-op
       or (old.deleted_at is null and new.deleted_at is not null) -- soft delete
     ) then
    return new;
  end if;

  raise exception 'una factura emitida no se puede modificar';
end;
$$;
