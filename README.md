# Tartas Paola

Gestión empresarial para una pastelería: inventario, pedidos, producción y
personal. App instalable (PWA) pensada para tabletas y móviles, con soporte
para trabajar **sin conexión** en la cocina o el almacén.

## Stack

| Capa          | Tecnología                                            |
| ------------- | ----------------------------------------------------- |
| Framework     | SvelteKit 3 (Svelte 5 runes), TypeScript              |
| Estilos       | Tailwind CSS 4 (CSS-first, `@theme`)                  |
| Base de datos | PostgreSQL vía Supabase (RLS en todas las tablas)     |
| Offline       | Service worker nativo de Kit + Dexie (IndexedDB)      |
| Validación    | Zod 4, compartido entre cliente y servidor            |
| Calidad       | Vitest, Playwright, ESLint 10, Prettier, svelte-check |

## Estado

Implementados: pedidos (alta, edición y baja lógica), clientes, catálogo,
inventario (ingredientes, movimientos y saldos) y sincronización offline.
Producción, personal y nóminas siguen siendo esqueletos con estados vacíos
honestos.

**Todo el pipeline está en verde**:

- `bun run check` — 0 errores, 0 warnings
- `bun run lint` — prettier + eslint limpios
- `bun run test` — 25 tests unitarios
- `bun run build` — build de producción OK
- `bunx playwright test` — 12 tests E2E (incluye registro del service worker)

## Puesta en marcha

```bash
bun install

# 1. Variables de entorno (no se inventan credenciales: la app no arranca sin ellas)
cp .env.example .env
#    Rellena PUBLIC_SUPABASE_URL y PUBLIC_SUPABASE_ANON_KEY desde
#    Supabase -> Project Settings -> API.

# 2. Base de datos local (opcional, requiere Docker)
bun run db:start && bun run db:reset   # aplica migraciones + seed

# 3. Desarrollo
bun run dev

# 4. Verificación completa
bun run check && bun run lint && bun run test && bun run build
```

### Regenerar tipos de la base de datos

Los tipos en `src/lib/server/supabase/database.types.ts` están escritos a mano
como marcador de posición y se regeneran desde PostgreSQL con:

```bash
bun run db:types
```

### Tests E2E

Los tests E2E crean filas reales (clientes, pedidos e ingredientes con el
prefijo `E2E`), así que apúntalos a un proyecto de pruebas, no al de producción.
Los flujos autenticados se saltan por defecto: actívalos con `E2E_AUTH=1`.

```bash
# El servidor de desarrollo compila las rutas bajo demanda y con 4 workers en
# paralelo provoca timeouts; el build de producción es mucho más estable.
bun run build
bunx vite preview --port 4173 --host 127.0.0.1 &

E2E_AUTH=1 E2E_BASE_URL=http://127.0.0.1:4173 bunx playwright test
```

`E2E_EMAIL` y `E2E_PASSWORD` permiten usar otro usuario que el de pruebas por
defecto (`test@tartaspaola.com`).

## Estructura

```
src/
  app.css                  # Tailwind v4: tokens de diseño (@theme)
  env.ts                   # Variables de entorno (defineEnvVars, validadas)
  params.ts                # Matchers de parámetros de ruta (uuid, isodate…)
  service-worker/          # Service worker nativo de Kit 3 (offline shell)
  lib/
    core/                  # TypeScript puro: money, units, dates, ids, result
    domain/                # Entidades y reglas de negocio (inventory, catalog,
                           #   orders, production, workers)
    schemas/               # Zod: validación compartida cliente/servidor
    server/                # Solo servidor: hooks, Supabase, tipos de BD
    client/                # Solo navegador: Dexie, motor de sync, cliente Supabase
    stores/                # Estado reactivo con runes (.svelte.ts)
    components/            # UI (ui/), datos (data/), layout (layout/)
  routes/
    (auth)/login           # Acceso con email+password (Supabase Auth)
    (app)/dashboard|orders|inventory|production|workers
    api/health             # Healthcheck
    +error.svelte
supabase/
  migrations/              # 17 migraciones SQL: la fuente de verdad del esquema
  seed.sql                 # Datos mínimos (almacén, mermas, settings)
```

## Decisiones de arquitectura

En resumen (detalle en `docs/architecture.md` y ADRs en `docs/adr/`):

- **Dinero en unidades enteras menores** (céntimos) en todo el sistema.
  `src/lib/core/money.ts` lo hace imposible de incumplir.
- **Inventario como libro contable**: `stock_movements` es append-only, los
  saldos (`stock_balances`) los mantienen triggers de PostgreSQL.
- **Recetas versionadas**: un pedido conserva la versión con la que se cotizó.
- **Máquina de estados de pedidos** en dos sitios: `canTransition()` en TS y un
  trigger en PG que espeja las mismas reglas.
- **Offline = cache de lecturas + cola de escrituras** (patrón outbox con
  Dexie), resolución de conflictos por `updated_at`.
- **RLS en todas las tablas**, con el helper `has_permission()` (SECURITY
  DEFINER) como única fuente de permisos.

## Documentación

- [`docs/architecture.md`](docs/architecture.md) — visión general de capas
- [`docs/adr/`](docs/adr/) — decisiones de arquitectura (ADRs)
