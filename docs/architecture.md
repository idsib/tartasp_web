# Arquitectura — Tartas Paola

Documento de referencia sobre cómo está organizado el código y por qué.
Para decisiones puntuales con su contexto, ver los ADRs en `docs/adr/`.

## Capas

```
routes/            UI y carga de datos (SvelteKit)
  ↓
components/        Componentes de presentación (sin lógica de negocio)
  ↓
stores/            Estado reactivo (Svelte 5 runes)
  ↓
schemas/           Zod: una definición de validación para cliente y servidor
  ↓
domain/            Entidades y reglas de negocio puras (TS sin dependencias)
  ↓
core/              Utilidades primitivas (money, units, dates, ids, result)
  ↓
server/  ┊  client/
(Solo Node)  (Solo navegador)
Supabase SSR  ┊  Dexie + Supabase JS
hooks.server.ts ┊  sync engine (outbox)
```

Reglas de dependencia:

- `core` y `domain` no importan de `server`, `client` ni `routes`.
- `server` y `client` jamás se importan entre sí; el borde lo marcan las
  rutas `$lib/server/*` (prohibido en el navegador por SvelteKit) y los
  guardas de entorno en `$app/env`.
- `routes` puede importar de todo; nada de lo de abajo importa `routes`.

### Por qué este corte

Las reglas de negocio (cuánto stock consume una receta, cuándo puede pasar un
pedido de `confirmed` a `ready`) son las que más cambian y las que más errores
cuestan. Vivir en módulos puros, sin I/O ni frameworks, significa:

- tests instantáneos sin mocks,
- las mismas reglas para el formulario, el motor de sync y el servidor,
- imposibilidad accidental de tocar la red o la BD desde la lógica.

## Modelo de datos

Fuente de verdad: `supabase/migrations/` (22 migraciones). Los tipos TS en
`src/lib/server/supabase/database.types.ts` se regeneran con `npm run db:types`.

Dominios y tablas:

| Dominio    | Tablas                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------- |
| Identidad  | `roles`, `profiles` (puente con `auth.users`)                                                           |
| Catálogo   | `categories`, `products`, `ingredients`, `recipes`, `recipe_lines`                                      |
| Inventario | `warehouses`, `stock_movements`, `stock_balances`, `waste_reasons`, `stock_counts`, `stock_count_lines` |
| Compras    | `suppliers`, `purchase_orders`, `purchase_order_lines`                                                  |
| Pedidos    | `customers`, `orders`, `order_lines`, `payments`                                                        |
| Facturas   | `invoices`, `invoice_lines`                                                                             |
| Producción | `production_orders`, `production_steps`                                                                 |
| Personal   | `staff`, `work_logs`, `absences`, `payroll_periods`, `payroll_lines`                                    |
| Sistema    | `audit_log`, `app_settings`, secuencias de códigos                                                      |

Invariantes defendidos en la base de datos (no solo en la app):

1. **Dinero en céntimos enteros** (`bigint` + checks `>= 0`).
2. **`stock_movements` append-only**: DELETE está bloqueado y UPDATE solo
   admite `deleted_at` (migración 0018). Los saldos se recalculan con
   `apply_stock_movement()` al insertar y se revierten con
   `reverse_stock_movement()` al borrar. Un ajuste manual es un movimiento
   nuevo, nunca una edición del saldo.
3. **Dos permisos de inventario**: `inventory.write` registra movimientos
   nacidos de un documento (compra, consumo, traspaso, devolución) y
   `inventory.adjust` registra los manuales (entrada/salida, merma, recuento).
   Quien puede comprar no puede corregir existencias por accidente.
4. **Los ingredientes no se borran físicamente**: `deleted_at` y
   `active = false` los retiran del catálogo sin romper el historial del libro.
5. **Estado de pedido**: la app muestra solo cobrado/no cobrado, derivado de
   `paid_total`. La columna `status` y su trigger quedan como legado para
   producción e histórico; la UI ya no los mueve.
6. **Totales derivados**: `line_total`, `subtotal/total` y `paid_total` los
   recalculan triggers; el cliente no los envía. Los pedidos no llevan IVA:
   `tax_total` queda a cero (migración 0011).
7. **Borrado lógico**: `orders.deleted_at`, `order_lines.deleted_at`,
   `customers.deleted_at`, `products.deleted_at` e `ingredients.deleted_at`
   ocultan documentos, clientes, productos e ingredientes de la app en todos
   los dispositivos sin perder cobros ni historial. Los cobros anulados usan
   `payments.deleted_at` (migración 0020) y dejan de sumar en `paid_total`. Editar un pedido sustituye
   sus líneas en una sola transacción (`update_order_details`, migración 0012);
   un cliente eliminado sigue apareciendo en sus pedidos antiguos.
8. **Las líneas guardan su descripción**: escribir un producto en un pedido no
   crea nada en el catálogo. La línea solo se enlaza a un producto existente
   cuando el nombre coincide (`order_lines.product_id` es opcional, migración
   0014); el nombre tecleado se conserva aunque el producto desaparezca.
9. **Una receta activa por producto** (índice único parcial).
10. **Códigos de documento sin huecos** (`next_code()` con secuencias PG).

## Seguridad

- **RLS en todas las tablas.** El cliente (anon key) solo ve/escribe lo que
  las políticas permiten.
- **`has_permission()`** (`SECURITY DEFINER`, `search_path` fijado) consulta
  `profiles → roles.permissions` sin recursión infinita. Los permisos siguen
  el formato `dominio.acción` (`orders.write`, `inventory.adjust`…).
- **Sin registro abierto**: las cuentas las crea un administrador. El primer
  admin se prepara con `supabase/seed.sql` + Dashboard, nunca con credenciales
  en el repositorio.
- `SUPABASE_SERVICE_ROLE_KEY` es opcional y solo la usa el cliente admin del
  servidor (mantenimiento). Si falta, la app normal sigue funcionando.

## Sesión y rendimiento

`safeGetSession()` es la única puerta a la sesión en el servidor y está
memoizada **por petición**: el layout, la página y la acción comparten la misma
promesa, así que un render no verifica el JWT ni consulta el perfil más de una
vez.

- La verificación usa `auth.getClaims()`: con claves asimétricas (el caso de
  los proyectos nuevos) el JWT se valida en el propio servidor, sin viaje a
  Auth; los tokens HS256 antiguos caen al servidor de Auth como antes. El
  `id` y el email del usuario salen de esos claims verificados, nunca del
  objeto de sesión sin validar.
- Las redirecciones de "ya hay sesión" usan `hasVerifiedSession()`, que solo
  comprueba el JWT y no gasta la consulta del perfil. El perfil lo carga el
  layout de la app en la petición a la que se redirige.
- Por eso `/` y `/login` responden con un 307 directo a `/dashboard` cuando
  las cookies son válidas, y el formulario de acceso solo aparece cuando de
  verdad hace falta. Tras iniciar sesión, la acción responde con un 303 al
  panel (también sin JavaScript).
- `start_url` del manifiesto es `/dashboard`: abrir la PWA instalada no pasa
  por la portada.

En el cliente, `pull()` descarga las tablas en paralelo (cada una con su
cursor) y las llamadas a `sync()` se comparten mientras hay una en vuelo. La
comprobación de actualización del service worker está limitada a una cada
cinco minutos para no añadir una petición a cada navegación.

## Offline y sincronización

`src/lib/client/sync/engine.ts`, patrón **outbox**:

- **Lecturas**: la UI lee de Dexie (IndexedDB). `pull()` trae filas con
  `updated_at > cursor` y las escribe localmente. La app responde al instante
  y funciona sin red.
- **Escrituras**: la UI escribe en Dexie y encola en `sync_queue` con un UUID
  generado en el cliente. `flush()` reenvía al servidor en segundo plano.
  La UI confirma sin esperar la red.
- **Conflictos**: last-write-wins por `updated_at`. Cada fila que llega en un
  `pull()` se compara con la copia local y solo se escribe si es igual o más
  reciente, así una respuesta lenta no deshace un cobro o un borrado que
  acaba de confirmarse en el dispositivo. Las cantidades que no admiten fusión
  (stock, cobros) se calculan en el servidor mediante triggers, de modo que
  dos clientes nunca "suman" a la vez.
- **Stock manual**: entrada, salida y recuento se encolan como inserts en
  `stock_movements` (tipos `adjustment` y `count`). El balance local se
  actualiza como predicción y el siguiente `pull()` lo sustituye por el que
  calculó el trigger, así que dos tablets nunca aplican la misma suma.
- **Borrar un movimiento manual** encola un UPDATE de `deleted_at`: el trigger
  revierte el saldo en el servidor y la fila se conserva para auditoría. Si el
  insert todavía no había salido del dispositivo, se cancela junto con la fila
  local; nunca se envía un borrado de algo que el servidor no conoce.
- El service worker (`src/service-worker/index.ts`) solo cachea el **shell**
  de la app; los datos son responsabilidad de Dexie. Así las preocupaciones
  de transporte no se mezclan con las de dominio.

## Entorno

`src/env.ts` declara las variables con `defineEnvVars` (Kit 3). Validación con
Zod: la app falla al arrancar con un error claro si falta algo. `.env.example`
se envía con valores vacíos; **nunca se inventan ni se comprometen
credenciales**. En CI se usan placeholders explícitos que solo validan el
build.

## Convenciones

- Import internos con el alias `#lib/*` (subpath imports de `package.json`).
- Nombre de campos en el cliente = nombre de columna en PostgreSQL
  (`snake_case`) para que el sync sea una copia mecánica, no una traducción.
- `Result<T, E>` (`src/lib/core/result.ts`) para fallos esperados; `throw`
  reservado a errores de programación.
- Prettier (tabs, 100 cols) + ESLint flat config; las sobrescrituras van al
  final de `eslint.config.js`.
