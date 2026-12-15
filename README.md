# Tartas Paola

<p align="center">
  <img src="static/invoice-logo.png" alt="Logo de Repostería Paola Catering" width="180">
</p>

**Gestión diaria para una pastelería**, optimizada para móviles y tabletas. Es
una PWA instalable que permite consultar y registrar datos incluso cuando no
hay conexión; los cambios se sincronizan al volver la red.

## Funcionalidades

- **Inicio:** resumen del día y acceso rápido a pedidos y calendario.
- **Pedidos:** crear y editar pedidos, gestionar los datos del cliente, añadir
  líneas y cobros, y consultar el estado y la fecha de entrega.
- **Calendario:** vistas mensual, semanal y diaria para consultar entregas.
- **Facturas:** crear facturas manuales o desde pedidos de empresa, aplicar IVA,
  emitirlas como documentos de solo lectura y descargar el PDF.
- **Gastos y beneficios:** registrar gastos y consultar resúmenes por mes, año y
  proveedor junto con los cobros de pedidos.
- **Trabajo sin conexión:** las lecturas se guardan en IndexedDB y los cambios
  pendientes se ponen en cola para sincronizar. Al cerrar sesión se borra la
  copia local del dispositivo.

## Stack

| Capa                 | Tecnología                                          |
| -------------------- | --------------------------------------------------- |
| Aplicación           | SvelteKit 3, Svelte 5, TypeScript                   |
| Estilos              | Tailwind CSS 4                                      |
| Base de datos        | PostgreSQL en Supabase, protegida con RLS           |
| Sincronización local | Service worker de Kit y Dexie (IndexedDB)           |
| Validación           | Zod 4, compartido entre cliente y servidor          |
| Calidad              | Vitest, Playwright, ESLint, Prettier y svelte-check |

## Puesta en marcha

```bash
bun install
cp .env.example .env
```

Configura en .env PUBLIC_SUPABASE_URL y PUBLIC_SUPABASE_ANON_KEY desde
Supabase → Project Settings → API. No pongas claves de servicio en el cliente.

```bash
# Desarrollo
bun run dev

# Verificaciones
bun run check && bun run lint && bun run test && bun run build
```

### Base de datos local (opcional)

Requiere Docker y Supabase CLI:

```bash
bun run db:start && bun run db:reset
```

El reset aplica las migraciones y carga los datos de prueba. No lo ejecutes
contra producción.

### Tests E2E

Los tests E2E escriben filas con el prefijo E2E; usa un proyecto de pruebas,
**nunca producción**. Los flujos autenticados se omiten por defecto. Para
activarlos, configura E2E_AUTH=1, E2E_EMAIL y E2E_PASSWORD.

```bash
bun run build
bunx vite preview --port 4173 --host 127.0.0.1 &
E2E_AUTH=1 E2E_BASE_URL=http://127.0.0.1:4173 bunx playwright test
```

## Estructura

```text
src/
  app.css                  # Tokens de diseño y estilos globales
  service-worker/          # Caché de recursos estáticos
  lib/
    core/                  # Utilidades puras: dinero, fechas e identificadores
    domain/                # Reglas de negocio
    schemas/               # Validación compartida
    server/                # Supabase y código exclusivo del servidor
    client/                # Dexie, cola de sincronización y Supabase web
    stores/                # Estado reactivo
    components/            # UI y componentes de cada área
  routes/
    (auth)/login           # Inicio de sesión
    (app)/dashboard        # Resumen
    (app)/orders           # Pedidos
    (app)/calendar         # Calendario de entregas
    (app)/invoices         # Facturas
    (app)/expenses         # Gastos y beneficios
    api/health             # Healthcheck
supabase/
  migrations/              # Esquema y cambios de base de datos
  seed.sql                 # Datos locales de prueba
```

## Decisiones de arquitectura

- El dinero se guarda como enteros en céntimos.
- Los cambios offline usan una cola local; PostgreSQL es la fuente de verdad.
- Cada tabla sincronizada mantiene un cursor (updated_at, id) para continuar
  la descarga sin perder filas con la misma marca temporal.
- Los permisos se aplican en PostgreSQL mediante Row Level Security (RLS).
- Los pedidos y las facturas emitidas tienen reglas de estado y edición también
  verificadas en la base de datos.

Más detalle: [docs/architecture.md](docs/architecture.md) y
[docs/adr/](docs/adr/).

### Regenerar tipos de la base de datos

Los tipos de Supabase se regeneran desde la base local:

```bash
bun run db:types
```
