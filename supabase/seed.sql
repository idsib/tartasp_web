-- =============================================================================
-- Pasteleria Manager - seed: reference data required before first use
-- =============================================================================
-- Idempotent: safe to run again (ON CONFLICT DO NOTHING). Contains NO fake
-- business data — only the minimum the app needs to boot, plus one admin
-- account so you can log in at all.
-- =============================================================================

-- Default warehouse. Real name/address to be edited by the operator.
insert into public.warehouses (code, name, is_default)
values ('MAIN', 'Almacen principal', true)
on conflict (code) do nothing;

-- Standard waste reasons. Editable; these are the ones that actually occur
-- in a bakery, so the "why did we lose stock?" report is meaningful.
insert into public.waste_reasons (code, name, description) values
  ('EXPIRED',  'Caducado',       'Producto fuera de fecha'),
  ('SPOILED',  'Estropeado',     'Deterioro durante manipulacion o transporte'),
  ('BROKEN',   'Roto/Danado',    'Danio fisico en el producto o su envase'),
  ('REWORK',   'Retrabajo',      'Se reintenta como subproducto o ingrediente'),
  ('SAMPLE',   'Degustacion',    'Prueba o muestra para cliente'),
  ('OTHER',    'Otro',           'Motivo no clasificado')
on conflict (code) do nothing;

-- App settings consumed by the application (overtime rate, tax defaults...).
insert into public.app_settings (key, value, description) values
  ('overtime.rate_percent', '125'::jsonb, 'Recargo por hora extra, en porcentaje'),
  ('overtime.daily_threshold_hours', '8'::jsonb, 'Horas diarias a partir de las cuales cuenta hora extra'),
  ('vat.reduced_rate', '10'::jsonb, 'IVA reducido aplicado a pasteles (Espana)'),
  ('inventory.costing_method', '"weighted_average"'::jsonb, 'Metodo de valoracion de inventario'),
  ('sync.poll_interval_seconds', '60'::jsonb, 'Intervalo de sincronizacion en segundo plano')
on conflict (key) do nothing;

-- -----------------------------------------------------------------------------
-- FIRST ADMINISTRATOR.
--
-- Do NOT commit real credentials. After running the migrations:
--   1. create the user in Supabase Dashboard -> Authentication -> Users, and
--   2. run the UPDATE below with that real email, or use the SQL editor.
--
-- This is a two-step process on purpose: the app has no "sign up" path, so a
-- stray email cannot turn itself into an admin.
-- -----------------------------------------------------------------------------

-- update public.profiles p
--    set full_name = 'Your Name', role_id = (select id from public.roles where code = 'admin')
--  from auth.users u
--  where u.email = 'admin@example.com'
--    and p.id = u.id;
