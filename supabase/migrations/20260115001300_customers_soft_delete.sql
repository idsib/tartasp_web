-- =============================================================================
-- Pasteleria Manager - 0013: borrado logico de clientes
-- =============================================================================
-- Un cliente que ya no pide desaparece de la app (y del selector de "cliente
-- existente") sin romper el historial: sus pedidos siguen mostrando su nombre.
-- El borrado fisico seria imposible porque `orders.customer_id` es RESTRICT.
-- =============================================================================

alter table public.customers add column deleted_at timestamptz;

-- The order form and the customers screen always ask for active rows.
create index customers_active_idx on public.customers (name) where deleted_at is null;
