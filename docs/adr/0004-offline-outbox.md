# ADR 0004 — Offline: lecturas cacheadas + cola de escrituras (outbox)

Fecha: 2026-11-15 · Estado: aceptado

## Contexto

En la cocina y el almacén la conexión móvil falla. Los operarios deben poder
registrar producciones, mermas y jornadas sin red, y los datos deben
reconciliarse al volver. Elegimos entre: (a) modo solo-lectura offline,
(b) CRDT/fusión completa, (c) cache de lecturas + cola de escrituras.

## Decisión

**(c)** con Dexie (IndexedDB), patrón outbox, en `src/lib/client/sync/engine.ts`:

- La UI **lee siempre de Dexie**. `pull()` trae filas con `updated_at` mayor
  que el cursor y las vuelca localmente.
- La UI **escribe primero en Dexie** y encola la mutación (`sync_queue`) con
  un UUID generado en el cliente. `flush()` reenvía al servidor; el estado se
  ve en la barra superior.
- Conflicto: **last-write-wins por `updated_at`**.

## Motivos

- La experiencia es instantánea y disponible con o sin red; el usuario no
  percibe el modo offline.
- Los datos que no toleran LWW (saldos de stock, cobros, horas) **no se
  fusionan en el cliente**: se calculan en el servidor con triggers a partir
  de eventos append-only (ADR 0003). Cada escritura offline es un evento
  nuevo, así que la concurrencia degenera en "dos eventos", no en "dos
  versiones de un dato".
- Dexie es maduro, tipable y sin dependencias de red.

## Consecuencias

- LWW puede descartar una edición concurrente del mismo campo de texto; es
  aceptable porque ese tipo de datos (notas, fichas) se edita de uno en uno.
- La cola puede contener escrituras que el servidor rechace por RLS; el
  elemento queda en `failed` con el mensaje visible, no se pierde.
- El reloj del cliente puede ir mal: `occurred_at` lo introduce el usuario
  (fecha del hecho), no la máquina.
