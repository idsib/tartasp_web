-- =============================================================================
-- Pasteleria Manager - 0015: los productos no nacen de un pedido
-- =============================================================================
-- Retira del catalogo los productos que se dieron de alta solos al escribir su
-- nombre en un pedido (SKU generado como `PED-...`). No se borran fisicamente:
-- el borrado logico es lo unico que llega a los demas dispositivos, porque el
-- motor de sincronizacion replica cambios pero no ausencias. Las lineas de
-- pedido conservan su `description`, asi que el historial sigue completo.
-- =============================================================================

alter table public.products add column deleted_at timestamptz;

create index products_active_idx on public.products (name) where deleted_at is null;

update public.products
   set deleted_at = now()
 where deleted_at is null
   and sku like 'PED-%';
