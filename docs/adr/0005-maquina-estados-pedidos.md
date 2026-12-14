# ADR 0005 — Máquina de estados de pedidos en dos capas (TS + PostgreSQL)

Fecha: 2026-11-15 · Estado: **sustituido** (2026-12-13)

> La app ya no usa estados de entrega: cada pedido muestra solo
> COBRADO / NO COBRADO, derivado de sus cobros. La máquina de transiciones
> sigue en PostgreSQL por compatibilidad con filas históricas y con
> producción, pero la UI no la mueve. Ver `docs/architecture.md`.

## Contexto

Un pedido no puede pasar de `delivered` a `confirmed` ni de `draft` a
`delivered`. La regla debe cumplirse siempre: desde la app, desde una
herramienta de administración, o desde un bug en el cliente.

## Decisión original

La misma máquina de estados vivía en dos sitios con la misma tabla de
transiciones:

1. `canTransition()` en `src/lib/domain/orders/order.ts` — la usaba la UI para
   ofrecer solo acciones válidas.
2. El trigger `orders_enforce_transition` con `valid_order_transition()` en la
   migración de pedidos — la hace cumplir la base de datos.

`ready → delivered` sella `delivered_at`; cualquier camino a `cancelled`
sella `cancelled_at`.

## Estado actual

La copia TypeScript se eliminó junto con los botones de estado. El trigger
sigue en PostgreSQL para no reescribir filas históricas ni la preparación de
producción; ninguna pantalla lo mueve.

## Motivos

- Defensa en profundidad: la app puede tener un bug; la BD no perdonará la
  transición ilegal.
- Una sola tabla de transiciones por capa, de la que la UI deriva los
  botones disponibles (`nextStatuses()`), sin duplicar lógica en cada
  pantalla.

## Consecuencias

- Cambiar el ciclo de vida exige tocar dos archivos (y sus tests). A cambio,
  no existe un tercer camino que olvide la regla.
- Los tests unitarios de `canTransition()` y el comportamiento del trigger se
  verifican por separado; el e2e cubre la integración.
