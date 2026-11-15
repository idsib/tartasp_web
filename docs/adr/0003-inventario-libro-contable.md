# ADR 0003 — Inventario como libro contable append-only

Fecha: 2026-11-15 · Estado: aceptado

## Contexto

El stock es el número más discutido de la pastelería ("¿cómo quedamos en 3 kg
de mantequilla si compramos 5?"). Necesitamos trazabilidad de cada variación,
costeo (precio de la harina cambia cada temporada) y soporte offline.

## Decisión

- `stock_movements` es un **libro contable append-only**: cada entrada de
  stock (compra, consumo, merma, ajuste, recuento) es una fila nueva firmada
  y fechada. Un trigger de PostgreSQL rechaza UPDATE y DELETE.
- `stock_balances` es una vista materializada de saldos por
  `(ingrediente, almacén)`, mantenida por el trigger `apply_stock_movement()`.
  Nadie la edita a mano.
- La mermas (**waste**) requieren un motivo (`waste_reasons`); el informe
  "¿dónde se nos va el stock?" sale del libro.
- Valoración por **coste medio ponderado** (`weightedAverageCost()`), calculado
  a partir del libro.

## Motivos

- Auditoría real: cualquier saldo se explica como la suma de movimientos.
- Corregir un error histórico = asentar un movimiento nuevo, no reescribir el
  pasado (igual que la contabilidad financiera).
- La concurrencia offline deja de ser un problema: dos clientes crean dos
  movimientos; el trigger materializa la suma. No hay nada que fusionar.

## Consecuencias

- El tamaño del libro crece sin límite; si hiciera falta, se archiva por
  años sin afectar a los saldos.
- Los ajustes manuales quedan registrados con autor y motivo: nada de
  "arreglos invisibles" del saldo.
- La UI no ofrece "editar stock": ofrece asentar movimientos.
