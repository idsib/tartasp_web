# ADR 0002 — Dinero en unidades enteras menores (céntimos)

Fecha: 2026-11-15 · Estado: aceptado

## Contexto

Precios, cobros, costes de ingredientes y nóminas. PostgreSQL y JavaScript
ofrecen `numeric`/`float` y `number` respectivamente, pero la aritmética en
punto flotante produce errores de redondeo acumulables (el clásico
`0.1 + 0.2 !== 0.3`).

## Decisión

Todo importe se almacena y transita como **entero en unidades menores**
(céntimos para EUR): `bigint` en PostgreSQL, `number` entero en TypeScript.
`src/lib/core/money.ts` valida la invariante y centraliza el redondeo. Los
precios por cantidad (p. ej. por kilo) también son céntimos por unidad.

## Motivos

- Elimina por construcción los errores de coma flotante: no hay forma de
  introducir un importe decimal.
- El redondeo explícito (`Math.round` en un único módulo) es auditable; con
  floats cada operación distribuye el redondeo en decenas de sitios.
- PostgreSQL `bigint` + checks (`>= 0`) defiende la invariante también para
  clientes que no pasan por la app.

## Consecuencias

- La UI debe dividir entre 100 para mostrar (`formatMoney`), nunca guardar.
- Los descuentos y repartos (`splitEvenly`) reparten el resto en céntimos, no
  en decimales.
- Si algún día se necesita una moneda con unidades menores distintas, la
  escala vive junto a la moneda en `money.ts`.
