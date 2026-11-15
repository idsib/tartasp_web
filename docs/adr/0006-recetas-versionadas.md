# ADR 0006 — Recetas versionadas

Fecha: 2026-11-15 · Estado: aceptado

## Contexto

Las recetas cambian (coste, ingredientes, alérgenos). Un pedido de la semana
pasada debe seguir valorado con la receta que estaba vigente cuando se tomó,
no con la de hoy. Y la producción necesita saber qué versión ejecutó.

## Decisión

- `recipes` lleva `product_id`, `version` (1-based) y `is_active`.
- Índice único parcial `recipes_one_active_per_product` garantiza **a lo sumo
  una receta activa por producto**.
- `products.active_recipe_id` apunta a la vigente. Las órdenes de producción
  guardan su `recipe_id` concreto.
- Nueva versión = insertar una fila nueva con `version + 1` y activarla; las
  versiones anteriores nunca se editan.

## Motivos

- Reproducibilidad de costes e informes históricos.
- La edición es idempotente y auditable: la "versión" es la unidad de cambio.

## Consecuencias

- El editor de recetas crea versiones, no muta filas vivas.
- El cálculo de demanda de producción escala la receta concreta que ejecuta
  la orden, no la "actual".
